import { describe, expect, test } from "bun:test";
import "../test/tauri";
import { kv, newRequest, uid } from "../lib/model";
import type { Collection, Environment, RequestTab, SettingsTab, WorkspaceV2 } from "../types";
import { DEFAULT_SETTINGS, readState, type RawState } from "./persist";

const raw = (partial: Partial<RawState>): RawState => ({ workspace: undefined, history: undefined, session: undefined, tokens: undefined, ...partial });
const col = (name: string): Collection => ({ id: uid(), name, children: [], variables: [] });
const env = (name: string): Environment => ({ id: uid(), name, variables: [] });
const reqTab = (name: string): RequestTab => ({ kind: "request", id: uid(), request: newRequest({ name }), dirty: false });

describe("readState: a fresh install", () => {
  test("no files at all give one empty project, opened, with the default settings", () => {
    const s = readState(raw({}));
    expect(s.projects).toHaveLength(1);
    const [p] = s.projects;
    expect(p).toMatchObject({ name: "My project", icon: "layers", color: 1 });
    expect(s.data[p.id]).toEqual({ collections: [], environments: [], globals: [], activeEnvironmentId: null, history: [], tabs: [], activeTabId: null });
    expect(s.session).toEqual({ view: "project", currentProjectId: p.id, openProjectIds: [p.id], perProject: {} });
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.appGlobals).toEqual([]);
    expect(s.appEnvironments).toEqual([]);
    expect(s.tokens).toBeUndefined();
  });
});

describe("readState: version 1 (one flat workspace)", () => {
  test("everything moves into one project, with its history, tabs and settings", () => {
    const c = col("Shop");
    const e = env("Staging");
    const tab = reqTab("Get");
    const s = readState(
      raw({
        workspace: { version: 1, collections: [c], environments: [e], activeEnvironmentId: e.id, settings: { timeoutMs: 5000 } },
        history: [{ id: "h1", at: 1, request: newRequest() }],
        session: { tabs: [tab], activeTabId: tab.id },
      }),
    );
    const id = s.projects[0].id;
    expect(s.data[id]).toMatchObject({ collections: [c], environments: [e], activeEnvironmentId: e.id, activeTabId: tab.id });
    expect(s.data[id].history.map((h) => h.id)).toEqual(["h1"]);
    expect(s.data[id].tabs).toEqual([tab]);
    expect(s.settings).toEqual({ ...DEFAULT_SETTINGS, timeoutMs: 5000 });
  });

  test("the first tab is active when the session names none", () => {
    const a = reqTab("A");
    const s = readState(raw({ workspace: { version: 1, collections: [], environments: [] }, session: { tabs: [a, reqTab("B")] } }));
    expect(s.data[s.projects[0].id].activeTabId).toBe(a.id);
  });

  test("history that is not a list is dropped", () => {
    const s = readState(raw({ workspace: { version: 1, collections: [], environments: [] }, history: { nope: true } }));
    expect(s.data[s.projects[0].id].history).toEqual([]);
  });
});

describe("readState: tabs saved before 0.1.11", () => {
  test("a tab without `kind` becomes a request tab, and a settings tab keeps its edits", () => {
    const c = col("Shop");
    const old = { id: "t1", request: newRequest({ name: "Get" }), dirty: true, pinned: true };
    const oldSettings = { id: "t2", request: { ...newRequest(), name: "Shop" }, settings: { collectionId: c.id }, draft: { headers: [kv("A", "1")] }, dirty: true };
    const s = readState(raw({ workspace: { version: 1, collections: [c], environments: [] }, session: { tabs: [old, oldSettings] } }));
    const [a, b] = s.data[s.projects[0].id].tabs;
    expect(a).toEqual({ kind: "request", id: "t1", request: old.request, dirty: true, pinned: true });
    expect(b).toEqual({ kind: "settings", id: "t2", name: "Shop", settings: { collectionId: c.id }, draft: oldSettings.draft, dirty: true, pinned: undefined });
  });

  test("an old request tab loses the settings fields it should not have", () => {
    const old = { id: "t1", request: newRequest(), dirty: false, draft: undefined, settings: undefined };
    const s = readState(raw({ session: { tabs: [old] } }));
    const tab = s.data[s.projects[0].id].tabs[0];
    expect(tab.kind).toBe("request");
    expect("settings" in tab).toBe(false);
    expect("draft" in tab).toBe(false);
  });

  test("tabs that are not a list are dropped", () => {
    const s = readState(raw({ session: { tabs: "x" } }));
    expect(s.data[s.projects[0].id].tabs).toEqual([]);
  });
});

describe("readState: version 2 (projects)", () => {
  const meta = (name: string) => ({ id: uid(), name, icon: "layers", color: 2, createdAt: 1, openedAt: 2 });

  function v2() {
    const a = meta("Alpha");
    const b = meta("Beta");
    const shop = col("Shop");
    const g = kv("g", "1");
    const app = kv("app", "1");
    const workspace: WorkspaceV2 = {
      version: 2,
      settings: { ...DEFAULT_SETTINGS, insecure: true },
      projects: [
        { ...a, collections: [shop], environments: [env("Dev")], activeEnvironmentId: null, globals: [g] },
        { ...b, collections: [], environments: [], activeEnvironmentId: null },
      ],
      appGlobals: [app],
      appEnvironments: [env("Shared")],
    };
    return { a, b, shop, g, app, workspace };
  }

  test("each project keeps its meta, data, history and tabs; the session is kept", () => {
    const { a, b, shop, g, app, workspace } = v2();
    const tab = reqTab("Get");
    const s = readState(
      raw({
        workspace,
        history: { [a.id]: [{ id: "h1", at: 1, request: newRequest() }] },
        session: { view: "project", currentProjectId: a.id, openProjectIds: [a.id, b.id], perProject: { [a.id]: { tabs: [tab], activeTabId: tab.id } } },
      }),
    );
    expect(s.projects).toEqual([a, b]);
    expect(s.data[a.id]).toMatchObject({ collections: [shop], globals: [g], tabs: [tab], activeTabId: tab.id });
    expect(s.data[a.id].history.map((h) => h.id)).toEqual(["h1"]);
    expect(s.data[b.id]).toEqual({ collections: [], environments: [], globals: [], activeEnvironmentId: null, history: [], tabs: [], activeTabId: null });
    expect(s.session).toEqual({ view: "project", currentProjectId: a.id, openProjectIds: [a.id, b.id], perProject: {} });
    expect(s.settings.insecure).toBe(true);
    expect(s.appGlobals).toEqual([app]);
    expect(s.appEnvironments.map((e) => e.name)).toEqual(["Shared"]);
  });

  test("no session file opens Home", () => {
    const { workspace } = v2();
    const s = readState(raw({ workspace }));
    expect(s.session).toEqual({ view: "home", currentProjectId: null, openProjectIds: [], perProject: {} });
  });

  test("globals and app-wide lists that are not lists become empty", () => {
    const { a, workspace } = v2();
    const broken = { ...workspace, projects: [{ ...workspace.projects[0], globals: "x" }], appGlobals: {}, appEnvironments: null };
    const s = readState(raw({ workspace: broken }));
    expect(s.data[a.id].globals).toEqual([]);
    expect(s.appGlobals).toEqual([]);
    expect(s.appEnvironments).toEqual([]);
  });

  test("a settings tab whose collection is gone is closed", () => {
    const { a, shop, workspace } = v2();
    const keep: SettingsTab = { kind: "settings", id: "s1", name: "Shop", settings: { collectionId: shop.id }, draft: {}, dirty: false };
    const gone: SettingsTab = { kind: "settings", id: "s2", name: "Old", settings: { collectionId: "deleted" }, draft: {}, dirty: false };
    const s = readState(raw({ workspace, session: { perProject: { [a.id]: { tabs: [keep, gone], activeTabId: "s1" } } } }));
    expect(s.data[a.id].tabs.map((t) => t.id)).toEqual(["s1"]);
  });

  test("saved settings are laid over the defaults", () => {
    const { workspace } = v2();
    const s = readState(raw({ workspace: { ...workspace, settings: { timeoutMs: 1000 } } }));
    expect(s.settings).toEqual({ ...DEFAULT_SETTINGS, timeoutMs: 1000 });
  });
});

describe("readState: OAuth tokens", () => {
  test("tokens come from the tokens file's `tokens` object only", () => {
    const tokens = { r1: { accessToken: "a", tokenType: "Bearer", obtainedAt: 1 } };
    expect(readState(raw({ tokens: { tokens } })).tokens).toEqual(tokens);
    expect(readState(raw({ tokens: { tokens: "x" } })).tokens).toBeUndefined();
    expect(readState(raw({ tokens: {} })).tokens).toBeUndefined();
  });
});
