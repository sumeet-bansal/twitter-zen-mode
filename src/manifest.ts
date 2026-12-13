/**
 * The extension manifest, typed. scripts/build.ts writes it to dist/manifest.json with the
 * version from package.json, the one place the version lives.
 *
 * Permissions are the minimum the product needs: `storage` for the zen flag. Content scripts
 * declared here need no host permission, and the toolbar click needs none either.
 */
const icons = {
  "16": "icons/icon16.png",
  "32": "icons/icon32.png",
  "48": "icons/icon48.png",
  "128": "icons/icon128.png",
};

export function buildManifest(version: string): chrome.runtime.ManifestV3 {
  return {
    manifest_version: 3,
    name: "Twitter Zen Mode",
    version,
    description:
      "Zen mode for X: hide the sidebars, pinned tabs, and floating buttons, and switch timelines from the keyboard.",
    icons,
    action: { default_title: "Zen mode", default_icon: icons },
    background: { service_worker: "background.js" },
    permissions: ["storage"],
    content_scripts: [
      {
        matches: ["https://x.com/*", "https://twitter.com/*"],
        js: ["content.js"],
        css: ["content.css"],
        run_at: "document_start",
      },
    ],
    // CSS :has() (105) and the Navigation API (102).
    minimum_chrome_version: "105",
  };
}
