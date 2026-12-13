# twitter-zen-mode

A public fork of `nthpaul/hide-x-sidebars-toggle`: `origin` is the fork, `upstream` the original.
Commit to `main` and leave upstream's commits unchanged. Code, tests and docs follow the
`side-project-guidelines` skill: load it before changing any of them.

"Zen mode" and `zen` in the code name the extension's effect on the page. Write "Zen browser"
whenever the browser is meant.

## Commands

- `bun run build`: writes `dist/twitter-zen-mode/` (Chrome) and `dist/twitter-zen-mode.xpi` (Zen
  browser), and fails if their contents differ.
- `bun run check`: types, lint, format, the build and the tests in both browsers.
- `bun test test/extension.test.ts` (Chromium) or `bun test test/zen-browser.test.ts`: one browser,
  against the files already in `dist/`.
- `bun run smoke:live`: builds, then checks the hiding and the three shortcuts on the real x.com home
  page in headless Chromium, without posting or following. Screenshots land in `artifacts/smoke/`. It signs in with
  the X session cookies from the operator's Chrome profile, so run it only when the operator asks.
- `bun run store:images`: renders the store screenshots, the promo tile and a sheet of every icon size
  into `artifacts/store/`, from the built extension and the invented page in `store/timeline.html`.
  Run it after any visible change, and look at the results.
- `bun run package`: builds the Chrome Web Store upload, `artifacts/twitter-zen-mode-<version>.zip`.
  Read `docs/publishing.md` before submitting one.

## Installing a build

- **Chrome:** in `chrome://extensions`, turn on Developer mode, choose Load unpacked and select
  `dist/twitter-zen-mode/`. After a rebuild, press the reload icon on the extension's card, then
  reload open X tabs.
- **Zen browser:** set `xpinstall.signatures.required` to `false` in `about:config`, then choose
  Install Add-on From File in `about:addons` and select `dist/twitter-zen-mode.xpi`. Install the file
  again after a rebuild.

## How it fits together

- Hide things only with CSS in `static/content.css`, keyed off the `data-xzen*` attributes the content
  script sets on `<html>`. X redraws its page and would undo styles set on its elements.
- Hide the sidebars and floating buttons with `visibility: hidden`, which also takes them out of focus
  and clicks, and lets the search form inside the hidden sidebar show itself again. The pinned tabs use
  `display: none` instead, so that the two remaining tabs fill the strip.
- X's markup is matched in `src/content/dom.ts` and `static/content.css`; `src/content/timeline.ts` also
  relies on For you and Following being the first two tabs. After X changes its page, run `smoke:live`
  to find what moved. It covers the home page only, not `f` during a video, and an element X has
  removed still passes its "hidden" check. The other tests cannot show such changes: their page,
  `test/fixtures/x.html`, is a copy of X's structure.
- Single-key shortcuts must avoid X's own, which the `?` overlay on x.com lists. `x` blocks an
  account there.

## Rules

- Users see the display name, "Zen Mode for Twitter", which lives in `src/manifest.ts`. The slug,
  `twitter-zen-mode`, lives in `package.json` with the version and names the repository, the build
  output and the Firefox add-on id, so changing it makes the Zen browser treat the extension as a new
  one.
- Chrome reads the manifest's `background.service_worker` and Firefox reads `background.scripts`. Both
  stop the background script when it is idle, so register its listeners synchronously and keep no
  state in memory.
- Before using a newer web API, check it against `minimum_chrome_version` and `strict_min_version` in
  `src/manifest.ts`, and raise them when it needs a later browser.
- Adding a permission or a license is the operator's decision; neither this repository nor upstream
  has a license. The tree and toolbar icons are by nthpaul, used with the author's permission: keep
  the credit in `README.md`, and leave the drawing in `assets/tree-icon.svg` unchanged. The build
  renders every icon size from that file (`scripts/icons.ts`); never add an exported PNG.
- Commit nothing private: the repository is public.

## Test browsers

- The tests need the Chromium that `bunx playwright-core install chromium` installs, and the Zen
  browser in `/Applications` on macOS.
- Both run headless with a throwaway profile. Keep it that way: a visible test window takes over the
  desktop of whoever is using the machine.
- Playwright drives Chromium and answers x.com requests itself. Marionette, Firefox's automation
  protocol, drives the Zen browser, and x.com resolves to a local HTTPS server (`test/local-x.ts`).
