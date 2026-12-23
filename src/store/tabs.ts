/** The tab strip of the open project: opening, closing, pinning, moving and reopening tabs. */
import type { Collection, Example, ExampleRef, Inherited, ProjectData, RequestTab, SettingsTab, Tab } from "../types";
import type { State } from "../store";
import { findNode, mapTree, newRequest, toRequestDef, uid } from "../lib/model";
import { settingsOf, tidyInherited } from "../lib/inherit";
import { snapshotTab, tabName, unsaved } from "../lib/tabs";
import { stopInflight } from "./inflight";
import type { GetState, SetState } from "./common";

export type TabActions = Pick<State, "newTab" | "closeTab" | "closeTabs" | "closeTabsNow" | "saveAndCloseTabs" | "pinTab" | "moveTab" | "reopenTab" | "lastClosedTab" | "setActiveTab" | "openExample">;

/** Closed tabs per project, newest last, for ⇧⌘T. Runtime only: a restart starts empty. */
const closedTabs = new Map<string, Tab[]>();
const CLOSED_LIMIT = 20;

/** Drops the ⇧⌘T history of a deleted project so its tabs don't stay in memory. */
export function forgetClosedTabs(pid: string) {
  closedTabs.delete(pid);
}

/** A blank scratch tab: nothing typed, never saved, nothing received. */
export const pristine = (t: Tab) => t.kind === "request" && !t.savedRef && !t.example && !t.dirty && !t.request.url && !t.response;

/** Pinned tabs first, each side in its own order: the order the strip, ⌘1–⌘9 and ⇧⌘] all follow. */
export const pinnedFirst = (tabs: Tab[]) => [...tabs.filter((t) => t.pinned), ...tabs.filter((t) => !t.pinned)];

/** A duplicated collection copies its example ids, so a ref is only the same with its collection and request. */
export const sameExample = (a: ExampleRef | undefined, b: ExampleRef) =>
  !!a && a.exampleId === b.exampleId && a.nodeId === b.nodeId && a.collectionId === b.collectionId;

export function findExample(collections: Collection[], ref: ExampleRef): Example | undefined {
  const col = collections.find((c) => c.id === ref.collectionId);
  const node = col && findNode(col.children, ref.nodeId);
  return node?.type === "request" ? node.examples?.find((e) => e.id === ref.exampleId) : undefined;
}

/** Whether a settings tab still points at a collection or folder that exists. */
export const settingsExist = (collections: Collection[], ref: { collectionId: string; folderId?: string }) => !!settingsOf(collections, ref);

/** The collections with a settings tab's draft saved to its collection or folder; undefined when that is gone. */
export function savedSettings(collections: Collection[], tab: SettingsTab): Collection[] | undefined {
  const ref = tab.settings;
  if (!settingsExist(collections, ref)) return undefined;
  // empty parts are dropped, so the folder stays as plain as it was; each part not set goes away too
  const v = tidyInherited(tab.draft, !ref.folderId);
  const apply = <T extends Inherited>(n: T): T => {
    const { auth: _a, headers: _h, scripts: _s, ...rest } = n;
    return { ...rest, ...v } as T;
  };
  return collections.map((c) =>
    c.id !== ref.collectionId
      ? c
      : ref.folderId
        ? { ...c, children: mapTree(c.children, ref.folderId, (n) => (n.type === "folder" ? apply(n) : n)) }
        : apply(c),
  );
}

/** Session tabs come back without responses; example tabs get theirs from the collection, or close when it is gone. */
export function restoreTabs(tabs: Tab[], collections: Collection[]): Tab[] {
  return pinnedFirst(
    tabs.flatMap((t): Tab[] => {
      // a settings tab closes with the collection or folder it edits
      if (t.kind === "settings") return settingsExist(collections, t.settings) ? [t] : [];
      // so does a runner tab, the one it runs
      if (t.kind === "runner") return settingsExist(collections, t.runner) ? [t] : [];
      // and a mock tab, the collection it serves
      if (t.kind === "mock") return collections.some((c) => c.id === t.collectionId) ? [t] : [];
      if (!t.example) return [t];
      const ex = findExample(collections, t.example);
      return ex ? [{ ...t, response: ex.response, grpc: ex.grpc }] : [];
    }),
  );
}

const blankTab = (): RequestTab => ({ kind: "request", id: uid(), request: newRequest(), dirty: false });

/** Stops what a closing tab has in flight and puts it on the ⇧⌘T list of `project`, unless it is a blank scratch tab. */
export function retireTab(project: string | null, tab: Tab, stopRun?: (id: string) => void) {
  stopInflight(tab);
  // a runner tab takes its run with it; a mock tab leaves its server running (Stop it from the sidebar)
  if (tab.kind === "runner" && tab.run?.status === "running") stopRun?.(tab.id);
  if (pristine(tab)) return;
  const key = project ?? "";
  closedTabs.set(key, [...(closedTabs.get(key) ?? []), snapshotTab(tab)].slice(-CLOSED_LIMIT));
}

/**
 * The strip with `ids` closed one by one: a closed active tab passes it to the tab that took its place.
 * The strip is never empty: a blank tab stands in for the last one.
 */
export function withoutTabs(s: Pick<ProjectData, "tabs" | "activeTabId">, ids: string[]): Pick<ProjectData, "tabs" | "activeTabId"> {
  let { tabs, activeTabId } = s;
  for (const id of ids) {
    const idx = tabs.findIndex((t) => t.id === id);
    tabs = tabs.filter((t) => t.id !== id);
    if (activeTabId === id) activeTabId = tabs[Math.min(idx, tabs.length - 1)]?.id ?? null;
  }
  if (tabs.length || !ids.length) return { tabs, activeTabId };
  const blank = blankTab();
  return { tabs: [blank], activeTabId: blank.id };
}

/** Pinning or unpinning: both land on the seam, pinning at the right end of the pins, unpinning first after them. */
export function pinIn(tabs: Tab[], id: string, pinned: boolean): Tab[] {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return tabs;
  const rest = tabs.filter((t) => t.id !== id);
  return [...rest.filter((t) => t.pinned), { ...tab, pinned: pinned || undefined }, ...rest.filter((t) => !t.pinned)];
}

/**
 * Focuses the open tab `find` picks, or opens `make()` in place of a blank active tab (like opening a saved request)
 * or at the end; `pinned` pins it. Undefined when there is none and `make` has nothing to open (its collection is gone).
 */
export function focusOrOpen(
  s: Pick<ProjectData, "tabs" | "activeTabId">,
  find: (t: Tab) => boolean,
  make: () => Tab | undefined,
  pinned?: boolean,
): { tabs: Tab[]; activeTabId: string } | undefined {
  let tabs = s.tabs;
  let id = tabs.find(find)?.id;
  if (!id) {
    const tab = make();
    if (!tab) return undefined;
    const active = tabs.find((t) => t.id === s.activeTabId);
    // like opening a saved request: a blank scratch tab gives its place
    tabs = active && pristine(active) ? tabs.map((t) => (t.id === active.id ? { ...tab, pinned: active.pinned } : t)) : [...tabs, tab];
    id = tab.id;
  }
  // reopened with ⇧⌘T: a tab closed while pinned comes back pinned
  if (pinned) tabs = pinIn(tabs, id, true);
  return { tabs, activeTabId: id };
}

export function createTabs(set: SetState, get: GetState): TabActions {
  /** Closes the tabs among `ids` that are still open, without asking; the toast offers Undo when more than one closed. */
  function closeNow(ids: string[], focus?: string) {
    const s = get();
    const closing = ids.filter((id) => s.tabs.some((t) => t.id === id));
    if (!closing.length) return;
    const projectId = s.currentProjectId;
    const key = projectId ?? "";
    const before = { tabs: s.tabs, activeTabId: s.activeTabId, closed: [...(closedTabs.get(key) ?? [])] };
    // each stops its call or connection and goes on the ⇧⌘T list
    for (const id of closing) retireTab(projectId, s.tabs.find((t) => t.id === id)!, s.stopRun);
    set((st) => {
      const next = withoutTabs(st, closing);
      return focus && next.tabs.some((t) => t.id === focus) ? { ...next, activeTabId: focus } : next;
    });
    if (closing.length < 2) return;
    get().notify(`Closed ${closing.length} tabs`, {
      label: "Undo",
      run: () => {
        const st = get();
        if (st.currentProjectId !== projectId) return set({ toast: null, toastAction: null });
        const gone = new Set(closing);
        const now = new Map(st.tabs.map((t) => [t.id, t]));
        // closed tabs come back as they were saved, without a response or a live connection
        const back = restoreTabs(
          before.tabs.flatMap((t) => (now.has(t.id) ? [now.get(t.id)!] : gone.has(t.id) ? [snapshotTab(t)] : [])),
          st.collections,
        );
        const added = st.tabs.filter((t) => !before.tabs.some((b) => b.id === t.id));
        closedTabs.set(key, before.closed);
        set({ tabs: pinnedFirst([...back, ...added]), activeTabId: before.activeTabId, toast: null, toastAction: null });
      },
    });
  }

  return {
    newTab(req, savedRef) {
      const tab: Tab = { kind: "request", id: uid(), request: req ?? newRequest(), savedRef, dirty: false };
      set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }));
    },

    closeTab(id) {
      const s = get();
      const tab = s.tabs.find((t) => t.id === id);
      if (tab && unsaved(tab) && s.settings.confirmCloseUnsaved !== false) return s.openModal({ kind: "closeUnsaved", ids: [id] });
      closeNow([id]);
    },

    closeTabs(ids, focus) {
      const s = get();
      const closing = ids.filter((id) => s.tabs.some((t) => t.id === id));
      if (!closing.length) return void (focus && s.tabs.some((t) => t.id === focus) && set({ activeTabId: focus }));
      if (s.settings.confirmCloseUnsaved !== false && s.tabs.some((t) => closing.includes(t.id) && unsaved(t))) {
        return s.openModal({ kind: "closeUnsaved", ids: closing, focus });
      }
      closeNow(closing, focus);
    },

    closeTabsNow(ids, focus) {
      closeNow(ids, focus);
    },

    saveAndCloseTabs(ids, save, focus) {
      const s = get();
      let collections = s.collections;
      const savedIds = new Set<string>();
      let missingTabId: string | undefined;

      for (const id of save) {
        const t = s.tabs.find((x) => x.id === id);
        if (!t || !unsaved(t)) continue;
        if (t.kind === "settings") {
          const nextCols = savedSettings(collections, t);
          if (nextCols) {
            collections = nextCols;
            savedIds.add(id);
          }
          continue;
        }
        if (t.kind === "request" && !t.example) {
          const ref = t.savedRef;
          const col = ref && collections.find((c) => c.id === ref.collectionId);
          if (!ref || !col || !findNode(col.children, ref.nodeId)) {
            missingTabId = id;
            continue;
          }
          collections = collections.map((c) =>
            c.id !== ref.collectionId
              ? c
              : {
                  ...c,
                  children: mapTree(c.children, ref.nodeId, (n) => ({
                    type: "request",
                    ...toRequestDef(t.request),
                    id: ref.nodeId,
                    examples: n.type === "request" ? n.examples : undefined,
                  })),
                },
          );
          savedIds.add(id);
        }
      }

      const keep = new Set(save);
      const cleanedTabs = savedIds.size ? s.tabs.map((t) => (savedIds.has(t.id) ? { ...t, dirty: false } : t)) : s.tabs;
      // a tab left out of `save` closes without saving; one still unsaved after its save opened
      // Save request (its saved copy is gone) and stays open
      const closing = ids.filter((id) => {
        const t = cleanedTabs.find((x) => x.id === id);
        return !!t && !(keep.has(id) && unsaved(t));
      });

      const projectId = s.currentProjectId;
      const key = projectId ?? "";
      const before = { tabs: cleanedTabs, activeTabId: s.activeTabId, closed: [...(closedTabs.get(key) ?? [])] };
      for (const id of closing) retireTab(projectId, cleanedTabs.find((t) => t.id === id)!, s.stopRun);

      const next = closing.length ? withoutTabs({ tabs: cleanedTabs, activeTabId: s.activeTabId }, closing) : { tabs: cleanedTabs, activeTabId: s.activeTabId };
      const activeTabId = focus && next.tabs.some((t) => t.id === focus) ? focus : next.activeTabId;
      set({
        collections,
        tabs: next.tabs,
        activeTabId,
        ...(missingTabId && { modal: { kind: "save", tabId: missingTabId } }),
      });

      if (closing.length < 2) return;
      get().notify(`Closed ${closing.length} tabs`, {
        label: "Undo",
        run: () => {
          const st = get();
          if (st.currentProjectId !== projectId) return set({ toast: null, toastAction: null });
          const gone = new Set(closing);
          const now = new Map(st.tabs.map((t) => [t.id, t]));
          const back = restoreTabs(
            before.tabs.flatMap((t) => (now.has(t.id) ? [now.get(t.id)!] : gone.has(t.id) ? [snapshotTab(t)] : [])),
            st.collections,
          );
          const added = st.tabs.filter((t) => !before.tabs.some((b) => b.id === t.id));
          closedTabs.set(key, before.closed);
          set({ tabs: pinnedFirst([...back, ...added]), activeTabId: before.activeTabId, toast: null, toastAction: null });
        },
      });
    },

    pinTab(id, pinned) {
      set((s) => ({ tabs: pinIn(s.tabs, id, pinned) }));
    },

    moveTab(id, to) {
      set((s) => {
        const tab = s.tabs.find((t) => t.id === id);
        if (!tab) return {};
        const tabs = s.tabs.filter((t) => t.id !== id);
        tabs.splice(to, 0, tab);
        return { tabs: pinnedFirst(tabs) };
      });
    },

    reopenTab() {
      const key = get().currentProjectId ?? "";
      const list = closedTabs.get(key) ?? [];
      while (list.length) {
        const t = list.pop()!;
        // a settings tab opens again with what was typed in it; one whose folder is gone is skipped
        if (t.kind === "settings") {
          if (!settingsExist(get().collections, t.settings)) continue;
          return get().openSettings(t.settings, { draft: t.dirty ? t.draft : undefined, pinned: t.pinned });
        }
        // a runner tab opens again without its results; one whose collection or folder is gone is skipped
        if (t.kind === "runner") {
          if (!settingsExist(get().collections, t.runner)) continue;
          return get().openRunner(t.runner, { pinned: t.pinned });
        }
        // a mock tab opens again on its server, which kept running; one whose collection is gone is skipped
        if (t.kind === "mock") {
          if (!get().collections.some((c) => c.id === t.collectionId)) continue;
          return get().openMock(t.collectionId, { pinned: t.pinned });
        }
        // an example opens from its collection again; a deleted one is skipped
        if (t.example) {
          if (!findExample(get().collections, t.example)) continue;
          return get().openExample(t.example, { pinned: t.pinned });
        }
        const s = get();
        const open = t.savedRef && s.tabs.find((x) => x.kind === "request" && x.savedRef?.nodeId === t.savedRef!.nodeId);
        if (open) return set({ activeTabId: open.id });
        // a request deleted since comes back as an unsaved one
        const col = t.savedRef && s.collections.find((c) => c.id === t.savedRef!.collectionId);
        const savedRef = col && findNode(col.children, t.savedRef!.nodeId) ? t.savedRef : undefined;
        const tab: Tab = { kind: "request", id: uid(), request: t.request, savedRef, dirty: t.dirty || (!!t.savedRef && !savedRef), pinned: t.pinned };
        const active = s.tabs.find((x) => x.id === s.activeTabId);
        // like opening a saved request: a blank scratch tab gives its place
        set((st) => ({
          // a tab closed while pinned comes back pinned; taking a pinned blank tab's place keeps the pin too
          tabs: pinnedFirst(
            active && pristine(active)
              ? st.tabs.map((x) => (x.id === active.id ? { ...tab, pinned: active.pinned || tab.pinned } : x))
              : [...st.tabs, tab],
          ),
          activeTabId: tab.id,
        }));
        return;
      }
    },

    lastClosedTab() {
      const list = closedTabs.get(get().currentProjectId ?? "") ?? [];
      const last = list[list.length - 1];
      return last && tabName(last);
    },

    setActiveTab(id) {
      set({ activeTabId: id });
    },

    openExample(ref, opts) {
      set((s) => {
        const existing = s.tabs.find((t) => t.kind === "request" && sameExample(t.example, ref));
        let tabs = s.tabs;
        let id = existing?.id;
        if (!id) {
          const ex = findExample(s.collections, ref);
          if (!ex) return {};
          const tab: Tab = { kind: "request", id: uid(), request: { ...structuredClone(ex.request), name: ex.name }, example: ref, response: ex.response, grpc: ex.grpc, dirty: false };
          tabs = [...tabs, tab];
          id = tab.id;
        }
        // reopened with ⇧⌘T: a tab closed while pinned comes back pinned
        if (opts?.pinned) tabs = pinIn(tabs, id, true);
        return { tabs, activeTabId: id };
      });
    },
  };
}
