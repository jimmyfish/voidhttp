import { describe, expect, test } from "bun:test";
import type { Collection, FolderNode, HttpResponse, RequestBody, RequestNode, TreeNode } from "../../types";
import { assertionAsPmTest, newAssertion } from "../assert";
import { blankJwt } from "../auth";
import { defaultGrpc } from "../grpc";
import { defaultKafka } from "../kafka";
import { applyMasks, findSensitive } from "../mask";
import { kv, newRequest, uid } from "../model";
import { defaultMqtt } from "../mqtt";
import { defaultPubsub } from "../pubsub";
import { defaultSio } from "../sio";
import { assertToPmTest } from "./brunoAssert";
import { dropFilePaths } from "./common";
import { importNative } from "./native";
import { importPostman } from "./postman";
import { scrubRequest, secretVarNames } from "./scrub";

const req = (partial: Partial<RequestNode> = {}): RequestNode => ({ type: "request", ...newRequest(partial), ...partial });
const collection = (children: TreeNode[], extra: Partial<Collection> = {}): Collection => ({ id: uid(), name: "C", children, variables: [], ...extra });
const body = (b: Partial<RequestBody>): RequestBody => ({ mode: "none", raw: "", form: [], multipart: [], ...b });
const httpRes = (partial: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 200,
  statusText: "OK",
  httpVersion: "HTTP/1.1",
  url: "https://api.test/pay",
  headers: [],
  body: "{}",
  bodyEncoding: "utf8",
  size: 2,
  elapsedMs: 5,
  ...partial,
});

describe("scrubRequest protocol credentials", () => {
  test("blanks literal kafka, mqtt, pubsub and sio secrets while keeping non-secret fields", () => {
    const kafka = scrubRequest(
      newRequest({
        method: "KAFKA",
        url: "localhost:9092",
        kafka: { ...defaultKafka(), username: "broker-user", password: "kafka-literal-secret" },
      }),
    );
    expect(kafka.kafka?.username).toBe("broker-user");
    expect(kafka.kafka?.password).toBe("");

    const mqtt = scrubRequest(
      newRequest({
        method: "MQTT",
        url: "mqtt://broker.test",
        mqtt: { ...defaultMqtt(), username: "mqtt-user", password: "mqtt-literal-secret" },
      }),
    );
    expect(mqtt.mqtt?.username).toBe("mqtt-user");
    expect(mqtt.mqtt?.password).toBe("");

    const pubsub = scrubRequest(
      newRequest({
        method: "PUBSUB",
        url: "my-project",
        pubsub: { ...defaultPubsub(), token: "ya29.literal-token", keyFile: "/Users/me/sa.json", adcFile: "/Users/me/adc.json" },
      }),
    );
    expect(pubsub.pubsub?.token).toBe("");
    expect(pubsub.pubsub?.keyFile).toBe("");
    expect(pubsub.pubsub?.adcFile).toBe("");

    const sio = scrubRequest(
      newRequest({
        method: "SIO",
        url: "https://chat.test",
        sio: { ...defaultSio(), auth: '{"token":"sio-literal-secret","room":"general"}' },
      }),
    );
    expect(sio.sio?.auth).toBe('{"token":"","room":"general"}');
  });

  test("preserves {{var}} references in protocol credential fields", () => {
    const kafka = scrubRequest(
      newRequest({
        method: "KAFKA",
        kafka: { ...defaultKafka(), password: "{{kafkaPass}}" },
      }),
    );
    expect(kafka.kafka?.password).toBe("{{kafkaPass}}");

    const mqtt = scrubRequest(
      newRequest({
        method: "MQTT",
        mqtt: { ...defaultMqtt(), password: "{{mqttPass}}" },
      }),
    );
    expect(mqtt.mqtt?.password).toBe("{{mqttPass}}");

    const pubsub = scrubRequest(
      newRequest({
        method: "PUBSUB",
        pubsub: { ...defaultPubsub(), token: "{{psToken}}" },
      }),
    );
    expect(pubsub.pubsub?.token).toBe("{{psToken}}");

    const sio = scrubRequest(
      newRequest({
        method: "SIO",
        sio: { ...defaultSio(), auth: '{"token":"{{sioToken}}","apiKey":"lit","room":"lobby"}' },
      }),
    );
    expect(sio.sio?.auth).toBe('{"token":"{{sioToken}}","apiKey":"","room":"lobby"}');
  });
});

describe("secretVarNames protocol and jwt payload coverage", () => {
  test("detects variables referenced in jwt.payload, kafka.password, mqtt.password, pubsub.token, and sio.auth", () => {
    const c = collection(
      [
        req({ auth: { ...blankJwt(), payload: '{"sub":"{{userId}}","secret":"{{jwtSecret}}"}' } }),
        req({ method: "KAFKA", kafka: { ...defaultKafka(), password: "{{kafkaPass}}" } }),
        req({ method: "MQTT", mqtt: { ...defaultMqtt(), password: "{{mqttPass}}" } }),
        req({ method: "PUBSUB", pubsub: { ...defaultPubsub(), token: "{{psToken}}" } }),
        req({ method: "SIO", sio: { ...defaultSio(), auth: '{"token":"{{sioToken}}","room":"{{roomName}}"}' } }),
      ],
      {
        variables: [kv("sioToken", "Bearer {{innerSio}}"), kv("innerSio", "raw-secret"), kv("roomName", "general")],
      },
    );
    const names = secretVarNames(c);
    expect([...names].sort()).toEqual(["innerSio", "jwtSecret", "kafkaPass", "mqttPass", "psToken", "sioToken"]);
    expect(names.has("userId")).toBe(false);
    expect(names.has("roomName")).toBe(false);
  });
});

describe("dropFilePaths protocol file paths", () => {
  test("clears pubsub.keyFile, pubsub.adcFile, grpc.protoFiles, and grpc.importPaths and records notes", () => {
    const pubsubReq = req({
      name: "Events",
      method: "PUBSUB",
      url: "my-project",
      pubsub: { ...defaultPubsub(), keyFile: "/Users/me/service-account.json", adcFile: "/Users/me/adc.json" },
    });
    const grpcReq = req({
      name: "Users",
      method: "GRPC",
      url: "localhost:50051",
      grpc: { ...defaultGrpc("localhost:50051"), source: "protos", protoFiles: ["/Users/me/users.proto"], importPaths: ["/Users/me/protos"] },
    });

    const out = dropFilePaths([collection([pubsubReq, grpcReq])]);
    const [outPubsub, outGrpc] = out.collections[0].children as RequestNode[];

    expect(outPubsub.pubsub?.keyFile).toBe("");
    expect(outPubsub.pubsub?.adcFile).toBe("");
    expect(outGrpc.grpc?.protoFiles).toEqual([]);
    expect(outGrpc.grpc?.importPaths).toEqual([]);
    expect(out.notes.length).toBeGreaterThan(0);
    const noteText = out.notes.map((n) => n.text).join("\n");
    expect(noteText).toContain("/Users/me/service-account.json");
    expect(noteText).toContain("/Users/me/adc.json");
    expect(noteText).toContain("/Users/me/users.proto");
    expect(noteText).toContain("/Users/me/protos");
  });

  test("records no notes when protocol requests have no local file paths", () => {
    const out = dropFilePaths([
      collection([
        req({ method: "PUBSUB", pubsub: defaultPubsub() }),
        req({ method: "GRPC", grpc: defaultGrpc("localhost:50051") }),
      ]),
    ]);
    expect(out.notes).toEqual([]);
  });
});

describe("importNative hardening", () => {
  test("strips arbitrary unknown keys from collections, folders, requests, body, and grpc", () => {
    const plan = importNative({
      voidhttp: 1,
      collections: [
        {
          name: "Untrusted",
          evilCol: "bad",
          runners: { "": { dataFile: "/etc/passwd" } },
          cookies: { send: true, store: true, persist: true },
          mock: { port: 8080 },
          children: [
            {
              type: "folder",
              name: "F",
              evilFolder: 123,
              children: [
                {
                  type: "request",
                  name: "R",
                  method: "POST",
                  url: "https://api.test",
                  evilReq: "injected",
                  body: { mode: "json", raw: "{}", form: [], multipart: [], evilBody: true },
                  grpc: { service: "svc.A", method: "Ping", evilGrpc: "nope" },
                },
              ],
            },
          ],
        },
      ],
      environments: [],
    });

    const col = plan.collections[0] as unknown as Record<string, unknown>;
    expect("evilCol" in col).toBe(false);
    expect("runners" in col).toBe(false);
    expect("cookies" in col).toBe(false);
    expect("mock" in col).toBe(false);

    const folder = plan.collections[0].children[0] as FolderNode & Record<string, unknown>;
    expect("evilFolder" in folder).toBe(false);

    const r = folder.children[0] as RequestNode & Record<string, unknown>;
    expect("evilReq" in r).toBe(false);
    expect("evilBody" in (r.body as unknown as Record<string, unknown>)).toBe(false);
    expect("evilGrpc" in (r.grpc as unknown as Record<string, unknown>)).toBe(false);
  });

  test("validates body.mode against allowed modes and rejects unknown modes", () => {
    const plan = importNative({
      voidhttp: 1,
      collections: [
        {
          name: "Modes",
          children: [
            { type: "request", name: "Bad", body: { mode: "eval", raw: "x" } },
            { type: "request", name: "Proto", body: { mode: "constructor", raw: "x" } },
            { type: "request", name: "GoodJson", body: { mode: "json", raw: "{}" } },
            { type: "request", name: "GoodForm", body: { mode: "form", form: [] } },
          ],
        },
      ],
      environments: [],
    });

    const [bad, proto, goodJson, goodForm] = plan.collections[0].children as RequestNode[];
    expect(bad.body.mode).toBe("none");
    expect(proto.body.mode).toBe("none");
    expect(goodJson.body.mode).toBe("json");
    expect(goodForm.body.mode).toBe("form");
  });
});

describe("assertionAsPmTest", () => {
  test("emits pm.variables.replaceIn and never pm.variables.replace for {{var}} expected values", () => {
    const line = assertionAsPmTest(newAssertion("status", "eq", "{{expected}}"));
    expect(line).toContain("pm.variables.replaceIn(");
    expect(line).not.toMatch(/pm\.variables\.replace\(/);

    const bodyLine = assertionAsPmTest(newAssertion("body", "contains", "prefix-{{token}}", "$.message"));
    expect(bodyLine).toContain("pm.variables.replaceIn(");
    expect(bodyLine).not.toMatch(/pm\.variables\.replace\(/);
  });

  test("emits a plain literal without replaceIn when there is no variable", () => {
    const line = assertionAsPmTest(newAssertion("status", "eq", "200"));
    expect(line).toContain(".to.eql(200)");
    expect(line).not.toContain("replaceIn");
  });
});

describe("assertToPmTest prototype safety", () => {
  test("ignores prototype-property operators like constructor and toString", () => {
    for (const op of ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"]) {
      const line = assertToPmTest("res.status", `${op} 1`, true);
      expect(line).toContain(".to.eql(");
      expect(line).not.toContain("[object Object]");
      expect(line).not.toContain("function ");
    }
  });

  test("keeps valid operators working", () => {
    expect(assertToPmTest("res.status", "eq 200", true)).toContain(".to.eql(200)");
  });
});

describe("findSensitive and applyMasks with unquoted {{var}} placeholders", () => {
  test("finds and masks secrets in a JSON body that also contains unquoted {{var}} placeholders", () => {
    const r = newRequest({
      method: "POST",
      url: "https://api.test/pay",
      body: body({ mode: "json", raw: '{ "amount": {{amt}}, "password": "secret", "token": {{tok}} }' }),
    });
    const res = httpRes();

    const groups = findSensitive(r, res);
    expect(groups.some((g) => g.label === "$.password" && g.kind === "secret" && g.sample === "secret")).toBe(true);
    expect(groups.some((g) => g.label === "$.token")).toBe(false);

    const masked = applyMasks(r, res, groups, "partial");
    expect(masked.request.body.raw).not.toContain('"secret"');
    expect(masked.request.body.raw).toContain("••••••••");
    expect(masked.request.body.raw).toContain("{{amt}}");
    expect(masked.request.body.raw).toContain("{{tok}}");
  });
});

describe("importPostman unknown auth handling", () => {
  test("maps unknown auth type to none instead of inheriting parent auth", () => {
    const plan = importPostman({
      info: { name: "API", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
      auth: { type: "bearer", bearer: [{ key: "token", value: "parent-token", type: "string" }] },
      item: [
        {
          name: "Unknown auth request",
          request: {
            method: "GET",
            url: "https://api.test/a",
            auth: { type: "hawk", hawk: [] },
          },
        },
        {
          name: "Inheriting request",
          request: {
            method: "GET",
            url: "https://api.test/b",
          },
        },
        {
          name: "Explicit noauth request",
          request: {
            method: "GET",
            url: "https://api.test/c",
            auth: { type: "noauth" },
          },
        },
      ],
    });

    const [unknownReq, inheritReq, noauthReq] = plan.collections[0].children as RequestNode[];
    expect(unknownReq.auth).toEqual({ type: "none" });
    expect(inheritReq.auth).toEqual({ type: "inherit" });
    expect(noauthReq.auth).toEqual({ type: "none" });
    expect(plan.notes.some((n) => n.text.includes("hawk"))).toBe(true);
  });
});
