# Publishing to the Chrome Web Store

The tree and toolbar icons are by nthpaul, used with the author's permission.

The store rejects listings that imply endorsement by another company. Keep the "for Twitter" form of
the name, keep X's and Twitter's logos out of every image, and end the description with the line that
says the extension is not affiliated with X Corp.

## One-time setup

1. Register at the [developer dashboard](https://chrome.google.com/webstore/devconsole) with the
   Google account that will own the listing. Its email can't be changed later. Registration has a
   one-time fee and needs 2-Step Verification.
2. In account settings, set the publisher name ("Offered by"), verify the contact email, and make the
   EU trader declaration. A trader's legal name, address and phone are shown publicly. A non-trader
   declaration fits a free hobby extension, but it is the account owner's call.

## First submission

The dashboard is the only way; the API can't create a listing.

1. Run `bun run store:images` and look at the results in `artifacts/store/`.
2. Run `bun run package`, then upload the zip under Add new item.
3. Fill in the Store listing, Privacy and Test instructions tabs from [Listing text](#listing-text).
   Upload these images:
   - Store icon: `dist/twitter-zen-mode/icons/icon128.png`.
   - Screenshots, in order: `1-zen-on.png`, `2-zen-off.png`, `3-search.png`.
   - Small promo tile: `promo-tile.png`. It is optional, but listings without one rank after those
     with one.
4. Choose the distribution: Public, Unlisted (link only) or Private (trusted testers). Unlisted is a
   good first step.
5. Submit. Untick auto-publish to stage the approved version, which must then be published within 30
   days.

Reviews usually take a few days, and can take a few weeks for a new developer with a new item.
Contact support past three weeks.

## Listing text

The name and the short description come from `src/manifest.ts`. Everything else is pasted into the
dashboard. When the extension's behavior changes, change this text and `PRIVACY.md` with it: the
store rejects listings that don't match the code, and treats a keyword used more than five times as
spam.

### Store listing

**Short description** (from the manifest, at most 132 characters):

```text
Zen mode for X: hide the sidebars, pinned tabs, and floating buttons, and switch timelines from the keyboard.
```

**Detailed description:**

```text
A calmer X (Twitter): just the timeline, with everything around it out of the way.

What it hides:
• The left navigation and the right sidebar
• Pinned lists and communities on the home page, leaving For you and Following
• The Grok and Chat buttons in the bottom-right corner, but never a window you have open
• The Grok icon on each post

Keyboard shortcuts:
• z turns zen mode on or off
• f switches between For you and Following
• / brings back only the search box, until you press Escape or click elsewhere

The shortcuts do nothing while you type.

A small tree in the corner of the page shows the current state: it has leaves when the page is calm and bare branches when it isn't. Click the tree or the toolbar button to switch. Every open tab follows, and your choice is remembered.

It collects no data and makes no network requests. The only thing it saves is whether it is on, in your own browser.

After installing, reload any X tabs that were already open.

Not affiliated with, endorsed by, or sponsored by X Corp.
```

**Category:** Functionality & UI. Social Networking also fits.

**Language:** English.

### Privacy

**Single purpose:**

```text
Hides the sidebars, pinned tabs, floating buttons and Grok icons on X so that only the timeline shows, with a button and keyboard shortcuts to control that view.
```

**`storage` justification:**

```text
Saves one setting, whether zen mode is on, so that it survives a browser restart and applies to every open X tab. Nothing else is stored.
```

**Host permission justification** (for the content script on x.com and twitter.com):

```text
The extension changes how X looks, so its script and stylesheet have to run on X's pages. They hide page elements, add the tree button and handle the keyboard shortcuts. x.com and twitter.com are the two addresses of the same site, and the extension runs on no other.
```

**Remote code:** No, I am not using remote code.

**Data usage:** leave every data type unticked, because the extension collects none of them, and tick
all three certifications: no selling or transferring user data to third parties, no use unrelated to
the single purpose, and no use for creditworthiness or lending.

**Privacy policy URL:**

```text
https://github.com/sumeet-bansal/twitter-zen-mode/blob/main/PRIVACY.md
```

### Test instructions

No test account is supplied. Leave the username and password empty and paste:

```text
The extension has no account of its own, but X shows its home page only to signed-in users, so please sign in with any X account.

1. Open https://x.com/home in a window at least 1300 pixels wide. Zen mode is on by default: the left navigation, the right sidebar and the floating buttons are hidden, and a tree with leaves shows in the bottom-left corner.
2. Press z, or click the tree or the toolbar button. Everything comes back and the tree loses its leaves. Press z again to hide it.
3. Press f. The timeline switches between For you and Following.
4. With zen mode on, press /. Only the search box comes back. Press Escape to hide it.

Pinned lists and communities are hidden only if the account has some pinned.
```

## Updates

Raise `version` in `package.json`, run `bun run package` and upload the zip. Each update is reviewed
again. Adding a permission asks existing users to accept it again.

Updates can be automated with the Chrome Web Store API v2 (`media.upload`, then `publish`),
authenticated with a service account added in the dashboard or an OAuth refresh token.
[`chrome-webstore-upload-cli`](https://github.com/fregante/chrome-webstore-upload-cli) wraps it with
`CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`, `PUBLISHER_ID` and `EXTENSION_ID`.
