/**
 * Which section a request tab's pane shows, kept in the store so the response side can switch it
 * (a script's "Open script", a Tests row's "row n", a GraphQL error's "Line n").
 * Only while the pane is mounted: RequestPane drops its entry on unmount, so a tab opens on its default section again.
 */
import type { State } from "../store";
import type { SetState } from "./common";

export type RequestSection = "params" | "headers" | "body" | "query" | "auth" | "scripts" | "assert" | "settings";
export type ScriptPhase = "pre" | "post";

export interface PaneUi {
  /** unset until something picks one: the pane shows its default */
  section?: RequestSection;
  /** the script editor's Pre-request / Post-response switch */
  phase?: ScriptPhase;
  /** Query only: put the caret on this line */
  line?: number;
  /** bumped on every open, so asking for the same line twice moves the caret again */
  seq: number;
}

export type PaneUiActions = Pick<State, "paneUi" | "openSection" | "forgetPane">;

export function createPaneUi(set: SetState): PaneUiActions {
  return {
    paneUi: {},

    openSection(tabId, section, opts) {
      set((s) => {
        const prev = s.paneUi[tabId];
        const next: PaneUi = { section, phase: opts?.phase ?? prev?.phase, line: opts?.line, seq: (prev?.seq ?? 0) + 1 };
        return { paneUi: { ...s.paneUi, [tabId]: next } };
      });
    },

    forgetPane(tabId) {
      set((s) => {
        if (!(tabId in s.paneUi)) return {};
        const { [tabId]: _, ...rest } = s.paneUi;
        return { paneUi: rest };
      });
    },
  };
}
