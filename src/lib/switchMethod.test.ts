import { describe, expect, test } from "bun:test";
import type { RequestDef } from "../types";
import { defaultGql, gqlPayload } from "./graphql";
import { defaultGrpc } from "./grpc";
import { defaultKafka } from "./kafka";
import { newRequest } from "./model";
import { defaultMqtt } from "./mqtt";
import { defaultPubsub } from "./pubsub";
import { defaultSio } from "./sio";
import { switchMethod } from "./switchMethod";
import { defaultWs } from "./ws";

const req = (partial: Partial<RequestDef> = {}): RequestDef => newRequest({ id: "r1", name: "r1", url: "https://api.test/graphql", ...partial });
const body = (mode: RequestDef["body"]["mode"], raw = ""): RequestDef["body"] => ({ mode, raw, form: [], multipart: [] });

describe("switchMethod: to GraphQL", () => {
  test("keeps the GraphQL it already has", () => {
    const gql = { query: "query { me { id } }", variables: "" };
    const r = req({ method: "POST", gql, body: body("json", '{"query":"query { other }"}') });
    expect(switchMethod(r, "GQL")).toEqual({ method: "GQL", gql });
  });

  test("reads a JSON body that already is a GraphQL payload", () => {
    const r = req({ method: "POST", body: body("json", '{"query":"query Me { me { id } }","variables":{"a":1},"operationName":"Me"}') });
    expect(switchMethod(r, "GQL")).toEqual({ method: "GQL", gql: { query: "query Me { me { id } }", variables: JSON.stringify({ a: 1 }, null, 2), operation: "Me" } });
  });

  test("a JSON body that is not a payload gets the default query", () => {
    const r = req({ method: "POST", body: body("json", '{"name":"x"}') });
    expect(switchMethod(r, "GQL")).toEqual({ method: "GQL", gql: defaultGql() });
  });

  test("a non-JSON body is not read, even when it looks like a payload", () => {
    const r = req({ method: "POST", body: body("text", '{"query":"query { me }"}') });
    expect(switchMethod(r, "GQL")).toEqual({ method: "GQL", gql: defaultGql() });
  });

  test("from gRPC it reads the JSON body as everywhere else", () => {
    const r = req({ method: "GRPC", grpc: defaultGrpc("api.test:443"), body: body("json", '{"query":"query { me }"}') });
    expect(switchMethod(r, "GQL")).toEqual({ method: "GQL", gql: { query: "query { me }", variables: "" } });
  });
});

describe("switchMethod: leaving GraphQL", () => {
  const gql = { query: "query { me { id } }", variables: "" };

  test("to a plain method with no body: the payload becomes the JSON body", () => {
    const r = req({ method: "GQL", gql, body: body("none") });
    expect(switchMethod(r, "GET")).toEqual({ method: "GET", body: { ...r.body, mode: "json", raw: gqlPayload(gql) } });
  });

  test("with no GraphQL stored, the default query's payload", () => {
    const r = req({ method: "GQL", body: body("none") });
    expect(switchMethod(r, "POST")).toEqual({ method: "POST", body: { ...r.body, mode: "json", raw: gqlPayload(defaultGql()) } });
  });

  test("a body already set is kept: only the method changes", () => {
    const r = req({ method: "GQL", gql, body: body("json", '{"keep":true}') });
    expect(switchMethod(r, "POST")).toEqual({ method: "POST" });
  });

  test("to a socket the socket's own defaults apply, not the payload", () => {
    const r = req({ method: "GQL", gql, body: body("none") });
    expect(switchMethod(r, "WS")).toEqual({ method: "WS", ws: defaultWs(), body: { ...r.body, mode: "json" } });
  });
});

describe("switchMethod: to the other kinds", () => {
  test("gRPC gets its defaults from the address and a JSON body", () => {
    const r = req({ method: "POST", url: "http://localhost:50051", body: body("text", "hi") });
    expect(switchMethod(r, "GRPC")).toEqual({ method: "GRPC", grpc: defaultGrpc("http://localhost:50051"), body: { ...r.body, mode: "json" } });
  });

  test("gRPC keeps the settings it already has", () => {
    const grpc = { ...defaultGrpc("api.test:443"), service: "shop.Orders", method: "Get" };
    const r = req({ method: "POST", grpc });
    expect(switchMethod(r, "GRPC")).toEqual({ method: "GRPC", grpc, body: { ...r.body, mode: "json" } });
  });

  const kinds = [
    ["WS", "ws", defaultWs],
    ["SIO", "sio", defaultSio],
    ["KAFKA", "kafka", defaultKafka],
    ["MQTT", "mqtt", defaultMqtt],
    ["PUBSUB", "pubsub", defaultPubsub],
  ] as const;

  for (const [m, field, fresh] of kinds) {
    test(`${m}: defaults, and a body that is not text becomes JSON`, () => {
      const r = req({ method: "POST", body: body("form") });
      expect(switchMethod(r, m)).toEqual({ method: m, [field]: fresh(), body: { ...r.body, mode: "json" } });
    });

    test(`${m}: a text body stays text`, () => {
      const r = req({ method: "POST", body: body("text", "hello") });
      expect(switchMethod(r, m)).toEqual({ method: m, [field]: fresh(), body: { ...r.body, mode: "text" } });
    });

    test(`${m}: settings it already has are kept`, () => {
      const own = { ...fresh(), marker: 1 };
      const r = req({ method: "POST", [field]: own, body: body("json", "{}") } as Partial<RequestDef>);
      expect(switchMethod(r, m)).toEqual({ method: m, [field]: own, body: { ...r.body, mode: "json" } });
    });
  }
});

describe("switchMethod: plain methods", () => {
  test("GET to POST changes only the method", () => {
    const r = req({ method: "GET", body: body("none") });
    expect(switchMethod(r, "POST")).toEqual({ method: "POST" });
  });

  test("a session kind back to a plain method changes only the method", () => {
    const r = req({ method: "WS", ws: defaultWs(), body: body("text", "hi") });
    expect(switchMethod(r, "GET")).toEqual({ method: "GET" });
  });

  test("the request is not changed", () => {
    const r = req({ method: "GQL", body: body("none") });
    const before = structuredClone(r);
    switchMethod(r, "GET");
    switchMethod(r, "MQTT");
    expect(r).toEqual(before);
  });
});
