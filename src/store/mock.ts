/**
 * Mock tabs and the servers behind them: one local mock server per collection, serving its saved examples.
 * A server is runtime only (State.mocks, by collection id): it outlives its tab and a project switch,
 * and stops with its collection, its project, or Stop. While it is on, edits to the collection reach it live.
 */
import type { StoreApi } from "zustand";
import type { Collection, Environment, KV, MockConfig, MockServer, MockTab, ProjectData } from "../types";
import type { State } from "../store";
import { kv, uid } from "../lib/model";
import { envOf } from "../lib/vars";
import { buildMockItems, mockBaseVar, mockConfigOf, mockSettings, mockStart, mockStop, mockUpdate, servedRoutes, MOCK_LOG_MAX, PORT_IN_USE, type MockEvent } from "../lib/mock";
import type { Deps, GetState, SetState } from "./common";
import { pinIn, pristine } from "./tabs";

export type MockActions = Pick<State, "openMock" | "updateMockConfig" | "startMock" | "stopMock" | "clearMockLog" | "setMockEnvironment">;

/** The environment "Send them here" switches a project to. */
export const MOCK_ENV_NAME = "Mock";

/** How long the live sync waits after the last edit before it sends the routes again. */
const SYNC_MS = 250;

/** The start each running server belongs to, by collection id: an event of an older start is dropped. */
const starts = new Map<string, string>();
/** Pending live syncs, by collection id. */
const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** What the server got last, by collection id, so an edit that changes nothing it serves sends nothing. */
const sent = new Map<string, string>();

/** The routes and settings a collection's server gets, and their fingerprint. */
function payloadOf(col: Collection) {
  const cfg = mockConfigOf(col);
  const settings = mockSettings(cfg);
  const routes = servedRoutes(buildMockItems(col, cfg));
  return { cfg, settings, routes, key: JSON.stringify([settings, routes]) };
}

/** The project that holds collection `colId` (null: the open one when no project is open) and the collection; undefined when gone. */
export function homeOf(s: State, colId: string): { pid: string | null; col: Collection } | undefined {
  const col = s.collections.find((c) => c.id === colId);
  if (col) return { pid: s.currentProjectId, col };
  for (const [pid, d] of Object.entries(s.stash)) {
    const c = d.collections.find((x) => x.id === colId);
    if (c) return { pid, col: c };
  }
  return undefined;
}

export function createMock(set: SetState, get: GetState, deps: Deps): MockActions {
  const { applyToProject, projectOf } = deps;

  /** Changes collection `colId`'s server; does nothing when there is none. */
  const patchMock = (colId: string, fn: (m: MockServer) => Partial<MockServer>) =>
    set((s) => {
      const m = s.mocks[colId];
      return m ? { mocks: { ...s.mocks, [colId]: { ...m, ...fn(m) } } } : {};
    });

  /** Puts back the environment active before "Send them here", when the project still has the Mock one picked. */
  function restoreEnv(colId: string) {
    const m = get().mocks[colId];
    if (!m || m.envBefore === undefined) return;
    const home = homeOf(get(), colId);
    const before = m.envBefore;
    if (home) {
      applyToProject(home.pid, (d) => {
        const active = d.environments.find((e) => e.id === d.activeEnvironmentId);
        // picked something else meanwhile: that pick stays
        if (active?.name !== MOCK_ENV_NAME) return {};
        // the one before may have been deleted since
        const back = before && envOf({ environments: d.environments, appEnvironments: get().appEnvironments }, before) ? before : null;
        return { activeEnvironmentId: back };
      });
    }
    patchMock(colId, () => ({ envBefore: undefined }));
  }

  /** The server ended (Stop, or on its own with `error`): status off or failed, environment put back. */
  function ended(colId: string, error?: string) {
    starts.delete(colId);
    sent.delete(colId);
    const t = timers.get(colId);
    if (t) clearTimeout(t);
    timers.delete(colId);
    restoreEnv(colId);
    patchMock(colId, () => ({ status: error ? "failed" : "off", url: undefined, stoppedAt: Date.now(), ...(error ? { error, portInUse: false } : { error: undefined, portInUse: undefined }) }));
  }

  // the live sync (watchMocks) reaches syncSoon through here
  liveSync = syncSoon;

  return {
    openMock(collectionId, opts) {
      set((s) => {
        let tabs = s.tabs;
        let id = s.tabs.find((t) => t.kind === "mock" && t.collectionId === collectionId)?.id;
        if (!id) {
          const col = s.collections.find((c) => c.id === collectionId);
          if (!col) return {};
          const tab: MockTab = { kind: "mock", id: uid(), name: col.name, collectionId, dirty: false };
          const active = s.tabs.find((t) => t.id === s.activeTabId);
          // like opening a saved request: a blank scratch tab gives its place
          tabs = active && pristine(active) ? s.tabs.map((t) => (t.id === active.id ? { ...tab, pinned: active.pinned } : t)) : [...s.tabs, tab];
          id = tab.id;
        }
        // reopened with ⇧⌘T: a tab closed while pinned comes back pinned
        if (opts?.pinned) tabs = pinIn(tabs, id, true);
        return { tabs, activeTabId: id };
      });
    },

    updateMockConfig(collectionId, patch) {
      const home = homeOf(get(), collectionId);
      if (!home) return;
      applyToProject(home.pid, (d) => ({
        collections: d.collections.map((c) => {
          if (c.id !== collectionId) return c;
          // a key set to undefined goes back to its default
          const mock = Object.fromEntries(Object.entries({ ...c.mock, ...patch }).filter(([, v]) => v !== undefined)) as MockConfig;
          return { ...c, mock };
        }),
      }));
      // the live sync (watchMocks) sends it to a running server
    },

    async startMock(collectionId) {
      const home = homeOf(get(), collectionId);
      const now = get().mocks[collectionId];
      if (!home || now?.status === "starting" || now?.status === "on") return;
      const { cfg, settings, routes, key } = payloadOf(home.col);
      const start = uid();
      starts.set(collectionId, start);
      set((s) => ({
        mocks: {
          ...s.mocks,
          // a new start begins a new log: seq counts from 1 again
          [collectionId]: { status: "starting", port: cfg.port, log: [], envBefore: s.mocks[collectionId]?.envBefore },
        },
      }));
      const onEvent = (e: MockEvent) => {
        if (starts.get(collectionId) !== start) return;
        if (e.kind === "hit") {
          patchMock(collectionId, (m) => ({ log: m.log.length >= MOCK_LOG_MAX ? [...m.log.slice(m.log.length - MOCK_LOG_MAX + 1), e.hit] : [...m.log, e.hit] }));
        } else if (e.kind === "stopped") ended(collectionId, e.error ?? undefined);
      };
      try {
        const out = await mockStart({ id: collectionId, port: cfg.port, lan: cfg.lan, settings, routes }, onEvent);
        // Stop came, or the collection went away, while it started
        if (starts.get(collectionId) !== start) {
          void mockStop(collectionId).catch(() => undefined);
          return;
        }
        sent.set(collectionId, key);
        patchMock(collectionId, () => ({ status: "on", url: out.url, port: out.port, startedAt: Date.now(), stoppedAt: undefined, error: undefined, portInUse: undefined }));
        // an edit made while it started goes out now
        const col = homeOf(get(), collectionId)?.col;
        if (col && payloadOf(col).key !== key) syncSoon(collectionId);
      } catch (e) {
        if (starts.get(collectionId) !== start) return;
        starts.delete(collectionId);
        const msg = e instanceof Error ? e.message : String(e);
        const portInUse = msg.startsWith(PORT_IN_USE);
        patchMock(collectionId, () => ({ status: "failed", error: portInUse ? msg.slice(PORT_IN_USE.length).trim() : msg, portInUse, url: undefined }));
      }
    },

    async stopMock(collectionId) {
      const m = get().mocks[collectionId];
      if (!m || m.status === "off" || m.status === "failed") return restoreEnv(collectionId);
      ended(collectionId);
      await mockStop(collectionId).catch(() => undefined);
    },

    clearMockLog(collectionId) {
      patchMock(collectionId, () => ({ log: [] }));
    },

    setMockEnvironment(collectionId, on) {
      if (!on) return restoreEnv(collectionId);
      const s = get();
      const m = s.mocks[collectionId];
      const home = homeOf(s, collectionId);
      if (!home || m?.status !== "on" || !m.url) return;
      const d = projectOf(home.pid);
      if (!d) return;
      const url = m.url;
      const name = mockBaseVar(home.col) ?? "baseUrl";
      const mockEnv = d.environments.find((e) => e.name === MOCK_ENV_NAME);
      // already on the Mock environment: what it copies is still the one picked before
      const onMock = !!mockEnv && d.activeEnvironmentId === mockEnv.id;
      const before = onMock ? (m.envBefore ?? null) : d.activeEnvironmentId;
      const source = envOf({ environments: d.environments, appEnvironments: s.appEnvironments }, before);
      const variables: KV[] = (source?.variables ?? mockEnv?.variables ?? []).map((v) => ({ ...v, id: uid() }));
      const at = variables.findIndex((v) => v.key === name);
      if (at >= 0) variables[at] = { ...variables[at], value: url, enabled: true };
      else variables.push(kv(name, url));
      const env: Environment = mockEnv ? { ...mockEnv, variables } : { id: uid(), name: MOCK_ENV_NAME, variables, color: "turquoise" };
      applyToProject(home.pid, (p: ProjectData) => ({
        environments: mockEnv ? p.environments.map((e) => (e.id === env.id ? env : e)) : [...p.environments, env],
        activeEnvironmentId: env.id,
      }));
      patchMock(collectionId, () => ({ envBefore: before }));
    },
  };

  /** Sends the collection's routes and settings to its running server after SYNC_MS of quiet. */
  function syncSoon(colId: string) {
    const t = timers.get(colId);
    if (t) clearTimeout(t);
    timers.set(
      colId,
      setTimeout(() => {
        timers.delete(colId);
        const s = get();
        const col = homeOf(s, colId)?.col;
        if (!col || s.mocks[colId]?.status !== "on" || !starts.has(colId)) return;
        const { settings, routes, key } = payloadOf(col);
        if (sent.get(colId) === key) return;
        sent.set(colId, key);
        void mockUpdate(colId, settings, routes).catch((e) => {
          sent.delete(colId);
          get().notify(`Mock server: ${e instanceof Error ? e.message : String(e)}`);
        });
      }, SYNC_MS),
    );
  }
}

/** Set by createMock: schedules a live sync of one collection's server. */
let liveSync: ((colId: string) => void) | undefined;

/**
 * The live sync: while a server is on, a change to its collection (requests, examples, Collection.mock) is sent
 * with mock_update, debounced. A server whose collection is gone from every project is stopped.
 * Port and LAN changes wait for the next start.
 */
export function watchMocks(store: Pick<StoreApi<State>, "subscribe" | "getState">) {
  /** The collection object each running server was last checked against, by collection id. */
  const seen = new Map<string, Collection>();
  store.subscribe((s) => {
    for (const [colId, m] of Object.entries(s.mocks)) {
      if (m.status !== "on" && m.status !== "starting") {
        seen.delete(colId);
        continue;
      }
      const col = homeOf(s, colId)?.col;
      if (!col) {
        seen.delete(colId);
        void s.stopMock(colId);
        continue;
      }
      if (seen.get(colId) === col) continue;
      const first = !seen.has(colId);
      seen.set(colId, col);
      if (!first && m.status === "on") liveSync?.(colId);
    }
  });
}
