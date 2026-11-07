import * as z from "zod/mini";

/**
 * Zen mode is one boolean in chrome.storage.local, the single source of truth. The toolbar
 * button, the in-page toggle, and the keyboard shortcut all write it; every open x.com tab
 * renders from it through storage.onChanged, so no messaging between contexts is needed.
 */
const ZEN_KEY = "zen";
const ZEN_DEFAULT = true;

const StoredZen = z.optional(z.boolean());

function parseZen(raw: unknown): boolean {
  const parsed = StoredZen.safeParse(raw);
  return parsed.success ? (parsed.data ?? ZEN_DEFAULT) : ZEN_DEFAULT;
}

export async function readZen(): Promise<boolean> {
  const stored = await chrome.storage.local.get(ZEN_KEY);
  return parseZen(stored[ZEN_KEY]);
}

export async function writeZen(enabled: boolean): Promise<void> {
  await chrome.storage.local.set({ [ZEN_KEY]: enabled });
}

export async function toggleZen(): Promise<boolean> {
  const next = !(await readZen());
  await writeZen(next);
  return next;
}

export function onZenChange(listener: (enabled: boolean) => void): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    const change = changes[ZEN_KEY];
    if (areaName !== "local" || change === undefined) return;
    listener(parseZen(change.newValue));
  });
}
