import type { StoreApi } from "zustand";
import type { ProjectData, RequestTab, RunnerTab, SettingsTab, Tab } from "../types";
import type { State } from "../store";
import type { VarContext } from "../lib/vars";

export type SetState = StoreApi<State>["setState"];
export type GetState = () => State;

export const HISTORY_LIMIT = 200;

/** Changes tab `id` when it holds a request: responses, sends and sessions never land on a settings tab. */
export const patchTab = (tabs: Tab[], id: string, fn: (t: RequestTab) => RequestTab) => tabs.map((t) => (t.id === id && t.kind === "request" ? fn(t) : t));

/** Changes tab `id` when it edits a collection's or folder's settings. */
export const patchSettingsTab = (tabs: Tab[], id: string, fn: (t: SettingsTab) => SettingsTab) =>
  tabs.map((t) => (t.id === id && t.kind === "settings" ? fn(t) : t));

/** Changes tab `id` when it is a runner tab. */
export const patchRunnerTab = (tabs: Tab[], id: string, fn: (t: RunnerTab) => RunnerTab) => tabs.map((t) => (t.id === id && t.kind === "runner" ? fn(t) : t));

export const emptyData = (): ProjectData => ({
  collections: [],
  environments: [],
  globals: [],
  activeEnvironmentId: null,
  history: [],
  tabs: [],
  activeTabId: null,
});

/** The open project's data, read off the top of the state. */
export const liveData = (s: ProjectData): ProjectData => ({
  collections: s.collections,
  environments: s.environments,
  globals: s.globals,
  activeEnvironmentId: s.activeEnvironmentId,
  history: s.history,
  tabs: s.tabs,
  activeTabId: s.activeTabId,
});

/**
 * The history entry each tab is loading with showRun, so an older pick that lands late is dropped.
 * Not part of the inflight registry: it is keyed by tab, not by a send, and there is nothing to stop.
 */
export const loadingRun = new Map<string, string>();

/** Helpers made once inside `create`, shared by the store's actions and the session actions. */
export interface Deps {
  /** Apply a change to one project's data, whether it is open (top of state) or stashed. */
  applyToProject(pid: string | null, fn: (d: ProjectData) => Partial<ProjectData>): void;
  /** One project's data, open or stashed. */
  projectOf(pid: string | null): ProjectData | undefined;
  /** Before a send reads a tab: faker loads first when the tab's request or its variables use {{$random…}}. */
  fakeFor(tabId: string): Promise<void>;
  /** The variables a send from project `pid` sees: collection `colId` under environment `envId`, read now. */
  varsIn(pid: string | null, colId: string | undefined, envId: string | null): VarContext;
}
