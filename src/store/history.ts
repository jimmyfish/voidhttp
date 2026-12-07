/** History: stored responses, opening an entry in a tab, showing an earlier run, comparing. */
import { invoke } from "@tauri-apps/api/core";
import type { GrpcResult, HttpResponse, WsResult } from "../types";
import type { State } from "../store";
import { toRequestDef } from "../lib/model";
import { isGrpc } from "../lib/grpc";
import { isStreaming } from "../lib/kinds";
import { requestTab } from "../lib/tabs";
import { loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";

export type HistoryActions = Pick<State, "historyResponse" | "openHistory" | "showRun" | "setCompare" | "deleteHistory" | "clearHistory">;

export function createHistory(set: SetState, get: GetState, { applyToProject }: Deps): HistoryActions {
  return {
    async historyResponse(entryId) {
      const entry = get().history.find((h) => h.id === entryId);
      if (!entry?.kept) return null;
      try {
        return (await invoke<HttpResponse | null>("load_response", { id: entryId })) ?? null;
      } catch {
        return null;
      }
    },

    async openHistory(entryId) {
      const entry = get().history.find((h) => h.id === entryId);
      if (!entry) return;
      get().newTab({ ...toRequestDef(entry.request), name: entry.request.url || entry.request.name });
      const tabId = get().activeTabId!;
      if (!entry.kept) return;
      const pid = get().currentProjectId;
      const response = await get().historyResponse(entryId);
      if (!response) return get().notify("The saved response is missing");
      const fromHistory = { at: entry.at, bodyDropped: entry.kept === "meta", entryId };
      // a gRPC entry keeps its call (messages, status, metadata) in the same file
      const grpc = isGrpc(entry.request) ? (response as unknown as GrpcResult) : undefined;
      // a WebSocket or Socket.IO entry keeps its session (handshake, messages, close) the same way
      const ws = isStreaming(entry.request) ? (response as unknown as WsResult) : undefined;
      // the tab may have been sent (or closed) while the file was read
      applyToProject(pid, (d) => ({
        tabs: patchTab(d.tabs, tabId, (t) =>
          t.response || t.grpc || t.ws || t.inflightId || t.error
            ? t
            : grpc
              ? { ...t, grpc, fromHistory }
              : ws
                ? { ...t, ws, fromHistory }
                : { ...t, response, fromHistory },
        ),
      }));
    },

    async showRun(tabId, entryId) {
      const entry = get().history.find((h) => h.id === entryId);
      const tab = requestTab(get().tabs, tabId);
      if (!entry?.kept || !tab || tab.inflightId) return;
      const pid = get().currentProjectId;
      loadingRun.set(tabId, entryId);
      const response = await get().historyResponse(entryId);
      // a later pick (or a send) in the same tab wins
      if (loadingRun.get(tabId) !== entryId) return;
      loadingRun.delete(tabId);
      if (!response) return get().notify("The saved response is missing");
      const fromHistory = { at: entry.at, bodyDropped: entry.kept === "meta", entryId };
      const grpc = isGrpc(entry.request) ? (response as unknown as GrpcResult) : undefined;
      const ws = isStreaming(entry.request) ? (response as unknown as WsResult) : undefined;
      applyToProject(pid, (d) => ({
        tabs: patchTab(d.tabs, tabId, (t) =>
          t.inflightId
            ? t
            : {
                ...t,
                error: undefined,
                fromHistory,
                ...(grpc
                  ? { grpc, response: undefined, ws: undefined }
                  : ws
                    ? { ws, response: undefined, grpc: undefined }
                    : { response, grpc: undefined, ws: undefined }),
              },
        ),
      }));
    },

    setCompare(tabId, ref) {
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, compare: ref })) }));
    },

    deleteHistory(entryId) {
      // the stored response goes with it on the next prune (see the history persist below)
      set((s) => ({ history: s.history.filter((h) => h.id !== entryId) }));
    },

    clearHistory() {
      set({ history: [] });
    },
  };
}
