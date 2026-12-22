/** The collection tree of the open project: saving tabs into it, examples, folders, moves, copies. */
import type { Collection, Example, ExampleRef, Tab, TreeNode } from "../types";
import type { State } from "../store";
import { cloneNode, findNode, insertNode, mapTree, newRequest, nodeIds, pathTo, placeNode, removeFromTree, toRequestDef, uid } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { patchSettingsTab, patchTab, type GetState, type SetState } from "./common";
import { pristine, retireTab, sameExample, settingsExist, withoutTabs } from "./tabs";
import { savedSettings } from "./settingsTabs";
import { forgetCookies } from "../lib/cookies";

export type TreeActions = Pick<
  State,
  | "saveExample"
  | "renameExample"
  | "deleteExample"
  | "saveTab"
  | "saveTabAs"
  | "openSaved"
  | "createCollection"
  | "addFolder"
  | "addRequest"
  | "renameNode"
  | "deleteNode"
  | "moveNode"
  | "moveNodes"
  | "moveCollection"
  | "duplicateNode"
  | "updateCollection"
>;

/** Open tabs of moved rows follow them: `colOf` gives a moved id's new collection (undefined = did not move). */
function followTabs(tabs: Tab[], colOf: (nodeId: string) => string | undefined): Tab[] {
  return tabs.map((t) => {
    if (t.kind === "settings") {
      const c = t.settings.folderId && colOf(t.settings.folderId);
      return c ? { ...t, settings: { ...t.settings, collectionId: c } } : t;
    }
    if (t.kind === "runner") {
      const c = t.runner.folderId && colOf(t.runner.folderId);
      return c ? { ...t, runner: { ...t.runner, collectionId: c } } : t;
    }
    // a mock tab serves a whole collection, which never moves into another
    if (t.kind === "mock") return t;
    const saved = t.savedRef && colOf(t.savedRef.nodeId);
    if (saved) return { ...t, savedRef: { ...t.savedRef!, collectionId: saved } };
    const ex = t.example && colOf(t.example.nodeId);
    return ex ? { ...t, example: { ...t.example!, collectionId: ex } } : t;
  });
}

/**
 * A folder moved to another collection takes its runner config along (Collection.runners is keyed by folder id).
 * `home` gives each moved id the collection it left.
 */
function carryRunners(collections: Collection[], home: Map<string, string>, toId: string): Collection[] {
  const carried: Record<string, NonNullable<Collection["runners"]>[string]> = {};
  const out = collections.map((c) => {
    if (c.id === toId || !c.runners) return c;
    const keys = Object.keys(c.runners).filter((k) => k && home.get(k) === c.id);
    if (!keys.length) return c;
    const runners = { ...c.runners };
    for (const k of keys) {
      carried[k] = runners[k];
      delete runners[k];
    }
    return { ...c, runners };
  });
  if (!Object.keys(carried).length) return collections;
  return out.map((c) => (c.id === toId ? { ...c, runners: { ...c.runners, ...carried } } : c));
}

function mapExamples(collections: Collection[], ref: ExampleRef, fn: (list: Example[]) => Example[]): Collection[] {
  return collections.map((c) =>
    c.id !== ref.collectionId
      ? c
      : { ...c, children: mapTree(c.children, ref.nodeId, (n) => (n.type === "request" ? { ...n, examples: fn(n.examples ?? []) } : n)) },
  );
}

export function createTree(set: SetState, get: GetState): TreeActions {
  return {
    saveExample(target, example) {
      set((s) => ({
        collections: s.collections.map((c) =>
          c.id !== target.collectionId
            ? c
            : {
                ...c,
                children: mapTree(c.children, target.nodeId, (n) =>
                  n.type === "request" ? { ...n, examples: [...(n.examples ?? []), example] } : n,
                ),
              },
        ),
      }));
      get().notify(`Example “${example.name}” saved`);
    },

    renameExample(ref, name) {
      set((s) => ({
        collections: mapExamples(s.collections, ref, (list) => list.map((e) => (e.id === ref.exampleId ? { ...e, name } : e))),
        tabs: s.tabs.map((t) => (t.kind === "request" && sameExample(t.example, ref) ? { ...t, request: { ...t.request, name } } : t)),
      }));
    },

    deleteExample(ref) {
      const s = get();
      // its open tabs close with it, in the same change
      const open = s.tabs.filter((t) => t.kind === "request" && sameExample(t.example, ref));
      for (const t of open) retireTab(s.currentProjectId, t);
      set({ collections: mapExamples(s.collections, ref, (list) => list.filter((e) => e.id !== ref.exampleId)), ...withoutTabs(s, open.map((t) => t.id)) });
    },

    saveTab(tabId) {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (tab?.kind === "settings") {
        const collections = savedSettings(get().collections, tab);
        if (collections) set((s) => ({ collections, tabs: patchSettingsTab(s.tabs, tabId, (t) => ({ ...t, dirty: false })) }));
        return;
      }
      // a runner or mock tab has nothing to save: its config saves as it changes
      if (!tab || tab.kind === "runner" || tab.kind === "mock" || tab.example) return;
      const ref = tab.savedRef;
      const col = ref && get().collections.find((c) => c.id === ref.collectionId);
      if (!ref || !col || !findNode(col.children, ref.nodeId)) {
        get().openModal({ kind: "save", tabId });
        return;
      }
      set((s) => ({
        collections: s.collections.map((c) =>
          c.id !== ref.collectionId
            ? c
            : {
                ...c,
                children: mapTree(c.children, ref.nodeId, (n) => ({
                  type: "request",
                  ...toRequestDef(tab.request),
                  id: ref.nodeId,
                  examples: n.type === "request" ? n.examples : undefined,
                })),
              },
        ),
        tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, dirty: false })),
      }));
    },

    saveTabAs(tabId, collectionId, parentId, name) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab) return;
      const nodeId = uid();
      const node: TreeNode = { type: "request", ...toRequestDef(tab.request), id: nodeId, name };
      set((s) => ({
        collections: s.collections.map((c) => (c.id === collectionId ? insertNode(c, parentId, node) : c)),
        tabs: patchTab(s.tabs, tabId, (t) => ({
          ...t,
          request: { ...t.request, name },
          savedRef: { collectionId, nodeId },
          dirty: false,
        })),
      }));
    },

    openSaved(collectionId, nodeId) {
      const existing = get().tabs.find((t) => t.kind === "request" && t.savedRef?.nodeId === nodeId);
      if (existing) return set({ activeTabId: existing.id });
      const col = get().collections.find((c) => c.id === collectionId);
      const node = col && findNode(col.children, nodeId);
      if (node?.type !== "request") return;
      // Replace the active tab if it is a pristine, empty scratch tab.
      const active = get().tabs.find((t) => t.id === get().activeTabId);
      if (active && pristine(active)) {
        set((s) => ({
          tabs: patchTab(s.tabs, active.id, (t) => ({ ...t, request: toRequestDef(node), savedRef: { collectionId, nodeId } })),
        }));
        return;
      }
      get().newTab(toRequestDef(node), { collectionId, nodeId });
    },

    createCollection(name) {
      const id = uid();
      set((s) => ({ collections: [...s.collections, { id, name, children: [], variables: [] }] }));
      return id;
    },

    addFolder(collectionId, parentId, name) {
      const node: TreeNode = { type: "folder", id: uid(), name, children: [] };
      set((s) => ({ collections: s.collections.map((c) => (c.id === collectionId ? insertNode(c, parentId, node) : c)) }));
    },

    addRequest(collectionId, parentId) {
      const req = newRequest();
      const node: TreeNode = { type: "request", ...req };
      const tab: Tab = { kind: "request", id: uid(), request: toRequestDef(node), savedRef: { collectionId, nodeId: node.id }, dirty: false };
      set((s) => ({
        collections: s.collections.map((c) => (c.id === collectionId ? insertNode(c, parentId, node) : c)),
        tabs: [...s.tabs, tab],
        activeTabId: tab.id,
      }));
    },

    renameNode(collectionId, nodeId, name) {
      set((s) => ({
        collections: s.collections.map((c) => {
          if (c.id !== collectionId) return c;
          if (nodeId === c.id) return { ...c, name };
          return { ...c, children: mapTree(c.children, nodeId, (n) => ({ ...n, name })) };
        }),
        tabs: s.tabs.map((t) =>
          t.kind === "settings"
            ? (t.settings.folderId ?? t.settings.collectionId) === nodeId
              ? { ...t, name }
              : t
            : t.kind === "runner"
              ? (t.runner.folderId ?? t.runner.collectionId) === nodeId
                ? { ...t, name }
                : t
              : t.kind === "mock"
                ? t.collectionId === nodeId
                  ? { ...t, name }
                  : t
                : t.savedRef?.nodeId === nodeId
              ? { ...t, request: { ...t.request, name } }
              : t,
        ),
      }));
    },

    deleteNode(collectionId, nodeId) {
      const s = get();
      const collections =
        nodeId === collectionId
          ? s.collections.filter((c) => c.id !== collectionId)
          : s.collections.map((c) => (c.id === collectionId ? { ...c, children: removeFromTree(c.children, nodeId) } : c));
      // the settings of a deleted collection or folder (or one inside it) have nothing left to edit: they close in the same change,
      // and so do its runners (a run in one stops) and its mock tab
      const orphans = s.tabs.filter(
        (t) =>
          (t.kind === "settings" && !settingsExist(collections, t.settings)) ||
          (t.kind === "runner" && !settingsExist(collections, t.runner)) ||
          (t.kind === "mock" && !collections.some((c) => c.id === t.collectionId)),
      );
      for (const t of orphans) retireTab(s.currentProjectId, t, s.stopRun);
      set({ collections, ...withoutTabs(s, orphans.map((t) => t.id)) });
      // a deleted collection's mock server stops, and the Mock environment pick goes back
      if (nodeId === collectionId) void get().stopMock(collectionId);
      // the collection's cookie jar goes with it, file included; nothing to tell the person if it was never there
      if (nodeId === collectionId) void forgetCookies(collectionId).catch(() => undefined);
    },

    moveNode(fromId, nodeId, toId, targetId, where) {
      if (nodeId === targetId) return;
      const s = get();
      const from = s.collections.find((c) => c.id === fromId);
      const to = s.collections.find((c) => c.id === toId);
      const node = from && findNode(from.children, nodeId);
      if (!from || !to || !node) return;
      // a folder cannot go inside itself or one of its own folders
      if (node.type === "folder" && findNode(node.children, targetId)) return;
      const children = (c: typeof from) => (c.id === fromId ? removeFromTree(c.children, nodeId) : c.children);
      let placed: typeof from.children | null;
      if (targetId === toId) placed = [...children(to), node]; // the collection's root
      else placed = placeNode(children(to), targetId, where, node);
      if (!placed) return;
      const moved = new Set(nodeIds(node));
      const collections = s.collections.map((c) =>
        c.id === toId ? { ...c, children: placed! } : c.id === fromId ? { ...c, children: removeFromTree(c.children, nodeId) } : c,
      );
      set({
        collections: fromId === toId ? collections : carryRunners(collections, new Map([...moved].map((id) => [id, fromId])), toId),
        // open tabs follow their request into the other collection
        tabs: fromId === toId ? s.tabs : followTabs(s.tabs, (id) => (moved.has(id) ? toId : undefined)),
      });
    },

    moveNodes(items, toId, targetId, where) {
      const s = get();
      const dest = s.collections.find((c) => c.id === toId);
      if (!dest) return;
      const found = items.flatMap((ref) => {
        const c = s.collections.find((x) => x.id === ref.collectionId);
        const node = c && findNode(c.children, ref.nodeId);
        return node ? [{ from: ref.collectionId, node }] : [];
      });
      // a row inside a folder that also moves goes with its folder, not on its own
      const moving = found.filter((a) => !found.some((b) => b !== a && b.node.type === "folder" && findNode(b.node.children, a.node.id)));
      // nothing lands on itself or inside a folder that is moving
      if (!moving.length || moving.some((m) => m.node.id === targetId || (m.node.type === "folder" && findNode(m.node.children, targetId)))) return;
      const out = (c: Collection) => moving.reduce((kids, m) => (m.from === c.id ? removeFromTree(kids, m.node.id) : kids), c.children);
      let kids = out(dest);
      let anchor = targetId;
      for (const m of moving) {
        const placed = anchor === toId ? [...kids, m.node] : placeNode(kids, anchor, where, m.node);
        if (!placed) return;
        kids = placed;
        // each next row goes after the one just placed, so they keep their order
        if (where === "after") anchor = m.node.id;
      }
      const placedAll = s.collections.map((c) => (c.id === toId ? { ...c, children: kids } : moving.some((m) => m.from === c.id) ? { ...c, children: out(c) } : c));
      // where each moved id lived before, for the open tabs and for Undo
      const home = new Map(moving.flatMap((m) => nodeIds(m.node).map((id) => [id, m.from] as const)));
      const collections = carryRunners(placedAll, home, toId);
      set({ collections, tabs: followTabs(s.tabs, (id) => (home.has(id) ? toId : undefined)) });

      const into = where === "inside" ? (targetId === toId ? dest.name : findNode(dest.children, targetId)?.name) : pathTo(dest.children, targetId)?.slice(-1)[0];
      const what = moving.length === 1 ? `“${moving[0].node.name}”` : `${moving.length} items`;
      const after = get().collections;
      get().notify(`Moved ${what} to ${into ?? dest.name}`, {
        label: "Undo",
        run: () => {
          const st = get();
          // Undo puts back the whole tree as it was: only safe while nothing else has changed it
          if (st.collections !== after) return st.notify("Cannot undo: the collections changed since the move");
          set({ collections: s.collections, tabs: followTabs(st.tabs, (id) => home.get(id)), toast: null, toastAction: null });
        },
      });
    },

    moveCollection(collectionId, targetId, where) {
      if (collectionId === targetId) return;
      const s = get();
      const c = s.collections.find((x) => x.id === collectionId);
      if (!c) return;
      const rest = s.collections.filter((x) => x.id !== collectionId);
      const i = rest.findIndex((x) => x.id === targetId);
      if (i < 0) return;
      rest.splice(where === "before" ? i : i + 1, 0, c);
      set({ collections: rest });
    },

    duplicateNode(collectionId, nodeId) {
      const s = get();
      const col = s.collections.find((c) => c.id === collectionId);
      if (!col) return;
      if (nodeId === collectionId) {
        const copy = { ...structuredClone(col), id: uid(), name: `${col.name} copy`, children: col.children.map(cloneNode) };
        const i = s.collections.indexOf(col);
        set({ collections: [...s.collections.slice(0, i + 1), copy, ...s.collections.slice(i + 1)] });
        return;
      }
      const node = findNode(col.children, nodeId);
      if (!node) return;
      const copy = { ...cloneNode(node), name: `${node.name} copy` };
      const children = placeNode(col.children, nodeId, "after", copy);
      if (children) set({ collections: s.collections.map((c) => (c.id === collectionId ? { ...c, children } : c)) });
    },

    updateCollection(collectionId, patch) {
      set((s) => ({ collections: s.collections.map((c) => (c.id === collectionId ? { ...c, ...patch } : c)) }));
    },
  };
}
