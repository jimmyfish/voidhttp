import { beforeEach, describe, expect, test } from "bun:test";
import { callsTo, onInvoke } from "../test/tauri";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "./persist";
import type { Assertion, Collection, Environment, FolderNode, HttpResponse, KV, RequestNode, RequestTab } from "../types";
import type { ScriptOutput } from "../lib/script";
import { newRequest, toRequestDef } from "../lib/model";
import { dayKey } from "../lib/activity";

const kv = (key: string, value: string, enabled = true): KV => ({ id: `${key}=${value}`, key, value, enabled });

const response = (partial: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 200,
  statusText: "OK",
  httpVersion: "HTTP/1.1",
  url: "https://api.test/users/42",
  headers: [{ key: "content-type", value: "application/json" }],
  body: '{"id":42}',
  bodyEncoding: "utf8",
  size: 9,
  elapsedMs: 12,
  ...partial,
});

const output = (partial: Partial<ScriptOutput> = {}): ScriptOutput => ({ tests: [], logs: [], vars: [], locals: {}, error: null, ...partial });

/**
 * Shop (bearer {{token}}, X-Col, pre col-pre, post col-post)
 *   Users folder (X-Folder, pre folder-pre)
 *     Get user: GET {{base}}/users/{{id}}, auth inherit, X-Own, pre req-pre, post req-post
 * Environment Dev: token, id. Collection variable: base.
 */
function fixture(own: Partial<RequestNode> = {}) {
  const r1: RequestNode = {
    ...newRequest({ id: "r1", name: "Get user", url: "{{base}}/users/{{id}}", headers: [kv("X-Own", "own")], scripts: { pre: "req-pre", post: "req-post" } }),
    type: "request",
    ...own,
  };
  const folder: FolderNode = { type: "folder", id: "f1", name: "Users", headers: [kv("X-Folder", "f")], scripts: { pre: "folder-pre" }, children: [r1] };
  const col: Collection = {
    id: "c1",
    name: "Shop",
    variables: [kv("base", "https://api.test")],
    auth: { type: "bearer", token: "{{token}}" },
    headers: [kv("X-Col", "col")],
    scripts: { pre: "col-pre", post: "col-post" },
    children: [folder],
  };
  const env: Environment = { id: "e1", name: "Dev", variables: [kv("token", "secret-token"), kv("id", "42")] };
  const tab: RequestTab = { kind: "request", id: "t1", dirty: false, request: toRequestDef(r1), savedRef: { collectionId: "c1", nodeId: "r1" } };
  useStore.setState({
    loaded: false,
    currentProjectId: "p1",
    stash: {},
    collections: [col],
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
  });
}

const tab = () => useStore.getState().tabs.find((t) => t.id === "t1") as RequestTab;
const scriptsRun = () => callsTo("run_script").map((a) => a.code);
const sent = () => callsTo("send_request").map((a) => a.request);
const header = (headers: { key: string; value: string }[], key: string) => headers.find((h) => h.key === key)?.value;

/** Answers run_script by code (default: a script that does nothing), send_request with `res`. */
function engine(scripts: Record<string, Partial<ScriptOutput>> = {}, res: HttpResponse | (() => never) = response()) {
  onInvoke((cmd, args) => {
    if (cmd === "run_script") return output(scripts[args.code]);
    if (cmd === "send_request") return typeof res === "function" ? res() : res;
    return undefined;
  });
}

beforeEach(() => fixture());

describe("sendTab: what goes on the wire", () => {
  test("inherited auth and headers and variables from the environment and collection are applied", async () => {
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    const [req] = sent();
    expect(req.method).toBe("GET");
    expect(req.url).toBe("https://api.test/users/42");
    expect(req.headers.map((h: { key: string }) => h.key)).toEqual(["X-Col", "X-Folder", "X-Own", "Authorization"]);
    expect(header(req.headers, "Authorization")).toBe("Bearer secret-token");
    expect(req.options).toEqual({ timeoutMs: 30000, followRedirects: true, insecure: false });
    expect(scriptsRun()).toEqual([]);
  });

  test("the request's own auth wins over the collection's", async () => {
    fixture({ auth: { type: "basic", username: "ann", password: "pw" } });
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(header(sent()[0].headers, "Authorization")).toBe(`Basic ${btoa("ann:pw")}`);
  });

  test("the request's own timeout beats Settings › Requests", async () => {
    fixture({ options: { timeoutMs: 500 } });
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(sent()[0].options).toEqual({ timeoutMs: 500, followRedirects: true, insecure: false });
  });

  test("an unsaved tab inherits nothing", async () => {
    useStore.setState({ tabs: [{ ...tab(), savedRef: undefined }] });
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    const [req] = sent();
    // no collection: {{base}} stays as typed, only the environment resolves
    expect(req.url).toBe("{{base}}/users/42");
    expect(req.headers.map((h: { key: string }) => h.key)).toEqual(["X-Own"]);
  });
});

describe("sendTab: response and history", () => {
  test("the response lands on the tab and one history entry keeps the request as it went out", async () => {
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    const t = tab();
    expect(t.inflightId).toBeUndefined();
    expect(t.response?.status).toBe(200);
    expect(t.error).toBeUndefined();
    expect(t.scripts).toBeUndefined();
    const [h] = useStore.getState().history;
    expect(h).toMatchObject({ ref: "r1", status: 200, elapsedMs: 12, size: 9, kept: "full" });
    // history keeps the inherited auth and headers, not the tab's `inherit`
    expect(h.request.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(h.request.headers.map((x) => x.key)).toEqual(["X-Col", "X-Folder", "X-Own"]);
    expect(callsTo("save_response")[0]).toEqual({ id: h.id, data: t.response });
  });

  test("Keep responses off: nothing is stored and the entry says so", async () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, keepResponses: false } });
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(callsTo("save_response")).toEqual([]);
    expect(useStore.getState().history[0].kept).toBeUndefined();
  });

  test("a body over the size limit is stored without its body", async () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, keepResponseMaxMb: 1 } });
    engine({}, response({ size: 2 * 1024 * 1024 }));
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(useStore.getState().history[0].kept).toBe("meta");
    expect(callsTo("save_response")[0].data.body).toBe("");
    // the tab still shows the whole response
    expect(tab().response?.body).toBe('{"id":42}');
  });

  test("a failed send shows its error and timing and still leaves a history entry", async () => {
    const timing = { totalMs: 5, beforeMs: 0, redirects: 0, challenges: 0, reused: false, phases: [] };
    engine({}, () => {
      throw { message: "Connection refused", cancelled: false, timing };
    });
    await useStore.getState().sendTab("t1", { skipScripts: true });
    const t = tab();
    expect(t.error).toBe("Connection refused");
    expect(t.errorTiming).toEqual(timing);
    expect(t.response).toBeUndefined();
    expect(t.inflightId).toBeUndefined();
    const [h] = useStore.getState().history;
    expect(h.ref).toBe("r1");
    expect(h.status).toBeUndefined();
  });

  test("a cancelled send leaves no history entry and no timing", async () => {
    engine({}, () => {
      throw { message: "Request cancelled", cancelled: true, timing: { totalMs: 1 } };
    });
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(tab().error).toBe("Request cancelled");
    expect(tab().errorTiming).toBeUndefined();
    expect(useStore.getState().history).toEqual([]);
  });

  test("a tab already sending, or showing an example, does not send", async () => {
    engine();
    useStore.setState({ tabs: [{ ...tab(), inflightId: "busy" }] });
    await useStore.getState().sendTab("t1");
    useStore.setState({ tabs: [{ ...tab(), inflightId: undefined, example: { collectionId: "c1", nodeId: "r1", exampleId: "x" } }] });
    await useStore.getState().sendTab("t1");
    expect(sent()).toEqual([]);
  });
});

describe("sendTab: scripts", () => {
  test("pre-request scripts run collection, folder, request; post-response collection then request", async () => {
    engine();
    await useStore.getState().sendTab("t1");
    expect(scriptsRun()).toEqual(["col-pre", "folder-pre", "req-pre", "col-post", "req-post"]);
    expect(sent()).toHaveLength(1);
  });

  test("Settings › Run scripts off runs none", async () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, runScripts: false } });
    engine();
    await useStore.getState().sendTab("t1");
    expect(scriptsRun()).toEqual([]);
    expect(sent()).toHaveLength(1);
  });

  test("a pre-request script's request and pm.variables reach the wire", async () => {
    engine({
      "col-pre": { locals: { id: "7" } },
      "req-pre": {
        request: { method: "POST", url: "{{base}}/users/{{id}}", headers: [{ key: "X-Script", value: "{{id}}" }], body: null },
      },
    });
    await useStore.getState().sendTab("t1");
    const [req] = sent();
    expect(req.method).toBe("POST");
    // pm.variables beat the environment for this send
    expect(req.url).toBe("https://api.test/users/7");
    expect(header(req.headers, "X-Script")).toBe("7");
    // the script's pm.variables reached the next script in the chain
    expect(callsTo("run_script")[1].input.locals).toEqual({ id: "7" });
    // the tab keeps what the user wrote
    expect(tab().request.method).toBe("GET");
  });

  test("a failing pre-request script stops the chain and the send", async () => {
    engine({ "folder-pre": { error: { name: "ReferenceError", message: "x is not defined", line: 3 }, logs: [{ level: "log", text: "hi", at: 1 }] } });
    await useStore.getState().sendTab("t1");
    expect(scriptsRun()).toEqual(["col-pre", "folder-pre"]);
    expect(sent()).toEqual([]);
    const t = tab();
    expect(t.inflightId).toBeUndefined();
    expect(t.response).toBeUndefined();
    expect(t.scripts?.failed).toEqual({ src: "pre", name: "ReferenceError", message: "x is not defined", line: 3, from: { collectionId: "c1", folderId: "f1", name: "Users" } });
    expect(t.scripts?.logs).toEqual([{ level: "log", text: "hi", at: 1, src: "pre", from: "Users" }]);
    expect(useStore.getState().history).toEqual([]);
  });

  test("post-response scripts save variables and their tests name the level that ran them", async () => {
    engine({
      "col-post": { tests: [{ name: "status", passed: true }] },
      "req-post": { vars: [{ scope: "environment", op: "set", key: "token", value: "rotated" }, { scope: "collectionVariables", op: "set", key: "last", value: "42" }] },
    });
    await useStore.getState().sendTab("t1");
    const s = useStore.getState();
    expect(s.environments[0].variables.find((v) => v.key === "token")?.value).toBe("rotated");
    expect(s.collections[0].variables.find((v) => v.key === "last")?.value).toBe("42");
    expect(tab().scripts?.tests).toEqual([{ name: "status", passed: true, from: "Shop" }]);
  });

  test("every post-response script runs after one fails; the first failure is the one shown", async () => {
    engine({
      "col-post": { error: { name: "Error", message: "first" } },
      "req-post": { error: { name: "Error", message: "second" } },
    });
    await useStore.getState().sendTab("t1");
    expect(scriptsRun()).toEqual(["col-pre", "folder-pre", "req-pre", "col-post", "req-post"]);
    expect(tab().scripts?.failed?.message).toBe("first");
    expect(tab().response?.status).toBe(200);
  });

  test("assertions run after the post-response scripts and read the pm.variables they set", async () => {
    const asserts: Assertion[] = [
      { id: "a1", enabled: true, target: "status", path: "", rule: "eq", value: "{{expected}}" },
      { id: "a2", enabled: false, target: "status", path: "", rule: "eq", value: "500" },
    ];
    fixture({ assertions: asserts, scripts: { post: "req-post" } });
    engine({ "req-post": { locals: { expected: "200" } } });
    await useStore.getState().sendTab("t1");
    const tests = tab().scripts?.tests ?? [];
    expect(tests).toHaveLength(1);
    expect(tests[0]).toMatchObject({ assert: "a1", passed: true });
  });

  test("assertions run with scripts off", async () => {
    fixture({ assertions: [{ id: "a1", enabled: true, target: "status", path: "", rule: "eq", value: "201" }] });
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(scriptsRun()).toEqual([]);
    expect(tab().scripts?.tests[0]).toMatchObject({ assert: "a1", passed: false });
  });
});

describe("sendTab: activity", () => {
  const today = () => useStore.getState().activity[dayKey(Date.now())] ?? {};

  test("a send with a response counts once, under its method, on today", async () => {
    useStore.setState({ activity: {} });
    engine();
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(today()).toEqual({ GET: 1 });
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(today()).toEqual({ GET: 2 });
  });

  // counted like its history entry: the request as the tab sent it (a GraphQL request stays GQL), not the wire a script rewrote
  test("a send counts under the method history keeps, not the one a pre-request script put on the wire", async () => {
    useStore.setState({ activity: {} });
    engine({ "req-pre": { request: { method: "POST", url: "{{base}}/users/{{id}}", headers: [], body: null } } });
    await useStore.getState().sendTab("t1");
    expect(today()).toEqual({ GET: 1 });
    expect(useStore.getState().history[0].request.method).toBe("GET");
  });

  test("a failed send counts, like its history entry", async () => {
    useStore.setState({ activity: {} });
    engine({}, () => {
      throw { message: "Connection refused", cancelled: false };
    });
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(today()).toEqual({ GET: 1 });
  });

  test("a cancelled send counts nothing", async () => {
    useStore.setState({ activity: {} });
    engine({}, () => {
      throw { message: "Request cancelled", cancelled: true };
    });
    await useStore.getState().sendTab("t1", { skipScripts: true });
    expect(useStore.getState().activity).toEqual({});
  });

  test("a failing pre-request script sends nothing and counts nothing", async () => {
    useStore.setState({ activity: {} });
    engine({ "folder-pre": { error: { name: "Error", message: "boom" } } });
    await useStore.getState().sendTab("t1");
    expect(useStore.getState().activity).toEqual({});
  });
});
