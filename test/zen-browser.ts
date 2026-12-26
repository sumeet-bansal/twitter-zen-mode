import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as z from "zod/mini";
import { type LocalX, serveLocalX } from "./local-x";
import { Context, Marionette } from "./marionette";
import { eventually } from "./wait";

const EXECUTABLE = "/Applications/Zen.app/Contents/MacOS/zen";
const root = join(import.meta.dir, "..");
const archive = join(root, "dist/twitter-zen-mode.xpi");

/** WebDriver's code points for keys that type no character. */
export const Key = { Escape: "\uE00C", Control: "\uE009", Alt: "\uE00A" } as const;

const Manifest = z.object({
  browser_specific_settings: z.object({ gecko: z.object({ id: z.string() }) }),
});
const ADD_ON_ID = Manifest.parse(
  await Bun.file(join(root, "dist/twitter-zen-mode/manifest.json")).json(),
).browser_specific_settings.gecko.id;

const Nothing = z.unknown();
const Installed = z.object({ value: z.string() });
const Element = z.object({ value: z.record(z.string(), z.string()) });

/**
 * The Zen browser, headless, with the packaged extension installed and x.com answered by the
 * fixture. Every run gets its own profile, so it never meets the Zen browser in daily use.
 */
export class ZenBrowser {
  readonly #folder: string;
  readonly #web: LocalX;
  #process: Bun.Subprocess | undefined;
  #marionette!: Marionette;

  private constructor(folder: string, web: LocalX) {
    this.#folder = folder;
    this.#web = web;
  }

  static async launch(): Promise<ZenBrowser> {
    const folder = mkdtempSync(join(tmpdir(), "twitter-zen-mode-zen-browser-"));
    const web = serveLocalX(folder);
    const preferences = {
      "app.update.enabled": false,
      "browser.aboutwelcome.enabled": false,
      "browser.shell.checkDefaultBrowser": false,
      "browser.startup.page": 3,
      "datareporting.policy.dataSubmissionEnabled": false,
      // A restart that finds no record of the extension would otherwise turn it off as foreign.
      "extensions.autoDisableScopes": 0,
      "marionette.port": 0,
      "network.dns.forceResolve": "127.0.0.1",
      "network.socket.forcePort": `443=${web.port}`,
      "remote.prefs.recommended": false,
      "ui.prefersReducedMotion": 1,
      "xpinstall.signatures.required": false,
      "zen.welcome-screen.seen": true,
    };
    writeFileSync(
      join(folder, "user.js"),
      Object.entries(preferences)
        .map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});`)
        .join("\n"),
    );
    const browser = new ZenBrowser(folder, web);
    // A terminated process skips its exit listeners, and one of them stops the browser.
    process.once("SIGTERM", () => process.exit(143));
    try {
      await browser.#start();
      await browser.#trust(readFileSync(web.authority, "utf8"));
      const install = { path: archive, temporary: false };
      const { value } = Installed.parse(await browser.#marionette.send("Addon:Install", install));
      if (value !== ADD_ON_ID) throw new Error(`Installed ${value}, not ${ADD_ON_ID}`);
      return browser;
    } catch (error) {
      browser.#process?.kill();
      await browser.#process?.exited;
      await browser.#cleanUp();
      throw error;
    }
  }

  async #start(): Promise<void> {
    const portFile = join(this.#folder, "MarionetteActivePort");
    rmSync(portFile, { force: true });
    const command = ["--headless", "--profile", this.#folder, "--no-remote", "--marionette"];
    const browser = Bun.spawn([EXECUTABLE, ...command], {
      env: { ...process.env, MOZ_HEADLESS: "1", MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" },
      stdio: ["ignore", "ignore", "ignore"],
    });
    // A test run that ends early must not leave an invisible browser behind.
    process.once("exit", () => browser.kill());
    this.#process = browser;
    const port = await eventually(
      "the Zen browser to start",
      async () => Number((await Bun.file(portFile).text()).split("\n")[0]) || undefined,
      30_000,
    );
    this.#marionette = await Marionette.connect(port);
    await eventually("its window to be ready", async () => {
      const ready = "return window.gBrowserInit.delayedStartupFinished;";
      return (await this.#browser(ready, z.boolean())) || undefined;
    });
  }

  async #trust(authority: string): Promise<void> {
    await this.#browser(
      `Cc["@mozilla.org/security/x509certdb;1"].getService(Ci.nsIX509CertDB)
        .addCertFromBase64(args[0].replace(/-----[^-]+-----|\\s/g, ""), "CT,,");`,
      Nothing,
      authority,
    );
  }

  /** Opens an X page in a new tab in front, and returns the tab's id. */
  async open(path: string): Promise<string> {
    const tab = await this.#browser(
      `const tab = gBrowser.addTab(args[0], {
         triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}) });
       gBrowser.selectedTab = tab;
       return tab.id;`,
      z.string(),
      `https://x.com${path}`,
    );
    await this.until(`location.pathname === ${JSON.stringify(path)} && ${LOADED}`);
    return tab;
  }

  async show(tab: string): Promise<void> {
    const select = "gBrowser.selectedTab = gBrowser.tabs.find((tab) => tab.id === args[0]);";
    await this.#browser(select, Nothing, tab);
  }

  async closeTabs(): Promise<void> {
    await this.#browser(
      `for (const tab of gBrowser.tabs.filter((each) => each.linkedBrowser.currentURI.spec.startsWith("https://x.com")))
         gBrowser.removeTab(tab, { animate: false });`,
      Nothing,
    );
  }

  async reload(): Promise<void> {
    await this.page("(window.beforeReload = true)", Nothing);
    await this.#browser("gBrowser.reloadTab(gBrowser.selectedTab);", Nothing);
    await this.until(`!window.beforeReload && ${LOADED}`);
  }

  /** Evaluates an expression in the page in front. */
  async page<Result>(expression: string, result: z.ZodMiniType<Result>): Promise<Result> {
    await this.#switchTo(Context.Page);
    return await this.#marionette.run(Context.Page, `return (${expression});`, result);
  }

  async until(condition: string): Promise<void> {
    await eventually(
      condition,
      async () => (await this.page(`Boolean(${condition})`, z.boolean())) || undefined,
    );
  }

  /** Presses the keys together, as in Control and z. */
  async press(...keys: readonly string[]): Promise<void> {
    const down = keys.map((value) => ({ type: "keyDown", value }));
    const up = keys.toReversed().map((value) => ({ type: "keyUp", value }));
    await this.#perform([...down, ...up]);
  }

  async type(text: string): Promise<void> {
    await this.#perform(
      text.split("").flatMap((value) => [
        { type: "keyDown", value },
        { type: "keyUp", value },
      ]),
    );
  }

  async #perform(keys: readonly { type: string; value: string }[]): Promise<void> {
    await this.#switchTo(Context.Page);
    const actions = [{ type: "key", id: "keyboard", actions: keys }];
    await this.#marionette.send("WebDriver:PerformActions", { actions });
  }

  async click(selector: string): Promise<void> {
    await this.#switchTo(Context.Page);
    const query = { using: "css selector", value: selector };
    const found = Element.parse(await this.#marionette.send("WebDriver:FindElement", query));
    await this.#marionette.send("WebDriver:ElementClick", { id: Object.values(found.value)[0] });
  }

  async clickToolbarButton(): Promise<void> {
    await this.#extension("await action.triggerAction(window);", Nothing);
  }

  async toolbarTitle(): Promise<string> {
    const title = "return action.action.getProperty(gBrowser.selectedTab, 'title');";
    return await this.#extension(title, z.string());
  }

  async untilToolbarTitle(title: string): Promise<void> {
    await eventually(
      `the toolbar title "${title}"`,
      async () => (await this.toolbarTitle()) === title || undefined,
    );
  }

  /** Stops the background script, as the browser does when it has been idle. */
  async stopBackground(): Promise<void> {
    const stop = "await extension.terminateBackground({ disableResetIdleForTest: true });";
    await this.#extension(stop, Nothing);
  }

  /** Quits and starts again with the same profile. */
  async restart(): Promise<void> {
    await this.#quit();
    await this.#start();
    await eventually(
      "the extension to start",
      async () => (await this.#extension("return true;", z.boolean())) || undefined,
    );
  }

  async close(): Promise<void> {
    await this.#quit();
    await this.#cleanUp();
  }

  async #cleanUp(): Promise<void> {
    await this.#web.stop();
    rmSync(this.#folder, { recursive: true, force: true });
  }

  async #quit(): Promise<void> {
    const quit = "setTimeout(() => Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit), 50);";
    await this.#browser(quit, Nothing);
    this.#marionette.disconnect();
    await this.#process?.exited;
  }

  /** Runs `body` with the `window` and `gBrowser` of the browser's window. */
  async #browser<Result>(
    body: string,
    result: z.ZodMiniType<Result>,
    ...args: readonly string[]
  ): Promise<Result> {
    return await this.#marionette.run(
      Context.Browser,
      `const front = Services.wm.getMostRecentWindow("navigator:browser");
       return await (async (window, gBrowser) => { ${body} })(front, front.gBrowser);`,
      result,
      ...args,
    );
  }

  async #extension<Result>(body: string, result: z.ZodMiniType<Result>): Promise<Result> {
    return await this.#browser(
      `const { ExtensionParent } = ChromeUtils.importESModule("resource://gre/modules/ExtensionParent.sys.mjs");
       const { extension } = WebExtensionPolicy.getByID(args[0]);
       const action = ExtensionParent.apiManager.global.browserActionFor(extension);
       ${body}`,
      result,
      ADD_ON_ID,
    );
  }

  /** Points Marionette at the page in front; it does not follow tab changes by itself. */
  async #switchTo(context: Context.Page): Promise<void> {
    const handle = await this.#browser(
      `const { NavigableManager } = ChromeUtils.importESModule("chrome://remote/content/shared/NavigableManager.sys.mjs");
       return NavigableManager.getIdForBrowser(gBrowser.selectedBrowser);`,
      z.string(),
    );
    await this.#marionette.send("Marionette:SetContext", { value: context });
    await this.#marionette.send("WebDriver:SwitchToWindow", { handle, focus: false });
  }
}

/** The content script has run: it adds the tree button last. */
const LOADED = `document.readyState === "complete" && document.querySelector("#xzen-toggle")`;
