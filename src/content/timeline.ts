import { hasRootFlag, RootAttribute, Selectors } from "./dom";

/**
 * Flips the home timeline between its first two tabs, For you and Following. X always renders
 * those two first; pinned lists and communities (NFL, NBA, ...) follow them. Matching by
 * position rather than label keeps this working in every UI language. From a pinned tab, the
 * flip goes to Following.
 *
 * Returns false, leaving the key to X, off the home timeline (profiles and search reuse the
 * same tab strip) and while a video has focus or is fullscreen, where X binds `f` to
 * fullscreen.
 */
export function flipTimeline(): boolean {
  if (!hasRootFlag(RootAttribute.home)) return false;
  if (document.fullscreenElement || document.activeElement?.closest(Selectors.videoPlayer)) {
    return false;
  }
  const [forYou, following] = document.querySelectorAll<HTMLElement>(Selectors.homeTab);
  if (!forYou || !following) return false;
  const followingSelected = following.getAttribute("aria-selected") === "true";
  (followingSelected ? forYou : following).click();
  return true;
}
