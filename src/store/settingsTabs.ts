/** Settings tabs: a collection's or folder's auth, headers and scripts, edited in a tab and saved to the tree. */
import type { Collection, Inherited, SettingsTab, Tab } from "../types";
import type { State } from "../store";
import { mapTree, uid } from "../lib/model";
import { settingsOf, tidyInherited } from "../lib/inherit";
import { patchSettingsTab, type SetState } from "./common";
import { pinIn, pristine, settingsExist } from "./tabs";

export type SettingsTabActions = Pick<State, "openSettings" | "updateSettingsDraft">;

/** Whether two sets of inherited settings say the same, for the settings tab's unsaved dot. */
const sameInherited = (a: Inherited, b: Inherited, isCollection: boolean) =>
  JSON.stringify(strip(tidyInherited(a, isCollection))) === JSON.stringify(strip(tidyInherited(b, isCollection)));
/** Row ids left out: a row deleted and typed again is the same row. */
const strip = (v: Inherited) => ({ ...v, headers: v.headers?.map(({ key, value, enabled }) => ({ key, value, enabled })) });

/** The tab with `patch` typed into its draft; unsaved while the draft differs from what the tree has. */
function withDraft(t: SettingsTab, patch: Inherited, collections: Collection[]): SettingsTab {
  const draft = { ...t.draft, ...patch };
  const saved = settingsOf(collections, t.settings);
  const dirty = !saved || !sameInherited(draft, saved, !t.settings.folderId);
  return { ...t, draft, dirty };
}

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

export function createSettingsTabs(set: SetState): SettingsTabActions {
  return {
    openSettings(ref, opts) {
      set((s) => {
        const existing = s.tabs.find((t) => t.kind === "settings" && t.settings.collectionId === ref.collectionId && t.settings.folderId === ref.folderId);
        let tabs = s.tabs;
        let id = existing?.id;
        if (!id) {
          const now = settingsOf(s.collections, ref);
          if (!now) return {};
          const { name, ...draft } = structuredClone(now);
          const tab: Tab = { kind: "settings", id: uid(), name, settings: ref, draft, dirty: false };
          const active = s.tabs.find((t) => t.id === s.activeTabId);
          // like opening a saved request: a blank scratch tab gives its place
          tabs = active && pristine(active) ? s.tabs.map((t) => (t.id === active.id ? { ...tab, pinned: active.pinned } : t)) : [...s.tabs, tab];
          id = tab.id;
        }
        // reopened with ⇧⌘T: what was typed in it comes back, and a tab closed while pinned comes back pinned
        if (opts?.draft) tabs = patchSettingsTab(tabs, id, (t) => withDraft(t, opts.draft!, s.collections));
        if (opts?.pinned) tabs = pinIn(tabs, id, true);
        return { tabs, activeTabId: id };
      });
    },

    updateSettingsDraft(tabId, patch) {
      set((s) => ({ tabs: patchSettingsTab(s.tabs, tabId, (t) => withDraft(t, patch, s.collections)) }));
    },
  };
}
