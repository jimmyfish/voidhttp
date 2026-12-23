import { beforeEach, describe, expect, test } from "bun:test";
import { callsTo, type FakeChannel, onInvoke } from "../test/tauri";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "./persist";
import { reduceGrpc, reduceKafka, reduceMqtt, reducePubsub, reduceSocket } from "./sessions";
import type { Environment, GrpcResult, KV, RequestDef, RequestTab, Timing, WsFrameMessage, WsResult } from "../types";
import type { WsEvent } from "../lib/ws";
import type { KafkaEvent } from "../lib/kafka";
import type { MqttEvent } from "../lib/mqtt";
import type { PubsubEvent } from "../lib/pubsub";
import { newRequest } from "../lib/model";
import { defaultGrpc, type GrpcEvent } from "../lib/grpc";

const kv = (key: string, value: string): KV => ({ id: key, key, value, enabled: true });
const msg = (data: string, dir: "in" | "out" = "in", atMs = 1): WsFrameMessage => ({ dir, kind: "text", data, size: data.length, atMs });
const ws = (partial: Partial<WsResult> = {}): WsResult => ({ connId: "c", startedAt: 0, url: "ws://x", messages: [], ...partial });
const timing: Timing = { totalMs: 12, beforeMs: 0, redirects: 0, challenges: 0, reused: false, phases: [{ name: "wait", startMs: 2, ms: 10 }] };
const hs = { status: 101, statusText: "Switching Protocols", requestHeaders: [], responseHeaders: [], protocol: null, elapsedMs: 5 };

describe("reduceGrpc", () => {
  const fresh = (): GrpcResult => ({ callId: "g", startedAt: 0, stream: "server", tls: false, headers: [], messages: [], sendOpen: true });

  test("headers, messages and the end fold into a copy", () => {
    const prev = fresh();
    const out = reduceGrpc(prev, [
      { type: "headers", metadata: [{ key: "x", value: "1" }] },
      { type: "message", dir: "in", json: "{}", size: 2, atMs: 3 },
      { type: "end", code: 0, status: "OK", message: "", trailers: [], elapsedMs: 9 },
    ]);
    expect(out.ended).toBe(true);
    expect(out.incoming).toEqual([{ dir: "in", json: "{}", size: 2, atMs: 3 }]);
    expect(out.next.headers).toEqual([{ key: "x", value: "1" }]);
    expect(out.next.end).toEqual({ code: 0, status: "OK", message: "", details: undefined, trailers: [], elapsedMs: 9 });
    expect(out.next.sendOpen).toBe(false);
    // the runner appends `incoming`; the reducer leaves the list and the old result alone
    expect(out.next.messages).toEqual([]);
    expect(prev.end).toBeUndefined();
    expect(prev.sendOpen).toBe(true);
  });

  test("a batch without the end leaves the call running", () => {
    expect(reduceGrpc(fresh(), [{ type: "message", dir: "out", json: "{}", size: 2, atMs: 1 }]).ended).toBe(false);
  });

  test("a timing event sets the timing and leaves the call running", () => {
    const prev = fresh();
    const out = reduceGrpc(prev, [{ type: "timing", timing }]);
    expect(out.ended).toBe(false);
    expect(out.next.timing).toEqual(timing);
    expect(out.incoming).toEqual([]);
    expect(prev.timing).toBeUndefined();
  });

  test("timing then the end in one batch sets both and ends the call", () => {
    const out = reduceGrpc(fresh(), [
      { type: "timing", timing },
      { type: "end", code: 0, status: "OK", message: "", trailers: [], elapsedMs: 12 },
    ]);
    expect(out.ended).toBe(true);
    expect(out.next.timing).toEqual(timing);
    expect(out.next.end?.code).toBe(0);
  });
});

describe("reduceSocket", () => {
  test("open sets the handshake; messages come back as incoming; close ends it", () => {
    const out = reduceSocket(ws(), [
      { type: "open", ...hs },
      { type: "message", ...msg("hi") },
      { type: "close", code: 1000, reason: "bye", by: "server", elapsedMs: 50 },
    ]);
    expect(out.next.handshake).toEqual(hs);
    expect(out.incoming).toEqual([msg("hi")]);
    expect(out.next.close).toEqual({ code: 1000, reason: "bye", by: "server", elapsedMs: 50 });
    expect(out.ended).toBe(true);
  });

  test("a refused upgrade keeps its answer and ends the session", () => {
    const out = reduceSocket(ws(), [{ type: "refused", ...hs, status: 403, statusText: "Forbidden", body: "no" }]);
    expect(out.next.refused).toBe(true);
    expect(out.next.handshake?.status).toBe(403);
    expect(out.next.handshake?.body).toBe("no");
    expect(out.ended).toBe(true);
  });

  test("Socket.IO events fill in the session", () => {
    const prev = ws({ sio: { eio: 4, namespace: "/" } });
    const out = reduceSocket(prev, [
      { type: "engine", sid: "e1", upgrades: [], pingInterval: 25000, pingTimeout: 20000, atMs: 1 },
      { type: "joined", namespace: "/chat", sid: "s1", atMs: 7 },
      { type: "ackTimeout", ackId: 3, atMs: 9 },
      { type: "ackTimeout", ackId: 4, atMs: 9 },
    ]);
    expect(out.next.sio).toEqual({
      eio: 4,
      namespace: "/chat",
      sid: "s1",
      joinedMs: 7,
      engine: { sid: "e1", upgrades: [], pingInterval: 25000, pingTimeout: 20000 },
      late: [3, 4],
    });
    expect(out.ended).toBe(false);
    expect(prev.sio).toEqual({ eio: 4, namespace: "/" });
  });

  test("a refused namespace keeps its error", () => {
    const out = reduceSocket(ws({ sio: { eio: 4, namespace: "/" } }), [{ type: "connectError", namespace: "/admin", message: "not allowed", data: '{"code":1}', atMs: 2 }]);
    expect(out.next.sio?.namespace).toBe("/admin");
    expect(out.next.sio?.error).toEqual({ message: "not allowed", data: '{"code":1}' });
  });
});

describe("reduceKafka", () => {
  const fresh = () => ws({ kafka: { topic: "orders", from: { kind: "latest" } as never } });
  const cluster = { brokers: [] } as never;

  test("connected sets the cluster and where reading starts", () => {
    const out = reduceKafka(fresh(), [{ type: "connected", cluster, from: { kind: "earliest" } as never, elapsedMs: 30 }], []);
    expect(out.next.kafka).toMatchObject({ topic: "orders", cluster, from: { kind: "earliest" }, connectedMs: 30 });
    expect(out.ended).toBe(false);
  });

  test("a seek starts the list over, dropping messages from earlier in the same batch", () => {
    const prev = fresh();
    prev.messages = [{ ...msg("old"), kind: "record" }];
    prev.dropped = 5;
    prev.kafka!.paused = true;
    prev.kafka!.waiting = 12;
    const out = reduceKafka(
      prev,
      [
        { type: "message", ...msg("before"), kind: "record" },
        { type: "seeked", from: { kind: "offset" } as never, atMs: 2 },
        { type: "message", ...msg("after"), kind: "record" },
      ],
      [],
    );
    expect(out.next.messages).toEqual([]);
    expect(out.next.dropped).toBe(0);
    expect(out.incoming.map((m) => m.data)).toEqual(["after"]);
    expect(out.next.kafka).toMatchObject({ from: { kind: "offset" }, paused: false, waiting: undefined });
    // the result the tab showed is untouched
    expect(prev.messages).toHaveLength(1);
    expect(prev.kafka!.paused).toBe(true);
  });

  test("pause, waiting counts and notices", () => {
    const notices: string[] = [];
    const out = reduceKafka(
      fresh(),
      [
        { type: "waiting", count: 3 },
        { type: "paused", paused: false, atMs: 1 },
        { type: "notice", message: "rebalanced" },
      ],
      notices,
    );
    expect(out.next.kafka?.waiting).toBeUndefined();
    expect(out.next.kafka?.paused).toBe(false);
    expect(notices).toEqual(["rebalanced"]);
  });

  test("failed and close end the session; a close has code 0", () => {
    const failed: KafkaEvent = { type: "failed", stage: "sasl", message: "bad password", elapsedMs: 4 };
    const a = reduceKafka(fresh(), [failed], []);
    expect(a.ended).toBe(true);
    expect(a.next.kafka?.failed).toEqual({ stage: "sasl", message: "bad password", elapsedMs: 4 });
    const b = reduceKafka(fresh(), [{ type: "close", by: "client", reason: "Closed", elapsedMs: 8 }], []);
    expect(b.ended).toBe(true);
    expect(b.next.close).toEqual({ code: 0, reason: "Closed", by: "client", elapsedMs: 8 });
  });
});

describe("reducePubsub", () => {
  const fresh = () => ws({ pubsub: { project: "p", topic: "t", mode: "peek" as never } });

  test("a pull line records how many messages were above it, kept, dropped and earlier in the batch", () => {
    const prev = fresh();
    prev.messages = [msg("a"), msg("b")];
    prev.dropped = 10;
    const batch: PubsubEvent[] = [
      { type: "message", ...msg("c"), kind: "record" },
      { type: "pulled", n: 1, count: 2, skipped: 0, atMs: 5 },
      { type: "message", ...msg("d"), kind: "record" },
      { type: "pulled", n: 2, count: 1, skipped: 1, atMs: 6 },
    ];
    const out = reducePubsub(prev, batch, []);
    expect(out.next.pubsub?.pulls).toEqual([
      { n: 1, count: 2, skipped: 0, atMs: 5, after: 13 },
      { n: 2, count: 1, skipped: 1, atMs: 6, after: 14 },
    ]);
    expect(prev.pubsub?.pulls).toBeUndefined();
  });

  test("connected, notices, pause and close", () => {
    const notices: string[] = [];
    const info = { subscription: "s" } as never;
    const out = reducePubsub(
      fresh(),
      [
        { type: "connected", info, elapsedMs: 20 },
        { type: "paused", paused: true, atMs: 1 },
        { type: "notice", message: "slow" },
        { type: "close", by: "lost", reason: "gone", elapsedMs: 30 },
      ],
      notices,
    );
    expect(out.next.pubsub).toMatchObject({ info, connectedMs: 20, paused: true });
    expect(notices).toEqual(["slow"]);
    expect(out.next.close).toEqual({ code: 0, reason: "gone", by: "lost", elapsedMs: 30 });
    expect(out.ended).toBe(true);
  });
});

describe("reduceMqtt", () => {
  test("subscribe and unsubscribe answers update the filters on a copy", () => {
    const prev = ws({ mqtt: { subs: { "a/#": { qos: 0, granted: 0 } } } });
    const batch: MqttEvent[] = [
      { type: "subscribed", results: [{ filter: "b/+", qos: 1, granted: 1 }, { filter: "c", qos: 2, error: "Not authorized" }], atMs: 1 },
      { type: "unsubscribed", filters: ["a/#"], atMs: 2 },
    ];
    const out = reduceMqtt(prev, batch);
    expect(out.next.mqtt?.subs).toEqual({ "b/+": { qos: 1, granted: 1, error: undefined }, c: { qos: 2, granted: undefined, error: "Not authorized" } });
    expect(prev.mqtt?.subs).toEqual({ "a/#": { qos: 0, granted: 0 } });
    expect(out.ended).toBe(false);
  });

  test("a close without a code reads 0; one with a code keeps it", () => {
    const a = reduceMqtt(ws({ mqtt: { subs: {} } }), [{ type: "close", by: "server", reason: "x", elapsedMs: 1 }]);
    expect(a.next.close?.code).toBe(0);
    const b = reduceMqtt(ws({ mqtt: { subs: {} } }), [{ type: "close", by: "server", code: 142, reason: "Session taken over", elapsedMs: 1 }]);
    expect(b.next.close?.code).toBe(142);
    expect(b.ended).toBe(true);
  });
});

// ---------- the store's socket actions ----------

function socketTab(request: Partial<RequestDef> = {}, extra: Partial<RequestTab> = {}) {
  const env: Environment = { id: "e1", name: "Dev", variables: [kv("host", "echo.test"), kv("name", "Ann")] };
  const tab: RequestTab = {
    kind: "request",
    id: "t1",
    dirty: false,
    request: newRequest({ id: "r1", method: "WS", url: "ws://{{host}}/feed", body: { mode: "text", raw: "hello {{name}}", form: [], multipart: [] }, ...request }),
    ...extra,
  };
  useStore.setState({
    currentProjectId: "p1",
    stash: {},
    collections: [],
    environments: [env],
    activeEnvironmentId: "e1",
    globals: [],
    appGlobals: [],
    appEnvironments: [],
    history: [],
    tabs: [tab],
    activeTabId: "t1",
    settings: { ...DEFAULT_SETTINGS, keepResponses: false },
    oauthTokens: {},
    oauthFailed: {},
    oauthRuns: {},
    toast: null,
  });
}

const tab = () => useStore.getState().tabs.find((t) => t.id === "t1") as RequestTab;

/** Answers ws_connect by playing `events` on its channel, then resolving (or rejecting with `fail`). */
function socketEngine(events: WsEvent[], fail?: string) {
  onInvoke((cmd, args) => {
    if (cmd !== "ws_connect") return undefined;
    if (fail) throw fail;
    const ch = args.onEvent as FakeChannel<WsEvent>;
    for (const e of events) ch.onmessage(e);
    return undefined;
  });
}

describe("openSocket", () => {
  beforeEach(() => socketTab());

  test("connects with variables applied, folds the events in, and writes one history entry when it closes", async () => {
    socketEngine([
      { type: "open", ...hs },
      { type: "message", ...msg("one", "in") },
      { type: "message", ...msg("sent", "out") },
      { type: "message", ...msg("three", "in") },
      { type: "close", code: 1000, reason: "", by: "client", elapsedMs: 40 },
    ]);
    await useStore.getState().openSocket("t1");
    const [conn] = callsTo("ws_connect");
    expect(conn.request.url).toBe("ws://echo.test/feed");
    const t = tab();
    expect(t.inflightId).toBeUndefined();
    expect(t.ws?.handshake?.status).toBe(101);
    expect(t.ws?.messages.map((m) => m.data)).toEqual(["one", "sent", "three"]);
    expect(t.ws?.close?.code).toBe(1000);
    const [h] = useStore.getState().history;
    // size counts received messages only
    expect(h).toMatchObject({ status: 101, elapsedMs: 40, size: 8 });
    expect(h.request.method).toBe("WS");
  });

  test("a long session keeps the newest 2000 messages and counts the rest", async () => {
    const many: WsEvent[] = Array.from({ length: 2005 }, (_, i) => ({ type: "message", ...msg(`m${i}`) }));
    socketEngine([{ type: "open", ...hs }, ...many, { type: "close", code: 1000, reason: "", by: "server", elapsedMs: 1 }]);
    await useStore.getState().openSocket("t1");
    const w = tab().ws!;
    expect(w.messages).toHaveLength(2000);
    expect(w.dropped).toBe(5);
    expect(w.messages[0].data).toBe("m5");
  });

  test("a connect that fails shows the error and leaves a history entry", async () => {
    socketEngine([], "Connection refused");
    await useStore.getState().openSocket("t1");
    expect(tab().error).toBe("Connection refused");
    expect(tab().ws).toBeUndefined();
    expect(tab().inflightId).toBeUndefined();
    expect(useStore.getState().history).toHaveLength(1);
  });

  test("a cancelled connect leaves no history entry", async () => {
    socketEngine([], "Connection cancelled");
    await useStore.getState().openSocket("t1");
    expect(tab().error).toBe("Connection cancelled");
    expect(useStore.getState().history).toEqual([]);
  });

  test("Send on a socket tab that is not open connects", async () => {
    socketEngine([{ type: "close", code: 1000, reason: "", by: "server", elapsedMs: 1 }]);
    await useStore.getState().sendTab("t1");
    expect(callsTo("ws_connect")).toHaveLength(1);
  });
});

describe("socket actions on an open connection", () => {
  const open = (request: Partial<RequestDef> = {}) => socketTab(request, { inflightId: "conn1", ws: ws({ connId: "conn1", handshake: hs }) });

  test("sendSocketMessage sends the editor's text with variables applied", async () => {
    open();
    onInvoke(() => undefined);
    await useStore.getState().sendSocketMessage("t1");
    expect(callsTo("ws_send")).toEqual([{ id: "conn1", message: "hello Ann" }]);
  });

  test("Send on an open socket tab sends the message instead of connecting", async () => {
    open();
    onInvoke(() => undefined);
    await useStore.getState().sendTab("t1");
    expect(callsTo("ws_connect")).toEqual([]);
    expect(callsTo("ws_send")).toHaveLength(1);
  });

  test("a JSON message goes without its comments", async () => {
    open({ body: { mode: "json", raw: '{\n  // who\n  "n": "{{name}}"\n}', form: [], multipart: [] } });
    onInvoke(() => undefined);
    await useStore.getState().sendSocketMessage("t1");
    expect(JSON.parse(callsTo("ws_send")[0].message)).toEqual({ n: "Ann" });
  });

  test("an empty message is not sent and says so", async () => {
    open({ body: { mode: "text", raw: "   ", form: [], multipart: [] } });
    onInvoke(() => undefined);
    await useStore.getState().sendSocketMessage("t1");
    expect(callsTo("ws_send")).toEqual([]);
    expect(useStore.getState().toast).toBe("The message is empty");
  });

  test("a closed socket sends nothing", async () => {
    socketTab({}, { inflightId: "conn1", ws: ws({ connId: "conn1", handshake: hs, close: { code: 1000, reason: "", by: "server", elapsedMs: 1 } }) });
    onInvoke(() => undefined);
    await useStore.getState().sendSocketMessage("t1");
    expect(callsTo("ws_send")).toEqual([]);
  });

  test("a failed send shows as a toast", async () => {
    open();
    onInvoke(() => {
      throw "Socket is closed";
    });
    await useStore.getState().sendSocketMessage("t1");
    expect(useStore.getState().toast).toBe("Socket is closed");
  });

  test("closeSocket uses the engine of the tab's kind", async () => {
    for (const [method, cmd] of [
      ["WS", "ws_close"],
      ["SIO", "sio_close"],
      ["KAFKA", "kafka_close"],
      ["MQTT", "mqtt_close"],
      ["PUBSUB", "pubsub_close"],
    ]) {
      open({ method });
      onInvoke(() => undefined);
      useStore.getState().closeSocket("t1");
      expect(callsTo(cmd)).toEqual([{ id: "conn1" }]);
    }
  });

  test("clearSocketMessages empties the list and the dropped count", () => {
    socketTab({}, { ws: ws({ messages: [msg("a")], dropped: 3 }) });
    useStore.getState().clearSocketMessages("t1");
    expect(tab().ws?.messages).toEqual([]);
    expect(tab().ws?.dropped).toBe(0);
  });
});

describe("gRPC tab actions", () => {
  const grpc = (partial: Partial<GrpcResult> = {}): GrpcResult => ({ callId: "g1", startedAt: 0, stream: "bidi", tls: false, headers: [], messages: [{ dir: "in", json: "{}", size: 2, atMs: 1 }], dropped: 4, sendOpen: true, ...partial });

  test("endGrpcSending tells the engine and closes sending on the tab", () => {
    socketTab({ method: "GRPC" }, { inflightId: "g1", grpc: grpc() });
    onInvoke(() => undefined);
    useStore.getState().endGrpcSending("t1");
    expect(callsTo("grpc_end")).toEqual([{ id: "g1" }]);
    expect(tab().grpc?.sendOpen).toBe(false);
  });

  test("endGrpcSending does nothing without a call in flight", () => {
    socketTab({ method: "GRPC" }, { grpc: grpc() });
    onInvoke(() => undefined);
    useStore.getState().endGrpcSending("t1");
    expect(callsTo("grpc_end")).toEqual([]);
    expect(tab().grpc?.sendOpen).toBe(true);
  });

  test("a call that fails to connect shows its error and the timing sent before it", async () => {
    socketTab({
      method: "GRPC",
      url: "localhost:50051",
      grpc: { ...defaultGrpc("localhost:50051"), service: "demo.Demo", method: "Get", stream: "unary" },
      body: { mode: "json", raw: "{}", form: [], multipart: [] },
    });
    onInvoke((cmd, args) => {
      if (cmd !== "grpc_invoke") return undefined;
      (args.onEvent as FakeChannel<GrpcEvent>).onmessage({ type: "timing", timing });
      throw "Connection refused";
    });
    await useStore.getState().callGrpc("t1", { skipScripts: true });
    expect(callsTo("grpc_invoke")).toHaveLength(1);
    const t = tab();
    expect(t.error).toBe("Connection refused");
    expect(t.errorTiming).toEqual(timing);
    expect(t.grpc).toBeUndefined();
    expect(t.inflightId).toBeUndefined();
  });

  test("clearGrpcMessages empties the list and the dropped count", () => {
    socketTab({ method: "GRPC" }, { grpc: grpc() });
    useStore.getState().clearGrpcMessages("t1");
    expect(tab().grpc?.messages).toEqual([]);
    expect(tab().grpc?.dropped).toBe(0);
  });
});
