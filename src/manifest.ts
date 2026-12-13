/**
 * The extension manifest, typed: one manifest for Chrome and Firefox-based browsers. The build
 * passes the slug and version from package.json, the one place each of them lives. The slug is
 * part of the Firefox add-on id, so changing it makes a different extension there.
 *
 * Permissions are the minimum the product needs: `storage` for the zen flag. Content scripts
 * declared here need no host permission, and the toolbar click needs none either.
 */
export const icons = {
  "16": "icons/icon16.png",
  "32": "icons/icon32.png",
  "48": "icons/icon48.png",
  "128": "icons/icon128.png",
};

/** Chrome reads `background.service_worker` and ignores `scripts`; Firefox does the reverse. */
interface Manifest extends Omit<chrome.runtime.ManifestV3, "background"> {
  background: { service_worker: string; scripts: string[] };
  browser_specific_settings: {
    gecko: {
      id: string;
      strict_min_version: string;
      data_collection_permissions: { required: string[] };
    };
  };
}

export function buildManifest(slug: string, version: string): Manifest {
  return {
    manifest_version: 3,
    name: "Zen Mode for Twitter",
    version,
    description:
      "Zen mode for X: hide the sidebars, pinned tabs, and floating buttons, and switch timelines from the keyboard.",
    icons,
    action: { default_title: "Zen mode", default_icon: icons },
    background: { service_worker: "background.js", scripts: ["background.js"] },
    permissions: ["storage"],
    content_scripts: [
      {
        matches: ["https://x.com/*", "https://twitter.com/*"],
        js: ["content.js"],
        css: ["content.css"],
        run_at: "document_start",
      },
    ],
    // The first Chrome that accepts background.scripts beside background.service_worker.
    minimum_chrome_version: "121",
    browser_specific_settings: {
      gecko: {
        id: `${slug}@sumeet-bansal.github.io`,
        // The first Firefox with the Navigation API.
        strict_min_version: "147.0",
        data_collection_permissions: { required: ["none"] },
      },
    },
  };
}
