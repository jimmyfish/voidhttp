import { describe, expect, test } from "bun:test";
import { onInvoke } from "../test/tauri";
import type { Collection, FolderNode, RequestDef, RequestNode, RunResult, RunState } from "../types";
import { newRequest } from "./model";
import {
  isRunnable,
  notRunKind,
  parseDataFile,
  readDataFile,
  resultPassed,
  runnableIds,
  RUNNER_DEFAULTS,
  runnerConfigOf,
  runnerItems,
  runnerName,
  runSummary,
  variablesUsed,
  withDefaults,
} from "./runner";

const req = (id: string, partial: Partial<RequestNode> = {}): RequestNode => ({ ...newRequest({ id, name: id, url: `https://api.test/${id}` }), type: "request", ...partial });
const gql = (id: string, query: string) => req(id, { method: "GQL", gql: { query, variables: "" } });

/**
 * Shop
 *   a            GET
 *   Outer
 *     b          GET
 *     Inner
 *       c        GET
 *       ws       WebSocket
 *     d          GET
 *   e            GraphQL query
 *   sub          GraphQL subscription
 */
function fixture(): Collection {
  const inner: FolderNode = { type: "folder", id: "inner", name: "Inner", children: [req("c"), req("ws", { method: "WS", url: "ws://api.test/live" })] };
  const outer: FolderNode = { type: "folder", id: "outer", name: "Outer", children: [req("b"), inner, req("d")] };
  return {
    id: "c1",
    name: "Shop",
    variables: [],
    children: [req("a"), outer, gql("e", "query Me { me { id } }"), gql("sub", "subscription Ticks { tick }")],
  };
}

const ids = (items: { nodeId: string }[]) => items.map((i) => i.nodeId);

describe("runnerItems", () => {
  test("a collection lists every request in tree order, through nested folders", () => {
    const items = runnerItems([fixture()], { collectionId: "c1" }, {});
    expect(ids(items)).toEqual(["a", "b", "c", "ws", "d", "e", "sub"]);
    expect(items.map((i) => i.request.id)).toEqual(["a", "b", "c", "ws", "d", "e", "sub"]);
  });

  test("folder is the trail of folders, ' / ' between them, '' at the top", () => {
    const items = runnerItems([fixture()], { collectionId: "c1" }, {});
    const folder = Object.fromEntries(items.map((i) => [i.nodeId, i.folder]));
    expect(folder).toEqual({ a: "", b: "Outer", c: "Outer / Inner", ws: "Outer / Inner", d: "Outer", e: "", sub: "" });
  });

  test("a folder lists only its own subtree", () => {
    const items = runnerItems([fixture()], { collectionId: "c1", folderId: "outer" }, {});
    expect(ids(items)).toEqual(["b", "c", "ws", "d"]);
    // contract: RunResult.folder says "between the run's collection and the request"; whether a folder run
    // starts the trail at the collection ("Outer / Inner") or at the run's folder ("Inner") is left open
    expect(items.find((i) => i.nodeId === "c")!.folder.endsWith("Inner")).toBe(true);
  });

  test("an unknown collection or folder lists nothing", () => {
    expect(runnerItems([fixture()], { collectionId: "nope" }, {})).toEqual([]);
    expect(runnerItems([fixture()], { collectionId: "c1", folderId: "nope" }, {})).toEqual([]);
  });

  test("config.order comes first; unknown ids are ignored and the rest follow in tree order", () => {
    const items = runnerItems([fixture()], { collectionId: "c1" }, { order: ["e", "zzz", "c", "a"] });
    expect(ids(items)).toEqual(["e", "c", "a", "b", "ws", "d", "sub"]);
  });

  test("in a folder, ordered ids outside its subtree are ignored", () => {
    const items = runnerItems([fixture()], { collectionId: "c1", folderId: "outer" }, { order: ["d", "a", "b"] });
    expect(ids(items)).toEqual(["d", "b", "c", "ws"]);
  });

  test("runnable and kind say what will not run", () => {
    const items = runnerItems([fixture()], { collectionId: "c1" }, {});
    const by = Object.fromEntries(items.map((i) => [i.nodeId, i]));
    expect(by.a.runnable).toBe(true);
    expect(by.a.kind).toBeUndefined();
    expect(by.e.runnable).toBe(true);
    expect(by.ws.runnable).toBe(false);
    expect(by.ws.kind).toBe("WebSocket");
    expect(by.sub.runnable).toBe(false);
    expect(by.sub.kind).toBe("GraphQL subscription");
  });
});

describe("runnableIds", () => {
  test("runnable requests that are not skipped, in item order", () => {
    const config = { skip: ["b"], order: ["d", "a"] };
    const items = runnerItems([fixture()], { collectionId: "c1" }, config);
    expect(runnableIds(items, config)).toEqual(["d", "a", "c", "e"]);
  });

  test("nothing skipped: every HTTP and GraphQL query", () => {
    const items = runnerItems([fixture()], { collectionId: "c1" }, {});
    expect(runnableIds(items, {})).toEqual(["a", "b", "c", "d", "e"]);
  });

  test("skipping an id that is not there changes nothing", () => {
    const items = runnerItems([fixture()], { collectionId: "c1" }, {});
    expect(runnableIds(items, { skip: ["gone"] })).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("isRunnable / notRunKind", () => {
  const live: [string, Partial<RequestDef>, string][] = [
    ["WebSocket", { method: "WS", url: "ws://x" }, "WebSocket"],
    ["Socket.IO", { method: "SIO", url: "http://x" }, "Socket.IO"],
    ["gRPC", { method: "GRPC", url: "localhost:50051" }, "gRPC"],
    ["Kafka", { method: "KAFKA", url: "localhost:9092" }, "Kafka"],
    ["MQTT", { method: "MQTT", url: "mqtt://x" }, "MQTT"],
    ["Pub/Sub", { method: "PUBSUB", url: "my-project" }, "Pub/Sub"],
    ["GraphQL subscription", { method: "GQL", gql: { query: "subscription S { tick }", variables: "" } }, "GraphQL subscription"],
  ];

  for (const [label, partial, kind] of live) {
    test(`${label} does not run and says "${kind}"`, () => {
      const r = newRequest(partial);
      expect(isRunnable(r)).toBe(false);
      expect(notRunKind(r)).toBe(kind);
    });
  }

  test("HTTP methods, GraphQL queries and mutations run", () => {
    for (const r of [
      newRequest({ method: "GET" }),
      newRequest({ method: "POST" }),
      newRequest({ method: "DELETE" }),
      newRequest({ method: "GQL", gql: { query: "query Q { a }", variables: "" } }),
      newRequest({ method: "GQL", gql: { query: "mutation M { a }", variables: "" } }),
    ]) {
      expect(isRunnable(r)).toBe(true);
      expect(notRunKind(r)).toBeUndefined();
    }
  });

  test("a GraphQL document with a query and a subscription runs when the query is picked", () => {
    const query = "query Q { a }\nsubscription S { tick }";
    expect(isRunnable(newRequest({ method: "GQL", gql: { query, variables: "", operation: "Q" } }))).toBe(true);
    expect(isRunnable(newRequest({ method: "GQL", gql: { query, variables: "", operation: "S" } }))).toBe(false);
  });
});

describe("runnerConfigOf / withDefaults / runnerName", () => {
  const withRunners = (): Collection => ({ ...fixture(), runners: { "": { iterations: 3 }, outer: { delayMs: 250, skip: ["b"] } } });

  test("the collection reads key '', a folder its own id", () => {
    expect(runnerConfigOf([withRunners()], { collectionId: "c1" })).toEqual({ iterations: 3 });
    expect(runnerConfigOf([withRunners()], { collectionId: "c1", folderId: "outer" })).toEqual({ delayMs: 250, skip: ["b"] });
  });

  test("{} when nothing is saved", () => {
    expect(runnerConfigOf([fixture()], { collectionId: "c1" })).toEqual({});
    expect(runnerConfigOf([withRunners()], { collectionId: "c1", folderId: "inner" })).toEqual({});
    expect(runnerConfigOf([fixture()], { collectionId: "gone" })).toEqual({});
  });

  test("RUNNER_DEFAULTS are the decided defaults", () => {
    expect(RUNNER_DEFAULTS).toEqual({ iterations: 1, delayMs: 0, stopOnFailure: false, keepVariables: true, keepBodies: true });
  });

  test("withDefaults fills what is missing and keeps what is set", () => {
    expect(withDefaults({})).toEqual({ iterations: 1, delayMs: 0, stopOnFailure: false, keepVariables: true, keepBodies: true });
    const c = withDefaults({ iterations: 4, keepVariables: false, order: ["a"], skip: ["b"], dataFile: "/tmp/x.csv" });
    expect(c).toEqual({
      iterations: 4,
      delayMs: 0,
      stopOnFailure: false,
      keepVariables: false,
      keepBodies: true,
      order: ["a"],
      skip: ["b"],
      dataFile: "/tmp/x.csv",
    });
  });

  test("withDefaults keeps false and 0 as set", () => {
    const c = withDefaults({ keepBodies: false, delayMs: 0, stopOnFailure: true });
    expect(c.keepBodies).toBe(false);
    expect(c.delayMs).toBe(0);
    expect(c.stopOnFailure).toBe(true);
  });

  test("runnerName is the collection's or folder's name; undefined when gone", () => {
    expect(runnerName([fixture()], { collectionId: "c1" })).toBe("Shop");
    expect(runnerName([fixture()], { collectionId: "c1", folderId: "inner" })).toBe("Inner");
    expect(runnerName([fixture()], { collectionId: "c1", folderId: "missing" })).toBeUndefined();
    expect(runnerName([fixture()], { collectionId: "gone" })).toBeUndefined();
  });
});

describe("parseDataFile: CSV", () => {
  test("first row names the columns, each next row is one iteration", () => {
    expect(parseDataFile("email,amount\nann@x.test,10\nbob@x.test,20\n", "/d/customers.csv")).toEqual({
      columns: ["email", "amount"],
      rows: [
        { email: "ann@x.test", amount: "10" },
        { email: "bob@x.test", amount: "20" },
      ],
    });
  });

  test("quoted fields: escaped quotes, a comma and a newline inside", () => {
    const text = 'name,note\n"Ann ""A"" Lee","a, b"\n"Bob","line1\nline2"\n';
    expect(parseDataFile(text, "x.csv").rows).toEqual([
      { name: 'Ann "A" Lee', note: "a, b" },
      { name: "Bob", note: "line1\nline2" },
    ]);
  });

  test("CRLF line ends and a byte order mark", () => {
    const d = parseDataFile("﻿id,amount\r\n1,10\r\n2,20\r\n", "x.csv");
    expect(d.columns).toEqual(["id", "amount"]);
    expect(d.rows).toEqual([
      { id: "1", amount: "10" },
      { id: "2", amount: "20" },
    ]);
  });

  test("trailing blank lines are not rows", () => {
    expect(parseDataFile("a\n1\n\n\n", "x.csv").rows).toEqual([{ a: "1" }]);
    expect(parseDataFile("a\r\n1\r\n\r\n", "x.csv").rows).toEqual([{ a: "1" }]);
  });

  test("the last row needs no line end", () => {
    expect(parseDataFile("a,b\n1,2", "x.csv").rows).toEqual([{ a: "1", b: "2" }]);
  });

  test("a short row is padded with empty values", () => {
    expect(parseDataFile("a,b,c\n1\n", "x.csv").rows).toEqual([{ a: "1", b: "", c: "" }]);
  });

  test("a row longer than the header is an error", () => {
    expect(() => parseDataFile("a,b\n1,2,3\n", "x.csv")).toThrow();
  });

  test("an empty or repeated column name is an error", () => {
    expect(() => parseDataFile("a,,c\n1,2,3\n", "x.csv")).toThrow();
    expect(() => parseDataFile("a,a\n1,2\n", "x.csv")).toThrow();
  });

  test("a header and no rows is an error, and so is an empty file", () => {
    expect(() => parseDataFile("a,b\n", "x.csv")).toThrow();
    expect(() => parseDataFile("a,b\n\n\n", "x.csv")).toThrow();
    expect(() => parseDataFile("", "x.csv")).toThrow();
  });

  test("errors are Errors with a message", () => {
    let caught: unknown;
    try {
      parseDataFile("a,b\n1,2,3\n", "x.csv");
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message.length).toBeGreaterThan(0);
  });
});

describe("parseDataFile: JSON", () => {
  test("an array of objects; columns are the union of keys in first-seen order", () => {
    const d = parseDataFile('[{"a":"x","b":"y"},{"c":"z","a":"w"}]', "/d/rows.json");
    expect(d.columns).toEqual(["a", "b", "c"]);
    expect(d.rows).toHaveLength(2);
    expect(d.rows[0]).toMatchObject({ a: "x", b: "y" });
    expect(d.rows[1]).toMatchObject({ a: "w", c: "z" });
  });

  test("numbers, booleans and objects become text", () => {
    const d = parseDataFile('[{"n":42,"f":1.5,"t":true,"no":false,"o":{"k":1},"l":[1,2]}]', "rows.json");
    expect(d.rows[0]).toMatchObject({ n: "42", f: "1.5", t: "true", no: "false", o: '{"k":1}', l: "[1,2]" });
  });

  test("null becomes empty text", () => {
    // contract: a null value reads as "" (no value), not the text "null"
    expect(parseDataFile('[{"a":null}]', "rows.json").rows[0].a).toBe("");
  });

  test("anything but an array of objects is an error", () => {
    expect(() => parseDataFile('{"a":1}', "rows.json")).toThrow();
    expect(() => parseDataFile('"text"', "rows.json")).toThrow();
    expect(() => parseDataFile("not json", "rows.json")).toThrow();
  });

  test("an empty array is an error", () => {
    expect(() => parseDataFile("[]", "rows.json")).toThrow();
  });

  test("a file that is neither .csv nor .json is an error", () => {
    expect(() => parseDataFile("a\n1\n", "/d/data.txt")).toThrow();
    expect(() => parseDataFile('[{"a":1}]', "/d/data")).toThrow();
  });
});

describe("readDataFile", () => {
  test("reads the file through the Rust side and parses it by its extension", async () => {
    onInvoke((cmd) => (cmd === "read_text_file" ? "amount\n100\n200\n" : undefined));
    expect(await readDataFile("/d/amounts.csv")).toEqual({ columns: ["amount"], rows: [{ amount: "100" }, { amount: "200" }] });
  });
});

describe("variablesUsed", () => {
  test("counts each variable once per request that uses it, wherever it sits", () => {
    const r1 = newRequest({
      url: "{{base}}/pay?amount={{amount}}&again={{amount}}&id={{$guid}}",
      headers: [{ id: "h", key: "X-Token", value: "{{token}}", enabled: true }],
      body: { mode: "json", raw: '{"amount": {{amount}}, "note": "{{note}}"}', form: [], multipart: [] },
      auth: { type: "bearer", token: "{{secret}}" },
      scripts: { pre: 'const e = pm.iterationData.get("email");' },
    });
    const r2 = newRequest({
      url: "{{base}}/users",
      scripts: { post: 'pm.test("mail", () => pm.expect(pm.iterationData.get("email")).to.be.ok);' },
    });
    const used = variablesUsed([r1, r2]);
    expect(used.get("base")).toBe(2);
    expect(used.get("amount")).toBe(1);
    expect(used.get("token")).toBe(1);
    expect(used.get("note")).toBe(1);
    expect(used.get("secret")).toBe(1);
    expect(used.get("email")).toBe(2);
  });

  test("dynamic $ variables are not counted", () => {
    const used = variablesUsed([newRequest({ url: "https://x/{{$guid}}?t={{$timestamp}}&n={{$randomInt}}" })]);
    expect([...used.keys()].some((k) => k.startsWith("$"))).toBe(false);
    expect(used.size).toBe(0);
  });

  test("no requests, no variables", () => {
    expect(variablesUsed([]).size).toBe(0);
  });
});

describe("resultPassed", () => {
  test("no error, no script error, no failed test: passed", () => {
    expect(resultPassed({ tests: [] })).toBe(true);
    expect(resultPassed({ tests: [{ name: "ok", passed: true }] })).toBe(true);
  });

  test("an error fails it", () => {
    expect(resultPassed({ tests: [], error: "Connection refused" })).toBe(false);
  });

  test("a script error fails it", () => {
    expect(resultPassed({ tests: [{ name: "ok", passed: true }], scriptError: { src: "post", name: "TypeError", message: "x is undefined" } })).toBe(false);
  });

  test("one failed test fails it", () => {
    expect(resultPassed({ tests: [{ name: "ok", passed: true }, { name: "currency", passed: false, error: "expected 'EUR'" }] })).toBe(false);
  });

  test("a skipped test does not fail it", () => {
    // prelude.js reports pm.test.skip as { passed: true, skipped: true }
    expect(resultPassed({ tests: [{ name: "later", passed: true, skipped: true }] })).toBe(true);
  });
});

describe("runSummary", () => {
  const result = (nodeId: string, partial: Partial<RunResult> = {}): RunResult => ({
    iteration: 1,
    nodeId,
    name: nodeId,
    method: "GET",
    folder: "",
    status: 200,
    elapsedMs: 10,
    tests: [],
    logs: [],
    passed: true,
    ...partial,
  });
  const run = (partial: Partial<RunState>): RunState => ({
    id: "run1",
    status: "done",
    startedAt: 1000,
    plan: [],
    iterations: 1,
    keepBodies: true,
    results: [],
    ...partial,
  });

  test("passed and failed count the results; nothing left unsent when done", () => {
    const s = runSummary(
      run({
        plan: [
          { iteration: 1, nodeId: "a" },
          { iteration: 1, nodeId: "b" },
          { iteration: 1, nodeId: "c" },
        ],
        results: [result("a"), result("b", { passed: false, error: "boom" }), result("c")],
        endedAt: 1030,
      }),
    );
    expect(s).toMatchObject({ passed: 2, failed: 1, notSent: 0 });
  });

  test("a stopped run counts what it never sent", () => {
    const s = runSummary(
      run({
        status: "stopped",
        stopReason: "user",
        plan: [
          { iteration: 1, nodeId: "a" },
          { iteration: 1, nodeId: "b" },
          { iteration: 2, nodeId: "a" },
          { iteration: 2, nodeId: "b" },
        ],
        results: [result("a")],
        endedAt: 1010,
      }),
    );
    expect(s).toMatchObject({ passed: 1, failed: 0, notSent: 3 });
  });

  test("totalMs adds up the sends", () => {
    // contract: the preview sums each result's time (plus delays); endedAt - startedAt is set to the same 30 ms
    // here so either reading of "total" agrees
    const s = runSummary(
      run({
        plan: [
          { iteration: 1, nodeId: "a" },
          { iteration: 1, nodeId: "b" },
        ],
        results: [result("a", { elapsedMs: 12 }), result("b", { elapsedMs: 18 })],
        startedAt: 1000,
        endedAt: 1030,
      }),
    );
    expect(s.totalMs).toBe(30);
  });

  test("an empty run is all zero", () => {
    expect(runSummary(run({ endedAt: 1000 }))).toEqual({ passed: 0, failed: 0, notSent: 0, totalMs: 0 });
  });
});
