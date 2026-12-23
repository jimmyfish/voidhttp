/** Loading the saved files at start, and writing them back as the state changes. */
import { invoke } from "@tauri-apps/api/core";
import type { StoreApi, UseBoundStore } from "zustand";
import type {
  ActivityDays,
  ActivityDoc,
  Collection,
  Environment,
  HistoryEntry,
  KV,
  ProjectData,
  ProjectMeta,
  RequestTab,
  SessionV2,
  Settings,
  SettingsRef,
  Tab,
  VoidScore,
  WorkspaceV2,
} from "../types";
import type { State } from "../store";
import { newRequest, uid } from "../lib/model";
import { snapshotTab } from "../lib/tabs";
import { fromHistory, pruneDays, readDays } from "../lib/activity";
import { emptyData, type GetState, type SetState } from "./common";
import { restoreTabs } from "./tabs";

export const DEFAULT_SETTINGS: Settings = { timeoutMs: 30000, followRedirects: true, insecure: false };

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const isSettingsRef = (v: unknown): v is SettingsRef =>
  isRecord(v) && typeof v.collectionId === "string" && (v.folderId === undefined || typeof v.folderId === "string");

const isValidRequest = (v: unknown): v is RequestTab["request"] =>
  isRecord(v) && typeof v.method === "string";

const isValidTab = (t: Record<string, unknown>): t is Record<string, unknown> & Tab => {
  if (typeof t.id !== "string") return false;
  switch (t.kind) {
    case "request":
      return isValidRequest(t.request);
    case "settings":
      return isSettingsRef(t.settings) && isRecord(t.draft);
    case "runner":
      return isSettingsRef(t.runner);
    case "mock":
      return typeof t.collectionId === "string";
    default:
      return false;
  }
};

/**
 * A tab as session.json kept it. Before 0.1.11 tabs had no `kind`, and a settings tab carried a stand-in request
 * (its name in `request.name`) beside `settings` and `draft`.
 */
function migrateTab(t: unknown): Tab | null {
  if (!isRecord(t)) return null;
  if (isValidTab(t)) return t;
  if (typeof t.kind === "string") return null;
  if (isSettingsRef(t.settings)) {
    const req = isRecord(t.request) ? t.request : undefined;
    return {
      kind: "settings",
      id: typeof t.id === "string" ? t.id : uid(),
      name: typeof req?.name === "string" ? req.name : "",
      settings: {
        collectionId: t.settings.collectionId,
        ...(t.settings.folderId !== undefined ? { folderId: t.settings.folderId } : {}),
      },
      draft: isRecord(t.draft) ? t.draft : {},
      dirty: !!t.dirty,
      pinned: typeof t.pinned === "boolean" ? t.pinned : undefined,
    };
  }
  if (typeof t.id !== "string" || !isValidRequest(t.request)) return null;
  const { settings: _s, draft: _d, ...rest } = t;
  const next = { ...rest, kind: "request" };
  return isValidTab(next) ? next : null;
}

const migrateTabs = (tabs: unknown): Tab[] =>
  Array.isArray(tabs)
    ? tabs.flatMap((t) => {
        const m = migrateTab(t);
        return m ? [m] : [];
      })
    : [];

/** What `load_state` hands back: the five files as JSON, each missing on a fresh install, none of them checked yet. */
export type RawState = { workspace: unknown; history: unknown; session: unknown; tokens: unknown; activity?: unknown };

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
  const ws = isRecord(raw.workspace) ? raw.workspace : undefined;
  const projects: ProjectMeta[] = [];
  const data: Record<string, ProjectData> = {};
  let session: SessionV2;

  if (ws?.version === 2) {
    const sess = isRecord(raw.session) ? (raw.session as Partial<SessionV2>) : {};
    const hist = isRecord(raw.history) ? raw.history : undefined;
    const rawProjects = Array.isArray(ws.projects) ? (ws.projects as WorkspaceV2["projects"]) : [];
    for (const p of rawProjects) {
      const { collections, environments, activeEnvironmentId, globals, ...meta } = p;
      projects.push(meta);
      const per = sess.perProject?.[p.id];
      const pHist = hist?.[p.id];
      data[p.id] = {
        collections,
        environments,
        globals: Array.isArray(globals) ? globals : [],
        activeEnvironmentId,
        history: Array.isArray(pHist) ? (pHist as HistoryEntry[]) : [],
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
    const sess = isRecord(raw.session) ? raw.session : undefined;
    const tabs = migrateTabs(sess?.tabs);
    data[id] = {
      collections: Array.isArray(ws?.collections) ? (ws.collections as Collection[]) : [],
      environments: Array.isArray(ws?.environments) ? (ws.environments as Environment[]) : [],
      globals: [],
      activeEnvironmentId: typeof ws?.activeEnvironmentId === "string" ? ws.activeEnvironmentId : null,
      history: Array.isArray(raw.history) ? (raw.history as HistoryEntry[]) : [],
      tabs,
      activeTabId: typeof sess?.activeTabId === "string" ? sess.activeTabId : (tabs[0]?.id ?? null),
    };
    session = { view: "project", currentProjectId: id, openProjectIds: [id], perProject: {} };
  }

  // No activity.json yet (a fresh install, or an upgrade from before it): history seeds it, so Home doesn't start empty.
  const doc = isRecord(raw.activity) ? raw.activity : undefined;
  const known = doc?.version === 1;
  const activity = known ? readDays(doc.days) : fromHistory(Object.values(data).flatMap((d) => (Array.isArray(d.history) ? d.history : [])));
  const voidObj = isRecord(doc?.void) ? doc.void : undefined;
  const voidScore: VoidScore = known ? { best: count(voidObj?.best), teapots: count(voidObj?.teapots) } : { best: 0, teapots: 0 };

  const tokDoc = isRecord(raw.tokens) ? raw.tokens : undefined;
  const tokens = tokDoc && isRecord(tokDoc.tokens) ? (tokDoc.tokens as State["oauthTokens"]) : undefined;
  const wsSettings = isRecord(ws?.settings) ? (ws.settings as Partial<Settings>) : undefined;

  return {
    projects,
    data,
    session,
    settings: { ...DEFAULT_SETTINGS, ...wsSettings },
    appGlobals: Array.isArray(ws?.appGlobals) ? (ws.appGlobals as KV[]) : [],
    appEnvironments: Array.isArray(ws?.appEnvironments) ? (ws.appEnvironments as Environment[]) : [],
    ...(tokens && { tokens }),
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
    if (isRecord(raw.workspace) && raw.workspace.version !== 2) await invoke("save_state", { name: "backup-v1", data: raw }).catch(() => undefined);
    const { projects, data, session, settings, appGlobals, appEnvironments, tokens, activity, voidScore } = readState(raw);
    // By default launch lands on Home with no project open. Each project's own tabs stay in the stash and come back
    // when that project is opened (openProject swaps them in). With restoreProjects on, the last session's open
    // projects and the one in front come back too.
    const known = new Set(projects.map((p) => p.id));
    const restore = settings.restoreProjects === true;
    let openProjectIds = restore ? session.openProjectIds.filter((id) => known.has(id)) : [];
    const target = restore && session.currentProjectId && known.has(session.currentProjectId) ? session.currentProjectId : null;
    const stash = { ...data };
    let live: Partial<ProjectData> = {};
    let nextProjects = projects;
    if (target) {
      const picked = stash[target] ?? emptyData();
      delete stash[target];
      if (picked.tabs.length === 0) {
        const blank: Tab = { kind: "request", id: uid(), request: newRequest(), dirty: false };
        live = { ...picked, tabs: [blank], activeTabId: blank.id };
      } else {
        live = picked;
      }
      if (!openProjectIds.includes(target)) openProjectIds = [...openProjectIds, target];
      const now = Date.now();
      nextProjects = projects.map((p) => (p.id === target ? { ...p, openedAt: now } : p));
    }
    set({
      loaded: true,
      ...(tokens && { oauthTokens: tokens }),
      projects: nextProjects,
      stash,
      ...live,
      currentProjectId: target,
      view: target && session.view !== "home" ? "project" : "home",
      settings,
      appGlobals,
      appEnvironments,
      activity,
      voidScore,
      openProjectIds,
    });
  } catch (e) {
    set({ saveBlocked: true, loaded: true });
    get().notify(`Could not load data: ${e}. Changes won't be saved until restart.`);
  }
}

// ---------- persistence: debounced, only when the slices a file depends on changed ----------

function shallowEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i]);
  if (!isRecord(a) || !isRecord(b)) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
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

const pendingFlushes = new Set<() => Promise<void>>();

/** Writes any pending debounced persistence updates immediately. */
export async function flushPersist(): Promise<void> {
  await Promise.all([...pendingFlushes].map((fn) => fn()));
}

/** Writes workspace, history, session, tokens and activity whenever what each holds changes. Called once, with the store. */
export function persistStore(store: UseBoundStore<StoreApi<State>>) {
  function persist<T>(
    name: string,
    select: (s: State) => T,
    toFile: (v: T) => unknown,
    delay = 400,
    after?: (v: T) => void,
    equal: (a: T, b: T) => boolean = shallowEqual,
  ) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let prev: T | undefined;
    let pending: T | undefined;
    const flush = async () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      const snapshot = pending!;
      pending = undefined;
      try {
        await invoke("save_state", { name, data: toFile(snapshot) });
        after?.(snapshot);
      } catch (e) {
        store.getState().notify(`Save failed: ${e}`);
      }
    };
    pendingFlushes.add(flush);
    store.subscribe((s) => {
      if (!s.loaded || s.saveBlocked) return;
      const next = select(s);
      if (prev !== undefined && equal(prev, next)) return;
      prev = next;
      pending = next;
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    });
  }

  persist(
    "workspace",
    (s) => {
      const r = refs(s);
      return {
        settings: r.settings,
        projects: r.projects,
        appGlobals: r.appGlobals,
        appEnvironments: r.appEnvironments,
        per: r.projects.map((p) => {
          const d = dataOf(r, p.id);
          return { id: p.id, collections: d.collections, environments: d.environments, globals: d.globals, activeEnvironmentId: d.activeEnvironmentId };
        }),
      };
    },
    (v): WorkspaceV2 => ({
      version: 2,
      settings: v.settings,
      ...(v.appGlobals.length && { appGlobals: v.appGlobals }),
      ...(v.appEnvironments.length && { appEnvironments: v.appEnvironments }),
      projects: v.projects.map((p, i) => {
        const d = v.per[i];
        return { ...p, collections: d.collections, environments: d.environments, ...(d.globals.length && { globals: d.globals }), activeEnvironmentId: d.activeEnvironmentId };
      }),
    }),
    400,
    undefined,
    (a, b) =>
      a.settings === b.settings &&
      a.projects === b.projects &&
      a.appGlobals === b.appGlobals &&
      a.appEnvironments === b.appEnvironments &&
      a.per.length === b.per.length &&
      a.per.every((x, i) => shallowEqual(x, b.per[i])),
  );

  persist(
    "history",
    (s) => {
      const r = refs(s);
      return r.projects.map((p) => ({ id: p.id, history: dataOf(r, p.id).history }));
    },
    (v) => Object.fromEntries(v.map((p) => [p.id, p.history])),
    1000,
    // stored responses live only as long as their history entry, across every project.
    // Read the state now, not the debounced snapshot: a send that landed since then has its file already.
    () => {
      const v = refs(store.getState());
      const keep = v.projects.flatMap((p) => dataOf(v, p.id).history.filter((h) => h.kept).map((h) => h.id));
      invoke("prune_responses", { keep }).catch(() => undefined);
    },
    (a, b) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.history === b[i].history),
  );

  persist(
    "session",
    (s) => {
      const r = refs(s);
      return {
        view: r.view,
        current: r.current,
        openProjectIds: r.openProjectIds,
        per: r.projects.map((p) => {
          const d = dataOf(r, p.id);
          return { id: p.id, tabs: d.tabs, activeTabId: d.activeTabId };
        }),
      };
    },
    (v): SessionV2 => ({
      view: v.view,
      currentProjectId: v.current,
      openProjectIds: v.openProjectIds,
      perProject: Object.fromEntries(
        v.per.map((d) => {
          // tab responses are not persisted: history keeps its own copy, and examples come from their collection
          return [d.id, { activeTabId: d.activeTabId, tabs: d.tabs.map(snapshotTab) }];
        }),
      ),
    }),
    800,
    undefined,
    (a, b) =>
      a.view === b.view &&
      a.current === b.current &&
      a.openProjectIds === b.openProjectIds &&
      a.per.length === b.per.length &&
      a.per.every((x, i) => x.id === b.per[i].id && x.tabs === b.per[i].tabs && x.activeTabId === b.per[i].activeTabId),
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
