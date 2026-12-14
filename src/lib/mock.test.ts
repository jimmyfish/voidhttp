import { describe, expect, test } from "bun:test";
import "../test/tauri";
import type { Collection, Example, FolderNode, HttpResponse, MockHit, MockOutcome, RequestNode } from "../types";
import { newRequest } from "./model";
import { buildMockItems, hitsByRoute, MOCK_DEFAULTS, MOCK_HEADER, MOCK_LOG_MAX, mockBaseVar, mockConfigOf, mockPath, mockSettings, servedRoutes } from "./mock";

const req = (id: string, partial: Partial<RequestNode> = {}): RequestNode => ({
  ...newRequest({ id, name: id, url: `{{baseUrl}}/${id}` }),
  type: "request",
  ...partial,
});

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

const example = (id: string, name: string, res?: Partial<HttpResponse>): Example => ({
  id,
  name,
  savedAt: 0,
  request: newRequest({ id: `${id}-req` }),
  ...(res && { response: response(res) }),
  masked: [],
});

/**
 * Shop
 *   list       GET {{baseUrl}}/v1/customers, examples: Two (200), gRPC-ish one without response, Empty (200)
 *   Customers
 *     get      GET {{baseUrl}}/v1/customers/{{id}}?expand=1, examples: Found (200), Gone (404)
 *     Admin
 *       del    DELETE https://api.test/v1/customers/:id
 *   balance    GraphQL query Balance
 *   rpc        gRPC
 *   feed       WebSocket
 *   io         Socket.IO
 *   k          Kafka
 *   m          MQTT
 *   ps         Pub/Sub
 */
function fixture(mock?: Collection["mock"]): Collection {
  const list = req("list", {
    name: "List customers",
    url: "{{baseUrl}}/v1/customers",
    examples: [example("x-two", "Two", { body: "[1,2]" }), example("x-grpc", "No response"), example("x-empty", "Empty", { body: "[]" })],
  });
  const get = req("get", {
    name: "Get a customer",
    url: "{{baseUrl}}/v1/customers/{{id}}?expand=1",
    examples: [example("x-found", "Found", {}), example("x-gone", "Gone", { status: 404, statusText: "Not Found", body: '{"error":"gone"}' })],
  });
  const del = req("del", { name: "Delete customer", method: "DELETE", url: "https://api.test/v1/customers/:id" });
  const admin: FolderNode = { type: "folder", id: "admin", name: "Admin", children: [del] };
  const customers: FolderNode = { type: "folder", id: "customers", name: "Customers", children: [get, admin] };
  const balance = req("balance", { name: "Balance", method: "GQL", url: "{{baseUrl}}/graphql", gql: { query: "query Balance { balance }", variables: "" } });
  return {
    id: "c1",
    name: "Shop",
    variables: [],
    children: [
      list,
      customers,
      balance,
      req("rpc", { method: "GRPC", url: "localhost:50051" }),
      req("feed", { method: "WS", url: "ws://api.test/feed" }),
      req("io", { method: "SIO", url: "http://api.test" }),
      req("k", { method: "KAFKA", url: "localhost:9092" }),
      req("m", { method: "MQTT", url: "mqtt://localhost" }),
      req("ps", { method: "PUBSUB", url: "my-project" }),
    ],
    ...(mock && { mock }),
  };
}

const byId = <T extends { id: string }>(items: T[], id: string): T => items.find((i) => i.id === id)!;

describe("constants", () => {
  test("defaults, log cap and header name", () => {
    expect(MOCK_DEFAULTS).toEqual({ port: 4010, latencyMinMs: 40, latencyMaxMs: 180, errorRate: 0, errorStatus: 500, cors: true, lan: false, skip: [], picks: {} });
    expect(MOCK_LOG_MAX).toBe(1000);
    expect(MOCK_HEADER).toBe("x-mock-example");
  });
});

describe("mockConfigOf", () => {
  test("no collection or no mock: the defaults", () => {
    expect(mockConfigOf(undefined)).toEqual(MOCK_DEFAULTS);
    expect(mockConfigOf(fixture())).toEqual(MOCK_DEFAULTS);
  });

  test("saved settings override, the rest stay default", () => {
    const cfg = mockConfigOf(fixture({ port: 5000, errorRate: 25, cors: false, skip: ["get"], picks: { list: "x-empty" } }));
    expect(cfg).toEqual({ ...MOCK_DEFAULTS, port: 5000, errorRate: 25, cors: false, skip: ["get"], picks: { list: "x-empty" } });
  });

  test("skip and picks are not shared with the defaults", () => {
    const cfg = mockConfigOf(undefined);
    cfg.skip.push("x");
    cfg.picks.y = "z";
    expect(MOCK_DEFAULTS.skip).toEqual([]);
    expect(MOCK_DEFAULTS.picks).toEqual({});
  });
});

describe("mockPath", () => {
  test.each([
    ["{{baseUrl}}/v1/c/{{id}}?x=1", "/v1/c/:id"],
    ["{{baseUrl}}/v1/customers", "/v1/customers"],
    ["https://api.test/v1/customers", "/v1/customers"],
    ["https://h:1/a/:b", "/a/:b"],
    ["http://localhost:3000/a/b?q=1#frag", "/a/b"],
    ["{{baseUrl}}/users/:id", "/users/:id"],
    ["", "/"],
    ["{{baseUrl}}", "/"],
    ["https://api.test", "/"],
    ["https://api.test/", "/"],
    ["{{baseUrl}}/users/", "/users"],
  ])("%p -> %p", (url, path) => {
    expect(mockPath(url)).toBe(path);
  });
});

describe("mockBaseVar", () => {
  test("the variable most URLs start with", () => {
    expect(mockBaseVar(fixture())).toBe("baseUrl");
  });

  test("no URL starts with a variable: undefined", () => {
    const col: Collection = { id: "c", name: "C", variables: [], children: [req("a", { url: "https://api.test/a" })] };
    expect(mockBaseVar(col)).toBeUndefined();
  });

  test("the majority wins", () => {
    const col: Collection = {
      id: "c",
      name: "C",
      variables: [],
      children: [req("a", { url: "{{auth}}/a" }), req("b", { url: "{{api}}/b" }), req("c", { url: "{{api}}/c" })],
    };
    expect(mockBaseVar(col)).toBe("api");
  });
});

describe("buildMockItems", () => {
  test("every request in tree order, folders joined with ' / '", () => {
    const items = buildMockItems(fixture());
    expect(items.map((i) => i.id)).toEqual(["list", "get", "del", "balance", "rpc", "feed", "io", "k", "m", "ps"]);
    expect(items.map((i) => i.folder)).toEqual(["", "Customers", "Customers / Admin", "", "", "", "", "", "", ""]);
  });

  test("HTTP routes: name, method, path, examples in order; ones without a response are left out", () => {
    const items = buildMockItems(fixture());
    const list = byId(items, "list");
    expect(list).toMatchObject({ name: "List customers", requestMethod: "GET", method: "GET", path: "/v1/customers", enabled: true, pick: 0 });
    expect(list.live).toBeUndefined();
    expect(list.operation).toBeUndefined();
    expect(list.examples.map((e) => e.id)).toEqual(["x-two", "x-empty"]);
    expect(list.examples[0]).toEqual({
      id: "x-two",
      name: "Two",
      status: 200,
      statusText: "OK",
      headers: [{ key: "content-type", value: "application/json" }],
      body: "[1,2]",
      bodyEncoding: "utf8",
    });
    expect(byId(items, "get")).toMatchObject({ path: "/v1/customers/:id", method: "GET" });
    expect(byId(items, "get").examples.map((e) => [e.name, e.status])).toEqual([
      ["Found", 200],
      ["Gone", 404],
    ]);
    expect(byId(items, "del")).toMatchObject({ method: "DELETE", path: "/v1/customers/:id", examples: [] });
  });

  test("GraphQL goes out as POST with its operation", () => {
    const g = byId(buildMockItems(fixture()), "balance");
    expect(g).toMatchObject({ requestMethod: "GQL", method: "POST", path: "/graphql", operation: "Balance" });
    expect(g.live).toBeUndefined();
  });

  test("live kinds are labelled", () => {
    const items = buildMockItems(fixture());
    expect(Object.fromEntries(["rpc", "feed", "io", "k", "m", "ps"].map((id) => [id, byId(items, id).live]))).toEqual({
      rpc: "gRPC",
      feed: "WebSocket",
      io: "Socket.IO",
      k: "Kafka",
      m: "MQTT",
      ps: "Pub/Sub",
    });
  });

  test("skip turns a route off", () => {
    const items = buildMockItems(fixture({ skip: ["get"] }));
    expect(byId(items, "get").enabled).toBe(false);
    expect(byId(items, "list").enabled).toBe(true);
  });

  test("picks point at the example's index; a gone or missing pick is 0", () => {
    const items = buildMockItems(fixture({ picks: { list: "x-empty", get: "x-deleted" } }));
    expect(byId(items, "list").pick).toBe(1);
    expect(byId(items, "get").pick).toBe(0);
    expect(byId(items, "del").pick).toBe(0);
  });

  test("an explicit config beats the collection's", () => {
    const col = fixture({ skip: ["get"] });
    const items = buildMockItems(col, { ...mockConfigOf(col), skip: [] });
    expect(byId(items, "get").enabled).toBe(true);
  });
});

describe("servedRoutes", () => {
  test("drops the live ones and keeps order", () => {
    const served = servedRoutes(buildMockItems(fixture()));
    expect(served.map((r) => r.id)).toEqual(["list", "get", "del", "balance"]);
    expect(served.every((r) => r.live === undefined)).toBe(true);
  });
});

describe("mockSettings", () => {
  test("the server's settings out of a config", () => {
    expect(mockSettings(MOCK_DEFAULTS)).toEqual({ cors: true, latencyMinMs: 40, latencyMaxMs: 180, errorRate: 0, errorStatus: 500 });
    const cfg = { ...MOCK_DEFAULTS, cors: false, latencyMinMs: 0, latencyMaxMs: 10, errorRate: 50, errorStatus: 503 };
    expect(mockSettings(cfg)).toEqual({ cors: false, latencyMinMs: 0, latencyMaxMs: 10, errorRate: 50, errorStatus: 503 });
  });

  test("carries only the server's fields", () => {
    expect(Object.keys(mockSettings(MOCK_DEFAULTS)).sort()).toEqual(["cors", "errorRate", "errorStatus", "latencyMaxMs", "latencyMinMs"]);
  });
});

describe("hitsByRoute", () => {
  const hit = (seq: number, outcome: MockOutcome, routeId?: string): MockHit => ({
    seq,
    at: 0,
    method: "GET",
    path: "/x",
    ...(routeId && { routeId }),
    outcome,
    byHeader: false,
    status: 200,
    statusText: "OK",
    elapsedMs: 1,
    requestHeaders: [],
    requestBody: "",
    requestBodyEncoding: "utf8",
    responseHeaders: [],
    responseBody: "",
    responseBodyEncoding: "utf8",
  });

  test("ok, inject and noex count; miss and off don't", () => {
    const log = [hit(1, "ok", "a"), hit(2, "inject", "a"), hit(3, "noex", "b"), hit(4, "off", "c"), hit(5, "miss"), hit(6, "ok", "a")];
    expect(hitsByRoute(log)).toEqual({ a: 3, b: 1 });
  });

  test("an empty log counts nothing", () => {
    expect(hitsByRoute([])).toEqual({});
  });
});
