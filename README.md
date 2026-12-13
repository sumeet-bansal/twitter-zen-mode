# Twitter Zen Mode

<p align="center"><img src="./assets/tree-icon.svg" alt="Tree icon" width="120" /></p>

An extension for Chrome and the Zen browser that strips x.com down to the timeline. With zen mode on:

- The left nav and right sidebar are hidden.
- The home timeline keeps For you and Following, and hides pinned lists and communities (NFL,
  NBA, ...) plus the Manage timelines (+) button.
- The Grok and Chat buttons in the bottom right are hidden.

Turning zen off restores X exactly. The tree in the bottom-left corner shows the state (its
leaves grow in when zen is on) and toggles it, as does the toolbar button. The setting is shared
across tabs and survives restarts.

## Shortcuts

| Key | Action |
| --- | --- |
| `z` | Toggle zen mode. |
| `f` | Flip the home timeline between For you and Following. From a pinned tab, goes to Following. |
| `/` | Search. In zen mode, reveals only the search box until you press Escape or click away. |

Shortcuts are ignored while typing and with Ctrl, Cmd, or Alt held. They avoid X's own
single-key shortcuts; in particular `x` is X's block/unblock key. `f` steps aside while a video
has focus or is fullscreen, where X uses it for fullscreen.

## Use it locally

```sh
bun install
bun run build
```

Then:

1. Open `chrome://extensions` and turn on Developer mode.
2. Click Load unpacked and choose `dist/twitter-zen-mode/`.
3. After a rebuild, click the reload icon on the extension's card.

In the Zen browser, set `xpinstall.signatures.required` to `false` in `about:config`, then choose
Install Add-on From File in `about:addons` and pick `dist/twitter-zen-mode.xpi`.

## Develop

| Script | What it does |
| --- | --- |
| `bun run check` | Typecheck, lint, format check, build, and integration tests. |
| `bun run test` | Builds, then runs the built extension in Chromium against a fixture of X's DOM (`test/fixtures/x.html`). |
| `bun run smoke:live` | Builds, then checks every selector and shortcut against the real x.com, signed in with your Chrome profile's X session. Read-only. Screenshots (1280x800, store-ready) land in `artifacts/smoke/`. |
| `bun run package` | Builds the store upload: `artifacts/twitter-zen-mode-<version>.zip`. |

How it fits together:

- `chrome.storage.local` holds one boolean, the only state. The toolbar button (service worker),
  the tree, and `z` all write it, and every tab renders from `storage.onChanged`.
- The content script runs at `document_start` and sets attributes on `<html>`
  (`data-xzen`, `data-xzen-home`, `data-xzen-search-peek`). All hiding is CSS keyed off them in
  `static/content.css`, so X's re-renders never undo it.
- Hidden chrome uses `visibility: hidden`, so hidden controls take no focus or clicks. That also
  lets the search peek reveal only the search form, a descendant that opts back into visibility.
- Every hook into X's DOM is in `src/content/dom.ts` and `static/content.css`. When X ships a
  redesign, run `bun run smoke:live` to find what moved.
- Permissions: `storage` only. Content scripts declared in the manifest need no host permission.

The version lives in `package.json`; the build writes it into the manifest.

## Publish to the Chrome Web Store

One-time setup:

1. Register at the [developer dashboard](https://chrome.google.com/webstore/devconsole) with
   the Google account that will own the listing. The email can't be changed later. You pay a
   one-time registration fee and need 2-Step Verification on.
2. In account settings, set the publisher name ("Offered by"), verify the contact email, and
   make the EU trader declaration. A trader's legal name, address, and phone are shown publicly.
   A non-trader declaration fits a free hobby extension, but the call is yours.

First submission (dashboard only; the API can't create a listing):

1. `bun run package`, then upload the zip under Add new item.
2. Store listing: description, category, a 128x128 icon, and at least one 1280x800 screenshot
   (up to 5). A 440x280 small promo tile is optional, but listings without one rank after those
   with one.
3. Privacy tab:
   - Single purpose: "Hides X's sidebars, pinned tabs, and floating buttons so only the
     timeline shows, with keyboard shortcuts to toggle that and switch timelines."
   - `storage` justification: "Stores whether zen mode is on."
   - Content script on x.com/twitter.com: "Hides page elements and handles shortcuts on X only."
   - Remote code: No.
   - Data collection: none.
   - Privacy policy URL: link to `PRIVACY.md` once the repo is public. Google's user-data FAQ
     says even locally stored data can need a policy, so link it.
4. Distribution: Public, Unlisted (link only), or Private (trusted testers). Unlisted is a good
   first step.
5. Submit. Untick auto-publish to stage the approved version; you then have 30 days to publish.

Reviews usually take a few days and can take a few weeks for a new developer and a new item.
Contact support past three weeks.

Updates: bump `version` in `package.json`, run `bun run package`, and upload. Each update is
reviewed again. Adding a permission later prompts existing users to re-accept it.

Automating updates from CI (optional, after the first listing exists): Chrome Web Store API v2
(`media.upload`, then `publish`), authenticated with a service account added in the dashboard
or an OAuth refresh token. [`chrome-webstore-upload-cli`](https://github.com/fregante/chrome-webstore-upload-cli)
wraps it with `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`, `PUBLISHER_ID`, and `EXTENSION_ID`.

Naming: the store rejects names and icons that imply endorsement by another company. Use the
"for X" form, and put a line in the description such as "Not affiliated with, endorsed by, or
sponsored by X Corp."

## Credits

Concept, tree icon, and toolbar icons from
[nthpaul/hide-x-sidebars-toggle](https://github.com/nthpaul/hide-x-sidebars-toggle), which has
no license. Publishing these assets needs the author's permission or replacement artwork.
