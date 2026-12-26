# Hide the Grok icon on posts and show open drawers

## Status

**Accepted**

## Context

Each post has a Grok icon that opens the Grok window in the bottom right. Zen mode hides that corner,
so the icon stayed on the post and clicking it appeared to do nothing.

## Decision

Zen mode hides the Grok icon on posts along with the Grok and Chat launchers. A Grok or Chat window
that is open stays visible, however it was opened, and hides again when it is closed.

## Alternatives

- **Keep the icon and show the window it opens.** Keeps Grok one click away, and leaves an icon on
  every post.
- **Hide the open windows too.** The page is always bare, but turning zen mode on takes away a
  conversation in progress.

## Consequences

- With zen mode on, starting a new Grok or Chat window takes turning zen mode off first.
- A window counts as open by its width, so a change to the size of Twitter's launchers can break
  this.
