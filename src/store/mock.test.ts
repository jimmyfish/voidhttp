import { beforeEach, describe, expect, test } from "bun:test";
import { callsTo, onInvoke } from "../test/tauri";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "./persist";
import type { Collection, Environment, Example, FolderNode, KV, MockHit, MockTab, RequestNode, RequestTab } from "../types";
import { newRequest, toRequestDef } from "../lib/model";
import { MOCK_LOG_MAX } from "../lib/mock";

const kv = (key: string, value: string, enabled = true): KV => ({ id: `${key}=${value}`, key, value, enabled });

const req = (id: string, partial: Partial<RequestNode>): RequestNode => ({ ...newRequest({ id, name: id, ...partial }), type: "request" });

const example = (id: string, name: string): Example => ({
  id,
  name,
  savedAt: 0,
  request: newRequest({ id: `${id}-req` }),
  response: {
    status: 200,
    statusText: "OK",
    httpVersion: "HTTP/1.1",
    url: "https://api.test/users",
    headers: [],
    body: "[]",
    bodyEncoding: "utf8",
    size: 2,
    elapsedMs: 1,
  },
  masked: [],
});

/**
 * Shop (c1)
 *   Users: GET {{baseUrl}}/users, example "All"
 *   Live folder
 *     Feed: WebSocket (never served)
 * Other (c2), empty. Environment Dev (active): baseUrl, token. Tab t1 is a saved request tab.
 */
function fixture() {
  const users = req("users", { name: "Users", url: "{{baseUrl}}/users", examples: [example("x1", "All")] });
  const feed = req("feed", { name: "Feed", method: "WS", url: "ws://api.test/feed" });
  const folder: FolderNode = { type: "folder", id: "f1", name: "Live", children: [feed] };
  const shop: Collection = { id: "c1", name: "Shop", variables: [], children: [users, folder] };
  const other: Collection = { id: "c2", name: "Other", variables: [], children: [] };
  const env: Environment = { id: "e1", name: "Dev", variables: [kv("baseUrl", "https://api.test"), kv("token", "t0k")] };
  const tab: RequestTab = { kind: "request", id: "t1", dirty: false, request: toRequestDef(users), savedRef: { collectionId: "c1", nodeId: "users" } };
  useStore.setState({
    loaded: false,
    currentProjectId: "p1",
    stash: {},
    collections: [shop, other],
    environments: [env],
    activeEnvironmentId: "e1",
    globals: [],
    appGlobals: [],
    appEnvironments: [],
    history: [],
    tabs: [tab],
    activeTabId: "t1",
    settings: { ...DEFAULT_SETTINGS },
    oauthTokens: {},
    oauthFailed: {},
    oauthRuns: {},
    mocks: {},
  });
}

const mockTabs = () => useStore.getState().tabs.filter((t): t is MockTab => t.kind === "mock");
const server = (id = "c1") => useStore.getState().mocks[id];

/** Waits until `cond` holds; fails the test after `ms`. */
async function until(cond: () => boolean, ms = 2000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** Mocks the Rust side: mock_start answers on `port`, or fails with `startError`. */
function engine(e: { startError?: string } = {}) {
  onInvoke((cmd, args) => {
    if (cmd === "mock_start") {
      if (e.startError) throw e.startError;
      return { url: `http://127.0.0.1:${args.args.port}`, port: args.args.port };
    }
    return undefined;
  });
}

/** The channel mock_start was handed, to play hits and stops on. */
const channel = (n = 0) => callsTo("mock_start")[n].onEvent as { onmessage: (m: unknown) => void };

const hit = (seq: number): MockHit => ({
  seq,
  at: 1_700_000_000_000 + seq,
  method: "GET",
  path: "/users",
  routeId: "users",
  outcome: "ok",
  example: "All",
  byHeader: false,
  status: 200,
  statusText: "OK",
  elapsedMs: 50,
  requestHeaders: [],
  requestBody: "",
  requestBodyEncoding: "utf8",
  responseHeaders: [],
  responseBody: "[]",
  responseBodyEncoding: "utf8",
});

async function startOn(id = "c1") {
  await useStore.getState().startMock(id);
  await until(() => server(id)?.status === "on");
}

beforeEach(() => {
  fixture();
  engine();
});

describe("openMock", () => {
  test("opens a mock tab for the collection and focuses it", () => {
    useStore.getState().openMock("c1");
    const tabs = mockTabs();
    expect(tabs).toHaveLength(1);
    expect(tabs[0]).toMatchObject({ kind: "mock", name: "Shop", collectionId: "c1", dirty: false });
    expect(useStore.getState().activeTabId).toBe(tabs[0].id);
    expect(useStore.getState().tabs.some((t) => t.id === "t1")).toBe(true);
  });

  test("one tab per collection: opening it again focuses the open one", () => {
    useStore.getState().openMock("c1");
    const first = mockTabs()[0].id;
    useStore.setState({ activeTabId: "t1" });
    useStore.getState().openMock("c1");
    expect(mockTabs()).toHaveLength(1);
    expect(useStore.getState().activeTabId).toBe(first);
  });

  test("another collection gets its own tab", () => {
    useStore.getState().openMock("c1");
    useStore.getState().openMock("c2");
    expect(mockTabs().map((t) => t.collectionId)).toEqual(["c1", "c2"]);
  });

  test("opening a tab starts no server", () => {
    useStore.getState().openMock("c1");
    expect(callsTo("mock_start")).toEqual([]);
    expect(server()?.status ?? "off").toBe("off");
  });
});

describe("updateMockConfig", () => {
  test("saved at once to Collection.mock, patches merge", () => {
    useStore.getState().updateMockConfig("c1", { port: 5000 });
    useStore.getState().updateMockConfig("c1", { errorRate: 10, skip: ["users"] });
    expect(useStore.getState().collections[0].mock).toMatchObject({ port: 5000, errorRate: 10, skip: ["users"] });
    expect(useStore.getState().collections[1].mock).toBeUndefined();
  });

  test("while on, the change reaches the server with mock_update", async () => {
    await startOn();
    useStore.getState().updateMockConfig("c1", { errorRate: 50, errorStatus: 503 });
    await until(() => callsTo("mock_update").length > 0);
    const calls = callsTo("mock_update");
    const last = calls[calls.length - 1];
    expect(last.id).toBe("c1");
    expect(last.settings).toMatchObject({ errorRate: 50, errorStatus: 503 });
    expect(callsTo("mock_start")).toHaveLength(1);
  });

  test("while off, nothing is pushed", async () => {
    useStore.getState().updateMockConfig("c1", { errorRate: 50 });
    await new Promise((r) => setTimeout(r, 400));
    expect(callsTo("mock_update")).toEqual([]);
  });
});

describe("startMock", () => {
  test("starts on the configured port with the served routes, then is on", async () => {
    useStore.getState().updateMockConfig("c1", { port: 4555, lan: false, cors: false });
    await startOn();
    const [{ args, onEvent }] = callsTo("mock_start");
    expect(onEvent).toBeDefined();
    expect(args).toMatchObject({ id: "c1", port: 4555, lan: false });
    expect(args.settings).toEqual({ cors: false, latencyMinMs: 40, latencyMaxMs: 180, errorRate: 0, errorStatus: 500 });
    // the WebSocket request is never sent to Rust
    expect(args.routes.map((r: { id: string }) => r.id)).toEqual(["users"]);
    expect(args.routes[0]).toMatchObject({ method: "GET", path: "/users", enabled: true, pick: 0 });
    expect(args.routes[0].live).toBeUndefined();
    expect(server()).toMatchObject({ status: "on", port: 4555, url: "http://127.0.0.1:4555", log: [] });
    expect(server().startedAt).toBeDefined();
  });

  test("a taken port fails with portInUse", async () => {
    engine({ startError: "port_in_use: Port 4010 is in use" });
    await useStore.getState().startMock("c1");
    await until(() => server()?.status === "failed");
    expect(server().portInUse).toBe(true);
    expect(server().error).toContain("4010");
    expect(server().url).toBeUndefined();
  });

  test("any other failure is failed without portInUse", async () => {
    engine({ startError: "Permission denied" });
    await useStore.getState().startMock("c1");
    await until(() => server()?.status === "failed");
    expect(server().portInUse).toBeFalsy();
    expect(server().error).toContain("Permission denied");
  });
});

describe("hits", () => {
  test("each hit on the channel appends to the log", async () => {
    await startOn();
    channel().onmessage({ kind: "hit", hit: hit(1) });
    channel().onmessage({ kind: "hit", hit: hit(2) });
    expect(server().log.map((h) => h.seq)).toEqual([1, 2]);
  });

  test("the log keeps the newest MOCK_LOG_MAX", async () => {
    await startOn();
    for (let i = 1; i <= MOCK_LOG_MAX + 5; i++) channel().onmessage({ kind: "hit", hit: hit(i) });
    const log = server().log;
    expect(log).toHaveLength(MOCK_LOG_MAX);
    expect(log[0].seq).toBe(6);
    expect(log[log.length - 1].seq).toBe(MOCK_LOG_MAX + 5);
  });

  test("clearMockLog empties it and the server stays on", async () => {
    await startOn();
    channel().onmessage({ kind: "hit", hit: hit(1) });
    useStore.getState().clearMockLog("c1");
    expect(server().log).toEqual([]);
    expect(server().status).toBe("on");
  });
});

describe("stopMock", () => {
  test("stops the server and keeps the log", async () => {
    await startOn();
    channel().onmessage({ kind: "hit", hit: hit(1) });
    await useStore.getState().stopMock("c1");
    expect(callsTo("mock_stop")).toEqual([{ id: "c1" }]);
    await until(() => server().status === "off");
    expect(server().stoppedAt).toBeDefined();
    expect(server().log).toHaveLength(1);
  });

  test("a stop that comes in from the channel leaves it off", async () => {
    await startOn();
    channel().onmessage({ kind: "stopped", error: null });
    await until(() => server().status !== "on");
    expect(["off", "failed"]).toContain(server().status);
  });
});

describe("useMockEnvironment", () => {
  test("on: a Mock environment with the base URL pointed at the server, made active", async () => {
    await startOn();
    useStore.getState().useMockEnvironment("c1", true);
    const s = useStore.getState();
    const mockEnv = s.environments.find((e) => e.name === "Mock");
    expect(mockEnv).toBeDefined();
    expect(s.activeEnvironmentId).toBe(mockEnv!.id);
    const vars = Object.fromEntries(mockEnv!.variables.map((v) => [v.key, v.value]));
    expect(vars).toMatchObject({ baseUrl: "http://127.0.0.1:4010", token: "t0k" });
    expect(server().envBefore).toBe("e1");
    // Dev itself is untouched
    expect(s.environments.find((e) => e.id === "e1")!.variables.find((v) => v.key === "baseUrl")!.value).toBe("https://api.test");
  });

  test("off: the environment before is active again", async () => {
    await startOn();
    useStore.getState().useMockEnvironment("c1", true);
    useStore.getState().useMockEnvironment("c1", false);
    expect(useStore.getState().activeEnvironmentId).toBe("e1");
    expect(server().envBefore).toBeUndefined();
  });

  test("no environment before: off goes back to none", async () => {
    useStore.setState({ activeEnvironmentId: null });
    await startOn();
    useStore.getState().useMockEnvironment("c1", true);
    expect(useStore.getState().activeEnvironmentId).not.toBeNull();
    useStore.getState().useMockEnvironment("c1", false);
    expect(useStore.getState().activeEnvironmentId).toBeNull();
  });

  test("stopping the server puts the environment back", async () => {
    await startOn();
    useStore.getState().useMockEnvironment("c1", true);
    await useStore.getState().stopMock("c1");
    await until(() => server().status === "off");
    expect(useStore.getState().activeEnvironmentId).toBe("e1");
  });
});

describe("lifetime", () => {
  test("closing the mock tab leaves the server on", async () => {
    useStore.getState().openMock("c1");
    await startOn();
    useStore.getState().closeTab(mockTabs()[0].id);
    expect(mockTabs()).toEqual([]);
    expect(server().status).toBe("on");
    expect(callsTo("mock_stop")).toEqual([]);
  });

  test("deleting the collection stops its server and drops its tab", async () => {
    useStore.getState().openMock("c1");
    await startOn();
    useStore.getState().deleteNode("c1", "c1");
    await until(() => callsTo("mock_stop").some((a) => a.id === "c1"));
    expect(mockTabs()).toEqual([]);
    expect(server()?.status ?? "off").not.toBe("on");
  });

  test("deleting another collection leaves the server alone", async () => {
    await startOn();
    useStore.getState().deleteNode("c2", "c2");
    await new Promise((r) => setTimeout(r, 20));
    expect(callsTo("mock_stop")).toEqual([]);
    expect(server().status).toBe("on");
  });
});
