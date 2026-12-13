# Publishing to the Chrome Web Store

Before a first submission, settle two things:

- **Artwork.** The tree and toolbar icons come from upstream, which has no license. Publishing them
  needs the author's permission or replacement artwork.
- **Name.** The store rejects names and icons that imply endorsement by another company, and the
  "for X" form is the safer one. Put this line in the description: "Not affiliated with, endorsed by,
  or sponsored by X Corp."

## One-time setup

1. Register at the [developer dashboard](https://chrome.google.com/webstore/devconsole) with the
   Google account that will own the listing. Its email can't be changed later. Registration has a
   one-time fee and needs 2-Step Verification.
2. In account settings, set the publisher name ("Offered by"), verify the contact email, and make the
   EU trader declaration. A trader's legal name, address and phone are shown publicly. A non-trader
   declaration fits a free hobby extension, but it is the account owner's call.

## First submission

The dashboard is the only way; the API can't create a listing.

1. Run `bun run package`, then upload the zip under Add new item.
2. Fill in the store listing: description, category, a 128x128 icon, and one to five 1280x800
   screenshots. `bun run smoke:live` takes screenshots of that size. A 440x280 small promo tile is
   optional, but listings without one rank after those with one.
3. Fill in the Privacy tab:
   - Single purpose: "Hides X's sidebars, pinned tabs, and floating buttons so only the timeline
     shows, with keyboard shortcuts to toggle that and switch timelines."
   - `storage` justification: "Stores whether zen mode is on."
   - Content script on x.com and twitter.com: "Hides page elements and handles shortcuts on X only."
   - Remote code: No.
   - Data collection: none.
   - Privacy policy URL: the public link to `PRIVACY.md`. Google's user-data FAQ says even locally
     stored data can need a policy.
4. Choose the distribution: Public, Unlisted (link only) or Private (trusted testers). Unlisted is a
   good first step.
5. Submit. Untick auto-publish to stage the approved version, which must then be published within 30
   days.

Reviews usually take a few days, and can take a few weeks for a new developer with a new item.
Contact support past three weeks.

## Updates

Raise `version` in `package.json`, run `bun run package` and upload the zip. Each update is reviewed
again. Adding a permission asks existing users to accept it again.

Updates can be automated with the Chrome Web Store API v2 (`media.upload`, then `publish`),
authenticated with a service account added in the dashboard or an OAuth refresh token.
[`chrome-webstore-upload-cli`](https://github.com/fregante/chrome-webstore-upload-cli) wraps it with
`CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`, `PUBLISHER_ID` and `EXTENSION_ID`.
