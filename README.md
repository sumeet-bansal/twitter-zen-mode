# Zen Mode for Twitter

<p align="center"><img src="./assets/tree-icon.svg" alt="Tree icon" width="120" /></p>

A browser extension that strips X (Twitter) down to the timeline. It runs in Chrome and in the Zen
browser, which is built on Firefox. "Zen mode" here means the calm page, not that browser.

With zen mode on:

- The left navigation and the right sidebar are hidden.
- The home timeline keeps For you and Following, and hides the pinned lists and communities after
  them (NFL, NBA, ...) and the Manage timelines (+) button.
- The Grok and Chat buttons in the bottom right are hidden. A Grok or Chat window that is open stays
  visible until it is closed, and an open Grok window moves down to where the Chat button was.

Hidden controls cannot be clicked or reached with the Tab key. Turning zen mode off brings all of it
back.

This is a fork of
[nthpaul/hide-x-sidebars-toggle](https://github.com/nthpaul/hide-x-sidebars-toggle), which hides the
sidebars in Chrome and has the original idea and the tree. This fork also hides the pinned tabs and
the floating buttons, has single-key shortcuts in place of Ctrl+Comma, and runs in the Zen browser.
The code is rewritten around the original tree button and toolbar icons.

## Using it

Zen mode is on by default. The tree in the bottom-left corner of the page shows the state, with its
leaves grown in when zen mode is on. Clicking the tree or the toolbar button toggles it. The setting
applies to every open X tab at once and survives a browser restart.

| Key | Action |
| --- | --- |
| `z` | Toggle zen mode. |
| `f` | Switch the home timeline between For you and Following. From a pinned tab, go to Following. |
| `/` | Search. In zen mode this shows only the search box, until Escape or a click elsewhere. |

The keys do nothing while typing or with Ctrl, Cmd or Alt held. `f` is left to X while a video has
focus or is fullscreen, where X uses it for fullscreen.

The extension collects nothing and makes no network requests; see the
[privacy policy](./PRIVACY.md).

## Limits

- It is not in an extension store, and release Firefox does not install it, because Mozilla has not
  signed it.
- It finds the parts to hide by X's own markup. If X changes that markup, the affected part shows
  again until the extension is updated.
- Chrome starts it in a tab that was already open only after that tab is reloaded.
- `/` is left to X on pages without a search box in the sidebar, such as a narrow window.

## How it works

One saved setting says whether zen mode is on. The tree, `z` and the toolbar button change it, and
the script in every X tab follows it by marking the page. A stylesheet hides everything based on
those marks, so X redrawing its page does not undo it.

```mermaid
flowchart LR
  toolbar["Toolbar button"] --> background["Background script"]
  background --> setting[("Saved setting")]
  keys["Tree button or z"] --> script["Script in each X tab"]
  script <--> setting
  script -->|marks the page| styles["Stylesheet hides or shows"]
```

One build produces identical files for both browsers.

## Credits

The concept comes from
[nthpaul/hide-x-sidebars-toggle](https://github.com/nthpaul/hide-x-sidebars-toggle). The tree and the
toolbar icons are by [nthpaul](https://github.com/nthpaul), used with the author's permission.

Zen Mode for Twitter is not affiliated with, endorsed by, or sponsored by X Corp.
