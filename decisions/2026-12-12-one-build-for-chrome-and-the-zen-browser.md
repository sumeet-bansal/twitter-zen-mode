# One build for Chrome and the Zen browser

## Status

**Accepted**

## Context

The extension is wanted in Chrome and in the Zen browser, which is built on Firefox, without a
reduced version in either. The browsers read different manifest keys for the background script.

## Decision

The extension is one Manifest V3 build with identical files in both browsers. The manifest names the
background script under both keys, and each browser ignores the other's. The build packages the same
files as a folder for Chrome and an archive for the Zen browser, and fails if they differ.

## Alternatives

- **A build per browser.** Allows browser-specific files, and lets the two drift apart.
- **Manifest V2 for the Zen browser.** Firefox still runs it, but Chrome does not, so it needs a
  second manifest.

## Consequences

- The code uses only what both browsers support. The floors are Chrome 121, the first to accept both
  background keys, and Firefox 147, the first with the Navigation API.
- The behavior is tested in both browsers.
- The Zen browser needs `xpinstall.signatures.required` off, because the archive is not signed by
  Mozilla.
