import { useMemo } from "react";
import { create } from "zustand";
import type {
  ActivityDays,
  Collection,
  Environment,
  Example,
  ExampleRef,
  GrpcResult,
  HttpResponse,
  Inherited,
  KafkaSeek,
  KV,
  MockConfig,
  MockServer,
  ProjectData,
  ProjectMeta,
  RequestDef,
  RequestOptions,
  RequestTab,
  SavedRef,
  Settings,
  RunnerConfig,
  RunnerRef,
  SettingsRef,
  VoidScore,
  WsResult,
} from "./types";
import type { CompareRef, OAuth2Auth, OAuth2Token } from "./types";
import { findNode, pathTo, sameRequest, type DropWhere } from "./lib/model";
import { envOf, fakeReady, varContext, type VarContext, type VarScope, type VarSources } from "./lib/vars";
import { prepare, type Prepared } from "./lib/http";
import { levelsFor, withInherited, type Level } from "./lib/inherit";
import type { OAuthFailure } from "./lib/auth";
import type { Source } from "./lib/formats/common";
import { collectionIdOf, requestTab } from "./lib/tabs";
import { emptyData, liveData, patchTab, type Deps } from "./store/common";
import { stopInflight } from "./store/inflight";
import { createSessions } from "./store/sessions";
import { createOAuth } from "./store/oauth";
import { createTabs } from "./store/tabs";
import { createSettingsTabs } from "./store/settingsTabs";
import { createSend } from "./store/send";
import { createRunner } from "./store/runner";
import { createMock, watchMocks } from "./store/mock";
import { createPaneUi, type PaneUi, type RequestSection, type ScriptPhase } from "./store/paneUi";
import { DEFAULT_SETTINGS, loadState, persistStore } from "./store/persist";
import { createProjects } from "./store/projects";
import { createHistory } from "./store/history";
import { createTree } from "./store/tree";
import { addSend } from "./lib/activity";

// the environment lookup lives with the other variable helpers; importers keep reading it from the store
export { envOf };

/** Where a prompt's new item goes: named under the title, drawn as a small tree; names in `taken` are refused. */
export interface PromptPlace {
  kind: "folder" | "collection";
  /** for a collection, the project; for a folder, the collection and folders down to its parent */
  path: string[];
  /** names already in that place (folders beside it, or the project's collections) */
  taken: string[];
}

export type Modal =
  | { kind: "prompt"; title: string; initial: string; onSubmit: (v: string) => void; place?: PromptPlace }
  /** icon: the header tile, a bin unless it says otherwise */
  | { kind: "confirm"; title: string; message: string; onConfirm: () => void; confirmLabel?: string; icon?: "trash" | "history" }
  /** Close tabs that hold unsaved changes: ids are every tab being closed (the dialog lists the unsaved ones); focus as in closeTabs */
  | { kind: "closeUnsaved"; ids: string[]; focus?: string }
  | { kind: "save"; tabId: string }
  /** select: an environment or collection id to open on */
  /** addVar: start a new, empty variable of that name in the selected environment or collection */
  | { kind: "environments"; select?: string; addVar?: string }
  | { kind: "settings"; section?: SettingsSection }
  /** Generate code for a tab's request */
  | { kind: "code"; tabId: string }
  /** ⌘P quick open (requests, examples, open tabs) or, with actions, ⇧⌘P (app actions) */
  | { kind: "quickopen"; actions?: boolean }
  /** About voidHTTP, from the app menu: version, updates, licence, links */
  | { kind: "about" }
  /** create a project (no id) or edit one */
  | { kind: "project"; projectId?: string }
  /** import a file, URL or pasted text; source is set when a file was dropped or picked before the dialog opened */
  | { kind: "import"; source?: Source }
  /** export a collection to a file */
  | { kind: "export"; collectionId: string }
  /** a collection's cookie jar: its switches and the cookies in it */
  | { kind: "cookies"; collectionId: string }
  /** sidebar "Move to…": pick a collection or folder for one or more rows */
  | { kind: "move"; items: SavedRef[] }
  /** save a response (or an ended gRPC call) as an example; target is the request it goes under when known */
  | { kind: "example"; request: RequestDef; response: HttpResponse | GrpcResult; target?: SavedRef };

export type View = "home" | "project";
export type SettingsSection = "appearance" | "requests" | "network" | "certificates" | "shortcuts" | "updates";

/**
 * The open project's data sits at the top of the state (collections, environments, history, tabs…),
 * so every request/collection action works on it unchanged. Other projects wait in `stash`.
 */
/** A toast's button: Undo by default, or Show in Finder. */
export interface ToastAction {
  label: string;
  run: () => void;
  icon?: "undo" | "reveal";
}

export interface State extends ProjectData {
  loaded: boolean;
  /** Set when loading failed: saving now would write an empty state over the real files. */
  saveBlocked: boolean;
  settings: Settings;
  /** A colour scheme shown in place of the saved one while the Settings picker highlights it; never saved. */
  themePeek: string | null;
  setThemePeek(id: string | null): void;
  modal: Modal | null;
  toast: string | null;
  /** a button on the toast, e.g. Undo after an import */
  toastAction: ToastAction | null;

  projects: ProjectMeta[];
  currentProjectId: string | null;
  openProjectIds: string[];
  view: View;
  stash: Record<string, ProjectData>;

  init(): Promise<void>;
  notify(msg: string, action?: ToastAction): void;
  openModal(m: Modal | null): void;

  // projects
  projectData(id: string): ProjectData;
  openProject(id: string): void;
  goHome(): void;
  closeProject(id: string): void;
  createProject(p: { name: string; icon: string; color: number }): string;
  updateProject(id: string, patch: Partial<Pick<ProjectMeta, "name" | "icon" | "color">>): void;
  deleteProject(id: string): void;
  /** Adds imported collections and environments to a project and opens it; the toast offers Undo. */
  applyImport(projectId: string, collections: Collection[], environments: Environment[], message: string): void;

  // requests and tabs (current project)
  newTab(req?: RequestDef, savedRef?: SavedRef): void;
  /** Asks first when the tab has unsaved changes and Settings' "Ask before closing unsaved tabs" is on: opens the closeUnsaved dialog. */
  closeTab(id: string): void;
  /** Closes several tabs at once (tab menu: other / to the right / to the left / saved / all); the toast offers Undo.
   * `focus` is the tab the menu was opened on: it becomes the active tab.
   * Asks once first when any of them has unsaved changes and the setting is on: opens the closeUnsaved dialog. */
  closeTabs(ids: string[], focus?: string): void;
  /** Closes the open tabs among `ids` without asking; the toast offers Undo when more than one closed. */
  closeTabsNow(ids: string[], focus?: string): void;
  /** Saves each tab in `save`, then closes every tab in `ids`: one left out of `save` closes without saving.
   * A request whose saved copy is gone opens Save request instead and stays open. */
  saveAndCloseTabs(ids: string[], save: string[], focus?: string): void;
  /** Pinned tabs come first in `tabs` (the strip draws them at the left); pinning or unpinning moves the tab to that seam. */
  pinTab(id: string, pinned: boolean): void;
  /** Drag in the strip: puts the tab at index `to` of `tabs`. A tab never crosses the pinned seam (pinned stay first). */
  moveTab(id: string, to: number): void;
  /** ⇧⌘T: brings back the most recently closed tab of the open project */
  reopenTab(): void;
  /** name of the tab ⇧⌘T would bring back, if any */
  lastClosedTab(): string | undefined;
  setActiveTab(id: string): void;
  updateRequest(tabId: string, patch: Partial<RequestDef>): void;
  /** `skipScripts`: send without the pre-request and post-response scripts, once */
  sendTab(tabId: string, opts?: { skipScripts?: boolean }): Promise<void>;
  cancelTab(tabId: string): void;
  clearScriptLogs(tabId: string): void;
  /** gRPC: start the call, or on an open client stream send the next message */
  callGrpc(tabId: string, opts?: { skipScripts?: boolean }): Promise<void>;
  /** gRPC: send the editor's message on the open client or bidi stream */
  sendGrpcMessage(tabId: string): Promise<void>;
  /** gRPC: no more messages from the client; replies keep coming */
  endGrpcSending(tabId: string): void;
  clearGrpcMessages(tabId: string): void;
  /** WebSocket or Socket.IO: open the socket (Connect); Kafka: connect and read the topic */
  openSocket(tabId: string): Promise<void>;
  /** Kafka's Connect, reached through openSocket */
  openKafka(tabId: string): Promise<void>;
  /** MQTT's Connect, reached through openSocket */
  openMqtt(tabId: string): Promise<void>;
  /** Pub/Sub's Connect, reached through openSocket */
  openPubsub(tabId: string): Promise<void>;
  /** Pub/Sub Peek: pull once and hand the messages straight back */
  pullPubsub(tabId: string): void;
  /** Pub/Sub: stop or resume reading */
  pausePubsub(tabId: string, paused: boolean): void;
  /** Pub/Sub: read the topic and its subscriptions again */
  refreshPubsub(tabId: string): void;
  /** MQTT: make the broker's subscriptions match the Topics tab (while connected) */
  syncMqttSubs(tabId: string): void;
  /** WebSocket: send the editor's message; Socket.IO: emit the event; Kafka: produce the record */
  sendSocketMessage(tabId: string): Promise<void>;
  /** Kafka: read again from somewhere else (the list starts over) */
  seekKafka(tabId: string, from: KafkaSeek): void;
  /** Kafka: stop or resume reading */
  pauseKafka(tabId: string, paused: boolean): void;
  /** Kafka: fetch the topic's partitions and offsets again */
  refreshKafka(tabId: string): void;
  /** WebSocket: close the socket (1000), or stop a handshake still running */
  closeSocket(tabId: string): void;
  clearSocketMessages(tabId: string): void;
  /** The tab's variables: its collection's, then the active environment's (or `envId`'s: "" for none). */
  scopeFor(tabId: string, envId?: string): VarScope;

  // OAuth 2.0 tokens, by the id of the request, folder or collection that sets the auth (src/lib/auth.ts)
  oauthTokens: Record<string, OAuth2Token>;
  /** grants in flight: token key -> grant id (for Cancel and Open again) */
  oauthRuns: Record<string, string>;
  /** the last refused grant per token key, until the next try */
  oauthFailed: Record<string, OAuthFailure>;
  /** Where the OAuth 2.0 token of a tab's auth is kept. */
  tokenKeyOf(tabId: string): string;
  /** Runs the grant (or a refresh with the kept refresh token) and keeps the token; undefined when refused or cancelled. */
  fetchOAuthToken(key: string, auth: OAuth2Auth, scope: VarScope, refresh?: boolean): Promise<OAuth2Token | undefined>;
  cancelOAuth(key: string): void;
  reopenOAuth(key: string): void;
  clearOAuthToken(key: string): void;
  /**
   * `req` with OAuth 2.0 and JWT turned into the header or param they send. Gets or refreshes an OAuth 2.0 token
   * when the auth says so (unless `fetch` is false: Copy as cURL uses what is there). Throws a readable Error.
   * `tokenKey` keeps the token under that key instead of the tab's (a runner's send).
   */
  authorize(tabId: string, req: RequestDef, opts?: { scope?: VarScope; fetch?: boolean; tokenKey?: string }): Promise<RequestDef>;
  /** The collection and folders a tab's saved request sits under, collection first: what it inherits from. */
  levelsOfTab(tabId: string): Level[];
  /** `req` (the tab's request when left out) as it is sent from that tab: inherited auth and headers applied. */
  effectiveRequest(tabId: string, req?: RequestDef): RequestDef;
  /**
   * `req` (the tab's request when left out) prepared the way Send would put it on the wire: inherited auth and headers,
   * variables of `envId` (the active environment when left out, "" for none), auth made, timeout, redirects and TLS settled.
   * `fetch: false` uses the OAuth 2.0 token in hand and never starts a sign-in (Copy as cURL, Generate code).
   */
  sendable(tabId: string, opts?: { req?: RequestDef; envId?: string; fetch?: boolean }): Promise<{ req: Prepared; options: Required<RequestOptions>; scope: VarScope }>;
  /**
   * Open a collection's or folder's settings (auth, headers, scripts its requests inherit) in a tab.
   * ⇧⌘T brings one back with what was typed in it (`draft`) and its pin.
   */
  openSettings(ref: SettingsRef, opts?: { draft?: Inherited; pinned?: boolean }): void;
  /** Edit the settings in a settings tab; Save writes them to the collection or folder. */
  updateSettingsDraft(tabId: string, patch: Inherited): void;
  /** Open the runner of a collection or folder in a tab (one per collection or folder; an open one is focused). */
  openRunner(ref: RunnerRef, opts?: { pinned?: boolean }): void;
  /** Change how a collection or folder runs: saved at once to Collection.runners[folderId ?? ""]. */
  updateRunnerConfig(ref: RunnerRef, patch: Partial<RunnerConfig>): void;
  /** Run runner tab `tabId` with its collection's or folder's config; does nothing while it already runs. */
  startRun(tabId: string): Promise<void>;
  /** Stop the run in tab `tabId`: the request on the wire is cancelled, nothing more is sent. */
  stopRun(tabId: string): void;

  /** Each collection's local mock server, by collection id (src/store/mock.ts). Runtime only, never saved: it outlives its tab and a project switch. */
  mocks: Record<string, MockServer>;
  /** Open a collection's mock server in a tab (one per collection; an open one is focused). */
  openMock(collectionId: string, opts?: { pinned?: boolean }): void;
  /** Change how a collection's mock serves: saved at once to Collection.mock; a running server gets it live (port and LAN wait for the next start). */
  updateMockConfig(collectionId: string, patch: Partial<MockConfig>): void;
  /** Start the collection's mock server: starting, then on (with its url) or failed (error; portInUse when the port is taken). */
  startMock(collectionId: string): Promise<void>;
  /** Stop the collection's mock server (off, stoppedAt); the environment active before "Send them here" comes back when Mock is still picked. */
  stopMock(collectionId: string): Promise<void>;
  clearMockLog(collectionId: string): void;
  /**
   * "Send them here" (on): the project's "Mock" environment, made or updated, holds the active environment's variables
   * with the collection's base variable (mockBaseVar, else baseUrl) set to the server's url, and is made active; the one
   * active before is kept on the server. Off ("Back to …"): that one is made active again.
   */
  setMockEnvironment(collectionId: string, on: boolean): void;

  /** The section each mounted request pane shows, by tab id (src/store/paneUi.ts). */
  paneUi: Record<string, PaneUi>;
  /** Show a section of a request tab's pane; `phase` picks the script, `line` puts Query's caret on a line. */
  openSection(tabId: string, section: RequestSection, opts?: { phase?: ScriptPhase; line?: number }): void;
  /** The pane went away: its next mount starts on the default section. */
  forgetPane(tabId: string): void;

  /** Open a history entry in a new tab, with its stored response when there is one. */
  openHistory(entryId: string): Promise<void>;
  /** Show the stored response of a history entry in an existing tab (a run of the tab's request). */
  showRun(tabId: string, entryId: string): Promise<void>;
  /** Compare the tab's response with an earlier run or an example; undefined stops comparing. */
  setCompare(tabId: string, ref: CompareRef | undefined): void;
  /** The stored response of a history entry, or null: an HTTP response, a gRPC call, or a live session (WebSocket and the rest). */
  historyResponse(entryId: string): Promise<HttpResponse | GrpcResult | WsResult | null>;
  deleteHistory(entryId: string): void;

  saveExample(target: SavedRef, example: Example): void;
  /** `pinned`: ⇧⌘T brings back an example tab closed while pinned */
  openExample(ref: ExampleRef, opts?: { pinned?: boolean }): void;
  renameExample(ref: ExampleRef, name: string): void;
  deleteExample(ref: ExampleRef): void;

  saveTab(tabId: string): void;
  saveTabAs(tabId: string, collectionId: string, parentId: string | null, name: string): void;
  openSaved(collectionId: string, nodeId: string): void;

  createCollection(name: string): string;
  addFolder(collectionId: string, parentId: string | null, name: string): void;
  addRequest(collectionId: string, parentId: string | null): void;
  renameNode(collectionId: string, nodeId: string, name: string): void;
  deleteNode(collectionId: string, nodeId: string): void;
  /** Drag and drop in the tree. targetId is a node, or a collection id with "inside" for its root. */
  moveNode(fromCollectionId: string, nodeId: string, toCollectionId: string, targetId: string, where: DropWhere): void;
  /** Several rows at once (a multi-select drag, or Move to…): they keep their order, a row inside a moved folder goes with it.
   * The toast offers Undo. */
  moveNodes(items: SavedRef[], toCollectionId: string, targetId: string, where: DropWhere): void;
  moveCollection(collectionId: string, targetCollectionId: string, where: "before" | "after"): void;
  /** Copy a node (or a whole collection when nodeId is the collection id) right after the original. */
  duplicateNode(collectionId: string, nodeId: string): void;
  updateCollection(collectionId: string, patch: Partial<Collection>): void;

  setEnvironments(envs: Environment[]): void;
  /** the open project's globals */
  setGlobals(globals: KV[]): void;
  /** Variables every project shares, always on, under each project's own globals. */
  appGlobals: KV[];
  /** Environments every project can pick, beside its own. */
  appEnvironments: Environment[];
  setAppVariables(globals: KV[], environments: Environment[]): void;
  setActiveEnvironment(id: string | null): void;
  setSettings(s: Partial<Settings>): void;
  clearHistory(): void;
  /** Requests sent per local day, by kind (activity.json). Home's heatmap reads it. */
  activity: ActivityDays;
  /** Ping the void's best streak and teapots found (activity.json). */
  voidScore: VoidScore;
  /** Counts one send of `method` (the request's method: an HTTP method, GQL, GRPC, WS, …) on the day of `at` (default now). */
  countSend(method: string, at?: number): void;
  setVoidScore(v: VoidScore): void;
}


/** A tab whose GraphQL subscription is connecting or open (its pre-request scripts are done). */
export const subscribing = (t: Pick<RequestTab, "inflightId" | "ws">) => !!t.inflightId && !!t.ws?.gql && t.ws.connId === t.inflightId;

export const useStore = create<State>((set, get) => {
  /** Before a send reads a tab: faker loads first when the tab's request or its variables use {{$random…}}. */
  const fakeFor = async (tabId: string) => {
    const tab = requestTab(get().tabs, tabId);
    if (tab) await fakeReady(tab.request, get().scopeFor(tabId));
  };
  /** Apply a change to one project's data, whether it is open (top of state) or stashed. */
  const applyToProject = (pid: string | null, fn: (d: ProjectData) => Partial<ProjectData>, extra?: (s: State) => Partial<State>) => {
    const s = get();
    const top = extra?.(s);
    if (!pid || s.currentProjectId === pid) return set({ ...fn(liveData(s)), ...top });
    const d = s.stash[pid];
    if (d) set({ stash: { ...s.stash, [pid]: { ...d, ...fn(d) } }, ...top });
    else if (top) set(top);
  };
  /** One project's data, open or stashed. */
  const projectOf = (pid: string | null): ProjectData | undefined => {
    const s = get();
    return !pid || s.currentProjectId === pid ? liveData(s) : s.stash[pid];
  };
  /** What a project's variables are made of, with the ones every project shares. */
  const sourcesOf = (d: ProjectData | undefined): VarSources => {
    const { appGlobals, appEnvironments } = get();
    // a project deleted mid-send takes its variables and its environment pick with it
    return d
      ? { appGlobals, appEnvironments, globals: d.globals, environments: d.environments, collections: d.collections }
      : { appGlobals, appEnvironments: [], globals: [], environments: [], collections: [] };
  };
  /** The variables a send from project `pid` sees: collection `colId` under environment `envId`, read now. */
  const varsIn = (pid: string | null, colId: string | undefined, envId: string | null): VarContext => varContext(sourcesOf(projectOf(pid)), colId, envId);
  const deps: Deps = { applyToProject, projectOf, fakeFor, varsIn };
  // gRPC calls and every live session (src/store/sessions.ts)
  const { actions: sessions, subscribeGql } = createSessions(set, get, deps);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  return {
    loaded: false,
    saveBlocked: false,
    ...emptyData(),
    appGlobals: [],
    appEnvironments: [],
    settings: DEFAULT_SETTINGS,
    themePeek: null,
    modal: null,
    toast: null,
    toastAction: null,
    projects: [],
    currentProjectId: null,
    openProjectIds: [],
    view: "home",
    stash: {},
    mocks: {},
    activity: {},
    voidScore: { best: 0, teapots: 0 },

    ...sessions,
    ...createSend(set, get, deps, subscribeGql),
    ...createOAuth(set, get),
    ...createTabs(set, get),
    ...createSettingsTabs(set),
    ...createRunner(set, get, deps),
    ...createMock(set, get, deps),
    ...createPaneUi(set),
    ...createProjects(set, get, deps),
    ...createHistory(set, get, deps),
    ...createTree(set, get),

    init() {
      return loadState(set, get);
    },

    notify(msg, action) {
      clearTimeout(toastTimer);
      set({ toast: msg, toastAction: action ?? null });
      // a toast with a button stays longer, so there is time to reach it
      toastTimer = setTimeout(() => {
        toastTimer = undefined;
        if (get().toast === msg) set({ toast: null, toastAction: null });
      }, action ? 8000 : 3500);
    },

    openModal(m) {
      set({ modal: m });
    },

    // ---------- tabs and requests (current project) ----------

    updateRequest(tabId, patch) {
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => {
          const request = { ...t.request, ...patch };
          // a saved request is dirty only while it differs from what is saved: undo back to it and the dot goes
          const col = t.savedRef && s.collections.find((c) => c.id === t.savedRef!.collectionId);
          const node = col ? findNode(col.children, t.savedRef!.nodeId) : undefined;
          const dirty = node?.type === "request" ? !sameRequest(request, node) : true;
          return { ...t, request, dirty };
        }),
      }));
    },

    scopeFor(tabId, envId) {
      const s = get();
      // an example tab has no savedRef, but its variables still come from the collection that holds it
      const colId = collectionIdOf(s.tabs.find((t) => t.id === tabId));
      return varContext(sourcesOf(liveData(s)), colId, envId ?? s.activeEnvironmentId).scope;
    },

    levelsOfTab(tabId) {
      return levelsFor(get().collections, requestTab(get().tabs, tabId)?.savedRef);
    },

    effectiveRequest(tabId, req) {
      const tab = requestTab(get().tabs, tabId);
      const r = req ?? tab?.request;
      if (!r) throw new Error("No such tab");
      return withInherited(r, levelsFor(get().collections, tab?.savedRef));
    },

    async sendable(tabId, opts) {
      const scope = get().scopeFor(tabId, opts?.envId);
      const sent = get().effectiveRequest(tabId, opts?.req);
      await fakeReady(sent, scope);
      const req = prepare(await get().authorize(tabId, sent, { scope, fetch: opts?.fetch }), scope, get().settings);
      return { req, options: req.options, scope };
    },

    cancelTab(tabId) {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (tab) stopInflight(tab);
    },

    clearScriptLogs(tabId) {
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => (t.scripts ? { ...t, scripts: { ...t.scripts, logs: [] } } : t)) }));
    },

    setEnvironments(environments) {
      set((s) => ({
        environments,
        activeEnvironmentId: environments.some((e) => e.id === s.activeEnvironmentId) || s.appEnvironments.some((e) => e.id === s.activeEnvironmentId) ? s.activeEnvironmentId : null,
      }));
    },

    setAppVariables(appGlobals, appEnvironments) {
      set((s) => {
        // a removed shared environment stops being the picked one in every project
        const gone = new Set(s.appEnvironments.filter((e) => !appEnvironments.some((x) => x.id === e.id)).map((e) => e.id));
        const unpick = <T extends { activeEnvironmentId: string | null }>(d: T): T => (d.activeEnvironmentId && gone.has(d.activeEnvironmentId) ? { ...d, activeEnvironmentId: null } : d);
        return {
          appGlobals,
          appEnvironments,
          ...(gone.size && { activeEnvironmentId: unpick(s).activeEnvironmentId, stash: Object.fromEntries(Object.entries(s.stash).map(([k, d]) => [k, unpick(d)])) }),
        };
      });
    },

    setGlobals(globals) {
      set({ globals });
    },

    setActiveEnvironment(id) {
      set({ activeEnvironmentId: id });
    },

    setSettings(patch) {
      set((s) => ({ settings: { ...s.settings, ...patch } }));
    },

    setThemePeek(id) {
      set({ themePeek: id });
    },

    countSend(method, at) {
      set((s) => ({ activity: addSend(s.activity, method, at) }));
    },

    setVoidScore(voidScore) {
      set({ voidScore });
    },
  };
});

// writes workspace, history, session, tokens and activity as they change (src/store/persist.ts)
persistStore(useStore);
// while a mock server is on, its collection's edits reach it (src/store/mock.ts)
watchMocks(useStore);

/**
 * A tab's variables, as `scopeFor` makes them, for a render: re-renders when any slice they come from changes.
 * The collection and environment come along, and the layers say where each value comes from.
 */
export function useScope(tabId: string): VarContext {
  const colId = useStore((s) => collectionIdOf(s.tabs.find((t) => t.id === tabId)));
  const envId = useStore((s) => s.activeEnvironmentId);
  const appGlobals = useStore((s) => s.appGlobals);
  const appEnvironments = useStore((s) => s.appEnvironments);
  const globals = useStore((s) => s.globals);
  const environments = useStore((s) => s.environments);
  const collections = useStore((s) => s.collections);
  return useMemo(
    () => varContext({ appGlobals, appEnvironments, globals, environments, collections }, colId, envId),
    [appGlobals, appEnvironments, globals, environments, collections, colId, envId],
  );
}

/** New collection in the open project; refuses a name the project already has. */
export function promptNewCollection() {
  const s = useStore.getState();
  const project = s.projects.find((p) => p.id === s.currentProjectId)?.name ?? "this project";
  s.openModal({
    kind: "prompt",
    title: "New collection",
    initial: "My collection",
    place: { kind: "collection", path: [project], taken: s.collections.map((c) => c.name) },
    onSubmit: (n) => s.createCollection(n),
  });
}

/** New folder in a collection (parentId null) or a folder; refuses a name a folder beside it already has. */
export function promptNewFolder(collectionId: string, parentId: string | null) {
  const s = useStore.getState();
  const c = s.collections.find((x) => x.id === collectionId);
  if (!c) return;
  const parent = parentId ? findNode(c.children, parentId) : undefined;
  const siblings = parent?.type === "folder" ? parent.children : c.children;
  const trail = parent ? [...(pathTo(c.children, parent.id) ?? []), parent.name] : [];
  s.openModal({
    kind: "prompt",
    title: "New folder",
    initial: "New folder",
    place: { kind: "folder", path: [c.name, ...trail], taken: siblings.filter((n) => n.type === "folder").map((n) => n.name) },
    onSubmit: (v) => s.addFolder(collectionId, parentId, v),
  });
}
