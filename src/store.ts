import { useMemo } from "react";
import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type {
  Collection,
  Environment,
  Example,
  ExampleRef,
  GrpcResult,
  HttpResponse,
  Inherited,
  KafkaSeek,
  KV,
  ProjectData,
  ProjectMeta,
  RequestDef,
  RequestOptions,
  RequestTab,
  SavedRef,
  Settings,
  SettingsRef,
  Tab,
  TreeNode,
  WsResult,
} from "./types";
import type { CompareRef, OAuth2Auth, OAuth2Token } from "./types";
import {
  cloneNode,
  findNode,
  insertNode,
  mapTree,
  newRequest,
  nodeIds,
  pathTo,
  placeNode,
  removeFromTree,
  sameRequest,
  toRequestDef,
  uid,
  type DropWhere,
} from "./lib/model";
import { envOf, fakeReady, varContext, type VarContext, type VarScope, type VarSources } from "./lib/vars";
import { prepare, type Prepared } from "./lib/http";
import { levelsFor, withInherited, type Level } from "./lib/inherit";
import { type OAuthFailure } from "./lib/auth";
import { capEnvironments, capRows, type Source } from "./lib/formats/common";
import { isGrpc } from "./lib/grpc";
import { isStreaming } from "./lib/kinds";
import { collectionIdOf, requestTab } from "./lib/tabs";
import { emptyData, liveData, loadingRun, patchSettingsTab, patchTab, type Deps } from "./store/common";
import { stopInflight } from "./store/inflight";
import { createSessions } from "./store/sessions";
import { createOAuth } from "./store/oauth";
import { createTabs, pristine, retireTab, sameExample, settingsExist, withoutTabs } from "./store/tabs";
import { createSettingsTabs, savedSettings } from "./store/settingsTabs";
import { createSend } from "./store/send";
import { createPaneUi, type PaneUi, type RequestSection, type ScriptPhase } from "./store/paneUi";
import { DEFAULT_SETTINGS, loadState, persistStore } from "./store/persist";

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
  closeTab(id: string): void;
  /** Closes several tabs at once (tab menu: other / to the right / to the left); the toast offers Undo.
   * `focus` is the tab the menu was opened on: it becomes the active tab. */
  closeTabs(ids: string[], focus?: string): void;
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
   */
  authorize(tabId: string, req: RequestDef, opts?: { scope?: VarScope; fetch?: boolean }): Promise<RequestDef>;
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
  /** The stored response of a history entry, or null. */
  historyResponse(entryId: string): Promise<HttpResponse | null>;
  deleteHistory(entryId: string): void;

  saveExample(target: SavedRef, example: Example): void;
  /** `pinned`: ⇧⌘T brings back an example tab closed while pinned */
  openExample(ref: ExampleRef, opts?: { pinned?: boolean }): void;
  renameExample(ref: ExampleRef, name: string): void;
  deleteExample(ref: ExampleRef): void;

  saveTab(tabId: string): void;
  saveTabAs(tabId: string, collectionId: string, parentId: string | null, name: string): void;
  openSaved(collectionId: string, nodeId: string): void;
  deleteSaved(tabId: string): void;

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
}

/** Open tabs of moved rows follow them: `colOf` gives a moved id's new collection (undefined = did not move). */
function followTabs(tabs: Tab[], colOf: (nodeId: string) => string | undefined): Tab[] {
  return tabs.map((t) => {
    if (t.kind === "settings") {
      const c = t.settings.folderId && colOf(t.settings.folderId);
      return c ? { ...t, settings: { ...t.settings, collectionId: c } } : t;
    }
    const saved = t.savedRef && colOf(t.savedRef.nodeId);
    if (saved) return { ...t, savedRef: { ...t.savedRef!, collectionId: saved } };
    const ex = t.example && colOf(t.example.nodeId);
    return ex ? { ...t, example: { ...t.example!, collectionId: ex } } : t;
  });
}

function mapExamples(collections: Collection[], ref: ExampleRef, fn: (list: Example[]) => Example[]): Collection[] {
  return collections.map((c) =>
    c.id !== ref.collectionId
      ? c
      : { ...c, children: mapTree(c.children, ref.nodeId, (n) => (n.type === "request" ? { ...n, examples: fn(n.examples ?? []) } : n)) },
  );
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
  const applyToProject = (pid: string | null, fn: (d: ProjectData) => Partial<ProjectData>) => {
    const s = get();
    if (!pid || s.currentProjectId === pid) return set(fn(liveData(s)));
    const d = s.stash[pid];
    if (d) set({ stash: { ...s.stash, [pid]: { ...d, ...fn(d) } } });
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

    ...sessions,
    ...createSend(set, get, deps, subscribeGql),
    ...createOAuth(set, get),
    ...createTabs(set, get),
    ...createSettingsTabs(set),
    ...createPaneUi(set),

    init() {
      return loadState(set, get);
    },

    notify(msg, action) {
      set({ toast: msg, toastAction: action ?? null });
      // a toast with a button stays longer, so there is time to reach it
      setTimeout(() => get().toast === msg && set({ toast: null, toastAction: null }), action ? 8000 : 3500);
    },

    openModal(m) {
      set({ modal: m });
    },

    // ---------- projects ----------

    projectData(id) {
      const s = get();
      return s.currentProjectId === id ? liveData(s) : (s.stash[id] ?? emptyData());
    },

    openProject(id) {
      const s = get();
      if (!s.projects.some((p) => p.id === id)) return;
      let swap: Partial<State> = {};
      if (s.currentProjectId !== id) {
        const stash = { ...s.stash };
        if (s.currentProjectId) stash[s.currentProjectId] = liveData(s);
        const next = stash[id] ?? emptyData();
        delete stash[id];
        swap = { ...next, stash, currentProjectId: id };
      }
      set({
        ...swap,
        view: "project",
        openProjectIds: s.openProjectIds.includes(id) ? s.openProjectIds : [...s.openProjectIds, id],
        projects: s.projects.map((p) => (p.id === id ? { ...p, openedAt: Date.now() } : p)),
      });
      if (get().tabs.length === 0) get().newTab();
    },

    goHome() {
      set({ view: "home" });
    },

    closeProject(id) {
      const s = get();
      const openProjectIds = s.openProjectIds.filter((p) => p !== id);
      set({ openProjectIds });
      // closing only hides the tab; the project and its data stay
      if (s.view === "project" && s.currentProjectId === id) {
        const next = openProjectIds[openProjectIds.length - 1];
        if (next) get().openProject(next);
        else set({ view: "home" });
      }
    },

    createProject({ name, icon, color }) {
      const id = uid();
      const now = Date.now();
      set((s) => ({
        projects: [...s.projects, { id, name, icon, color, createdAt: now, openedAt: now }],
        stash: { ...s.stash, [id]: emptyData() },
      }));
      return id;
    },

    updateProject(id, patch) {
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
    },

    deleteProject(id) {
      const s = get();
      if (s.currentProjectId === id) for (const t of s.tabs) stopInflight(t);
      const stash = { ...s.stash };
      delete stash[id];
      const openProjectIds = s.openProjectIds.filter((p) => p !== id);
      set({
        projects: s.projects.filter((p) => p.id !== id),
        stash,
        openProjectIds,
        ...(s.currentProjectId === id ? { ...emptyData(), currentProjectId: null } : {}),
      });
      if (s.currentProjectId === id && s.view === "project") {
        const next = openProjectIds[openProjectIds.length - 1];
        if (next) get().openProject(next);
        else set({ view: "home" });
      }
    },

    applyImport(projectId, imported, importedEnvs, message) {
      const collections = capRows(imported);
      const environments = capEnvironments(importedEnvs);
      const s = get();
      if (s.currentProjectId !== projectId || s.view !== "project") get().openProject(projectId);
      set((st) => ({ collections: [...st.collections, ...collections], environments: [...st.environments, ...environments] }));
      const cIds = new Set(collections.map((c) => c.id));
      const eIds = new Set(environments.map((e) => e.id));
      const strip = <T extends Pick<ProjectData, "collections" | "environments" | "activeEnvironmentId">>(d: T): T => ({
        ...d,
        collections: d.collections.filter((c) => !cIds.has(c.id)),
        environments: d.environments.filter((e) => !eIds.has(e.id)),
        activeEnvironmentId: d.activeEnvironmentId && eIds.has(d.activeEnvironmentId) ? null : d.activeEnvironmentId,
      });
      get().notify(message, {
        label: "Undo",
        run: () => {
          const st = get();
          if (st.currentProjectId === projectId) set(strip(liveData(st)));
          else if (st.stash[projectId]) set({ stash: { ...st.stash, [projectId]: strip(st.stash[projectId]) } });
          set({ toast: null, toastAction: null });
        },
      });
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
      if (!tab || tab.example) return;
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

    deleteSaved(tabId) {
      const ref = requestTab(get().tabs, tabId)?.savedRef;
      if (!ref) return;
      get().deleteNode(ref.collectionId, ref.nodeId);
      // the tab stays open as an unsaved request, so nothing typed is lost
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, savedRef: undefined, dirty: false })) }));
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
      set((s) => ({ collections: s.collections.map((c) => (c.id === collectionId ? insertNode(c, parentId, node) : c)) }));
      get().newTab(toRequestDef(node), { collectionId, nodeId: node.id });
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
      // the settings of a deleted collection or folder (or one inside it) have nothing left to edit: they close in the same change
      const orphans = s.tabs.filter((t) => t.kind === "settings" && !settingsExist(collections, t.settings));
      for (const t of orphans) retireTab(s.currentProjectId, t);
      set({ collections, ...withoutTabs(s, orphans.map((t) => t.id)) });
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
      set({
        collections: s.collections.map((c) =>
          c.id === toId ? { ...c, children: placed! } : c.id === fromId ? { ...c, children: removeFromTree(c.children, nodeId) } : c,
        ),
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
      const collections = s.collections.map((c) => (c.id === toId ? { ...c, children: kids } : moving.some((m) => m.from === c.id) ? { ...c, children: out(c) } : c));
      // where each moved id lived before, for the open tabs and for Undo
      const home = new Map(moving.flatMap((m) => nodeIds(m.node).map((id) => [id, m.from] as const)));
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

    clearHistory() {
      set({ history: [] });
    },
  };
});

// writes workspace, history, session and tokens as they change (src/store/persist.ts)
persistStore(useStore);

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
