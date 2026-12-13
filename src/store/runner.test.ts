import { beforeEach, describe, expect, test } from "bun:test";
import { callsTo, onInvoke } from "../test/tauri";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "./persist";
import type { Collection, Environment, FolderNode, HttpResponse, KV, RequestNode, RequestTab, RunnerConfig, RunnerTab, RunState } from "../types";
import type { ScriptOutput } from "../lib/script";
import { newRequest, toRequestDef } from "../lib/model";

const kv = (key: string, value: string, enabled = true): KV => ({ id: `${key}=${value}`, key, value, enabled });

const response = (partial: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 200,
  statusText: "OK",
  httpVersion: "HTTP/1.1",
  url: "https://api.test/",
  headers: [{ key: "content-type", value: "application/json" }],
  body: '{"ok":true}',
  bodyEncoding: "utf8",
  size: 11,
  elapsedMs: 5,
  ...partial,
});

const output = (partial: Partial<ScriptOutput> = {}): ScriptOutput => ({ tests: [], logs: [], vars: [], locals: {}, error: null, ...partial });

const req = (id: string, partial: Partial<RequestNode>): RequestNode => ({ ...newRequest({ id, name: id, ...partial }), type: "request" });

/**
 * Shop (variable base)
 *   Pay:   GET {{base}}/pay?amount={{amount}}, post "pay-post"
 *   Users folder
 *     Users: GET {{base}}/users?t={{token}}
 *     Live:  WebSocket (never runs)
 * Environment Dev: amount=1, token=orig. Tab t1 is a saved request tab, so a new tab never takes its place.
 */
function fixture() {
  const pay = req("pay", { name: "Pay", url: "{{base}}/pay?amount={{amount}}", scripts: { post: "pay-post" } });
  const users = req("users", { name: "Users", url: "{{base}}/users?t={{token}}" });
  const live = req("live", { name: "Live", method: "WS", url: "ws://api.test/live" });
  const folder: FolderNode = { type: "folder", id: "f1", name: "Users", children: [users, live] };
  const col: Collection = { id: "c1", name: "Shop", variables: [kv("base", "https://api.test")], children: [pay, folder] };
  const env: Environment = { id: "e1", name: "Dev", variables: [kv("amount", "1"), kv("token", "orig")] };
  const tab: RequestTab = { kind: "request", id: "t1", dirty: false, request: toRequestDef(pay), savedRef: { collectionId: "c1", nodeId: "pay" } };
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

const runnerTabs = () => useStore.getState().tabs.filter((t): t is RunnerTab => t.kind === "runner");
const runnerTab = (id: string) => useStore.getState().tabs.find((t) => t.id === id) as RunnerTab | undefined;
const runOf = (id: string): RunState | undefined => runnerTab(id)?.run;
const sentUrls = () => callsTo("send_request").map((a) => a.request.url as string);
const envValue = (key: string) => useStore.getState().environments[0].variables.find((v) => v.key === key)?.value;
const colVar = (key: string) => useStore.getState().collections[0].variables.find((v) => v.key === key)?.value;

/** Waits until `cond` holds; fails the test after `ms`. */
async function until(cond: () => boolean, ms = 2000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** Opens the collection's runner with `config` saved, and returns its tab id. */
function openWith(config: RunnerConfig = {}, ref: { collectionId: string; folderId?: string } = { collectionId: "c1" }) {
  if (Object.keys(config).length) useStore.getState().updateRunnerConfig(ref, config);
  useStore.getState().openRunner(ref);
  const tab = runnerTabs().find((t) => t.runner.collectionId === ref.collectionId && t.runner.folderId === ref.folderId);
  if (!tab) throw new Error("no runner tab");
  return tab.id;
}

/** Starts the run and waits for it to end. */
async function runToEnd(tabId: string) {
  // contract: startRun resolves when the run ends; the wait below covers one that resolves as it starts
  await useStore.getState().startRun(tabId);
  await until(() => !!runOf(tabId) && runOf(tabId)!.status !== "running");
  return runOf(tabId)!;
}

interface Engine {
  /** run_script answers by code */
  scripts?: Record<string, Partial<ScriptOutput>>;
  /** what read_text_file returns, or throws */
  file?: string | Error;
  /** send_request waits until cancel_request (or release()) instead of answering */
  hold?: boolean;
}

let pending: ((e: unknown) => void)[] = [];
/** Rejects every held send as cancelled. */
const release = () => {
  for (const reject of pending) reject({ message: "Request cancelled", cancelled: true });
  pending = [];
};

/** Mocks the Rust side by command name. */
function engine(e: Engine = {}) {
  pending = [];
  onInvoke((cmd, args) => {
    if (cmd === "run_script") return output(e.scripts?.[args.code]);
    if (cmd === "read_text_file") {
      if (e.file instanceof Error) throw e.file;
      return e.file ?? "";
    }
    if (cmd === "send_request") {
      if (e.hold) return new Promise((_, reject) => pending.push(reject));
      return response({ url: args.request.url });
    }
    if (cmd === "cancel_request") {
      release();
      return undefined;
    }
    return undefined;
  });
}

beforeEach(() => fixture());

describe("openRunner", () => {
  test("opens a runner tab for the collection and focuses it", () => {
    useStore.getState().openRunner({ collectionId: "c1" });
    const tabs = runnerTabs();
    expect(tabs).toHaveLength(1);
    expect(tabs[0]).toMatchObject({ kind: "runner", name: "Shop", runner: { collectionId: "c1" }, dirty: false });
    expect(tabs[0].run).toBeUndefined();
    expect(useStore.getState().activeTabId).toBe(tabs[0].id);
    // the saved request tab stays
    expect(useStore.getState().tabs.some((t) => t.id === "t1")).toBe(true);
  });

  test("one tab per collection or folder: opening it again focuses the open one", () => {
    useStore.getState().openRunner({ collectionId: "c1" });
    const first = runnerTabs()[0].id;
    useStore.setState({ activeTabId: "t1" });
    useStore.getState().openRunner({ collectionId: "c1" });
    expect(runnerTabs()).toHaveLength(1);
    expect(useStore.getState().activeTabId).toBe(first);
  });

  test("a folder gets its own tab, named after the folder", () => {
    useStore.getState().openRunner({ collectionId: "c1" });
    useStore.getState().openRunner({ collectionId: "c1", folderId: "f1" });
    const tabs = runnerTabs();
    expect(tabs).toHaveLength(2);
    const folderTab = tabs.find((t) => t.runner.folderId === "f1")!;
    expect(folderTab.name).toBe("Users");
    expect(useStore.getState().activeTabId).toBe(folderTab.id);
  });
});

describe("updateRunnerConfig", () => {
  test("the collection's config is saved at once under key ''", () => {
    useStore.getState().updateRunnerConfig({ collectionId: "c1" }, { iterations: 3 });
    expect(useStore.getState().collections[0].runners?.[""]).toEqual({ iterations: 3 });
  });

  test("a folder's config is saved under its id and leaves the collection's alone", () => {
    useStore.getState().updateRunnerConfig({ collectionId: "c1" }, { iterations: 3 });
    useStore.getState().updateRunnerConfig({ collectionId: "c1", folderId: "f1" }, { stopOnFailure: true });
    const runners = useStore.getState().collections[0].runners;
    expect(runners?.f1).toEqual({ stopOnFailure: true });
    expect(runners?.[""]).toEqual({ iterations: 3 });
  });

  test("a patch merges into what is saved", () => {
    useStore.getState().updateRunnerConfig({ collectionId: "c1" }, { iterations: 3, skip: ["users"] });
    useStore.getState().updateRunnerConfig({ collectionId: "c1" }, { delayMs: 50 });
    useStore.getState().updateRunnerConfig({ collectionId: "c1" }, { skip: [] });
    expect(useStore.getState().collections[0].runners?.[""]).toMatchObject({ iterations: 3, delayMs: 50, skip: [] });
  });
});

describe("startRun", () => {
  test("two iterations from a data file: results land in plan order, the row's value beats the environment", async () => {
    engine({ file: "amount\n100\n200\n" });
    // a data file sets the iterations to its row count, whatever is typed
    const id = openWith({ dataFile: "/data/amounts.csv", iterations: 5 });
    const run = await runToEnd(id);

    expect(callsTo("read_text_file")[0]).toEqual({ path: "/data/amounts.csv" });
    expect(run.status).toBe("done");
    expect(run.stopReason).toBeUndefined();
    expect(run.iterations).toBe(2);
    expect(run.plan).toEqual([
      { iteration: 1, nodeId: "pay" },
      { iteration: 1, nodeId: "users" },
      { iteration: 2, nodeId: "pay" },
      { iteration: 2, nodeId: "users" },
    ]);
    expect(run.data).toEqual({ file: "/data/amounts.csv", columns: ["amount"], rows: [{ amount: "100" }, { amount: "200" }] });
    expect(run.envName).toBe("Dev");
    expect(run.results.map((r) => [r.iteration, r.nodeId])).toEqual([
      [1, "pay"],
      [1, "users"],
      [2, "pay"],
      [2, "users"],
    ]);
    expect(run.results.map((r) => r.folder)).toEqual(["", "Users", "", "Users"]);
    expect(run.results.every((r) => r.passed && r.status === 200)).toBe(true);
    // {{amount}} is the row's column, ahead of the environment's amount=1
    expect(sentUrls()).toEqual([
      "https://api.test/pay?amount=100",
      "https://api.test/users?t=orig",
      "https://api.test/pay?amount=200",
      "https://api.test/users?t=orig",
    ]);
    expect(run.results[0].url).toBe("https://api.test/pay?amount=100");
    expect(run.endedAt).toBeGreaterThanOrEqual(run.startedAt);
  });

  test("scripts get the iteration's data row, index and count", async () => {
    engine({ file: "amount\n100\n200\n" });
    const id = openWith({ dataFile: "/data/amounts.csv" });
    await runToEnd(id);
    const posts = callsTo("run_script").filter((a) => a.code === "pay-post");
    expect(posts).toHaveLength(2);
    // contract: ScriptContext.iteration reaches run_script's input as iterationData / iteration (0-based) / iterationCount
    expect(posts.map((a) => [a.input.iterationData, a.input.iteration, a.input.iterationCount])).toEqual([
      [{ amount: "100" }, 0, 2],
      [{ amount: "200" }, 1, 2],
    ]);
  });

  test("without a data file the config's iterations run", async () => {
    engine();
    const id = openWith({ iterations: 3 });
    const run = await runToEnd(id);
    expect(run.iterations).toBe(3);
    expect(run.results).toHaveLength(6);
    expect(sentUrls()[0]).toBe("https://api.test/pay?amount=1");
  });

  test("skipped requests and the config's order are followed", async () => {
    engine();
    const id = openWith({ order: ["users", "pay"], skip: [] });
    let run = await runToEnd(id);
    expect(run.results.map((r) => r.nodeId)).toEqual(["users", "pay"]);
    useStore.getState().updateRunnerConfig({ collectionId: "c1" }, { skip: ["users"] });
    engine();
    run = await runToEnd(id);
    expect(run.results.map((r) => r.nodeId)).toEqual(["pay"]);
  });

  test("a WebSocket request in the tree is never sent", async () => {
    engine();
    const id = openWith({ iterations: 2 });
    const run = await runToEnd(id);
    expect(run.plan.some((p) => p.nodeId === "live")).toBe(false);
    expect(run.results.some((r) => r.nodeId === "live")).toBe(false);
    expect(sentUrls().some((u) => u.startsWith("ws:"))).toBe(false);
    // nothing opened a socket either
    expect(callsTo("ws_connect")).toEqual([]);
  });

  test("a folder's runner sends only its own requests", async () => {
    engine();
    const id = openWith({}, { collectionId: "c1", folderId: "f1" });
    const run = await runToEnd(id);
    expect(run.results.map((r) => r.nodeId)).toEqual(["users"]);
    expect(sentUrls()).toEqual(["https://api.test/users?t=orig"]);
  });

  test("stop on first failure: the run stops after the failing request", async () => {
    engine({ scripts: { "pay-post": { tests: [{ name: "amount", passed: false, error: "expected 100" }] } } });
    const id = openWith({ stopOnFailure: true, iterations: 2 });
    const run = await runToEnd(id);
    expect(run.status).toBe("stopped");
    expect(run.stopReason).toBe("failure");
    expect(run.results).toHaveLength(1);
    expect(run.results[0]).toMatchObject({ nodeId: "pay", passed: false });
    expect(sentUrls()).toHaveLength(1);
  });

  test("stop on first failure off: a failing request does not stop the run", async () => {
    engine({ scripts: { "pay-post": { tests: [{ name: "amount", passed: false }] } } });
    const id = openWith({ iterations: 2 });
    const run = await runToEnd(id);
    expect(run.status).toBe("done");
    expect(run.results.map((r) => r.passed)).toEqual([false, true, false, true]);
  });

  test("a send that errors is a failed result, and the run goes on", async () => {
    onInvoke((cmd, args) => {
      if (cmd === "send_request") {
        if (String(args.request.url).includes("/pay")) throw { message: "Connection refused", cancelled: false };
        return response({ url: args.request.url });
      }
      if (cmd === "run_script") return output();
      return undefined;
    });
    const id = openWith();
    const run = await runToEnd(id);
    expect(run.status).toBe("done");
    expect(run.results[0]).toMatchObject({ nodeId: "pay", passed: false });
    expect(run.results[0].error).toContain("Connection refused");
    expect(run.results[1]).toMatchObject({ nodeId: "users", passed: true });
  });

  test("Stop while a request is on the wire: stopped by the user, nothing more is sent", async () => {
    engine({ hold: true });
    const id = openWith({ iterations: 2 });
    const done = useStore.getState().startRun(id);
    await until(() => callsTo("send_request").length === 1);
    expect(runOf(id)?.status).toBe("running");
    useStore.getState().stopRun(id);
    // a run that only stops waiting (no cancel_request) still has its held send answered
    release();
    await done;
    await until(() => runOf(id)?.status !== "running");
    const run = runOf(id)!;
    expect(run.status).toBe("stopped");
    expect(run.stopReason).toBe("user");
    expect(sentUrls()).toHaveLength(1);
    expect(run.endedAt).toBeDefined();
  });

  test("Stop during the delay between two requests ends the run at once", async () => {
    engine();
    const id = openWith({ delayMs: 10_000 });
    const done = useStore.getState().startRun(id);
    await until(() => (runOf(id)?.results.length ?? 0) === 1);
    useStore.getState().stopRun(id);
    await done;
    await until(() => runOf(id)?.status === "stopped", 1000);
    expect(runOf(id)?.stopReason).toBe("user");
    expect(sentUrls()).toHaveLength(1);
  });

  test("keep variable changes off: what scripts set is seen during the run and put back after it", async () => {
    engine({
      scripts: {
        "pay-post": {
          vars: [
            { scope: "environment", op: "set", key: "token", value: "rotated" },
            { scope: "collectionVariables", op: "set", key: "last", value: "42" },
          ],
        },
      },
    });
    const id = openWith({ keepVariables: false });
    await runToEnd(id);
    // the next request saw the new token
    expect(sentUrls()[1]).toBe("https://api.test/users?t=rotated");
    // and the run put the variables back as they were
    expect(envValue("token")).toBe("orig");
    expect(colVar("last")).toBeUndefined();
    expect(colVar("base")).toBe("https://api.test");
  });

  test("keep variable changes on (the default): what scripts set stays", async () => {
    engine({ scripts: { "pay-post": { vars: [{ scope: "environment", op: "set", key: "token", value: "rotated" }] } } });
    const id = openWith();
    await runToEnd(id);
    expect(envValue("token")).toBe("rotated");
  });

  test("keep variable changes off leaves the saved runner config in place", async () => {
    engine({ scripts: { "pay-post": { vars: [{ scope: "environment", op: "set", key: "token", value: "rotated" }] } } });
    const id = openWith({ keepVariables: false, delayMs: 0 });
    await runToEnd(id);
    expect(useStore.getState().collections[0].runners?.[""]).toMatchObject({ keepVariables: false, delayMs: 0 });
  });

  test("a run adds no history entries and keeps no response files", async () => {
    engine();
    const id = openWith({ iterations: 2 });
    await runToEnd(id);
    expect(useStore.getState().history).toEqual([]);
    expect(callsTo("save_response")).toEqual([]);
  });

  test("keep bodies off: results carry no response", async () => {
    engine();
    const id = openWith({ keepBodies: false });
    const run = await runToEnd(id);
    expect(run.keepBodies).toBe(false);
    expect(run.results.every((r) => r.response === undefined)).toBe(true);
    expect(run.results[0].status).toBe(200);
  });

  test("keep bodies on: each result keeps its response", async () => {
    engine();
    const id = openWith();
    const run = await runToEnd(id);
    expect(run.results[0].response?.body).toBe('{"ok":true}');
  });

  test("a data file that cannot be read starts no run", async () => {
    engine({ file: new Error("No such file") });
    const id = openWith({ dataFile: "/data/gone.csv" });
    await useStore.getState().startRun(id);
    // give a run that wrongly started a moment to send
    await new Promise((r) => setTimeout(r, 20));
    expect(sentUrls()).toEqual([]);
    // contract: "failure → notify, no run": the tab gets no running run
    expect(runOf(id)?.status === "running").toBe(false);
    expect(runOf(id)?.results.length ?? 0).toBe(0);
  });

  test("startRun while the tab already runs does nothing", async () => {
    engine({ hold: true });
    const id = openWith();
    const first = useStore.getState().startRun(id);
    await until(() => callsTo("send_request").length === 1);
    const runId = runOf(id)!.id;
    await useStore.getState().startRun(id);
    expect(runOf(id)!.id).toBe(runId);
    expect(callsTo("send_request")).toHaveLength(1);
    useStore.getState().stopRun(id);
    release();
    await first;
  });
});
