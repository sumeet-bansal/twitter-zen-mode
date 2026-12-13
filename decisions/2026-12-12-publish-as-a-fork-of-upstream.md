# Publish as a fork of upstream

## Status

**Accepted**

## Context

The idea, the tree and the toolbar icons come from `nthpaul/hide-x-sidebars-toggle`. The code is a
reimplementation that takes the concept and the artwork, hides more of the page and adds its own
shortcuts.

## Decision

The repository is a GitHub fork. Upstream's commits stay unchanged at the base of `main`, and the
reimplementation is a series of commits on top of them. The README links upstream, credits the
artwork and lists what differs.

## Alternatives

- **A separate repository with its own history.** Simpler to read, but only a line of text would say
  where the idea and the artwork came from.

## Consequences

- What remains of upstream is the tree's drawing, the styles that size and place it, and the toolbar
  icons. Its later code changes cannot be merged as they are.
- The tree and toolbar icons are by nthpaul, used with the author's permission, which covers
  publishing them in a store.
- Upstream has no license, so this repository adds none.
