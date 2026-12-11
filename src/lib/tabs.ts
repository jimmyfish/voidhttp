/** What a tab is, read the same way by the store and the tab strip. */
import type { RequestTab, SettingsTab, Tab } from "../types";

export const isSettingsTab = (t: Tab | undefined): t is SettingsTab => t?.kind === "settings";

/** The tab `id` when it holds a request; a settings tab (or none) is undefined. */
export function requestTab(tabs: Tab[], id: string | null | undefined): RequestTab | undefined {
  const t = tabs.find((x) => x.id === id);
  return t?.kind === "request" ? t : undefined;
}

/** The name the strip and ⇧⌘T show: the request's, or the collection's or folder's. */
export const tabName = (t: Tab) => (t.kind === "settings" ? t.name : t.request.name);

/** Changes that are not saved: a settings tab or a saved request edited since (the tab shows its blue dot). */
export const unsaved = (t: Tab) => t.dirty && (t.kind === "settings" || !!t.savedRef);

/** The collection whose variables the tab sees: where its request is saved, holds its example, or whose settings it edits. */
export const collectionIdOf = (t: Tab | undefined): string | undefined =>
  !t ? undefined : t.kind === "settings" ? t.settings.collectionId : (t.savedRef?.collectionId ?? t.example?.collectionId);

/**
 * What a closed or persisted tab keeps: no response, no live connection, nothing in flight.
 * Session files, ⇧⌘T and the Undo of a bulk close all go through this.
 */
export function snapshotTab(t: Tab): Tab {
  if (t.kind === "settings") {
    const { kind, id, name, settings, draft, dirty, pinned } = t;
    return { kind, id, name, settings, draft, dirty, pinned };
  }
  const { kind, id, request, savedRef, example, dirty, pinned } = t;
  return { kind, id, request, savedRef, example, dirty, pinned };
}
