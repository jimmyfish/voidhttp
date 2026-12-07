import { describe, expect, test } from "bun:test";
import { callsTo, onInvoke } from "../test/tauri";
import { applyVarOps, hasScript, runScript, withScriptRequest, type ScriptContext, type ScriptOutput } from "./script";
import type { GrpcResult, HttpResponse, KV, RequestDef } from "../types";
import { newRequest } from "./model";

const kv = (key: string, value: string, enabled = true): KV => ({ id: `${key}-${value}`, key, value, enabled });

const request = (partial: Partial<RequestDef> = {}): RequestDef =>
  newRequest({
    name: "Create order",
    method: "POST",
    url: "https://api.test/orders",
    headers: [kv("X-On", "1"), kv("X-Off", "0", false), kv("", "no key")],
    body: { mode: "json", raw: '{"a":1}', form: [], multipart: [] },
    ...partial,
  });

const response = (partial: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 201,
  statusText: "Created",
  httpVersion: "HTTP/2",
  url: "https://api.test/orders",
  headers: [{ key: "x", value: "y" }],
  body: '{"id":1}',
  bodyEncoding: "utf8",
  size: 8,
  elapsedMs: 42,
  ...partial,
});

const done: ScriptOutput = { tests: [], logs: [], vars: [], locals: {}, error: null };

/** Runs a script and hands back what was sent to run_script. */
async function inputOf(phase: "pre" | "post", ctx: Omit<ScriptContext, "inCollection"> & { inCollection?: boolean }) {
  onInvoke(() => done);
  await runScript(phase, "code()", { inCollection: false, ...ctx });
  const [call] = callsTo("run_script");
  expect(call.code).toBe("code()");
  return call.input;
}

describe("hasScript", () => {
  test("blank and missing scripts don't count", () => {
    expect(hasScript(undefined)).toBe(false);
    expect(hasScript(" \n\t")).toBe(false);
    expect(hasScript("x")).toBe(true);
  });
});

describe("runScript input", () => {
  test("a pre-request script gets the request with only enabled, named headers and no response", async () => {
    const input = await inputOf("pre", { request: request(), requestId: "r1" });
    expect(input).toMatchObject({ phase: "pre", requestName: "Create order", requestId: "r1", inCollection: false, locals: {} });
    expect(input.request).toEqual({ method: "POST", url: "https://api.test/orders", headers: [{ key: "X-On", value: "1" }], body: { raw: '{"a":1}' } });
    expect(input.response).toBeUndefined();
    expect(input.grpc).toBeUndefined();
  });

  test("a body a script can't read as text goes as null", async () => {
    const input = await inputOf("pre", { request: request({ body: { mode: "form", raw: "ignored", form: [], multipart: [] } }) });
    expect(input.request.body).toBeNull();
  });

  test("variables go as name to value, enabled rows only; no environment is null", async () => {
    const input = await inputOf("pre", {
      request: request(),
      environment: { id: "e", name: "Dev", variables: [kv("a", "1"), kv("b", "2", false)] },
      collectionVariables: [kv("c", "3")],
      globals: [kv("g", "4")],
      appGlobals: [kv("ag", "5"), kv("", "x")],
      inCollection: true,
      locals: { l: "6" },
    });
    expect(input.environment).toEqual({ name: "Dev", values: { a: "1" } });
    expect(input.collectionVariables).toEqual({ c: "3" });
    expect(input.globals).toEqual({ g: "4" });
    expect(input.appGlobals).toEqual({ ag: "5" });
    expect(input.inCollection).toBe(true);
    expect(input.locals).toEqual({ l: "6" });
    const none = await inputOf("pre", { request: request() });
    expect(none.environment).toBeNull();
    expect(none.collectionVariables).toEqual({});
  });

  test("a post-response script gets the HTTP response", async () => {
    const input = await inputOf("post", { request: request(), response: response() });
    expect(input.response).toEqual({ code: 201, status: "Created", headers: [{ key: "x", value: "y" }], body: '{"id":1}', bodyTruncated: false, responseTime: 42, size: 8 });
  });

  test("a binary response body is not handed to the script", async () => {
    const input = await inputOf("post", { request: request(), response: response({ bodyEncoding: "base64", body: "AAAA" }) });
    expect(input.response.body).toBe("");
    expect(input.response.bodyTruncated).toBe(false);
  });

  test("a body over 8 MB is cut and marked truncated", async () => {
    const big = "x".repeat((8 << 20) + 10);
    const input = await inputOf("post", { request: request(), response: response({ body: big }) });
    expect(input.response.body).toHaveLength(8 << 20);
    expect(input.response.bodyTruncated).toBe(true);
  });

  test("a gRPC call: status, metadata, the first received message as the body and every received one beside it", async () => {
    const result: GrpcResult = {
      startedAt: 5,
      stream: "server",
      tls: true,
      headers: [{ key: "content-type", value: "application/grpc" }],
      messages: [
        { dir: "out", json: '{"q":1}', size: 7, atMs: 0 },
        { dir: "in", json: '{"n":1}', size: 7, atMs: 3 },
        { dir: "in", json: '{"n":2}', size: 7, atMs: 4 },
      ],
      dropped: 2,
      end: { code: 5, status: "NOT_FOUND", message: "nope", trailers: [{ key: "t", value: "1" }], elapsedMs: 30 },
    };
    const input = await inputOf("post", { request: request({ method: "GRPC" }), grpc: { methodPath: "shop.Orders.Get", result } });
    expect(input.grpc).toEqual({ methodPath: "shop.Orders.Get", startedAt: 5 });
    expect(input.response).toEqual({
      code: 5,
      status: "NOT_FOUND",
      headers: [{ key: "content-type", value: "application/grpc" }],
      body: '{"n":1}',
      bodyTruncated: false,
      responseTime: 30,
      size: 14,
      grpc: {
        trailers: [{ key: "t", value: "1" }],
        messages: [
          { json: '{"n":1}', atMs: 3 },
          { json: '{"n":2}', atMs: 4 },
        ],
        message: "nope",
        dropped: 2,
      },
    });
  });

  test("a gRPC call still running gives a pre-request script no response", async () => {
    const result: GrpcResult = { startedAt: 0, stream: "unary", tls: false, headers: [], messages: [] };
    const input = await inputOf("pre", { request: request({ method: "GRPC" }), grpc: { methodPath: "a.B.C", result } });
    expect(input.response).toBeUndefined();
  });

  test("when the sandbox itself fails the error comes back as the script's", async () => {
    onInvoke(() => {
      throw "QuickJS out of memory";
    });
    const out = await runScript("pre", "x", { request: request(), inCollection: false });
    expect(out).toEqual({ tests: [], logs: [], vars: [], locals: {}, error: { name: "Error", message: "QuickJS out of memory" } });
  });
});

describe("withScriptRequest", () => {
  const out = { method: "PUT", url: "https://other.test", headers: [{ key: "A", value: "1" }], body: { raw: "new" } };

  test("no change from the script keeps the request", () => {
    const r = request();
    expect(withScriptRequest(r, undefined)).toBe(r);
  });

  test("method, address, headers and a text body come from the script", () => {
    const next = withScriptRequest(request(), out);
    expect(next.method).toBe("PUT");
    expect(next.url).toBe("https://other.test");
    expect(next.headers.map(({ key, value, enabled }) => ({ key, value, enabled }))).toEqual([{ key: "A", value: "1", enabled: true }]);
    expect(next.body.raw).toBe("new");
    expect(next.body.mode).toBe("json");
  });

  test("a gRPC request stays gRPC", () => {
    expect(withScriptRequest(request({ method: "GRPC" }), out).method).toBe("GRPC");
  });

  test("a body the script can't rewrite stays as it was", () => {
    const form = request({ body: { mode: "form", raw: "", form: [kv("f", "1")], multipart: [] } });
    expect(withScriptRequest(form, out).body).toEqual(form.body);
    expect(withScriptRequest(request(), { ...out, body: null }).body.raw).toBe('{"a":1}');
  });
});

describe("applyVarOps", () => {
  const rows = [kv("a", "1"), kv("b", "off", false), kv("b", "on"), kv("c", "3", false)];

  test("set changes the enabled row of that name", () => {
    const next = applyVarOps(rows, [{ scope: "environment", op: "set", key: "b", value: "new" }]);
    expect(next.map((r) => [r.key, r.value, r.enabled])).toEqual([
      ["a", "1", true],
      ["b", "off", false],
      ["b", "new", true],
      ["c", "3", false],
    ]);
  });

  test("set on a name only a disabled row has turns that row on", () => {
    const next = applyVarOps(rows, [{ scope: "environment", op: "set", key: "c", value: "x" }]);
    expect(next[3]).toMatchObject({ key: "c", value: "x", enabled: true });
  });

  test("set on a new name adds a row; a missing value is empty", () => {
    const next = applyVarOps(rows, [{ scope: "globals", op: "set", key: "d" }]);
    expect(next).toHaveLength(5);
    expect(next[4]).toMatchObject({ key: "d", value: "", enabled: true });
  });

  test("unset removes every row of the name; clear empties the table; ops apply in order", () => {
    expect(applyVarOps(rows, [{ scope: "environment", op: "unset", key: "b" }]).map((r) => r.key)).toEqual(["a", "c"]);
    const next = applyVarOps(rows, [
      { scope: "environment", op: "clear" },
      { scope: "environment", op: "set", key: "z", value: "26" },
    ]);
    expect(next.map((r) => [r.key, r.value])).toEqual([["z", "26"]]);
  });

  test("the input table is not changed", () => {
    const copy = structuredClone(rows);
    applyVarOps(rows, [{ scope: "environment", op: "set", key: "a", value: "changed" }]);
    expect(rows).toEqual(copy);
  });
});
