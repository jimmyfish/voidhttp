import { describe, expect, test } from "bun:test";
import { changesOf } from "./changes";
import { newRequest, toRequestDef } from "./model";
import type { Assertion, Collection, FolderNode, GrpcDef, Inherited, KV, RequestDef, RequestNode, RequestTab, SettingsTab } from "../types";

const kv = (key: string, value: string, id = `${key}=${value}`): KV => ({ id, key, value, enabled: true });
const grpcDef = (partial: Partial<GrpcDef> = {}): GrpcDef => ({ service: "shop.v1.Shop", method: "GetUser", tls: false, source: "reflection", protoFiles: [], importPaths: [], ...partial });
const assertion = (id: string): Assertion => ({ id, enabled: true, target: "status", path: "", rule: "eq", value: "200" });

/**
 * Shop (bearer {{token}}, X-Col)
 *   Users folder (X-Folder)
 *     Get user: GET https://api.test/users/:id?page=1, X-Own
 *   Stream: a gRPC call
 *   Chat: a WebSocket
 */
function fixture() {
  const r1: RequestNode = {
    ...newRequest({
      id: "r1",
      name: "Get user",
      url: "https://api.test/users/:id?page=1",
      params: [kv("page", "1")],
      pathVars: [kv("id", "42")],
      headers: [kv("X-Own", "own")],
      body: { mode: "json", raw: '{"a":1}', form: [], multipart: [] },
    }),
    type: "request",
  };
  const g1: RequestNode = { ...newRequest({ id: "g1", name: "Stream", method: "GRPC", url: "localhost:50051", grpc: grpcDef(), body: { mode: "json", raw: "{}", form: [], multipart: [] } }), type: "request" };
  const w1: RequestNode = { ...newRequest({ id: "w1", name: "Chat", method: "WS", url: "wss://chat.test", ws: { subprotocols: [], pingSec: 0 } }), type: "request" };
  const folder: FolderNode = { type: "folder", id: "f1", name: "Users", headers: [kv("X-Folder", "f")], children: [r1] };
  const col: Collection = { id: "c1", name: "Shop", variables: [], auth: { type: "bearer", token: "{{token}}" }, headers: [kv("X-Col", "col")], children: [folder, g1, w1] };
  return { col, collections: [col], r1, g1, w1 };
}

/** A tab of the saved request `node`, with `patch` typed into it. */
function editedTab(node: RequestNode, patch: Partial<RequestDef> = {}): RequestTab {
  return { kind: "request", id: "t1", dirty: true, request: { ...toRequestDef(node), ...patch }, savedRef: { collectionId: "c1", nodeId: node.id } };
}

const labels = (list: { label: string }[]) => list.map((c) => c.label);

describe("changesOf: a saved request", () => {
  test("a tab that matches its saved request has no changes", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1), collections)).toEqual([]);
  });

  test("row ids are ignored: the same rows typed again are no change", () => {
    const { collections, r1 } = fixture();
    const tab = editedTab(r1, { headers: [kv("X-Own", "own", "new-id")], params: [kv("page", "1", "other-id")] });
    expect(changesOf(tab, collections)).toEqual([]);
  });

  test("a blank row added is no change", () => {
    const { collections, r1 } = fixture();
    const tab = editedTab(r1, { headers: [...r1.headers, { id: "blank", key: "", value: "", enabled: true }] });
    expect(changesOf(tab, collections)).toEqual([]);
  });

  test("a new name is a Name change", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1, { name: "Fetch user" }), collections)).toEqual([{ label: "Name" }]);
  });

  test("method and URL are listed in that order", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1, { url: "https://api.test/v2/users/:id", method: "POST" }), collections)).toEqual([{ label: "Method" }, { label: "URL" }]);
  });

  test("editing one header's value counts one header", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1, { headers: [kv("X-Own", "changed")] }), collections)).toEqual([{ label: "Headers", count: 1 }]);
  });

  test("adding two params counts two", () => {
    const { collections, r1 } = fixture();
    const tab = editedTab(r1, { params: [...r1.params, kv("sort", "name"), kv("limit", "10")] });
    expect(changesOf(tab, collections)).toEqual([{ label: "Params", count: 2 }]);
  });

  test("removing a header counts it", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1, { headers: [] }), collections)).toEqual([{ label: "Headers", count: 1 }]);
  });

  test("a changed path variable is a Path variables change", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1, { pathVars: [kv("id", "7")] }), collections)).toEqual([{ label: "Path variables", count: 1 }]);
  });

  test("an HTTP body change is a Body change", () => {
    const { collections, r1 } = fixture();
    const tab = editedTab(r1, { body: { ...r1.body, raw: '{"a":2}' } });
    expect(changesOf(tab, collections)).toEqual([{ label: "Body" }]);
  });

  test("auth set on the request is an Auth change", () => {
    const { collections, r1 } = fixture();
    expect(changesOf(editedTab(r1, { auth: { type: "basic", username: "ann", password: "pw" } }), collections)).toEqual([{ label: "Auth" }]);
  });

  test("scripts, assertions, description and options each have their own row", () => {
    const { collections, r1 } = fixture();
    const tab = editedTab(r1, {
      scripts: { pre: "pm.environment.set('x', 1)" },
      assertions: [assertion("a1")],
      description: "Looks up one user",
      options: { timeoutMs: 500 },
    });
    expect(changesOf(tab, collections)).toEqual([{ label: "Scripts" }, { label: "Assert", count: 1 }, { label: "Description" }, { label: "Settings" }]);
  });

  test("several changes come back in the order of the request's tabs", () => {
    const { collections, r1 } = fixture();
    const tab = editedTab(r1, {
      description: "New",
      auth: { type: "none" },
      headers: [...r1.headers, kv("X-Two", "2")],
      url: "https://api.test/users/:id?page=2",
      name: "Renamed",
    });
    expect(labels(changesOf(tab, collections))).toEqual(["Name", "URL", "Headers", "Auth", "Description"]);
  });

  test("a gRPC request's body is its Message, and its call settings are gRPC", () => {
    const { collections, g1 } = fixture();
    const tab = editedTab(g1, { body: { ...g1.body, raw: '{"id":1}' }, grpc: grpcDef({ tls: true }) });
    expect(changesOf(tab, collections)).toEqual([{ label: "Message" }, { label: "gRPC" }]);
  });

  test("a WebSocket's body is its Message, and its connection settings are WebSocket", () => {
    const { collections, w1 } = fixture();
    const tab = editedTab(w1, { body: { ...w1.body, raw: "hello" }, ws: { subprotocols: ["chat"], pingSec: 0 } });
    expect(changesOf(tab, collections)).toEqual([{ label: "Message" }, { label: "WebSocket" }]);
  });

  test("a GraphQL query change is a GraphQL change", () => {
    const { col, r1 } = fixture();
    const q1: RequestNode = { ...newRequest({ id: "q1", name: "Users", method: "GQL", url: "https://api.test/graphql", gql: { query: "{ users { id } }", variables: "" } }), type: "request" };
    const collections = [{ ...col, children: [...col.children, q1] }];
    const tab = editedTab(q1, { gql: { query: "{ users { id name } }", variables: "" } });
    expect(changesOf(tab, collections)).toEqual([{ label: "GraphQL" }]);
    // the untouched HTTP request in the same collection is still clean
    expect(changesOf(editedTab(r1), collections)).toEqual([]);
  });
});

describe("changesOf: nothing to compare with", () => {
  test("a tab never saved has no list", () => {
    const { collections, r1 } = fixture();
    const tab: RequestTab = { ...editedTab(r1, { name: "Changed" }), savedRef: undefined };
    expect(changesOf(tab, collections)).toEqual([]);
  });

  test("a tab whose saved request was deleted has no list", () => {
    const { col, r1 } = fixture();
    const collections = [{ ...col, children: col.children.filter((n) => n.type !== "folder") }];
    expect(changesOf(editedTab(r1, { name: "Changed" }), collections)).toEqual([]);
  });

  test("a tab whose collection was deleted has no list", () => {
    const { r1 } = fixture();
    expect(changesOf(editedTab(r1, { name: "Changed" }), [])).toEqual([]);
  });

  test("an example tab has no list", () => {
    const { collections, r1 } = fixture();
    const tab: RequestTab = { ...editedTab(r1, { name: "Changed" }), example: { collectionId: "c1", nodeId: "r1", exampleId: "e1" } };
    expect(changesOf(tab, collections)).toEqual([]);
  });
});

describe("changesOf: a settings tab", () => {
  const settingsTab = (draft: Inherited, folderId?: string): SettingsTab => ({
    kind: "settings",
    id: "s1",
    name: folderId ? "Users" : "Shop",
    settings: { collectionId: "c1", ...(folderId && { folderId }) },
    draft,
    dirty: true,
  });

  test("a draft that matches the collection has no changes", () => {
    const { col, collections } = fixture();
    expect(changesOf(settingsTab({ auth: col.auth, headers: col.headers }), collections)).toEqual([]);
  });

  test("empty parts the save would drop are no change", () => {
    const { col, collections } = fixture();
    const draft: Inherited = { auth: col.auth, headers: [...col.headers!, { id: "blank", key: "", value: "", enabled: true }], scripts: { pre: "  " } };
    expect(changesOf(settingsTab(draft), collections)).toEqual([]);
  });

  test("the collection's auth changed is an Auth change", () => {
    const { col, collections } = fixture();
    expect(changesOf(settingsTab({ auth: { type: "basic", username: "a", password: "b" }, headers: col.headers }), collections)).toEqual([{ label: "Auth" }]);
  });

  test("auth, headers and scripts are listed in that order, headers with a count", () => {
    const { col, collections } = fixture();
    const draft: Inherited = { auth: { type: "none" }, headers: [...col.headers!, kv("X-New", "1"), kv("X-Other", "2")], scripts: { post: "pm.test('ok', () => {})" } };
    expect(changesOf(settingsTab(draft), collections)).toEqual([{ label: "Auth" }, { label: "Headers", count: 2 }, { label: "Scripts" }]);
  });

  test("a folder's draft is compared with the folder", () => {
    const { collections } = fixture();
    expect(changesOf(settingsTab({ headers: [kv("X-Folder", "f")] }, "f1"), collections)).toEqual([]);
    expect(changesOf(settingsTab({ headers: [kv("X-Folder", "changed")] }, "f1"), collections)).toEqual([{ label: "Headers", count: 1 }]);
  });

  test("a deleted folder or collection has no list", () => {
    const { collections } = fixture();
    expect(changesOf(settingsTab({ headers: [kv("X", "1")] }, "gone"), collections)).toEqual([]);
    expect(changesOf(settingsTab({ headers: [kv("X", "1")] }), [])).toEqual([]);
  });
});
