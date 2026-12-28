# Hide the Grok and Chat launchers, but not open windows

## Status

**Accepted.** Replaces the record of 2026-12-26, which also hid the Grok icon on each post. That half
came from misreading a request about the launcher in the corner.

## Context

Twitter has a round Grok launcher in the bottom right, with a Chat launcher below it. Each opens a
window in the same corner, and Twitter closes one window when the other opens. The Grok icon on a post
opens the Grok window too. With both launchers hidden, a Grok window sits above an empty gap the size
of the Chat launcher.

## Decision

Zen mode hides the two launchers and nothing on a post. A Grok or Chat window that is open stays
visible, however it was opened. A Grok window ends where the hidden Chat launcher does, and returns to
Twitter's position when zen mode turns off.

The distance is measured on the page, because it differs between a launcher that has been opened
before and one that has not.

## Alternatives

- **Hide the Grok icon on posts too.** Leaves less on each post, and takes away a way to ask Grok
  about a post.
- **Hide the open windows too.** The page is always bare, but turning zen mode on takes away a
  conversation in progress.
- **Leave the window where Twitter puts it.** Needs no measuring, and leaves the gap.

## Consequences

- With zen mode on, opening a Chat window takes turning zen mode off first. A Grok window can be
  opened from a post.
- A window counts as open by its width, so a change to the size of Twitter's launchers can break
  this.
- The window is moved with `translate`. A menu placed by fixed coordinates inside it would open in the
  wrong place. Twitter's Grok window held no such element on 2026-12-28, measured with its menus
  closed.
