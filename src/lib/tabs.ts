/** What a tab is, read the same way by the store and the tab strip. */
import type { MockTab, RequestTab, RunnerTab, Tab } from "../types";

/** The tab `id` when it holds a request; a settings tab (or none) is undefined. */
export function requestTab(tabs: Tab[], id: string | null | undefined): RequestTab | undefined {
  const t = tabs.find((x) => x.id === id);
  return t?.kind === "request" ? t : undefined;
}

/** The tab `id` when it runs a collection or folder. */
export function runnerTab(tabs: Tab[], id: string | null | undefined): RunnerTab | undefined {
  const t = tabs.find((x) => x.id === id);
  return t?.kind === "runner" ? t : undefined;
}

/** The tab `id` when it runs a collection's mock server. */
export function mockTab(tabs: Tab[], id: string | null | undefined): MockTab | undefined {
  const t = tabs.find((x) => x.id === id);
  return t?.kind === "mock" ? t : undefined;
}

/** The name the strip and ⇧⌘T show: the request's, or the collection's or folder's. */
export const tabName = (t: Tab) => (t.kind === "request" ? t.request.name : t.name);

/**
 * Changes that are not saved: a settings tab or a saved request edited since (the tab shows its blue dot).
 * A runner or mock tab never is: its config saves as it changes.
 */
export const unsaved = (t: Tab) => t.kind !== "runner" && t.kind !== "mock" && t.dirty && (t.kind === "settings" || !!t.savedRef);

/** The collection whose variables the tab sees: where its request is saved, holds its example, or whose settings it edits or runs. */
export const collectionIdOf = (t: Tab | undefined): string | undefined =>
  !t
    ? undefined
    : t.kind === "settings"
      ? t.settings.collectionId
      : t.kind === "runner"
        ? t.runner.collectionId
        : t.kind === "mock"
          ? t.collectionId
          : (t.savedRef?.collectionId ?? t.example?.collectionId);

/**
 * What a closed or persisted tab keeps: no response, no live connection, nothing in flight.
 * Session files, ⇧⌘T and the Undo of a bulk close all go through this.
 */
export function snapshotTab(t: Tab): Tab {
  if (t.kind === "settings") {
    const { kind, id, name, settings, draft, dirty, pinned } = t;
    return { kind, id, name, settings, draft, dirty, pinned };
  }
  // a runner tab comes back without its run: results are runtime only
  if (t.kind === "runner") {
    const { kind, id, name, runner, pinned } = t;
    return { kind, id, name, runner, dirty: false, pinned };
  }
  // a mock tab keeps only which collection it serves: the server and its log live in State.mocks
  if (t.kind === "mock") {
    const { kind, id, name, collectionId, pinned } = t;
    return { kind, id, name, collectionId, dirty: false, pinned };
  }
  const { kind, id, request, savedRef, example, dirty, pinned } = t;
  return { kind, id, request, savedRef, example, dirty, pinned };
}
