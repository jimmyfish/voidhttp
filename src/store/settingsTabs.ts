/** Settings tabs: a collection's or folder's auth, headers and scripts, edited in a tab and saved to the tree. */
import type { Collection, Inherited, SettingsTab } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { settingsOf, tidyInherited } from "../lib/inherit";
import { patchSettingsTab, type SetState } from "./common";
import { focusOrOpen } from "./tabs";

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

export function createSettingsTabs(set: SetState): SettingsTabActions {
  return {
    openSettings(ref, opts) {
      set((s) => {
        const out = focusOrOpen(
          s,
          (t) => t.kind === "settings" && t.settings.collectionId === ref.collectionId && t.settings.folderId === ref.folderId,
          () => {
            const now = settingsOf(s.collections, ref);
            if (!now) return undefined;
            const { name, ...draft } = structuredClone(now);
            return { kind: "settings", id: uid(), name, settings: ref, draft, dirty: false };
          },
          opts?.pinned,
        );
        if (!out) return {};
        // reopened with ⇧⌘T: what was typed in it comes back
        if (opts?.draft) out.tabs = patchSettingsTab(out.tabs, out.activeTabId, (t) => withDraft(t, opts.draft!, s.collections));
        return out;
      });
    },

    updateSettingsDraft(tabId, patch) {
      set((s) => ({ tabs: patchSettingsTab(s.tabs, tabId, (t) => withDraft(t, patch, s.collections)) }));
    },
  };
}
