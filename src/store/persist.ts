/** Loading the saved files at start, and writing them back as the state changes. */
import { invoke } from "@tauri-apps/api/core";
import type { StoreApi, UseBoundStore } from "zustand";
import type { ActivityDays, ActivityDoc, Environment, KV, ProjectData, ProjectMeta, SessionV2, Settings, Tab, VoidScore, WorkspaceV2 } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { snapshotTab } from "../lib/tabs";
import { fromHistory, pruneDays, readDays } from "../lib/activity";
import { emptyData, type GetState, type SetState } from "./common";
import { restoreTabs } from "./tabs";

export const DEFAULT_SETTINGS: Settings = { timeoutMs: 30000, followRedirects: true, insecure: false };

/**
 * A tab as session.json kept it. Before 0.1.11 tabs had no `kind`, and a settings tab carried a stand-in request
 * (its name in `request.name`) beside `settings` and `draft`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function migrateTab(t: any): Tab {
  if (t.kind === "request" || t.kind === "settings" || t.kind === "runner" || t.kind === "mock") return t;
  if (t.settings) return { kind: "settings", id: t.id, name: t.request?.name ?? "", settings: t.settings, draft: t.draft ?? {}, dirty: !!t.dirty, pinned: t.pinned };
  const { settings: _s, draft: _d, ...rest } = t;
  return { ...rest, kind: "request" };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const migrateTabs = (tabs: any): Tab[] => (Array.isArray(tabs) ? tabs.map(migrateTab) : []);

/** What `load_state` hands back: the five files as JSON, each missing on a fresh install, none of them checked yet. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawState = { workspace: any; history: any; session: any; tokens: any; activity?: any };

/** The saved files read into the store's shape: projects, each project's data, the session to reopen, and the app-wide parts. */
export interface ReadState {
  projects: ProjectMeta[];
  data: Record<string, ProjectData>;
  session: SessionV2;
  settings: Settings;
  appGlobals: KV[];
  appEnvironments: Environment[];
  /** OAuth 2.0 tokens, when the tokens file has them */
  tokens?: State["oauthTokens"];
  /** requests sent per day: activity.json, or counted from history when there is none yet */
  activity: ActivityDays;
  voidScore: VoidScore;
}

/** A score from activity.json: a whole number of 0 or more, else 0. */
const count = (n: unknown): number => (typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : 0);

/**
 * Reads the saved files without touching the store. Version 2 keeps its projects; version 1 (one flat workspace) or a
 * fresh install becomes one project, "My project". Tabs saved before 0.1.11 are brought up to date either way.
 */
export function readState(raw: RawState): ReadState {
  const ws = raw.workspace;
  const projects: ProjectMeta[] = [];
  const data: Record<string, ProjectData> = {};
  let session: SessionV2;

  if (ws?.version === 2) {
    const sess = (raw.session ?? {}) as Partial<SessionV2>;
    for (const p of (ws as WorkspaceV2).projects) {
      const { collections, environments, activeEnvironmentId, globals, ...meta } = p;
      projects.push(meta);
      const per = sess.perProject?.[p.id];
      data[p.id] = {
        collections,
        environments,
        globals: Array.isArray(globals) ? globals : [],
        activeEnvironmentId,
        history: raw.history?.[p.id] ?? [],
        tabs: restoreTabs(migrateTabs(per?.tabs), collections),
        activeTabId: per?.activeTabId ?? null,
      };
    }
    session = {
      view: sess.view ?? "home",
      currentProjectId: sess.currentProjectId ?? null,
      openProjectIds: sess.openProjectIds ?? [],
      perProject: {},
    };
  } else {
    // Version 1 (one flat workspace) or a fresh install: everything becomes "My project".
    const id = uid();
    const now = Date.now();
    projects.push({ id, name: "My project", icon: "layers", color: 1, createdAt: now, openedAt: now });
    const tabs = migrateTabs(raw.session?.tabs);
    data[id] = {
      collections: ws?.collections ?? [],
      environments: ws?.environments ?? [],
      globals: [],
      activeEnvironmentId: ws?.activeEnvironmentId ?? null,
      history: Array.isArray(raw.history) ? raw.history : [],
      tabs,
      activeTabId: raw.session?.activeTabId ?? tabs[0]?.id ?? null,
    };
    session = { view: "project", currentProjectId: id, openProjectIds: [id], perProject: {} };
  }

  // No activity.json yet (a fresh install, or an upgrade from before it): history seeds it, so Home doesn't start empty.
  const doc = raw.activity;
  const known = doc?.version === 1;
  const activity = known ? readDays(doc.days) : fromHistory(Object.values(data).flatMap((d) => (Array.isArray(d.history) ? d.history : [])));
  const voidScore: VoidScore = known ? { best: count(doc.void?.best), teapots: count(doc.void?.teapots) } : { best: 0, teapots: 0 };

  return {
    projects,
    data,
    session,
    settings: { ...DEFAULT_SETTINGS, ...ws?.settings },
    appGlobals: Array.isArray(ws?.appGlobals) ? ws.appGlobals : [],
    appEnvironments: Array.isArray(ws?.appEnvironments) ? ws.appEnvironments : [],
    ...(raw.tokens?.tokens && typeof raw.tokens.tokens === "object" && { tokens: raw.tokens.tokens }),
    activity,
    voidScore,
  };
}

let initStarted = false;

/** `init`: reads workspace, history, session, tokens and activity, and opens the project the last session had open. */
export async function loadState(set: SetState, get: GetState) {
  if (initStarted) return; // React StrictMode runs effects twice in dev
  initStarted = true;
  try {
    const raw = await invoke<RawState>("load_state");
    // keep the untouched v1 files once, before anything is rewritten in v2 shape
    if (raw.workspace && raw.workspace.version !== 2) await invoke("save_state", { name: "backup-v1", data: raw }).catch(() => undefined);
    const { projects, data, session, settings, appGlobals, appEnvironments, tokens, activity, voidScore } = readState(raw);
    if (tokens) set({ oauthTokens: tokens });
    // By default launch lands on Home with no project open. Each project's own tabs stay in the stash and come back
    // when that project is opened (openProject swaps them in). With restoreProjects on, the last session's open
    // projects and the one in front come back too.
    const known = new Set(projects.map((p) => p.id));
    const restore = settings.restoreProjects === true;
    set({
      projects,
      stash: data,
      settings,
      appGlobals,
      appEnvironments,
      activity,
      voidScore,
      openProjectIds: restore ? session.openProjectIds.filter((id) => known.has(id)) : [],
    });
    const target = restore && session.currentProjectId && known.has(session.currentProjectId) ? session.currentProjectId : null;
    if (target) get().openProject(target);
    if (session.view === "home" || !target) set({ view: "home" });
  } catch (e) {
    set({ saveBlocked: true });
    get().notify(`Could not load data: ${e}. Changes won't be saved until restart.`);
  }
  set({ loaded: true });
}

// ---------- persistence: debounced, only when the slices a file depends on changed ----------

function shallowEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => (a as never)[k] === (b as never)[k]);
}

/** Every slice a file might need, by reference, so unrelated changes (a toast) skip the write. */
const refs = (s: State) => ({
  settings: s.settings,
  projects: s.projects,
  stash: s.stash,
  current: s.currentProjectId,
  collections: s.collections,
  environments: s.environments,
  globals: s.globals,
  activeEnvironmentId: s.activeEnvironmentId,
  appGlobals: s.appGlobals,
  appEnvironments: s.appEnvironments,
  history: s.history,
  tabs: s.tabs,
  activeTabId: s.activeTabId,
  view: s.view,
  openProjectIds: s.openProjectIds,
});
type Refs = ReturnType<typeof refs>;
const dataOf = (v: Refs, id: string): ProjectData => (id === v.current ? v : (v.stash[id] ?? emptyData()));

/** Writes workspace, history, session, tokens and activity whenever what each holds changes. Called once, with the store. */
export function persistStore(store: UseBoundStore<StoreApi<State>>) {
  function persist<T>(name: string, select: (s: State) => T, toFile: (v: T) => unknown, delay = 400, after?: (v: T) => void) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let prev: T | undefined;
    store.subscribe((s) => {
      if (!s.loaded || s.saveBlocked) return;
      const next = select(s);
      if (prev !== undefined && shallowEqual(prev, next)) return;
      prev = next;
      clearTimeout(timer);
      timer = setTimeout(() => {
        invoke("save_state", { name, data: toFile(next) })
          .then(() => after?.(next))
          .catch((e) => store.getState().notify(`Save failed: ${e}`));
      }, delay);
    });
  }

  persist(
    "workspace",
    (s) => {
      const r = refs(s);
      return { settings: r.settings, projects: r.projects, stash: r.stash, current: r.current, collections: r.collections, environments: r.environments, globals: r.globals, activeEnvironmentId: r.activeEnvironmentId, appGlobals: r.appGlobals, appEnvironments: r.appEnvironments };
    },
    (v): WorkspaceV2 => ({
      version: 2,
      settings: v.settings,
      ...(v.appGlobals.length && { appGlobals: v.appGlobals }),
      ...(v.appEnvironments.length && { appEnvironments: v.appEnvironments }),
      projects: v.projects.map((p) => {
        const d = dataOf(v as Refs, p.id);
        return { ...p, collections: d.collections, environments: d.environments, ...(d.globals.length && { globals: d.globals }), activeEnvironmentId: d.activeEnvironmentId };
      }),
    }),
  );

  persist(
    "history",
    (s) => {
      const r = refs(s);
      return { projects: r.projects, stash: r.stash, current: r.current, history: r.history };
    },
    (v) => Object.fromEntries(v.projects.map((p) => [p.id, dataOf(v as Refs, p.id).history])),
    1000,
    // stored responses live only as long as their history entry, across every project.
    // Read the state now, not the debounced snapshot: a send that landed since then has its file already.
    () => {
      const v = refs(store.getState());
      const keep = v.projects.flatMap((p) => dataOf(v, p.id).history.filter((h) => h.kept).map((h) => h.id));
      invoke("prune_responses", { keep }).catch(() => undefined);
    },
  );

  persist(
    "session",
    (s) => {
      const r = refs(s);
      return { projects: r.projects, stash: r.stash, current: r.current, tabs: r.tabs, activeTabId: r.activeTabId, view: r.view, openProjectIds: r.openProjectIds };
    },
    (v): SessionV2 => ({
      view: v.view,
      currentProjectId: v.current,
      openProjectIds: v.openProjectIds,
      perProject: Object.fromEntries(
        v.projects.map((p) => {
          const d = dataOf(v as Refs, p.id);
          // tab responses are not persisted: history keeps its own copy, and examples come from their collection
          return [p.id, { activeTabId: d.activeTabId, tabs: d.tabs.map(snapshotTab) }];
        }),
      ),
    }),
    800,
  );

  // OAuth 2.0 tokens: on this device only (beside session.json, not in the vault), never in an export
  persist(
    "tokens",
    (s) => ({ tokens: s.oauthTokens }),
    (v) => ({ version: 1, tokens: v.tokens }),
    300,
  );

  // sends per day and Ping the void's score, in the vault beside history. Days older than the heatmap needs drop off here.
  persist(
    "activity",
    (s) => ({ activity: s.activity, voidScore: s.voidScore }),
    (v): ActivityDoc => ({ version: 1, days: pruneDays(v.activity), void: v.voidScore }),
    1000,
  );
}
