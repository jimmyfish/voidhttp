import { describe, expect, test } from "bun:test";
import type { Collection, Environment, FolderNode, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, uid } from "../model";
import { blankOAuth2 } from "../auth";
import { newAssertion } from "../assert";
import { defaultKafka } from "../kafka";
import { defaultMqtt } from "../mqtt";
import { defaultPubsub } from "../pubsub";
import { defaultSio } from "../sio";
import { exportNative, importNative, nativeFormat, NATIVE_VERSION } from "./native";

const req = (partial: Partial<RequestNode>): RequestNode => ({ type: "request", ...newRequest(partial), ...partial });
const dir = (name: string, children: TreeNode[], extra: Partial<FolderNode> = {}): FolderNode => ({ type: "folder", id: uid(), name, children, ...extra });

/** The same data with every id taken out (import makes most of them fresh), and undefined fields gone, as a file would hold it. */
const shape = (v: unknown): unknown => JSON.parse(JSON.stringify(v), (k, val) => (k === "id" ? undefined : val));

const roundTrip = (collections: Collection[], environments: Environment[]) => importNative(JSON.parse(exportNative(collections, environments)));

function fixture(): { collections: Collection[]; environments: Environment[] } {
  const http = req({
    name: "Create customer",
    method: "POST",
    url: "{{baseUrl}}/customers/:id?expand=1",
    params: [kv("expand", "1"), kv("debug", "true", false)],
    pathVars: [kv("id", "42")],
    headers: [kv("Accept", "application/json")],
    body: { mode: "json", raw: '{\n  "name": "Ada"\n}', form: [], multipart: [] },
    auth: { type: "bearer", token: "{{token}}" },
    scripts: { pre: "pm.variables.set('a', 1);", post: "pm.test('ok', () => {});" },
    description: "Makes a customer.",
    options: { timeoutMs: 5000, followRedirects: false },
    assertions: [newAssertion()],
    examples: [
      {
        id: uid(),
        name: "Created",
        savedAt: 1_700_000_000_000,
        masked: ["token"],
        request: newRequest({ name: "Create customer", method: "POST", url: "https://api.test/customers" }),
        response: { status: 201, statusText: "Created", httpVersion: "HTTP/1.1", url: "https://api.test/customers", headers: [kv("Content-Type", "application/json")], body: "{}", bodyEncoding: "utf8", size: 2, elapsedMs: 12 },
      },
    ],
  } as Partial<RequestNode>);
  const grpc = req({
    name: "Get customer",
    method: "GRPC",
    url: "localhost:50051",
    auth: { type: "inherit" },
    grpc: { service: "customer.v1.CustomerService", method: "Get", stream: "unary", inputType: "customer.v1.GetRequest", tls: true, source: "protos", protoFiles: ["/p/customer.proto"], importPaths: ["/p"] },
  });
  const ws = req({ name: "Feed", method: "WS", url: "wss://feed.test", ws: { subprotocols: ["graphql-ws"], pingSec: 30 } });
  const sio = req({ name: "Chat", method: "SIO", url: "https://chat.test", sio: defaultSio() });
  const kafka = req({ name: "Orders", method: "KAFKA", url: "localhost:9092", kafka: { ...defaultKafka(), topic: "orders", partition: 2 } });
  const mqtt = req({ name: "Sensors", method: "MQTT", url: "mqtt://broker.test", mqtt: { ...defaultMqtt(), topic: "s/1", qos: 1 } });
  const pubsub = req({ name: "Events", method: "PUBSUB", url: "my-project", pubsub: { ...defaultPubsub(), topic: "events" } });
  const gql = req({ name: "Me", method: "GQL", url: "https://gql.test", gql: { query: "{ me { id } }", variables: "{}", operation: "Me" } });
  const oauth = req({ name: "With OAuth", auth: { ...blankOAuth2(), grant: "client_credentials", clientId: "abc" } });

  const collections: Collection[] = [
    {
      id: uid(),
      name: "Shop",
      variables: [kv("baseUrl", "https://api.test")],
      headers: [kv("X-Team", "core")],
      auth: { type: "apikey", key: "X-Key", value: "{{key}}", in: "header" },
      children: [dir("Customers", [http, grpc], { auth: { type: "basic", username: "u", password: "p" }, scripts: { pre: "console.log(1)" } }), ws, sio, kafka, mqtt, pubsub, gql, oauth],
    },
  ];
  const environments: Environment[] = [{ id: uid(), name: "Staging", variables: [kv("token", "t0k")], color: "emerald" }];
  return { collections, environments };
}

describe("exportNative / importNative", () => {
  test("export writes the version, the time and the data as stored", () => {
    const { collections, environments } = fixture();
    const file = JSON.parse(exportNative(collections, environments));
    expect(file.voidhttp).toBe(NATIVE_VERSION);
    expect(Number.isNaN(Date.parse(file.exportedAt))).toBe(false);
    expect(file.collections).toEqual(JSON.parse(JSON.stringify(collections)));
    expect(file.environments).toEqual(JSON.parse(JSON.stringify(environments)));
  });

  test("a round trip keeps every protocol's settings, examples, inherited settings and environment colours", () => {
    const { collections, environments } = fixture();
    const plan = roundTrip(collections, environments);
    expect(shape(plan.collections)).toEqual(shape(collections));
    expect(shape(plan.environments)).toEqual(shape(environments));
    expect(plan).toMatchObject({ format: "voidhttp", label: "voidHTTP", detail: "Shop · 9 requests · 1 environment" });
  });

  test("ids are made fresh, so importing twice gives two copies", () => {
    const { collections, environments } = fixture();
    const a = roundTrip(collections, environments);
    const b = roundTrip(collections, environments);
    expect(a.collections[0].id).not.toBe(collections[0].id);
    expect(a.collections[0].id).not.toBe(b.collections[0].id);
    expect(a.collections[0].children[0].id).not.toBe(collections[0].children[0].id);
    expect(a.environments[0].id).not.toBe(environments[0].id);
  });

  test("file paths are left out and named in a note", () => {
    const r = req({
      name: "Upload",
      method: "POST",
      body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("doc", "/Users/me/secret.pdf"), kind: "file" }] },
    });
    const plan = roundTrip([{ id: uid(), name: "Files", children: [r], variables: [] }], []);
    const out = plan.collections[0].children[0] as RequestNode;
    expect(out.body.multipart[0]).toMatchObject({ key: "doc", value: "", kind: "file" });
    expect(plan.notes.some((n) => n.text.includes("/Users/me/secret.pdf"))).toBe(true);
  });

  test("a file from a newer voidHTTP is refused", () => {
    expect(() => importNative({ voidhttp: NATIVE_VERSION + 1, collections: [], environments: [] })).toThrow(/newer voidHTTP/);
  });

  test("sniff knows the file by its version key", () => {
    expect(nativeFormat.sniff({ voidhttp: 1 })).toBe(true);
    expect(nativeFormat.sniff({ info: {}, item: [] })).toBe(false);
  });
});

describe("importNative on a damaged or hand-edited file", () => {
  test("missing lists and names get defaults", () => {
    const plan = importNative({ voidhttp: 1, collections: [{ children: [{ type: "request" }] }], environments: [{}] });
    expect(plan.collections[0].name).toBe("Imported collection");
    expect(plan.environments[0]).toMatchObject({ name: "Imported environment", variables: [] });
    const r = plan.collections[0].children[0] as RequestNode;
    expect(r).toMatchObject({ type: "request", name: "Untitled request", method: "GET", url: "", params: [], headers: [] });
    expect(r.body).toMatchObject({ mode: "none", raw: "", form: [], multipart: [] });
    expect(r.auth).toEqual({ type: "none" });
  });

  test("no lists at all is an empty plan, not an error", () => {
    const plan = importNative({ voidhttp: 1 });
    expect(plan.collections).toEqual([]);
    expect(plan.environments).toEqual([]);
  });

  test("nodes and rows that are not objects are dropped; unknown node types too", () => {
    const plan = importNative({
      voidhttp: 1,
      collections: [{ name: "C", children: [null, 3, "x", { type: "mystery" }, { type: "folder", children: [null] }], variables: [null, "x", { key: "a", value: 1 }] }],
    });
    const c = plan.collections[0];
    expect(c.children).toHaveLength(1);
    expect(c.children[0]).toMatchObject({ type: "folder", name: "Folder", children: [] });
    expect(c.variables).toHaveLength(1);
    expect(c.variables![0]).toMatchObject({ key: "a", value: "1", enabled: true });
    expect(typeof c.variables![0].id).toBe("string");
  });

  test("fields of the wrong type are fixed", () => {
    const plan = importNative({
      voidhttp: 1,
      collections: [
        {
          name: "C",
          children: [
            {
              type: "request",
              name: 7,
              url: { x: 1 },
              headers: [{ key: "A", value: null, enabled: "yes" }],
              auth: { type: "apikey", key: "k", value: "v", in: "cookie" },
              options: { timeoutMs: -5, followRedirects: "no", insecure: true },
              ws: { subprotocols: ["a", 2], pingSec: "10" },
              description: "   ",
            },
          ],
        },
      ],
    });
    const r = plan.collections[0].children[0] as RequestNode;
    expect(r.name).toBe("7");
    expect(r.url).toBe("");
    expect(r.headers[0]).toMatchObject({ key: "A", value: "", enabled: true });
    expect(r.auth).toEqual({ type: "apikey", key: "k", value: "v", in: "header" });
    expect(r.options).toEqual({ insecure: true });
    expect(r.ws).toEqual({ subprotocols: ["a"], pingSec: 0 });
    expect(r.description).toBeUndefined();
    // a request that turns off TLS checks is named in the review
    expect(plan.notes.some((n) => n.text.includes("TLS verification"))).toBe(true);
  });

  test("an unknown auth type becomes none, and examples without a response or an ended call are dropped", () => {
    const plan = importNative({
      voidhttp: 1,
      collections: [
        {
          name: "C",
          children: [
            {
              type: "request",
              auth: { type: "kerberos" },
              examples: [{ request: {} }, { request: {}, grpc: { messages: [] } }, { request: {}, response: { status: "200" } }],
            },
          ],
        },
      ],
    });
    const r = plan.collections[0].children[0] as RequestNode;
    expect(r.auth).toEqual({ type: "none" });
    expect(r.examples).toHaveLength(1);
    expect(r.examples![0].response).toMatchObject({ status: 0, statusText: "", headers: [], body: "", bodyEncoding: "utf8" });
  });
});
