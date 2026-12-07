/**
 * The live sessions a tab can hold: gRPC calls, WebSocket and Socket.IO, GraphQL subscriptions, Kafka, MQTT and Pub/Sub.
 * Each sets its tab up and folds its engine's events; runSession does the batching, trimming and history around them.
 */
import { invoke } from "@tauri-apps/api/core";
import type { GrpcEnd, GrpcMessage, GrpcResult, HistoryEntry, RequestDef, ScriptRun, Settings, WsClose, WsMessage, WsResult } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { fakeReady, type VarScope } from "../lib/vars";
import { clientStreams, findMethod, grpcCancel, grpcEndSending, grpcSend, invokeGrpc, loadSchema, prepareGrpc, type GrpcEvent } from "../lib/grpc";
import { connectWs, prepareWs, wsClose, wsMessageText, wsSend, type WsEvent } from "../lib/ws";
import { gqlSubDriver, prepareGqlSub } from "../lib/gqlSub";
import { connectSio, isSio, maskAuth, prepareSio, sioClose, sioEmit, sioEmitOf, type PreparedSio, type SioEvent } from "../lib/sio";
import { connectKafka, defaultKafka, isKafka, kafkaClose, kafkaPause, kafkaProduce, kafkaRefresh, kafkaSeek, prepareKafka, produceOf, type KafkaEvent } from "../lib/kafka";
import { connectMqtt, defaultMqtt, isMqtt, mqttClose, mqttPublish, mqttSubscriptions, prepareMqtt, publishOf, subsOf, type MqttEvent } from "../lib/mqtt";
import { connectPubsub, defaultPubsub, isPubsub, preparePubsub, pubsubClose, pubsubPause, pubsubPublish, pubsubPull, pubsubRefresh, publishOf as pubsubMessageOf, type PubsubEvent } from "../lib/pubsub";
import { loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";
import { release, track } from "./inflight";
import { scriptHost } from "./scripting";
import { scriptChain } from "../lib/inherit";
import { GRPC_SLOT, session, WS_SLOT, type Reduced } from "./runSession";

/** A gRPC stream keeps this many messages on screen; older ones are counted, not kept. */
const GRPC_MESSAGE_LIMIT = 2000;
/** A WebSocket keeps this many messages on screen, the same way. */
const WS_MESSAGE_LIMIT = 2000;

/** Kafka, MQTT and Pub/Sub keep the Keep setting's count on screen, within bounds. */
const keepOf = (keep: number | undefined) => Math.min(100_000, Math.max(50, Math.floor(keep || 1000)));

/** Kafka produces and MQTT publishes are numbered so each ack finds its message. */
let produceSeq = 0;

/** gRPC tabs looking up how their method streams before the first call; a second Invoke waits it out. */
// keyed by tab and before any inflight id exists, so not part of the inflight registry: nothing to stop yet
const resolvingGrpc = new Set<string>();

/** Each session kind's engine close, by method; anything else is a WebSocket. */
const CLOSE = new Map<string, (id: string) => Promise<void>>([
  ["KAFKA", kafkaClose],
  ["MQTT", mqttClose],
  ["PUBSUB", pubsubClose],
  ["SIO", sioClose],
  ["WS", wsClose],
]);
const closeOf = (method: string) => CLOSE.get(method) ?? wsClose;

/** Stores a gRPC call with its history entry, like keepResponse; a call over the size limit keeps status and metadata only. */
function keepGrpc(id: string, result: GrpcResult, settings: Settings, notify: (msg: string) => void): HistoryEntry["kept"] {
  if (settings.keepResponses === false) return undefined;
  const size = result.messages.reduce((n, m) => n + m.json.length, 0);
  const over = size > (settings.keepResponseMaxMb ?? 1) * 1024 * 1024;
  const data: GrpcResult = { ...result, callId: undefined, sendOpen: false, ...(over && { messages: [], dropped: (result.dropped ?? 0) + result.messages.length }) };
  invoke("save_response", { id, data }).catch((e) => notify(`Could not keep the response: ${e}`));
  return over ? "meta" : "full";
}

/** Stores a WebSocket session with its history entry, like keepGrpc. */
function keepWs(id: string, result: WsResult, settings: Settings, notify: (msg: string) => void): HistoryEntry["kept"] {
  if (settings.keepResponses === false) return undefined;
  const size = result.messages.reduce((n, m) => n + m.data.length, 0);
  const over = size > (settings.keepResponseMaxMb ?? 1) * 1024 * 1024;
  const data: WsResult = { ...result, connId: undefined, ...(over && { messages: [], dropped: (result.dropped ?? 0) + result.messages.length }) };
  invoke("save_response", { id, data }).catch((e) => notify(`Could not keep the response: ${e}`));
  return over ? "meta" : "full";
}

// ---------- reducers: one batch of engine events into a copy of the tab's result ----------

export function reduceGrpc(prev: GrpcResult, batch: GrpcEvent[]): Reduced<GrpcResult> {
  const g: GrpcResult = { ...prev };
  const incoming: GrpcMessage[] = [];
  let ended = false;
  for (const e of batch) {
    if (e.type === "headers") g.headers = e.metadata;
    else if (e.type === "message") incoming.push({ dir: e.dir, json: e.json, size: e.size, atMs: e.atMs });
    else {
      const end: GrpcEnd = { code: e.code, status: e.status, message: e.message, details: e.details, trailers: e.trailers, elapsedMs: e.elapsedMs };
      g.end = end;
      g.sendOpen = false;
      ended = true;
    }
  }
  return { next: g, incoming, ended };
}

/** WebSocket and Socket.IO; a GraphQL subscription's frames are plain WebSocket events. */
export function reduceSocket(prev: WsResult, batch: (WsEvent | SioEvent)[]): Reduced<WsResult> {
  const w: WsResult = { ...prev };
  const incoming: WsMessage[] = [];
  let ended = false;
  for (const e of batch) {
    if (e.type === "open" || e.type === "refused") {
      const { type, ...hs } = e;
      w.handshake = hs;
      if (type === "refused") {
        w.refused = true;
        ended = true;
      }
    } else if (e.type === "message") {
      const { type: _, ...m } = e;
      incoming.push(m);
    } else if (e.type === "engine") {
      const { type: _, atMs: __, ...engine } = e;
      w.sio = { ...w.sio!, engine };
    } else if (e.type === "joined") w.sio = { ...w.sio!, namespace: e.namespace, sid: e.sid, joinedMs: e.atMs };
    else if (e.type === "connectError") w.sio = { ...w.sio!, namespace: e.namespace, error: { message: e.message, data: e.data } };
    else if (e.type === "ackTimeout") w.sio = { ...w.sio!, late: [...(w.sio?.late ?? []), e.ackId] };
    else {
      const close: WsClose = { code: e.code, reason: e.reason, by: e.by, elapsedMs: e.elapsedMs };
      w.close = close;
      ended = true;
    }
  }
  return { next: w, incoming, ended };
}

export function reduceKafka(prev: WsResult, batch: KafkaEvent[], notices: string[]): Reduced<WsResult> {
  const w: WsResult = { ...prev, kafka: { ...prev.kafka! } };
  const k = w.kafka!;
  let incoming: WsMessage[] = [];
  let ended = false;
  for (const e of batch) {
    if (e.type === "connected") {
      k.cluster = e.cluster;
      k.from = e.from;
      k.connectedMs = e.elapsedMs;
    } else if (e.type === "topic") k.cluster = e.cluster;
    else if (e.type === "message") {
      const { type: _, ...m } = e;
      incoming.push(m);
    } else if (e.type === "seeked") {
      // reading starts over: so does the list
      w.messages = [];
      w.dropped = 0;
      incoming = [];
      k.from = e.from;
      k.paused = false;
      k.waiting = undefined;
    } else if (e.type === "paused") {
      k.paused = e.paused;
      k.waiting = undefined;
    } else if (e.type === "waiting") k.waiting = e.count;
    else if (e.type === "notice") notices.push(e.message);
    else if (e.type === "failed") {
      const { type: _, ...f } = e;
      k.failed = f;
      ended = true;
    } else {
      const close: WsClose = { code: 0, reason: e.reason, by: e.by, elapsedMs: e.elapsedMs };
      w.close = close;
      ended = true;
    }
  }
  return { next: w, incoming, ended };
}

export function reducePubsub(prev: WsResult, batch: PubsubEvent[], notices: string[]): Reduced<WsResult> {
  const w: WsResult = { ...prev, pubsub: { ...prev.pubsub! } };
  const p = w.pubsub!;
  const incoming: WsMessage[] = [];
  let ended = false;
  for (const e of batch) {
    if (e.type === "connected") {
      p.info = e.info;
      p.connectedMs = e.elapsedMs;
    } else if (e.type === "topic") p.info = e.info;
    else if (e.type === "message") {
      const { type: _, ...m } = e;
      incoming.push(m);
    } else if (e.type === "pulled") {
      // the pull line sits above the messages it brought: after = how many were in the list before
      const after = (w.dropped ?? 0) + w.messages.length + incoming.length;
      p.pulls = [...(p.pulls ?? []), { n: e.n, count: e.count, skipped: e.skipped, atMs: e.atMs, after }];
    } else if (e.type === "paused") p.paused = e.paused;
    else if (e.type === "notice") notices.push(e.message);
    else if (e.type === "failed") {
      const { type: _, ...f } = e;
      p.failed = f;
      ended = true;
    } else {
      w.close = { code: 0, reason: e.reason, by: e.by, elapsedMs: e.elapsedMs };
      ended = true;
    }
  }
  return { next: w, incoming, ended };
}

export function reduceMqtt(prev: WsResult, batch: MqttEvent[]): Reduced<WsResult> {
  const w: WsResult = { ...prev, mqtt: { ...prev.mqtt!, subs: { ...prev.mqtt!.subs } } };
  const m = w.mqtt!;
  const incoming: WsMessage[] = [];
  let ended = false;
  for (const e of batch) {
    if (e.type === "connected") m.conn = e.info;
    else if (e.type === "subscribed") for (const r of e.results) m.subs[r.filter] = { qos: r.qos, granted: r.granted, error: r.error };
    else if (e.type === "unsubscribed") for (const f of e.filters) delete m.subs[f];
    else if (e.type === "message") {
      const { type: _, ...msg } = e;
      incoming.push(msg);
    } else if (e.type === "failed") {
      const { type: _, ...f } = e;
      m.failed = f;
      ended = true;
    } else {
      w.close = { code: e.code ?? 0, reason: e.reason, by: e.by, elapsedMs: e.elapsedMs };
      ended = true;
    }
  }
  return { next: w, incoming, ended };
}

/** Kafka, MQTT and Pub/Sub: the stand-in close when the engine is done without one. */
const brokerLost = (elapsedMs: number) => ({ type: "close" as const, by: "lost" as const, reason: "The connection ended without a close", elapsedMs });

export type SessionActions = Pick<
  State,
  | "callGrpc"
  | "sendGrpcMessage"
  | "endGrpcSending"
  | "clearGrpcMessages"
  | "openSocket"
  | "openKafka"
  | "openMqtt"
  | "openPubsub"
  | "pullPubsub"
  | "pausePubsub"
  | "refreshPubsub"
  | "syncMqttSubs"
  | "sendSocketMessage"
  | "seekKafka"
  | "pauseKafka"
  | "refreshKafka"
  | "closeSocket"
  | "clearSocketMessages"
>;

export function createSessions(set: SetState, get: GetState, deps: Deps) {
  const { applyToProject, projectOf, fakeFor } = deps;
  const notify = (msg: string) => get().notify(msg);

  /** A WebSocket or Socket.IO session, or a GraphQL subscription riding a WebSocket, once its tab shows `fresh`. */
  const socketSession = (o: { pid: string | null; tabId: string; connId: string; request: RequestDef; ref?: string; fresh: WsResult }) =>
    session<WsResult, WsEvent | SioEvent>(
      {
        ...o,
        id: o.connId,
        slot: WS_SLOT,
        limit: WS_MESSAGE_LIMIT,
        reduce: reduceSocket,
        urgent: (e) => e.type === "close" || e.type === "refused",
        lost: (elapsedMs) => ({ type: "close", code: 1006, reason: "The connection ended without a close", by: "lost", elapsedMs }),
        summary: (w) => ({ status: w.handshake?.status, elapsedMs: w.close?.elapsedMs ?? w.handshake?.elapsedMs }),
        keepResult: (id, w) => keepWs(id, w, get().settings, notify),
        recordsFailure: (error) => error !== "Connection cancelled",
      },
      deps,
      get,
    );

  /**
   * A GraphQL subscription, once sendTab has run the pre-request scripts: the WebSocket engine carries it and
   * gqlSubDriver speaks the protocol. Every frame lands in the tab's message list, batched like openSocket's;
   * the session (ack, completion, errors) beside it. One history entry when it ends.
   */
  const subscribeGql = async (o: { tabId: string; pid: string | null; connId: string; request: RequestDef; wire: RequestDef; scope: VarScope; run: ScriptRun; ref?: string }) => {
    const { tabId, pid, connId, request, ref } = o;
    const still = () => requestTab(projectOf(pid)?.tabs ?? [], tabId)?.inflightId === connId;
    const logs = o.run.logs.length ? o.run : undefined;
    let prepared: ReturnType<typeof prepareGqlSub>;
    try {
      const authorized = await get().authorize(tabId, o.wire, { scope: o.scope });
      if (!still()) return;
      prepared = prepareGqlSub(authorized, request.gql ?? { query: "", variables: "" }, o.scope, get().settings);
    } catch (e) {
      applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === connId ? { ...t, inflightId: undefined, scripts: logs } : t)) }));
      return get().notify((e as Error).message);
    }
    const fresh: WsResult = { connId, startedAt: Date.now(), url: prepared.ws.url, messages: [], gql: { protocol: prepared.protocol, operation: prepared.operation } };
    applyToProject(pid, (d) => ({
      tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, scripts: logs, ws: fresh })),
    }));

    const s = socketSession({ pid, tabId, connId, request, ref, fresh });
    const driver = gqlSubDriver(prepared, {
      send: (text) => wsSend(connId, text),
      close: () => wsClose(connId),
      // what the protocol learned lands at once, ahead of the batched messages
      onSession: (patch) => s.patch((w) => ({ ...w, gql: { ...w.gql!, ...patch } })),
    });
    // from here on Cancel goes through the driver (Unsubscribe and closing the tab go through the protocol, not just the socket);
    // until now sendTab's entry just dropped the subscription
    await s.run((onEvent) => connectWs(connId, prepared.ws, onEvent), {
      stop: () => driver.stop(),
      // connectWs only sends WebSocket events, and the stand-in close is one too
      tap: (e) => driver.onEvent(e as WsEvent),
    });
  };

  const actions: SessionActions = {
    async callGrpc(tabId, opts) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab || tab.example) return;
      if (tab.inflightId) {
        // ⌘Enter on an open client or bidi stream sends the next message
        if (tab.grpc?.sendOpen) await get().sendGrpcMessage(tabId);
        return;
      }
      let def = tab.request.grpc;
      if (!def?.service || !def.method) return get().notify("Pick a method first");
      const pid = get().currentProjectId;
      const callId = uid();
      const settings = get().settings;
      // a pasted grpcurl command names the method but not how it streams: ask the schema once
      let source = tab.request;
      if (!def.stream) {
        if (resolvingGrpc.has(tabId)) return;
        resolvingGrpc.add(tabId);
        try {
          const eff = get().effectiveRequest(tabId);
          const sendable = await get().authorize(tabId, eff).catch(() => eff);
          const sc = await loadSchema(prepareGrpc(sendable, get().scopeFor(tabId), settings));
          const m = findMethod(sc.info, def.service, def.method);
          if (m) get().updateRequest(tabId, { grpc: { ...def, stream: m.stream, inputType: m.inputType } });
        } finally {
          resolvingGrpc.delete(tabId);
        }
        // read the tab again: it may have been edited, closed or sent meanwhile
        const now = requestTab(get().tabs, tabId);
        if (!now || now.inflightId || !now.request.grpc) return;
        source = now.request;
        def = now.request.grpc;
      }
      // what the request inherits from its collection and folders goes in here; history keeps it as it went out
      const request = get().effectiveRequest(tabId, structuredClone(source));

      // scripts, as for HTTP: the collection's first, then each folder's down, then the request's own;
      // the pre-request ones once before the call opens, the post-response ones once when it ends (cancelled too)
      const scriptsOn = settings.runScripts !== false && !opts?.skipScripts;
      const levels = get().levelsOfTab(tabId);
      const pre = scriptsOn ? scriptChain(levels, source.scripts, "pre") : [];
      const post = scriptsOn ? scriptChain(levels, source.scripts, "post") : [];
      const scripts = scriptHost(set, get, deps, { pid, colId: tab.savedRef?.collectionId, envId: get().activeEnvironmentId, ref: tab.savedRef?.nodeId });
      const methodPath = `${def.service}.${def.method}`;
      const run: ScriptRun = { tests: [], logs: [] };
      const mine = () => requestTab(projectOf(pid)?.tabs ?? [], tabId)?.inflightId === callId;
      let wire = request;
      let locals: Record<string, string> = {};
      if (pre.length) {
        // the tab is busy while they run: Cancel just stops waiting for them
        const drop = () => {
          release(callId, held);
          applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === callId ? { ...t, inflightId: undefined } : t)) }));
        };
        set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: callId, error: undefined })) }));
        const held = track(callId, "script", drop);
        let before: Awaited<ReturnType<typeof scripts.pre>>;
        try {
          before = await scripts.pre(pre, wire, run, mine, { grpc: { methodPath } });
        } finally {
          release(callId, held);
        }
        if (before === "dropped") return;
        if (before === "failed") {
          // nothing is called: the error stands in for the reply
          applyToProject(pid, (d) => ({
            tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response: undefined, grpc: undefined, error: undefined, fromHistory: undefined, scripts: run })),
          }));
          return;
        }
        wire = before.wire;
        locals = before.locals;
      }

      let call: ReturnType<typeof prepareGrpc>;
      // the tab was held for the scripts: give it back when the call cannot start
      const giveBack = () => {
        if (pre.length) applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === callId ? { ...t, inflightId: undefined, scripts: run } : t)) }));
      };
      try {
        const scope = get().scopeFor(tabId);
        // pm.variables the pre-request scripts set resolve {{name}} in this call
        for (const [k, v] of Object.entries(locals)) scope.set(k, v);
        await fakeReady(wire, scope);
        call = prepareGrpc(await get().authorize(tabId, wire, { scope }), scope, settings);
      } catch (e) {
        giveBack();
        return get().notify((e as Error).message);
      }
      // sent meanwhile (a sign-in can take a while): the other call stands; cancelled after the scripts: nothing to call
      if (pre.length ? !mine() : requestTab(get().tabs, tabId)?.inflightId) return;
      const stream = def.stream ?? "unary";
      const tls = /^https:\/\//i.test(call.target.address) || (!/^http:\/\//i.test(call.target.address) && call.target.tls);
      loadingRun.delete(tabId);
      const fresh: GrpcResult = { callId, startedAt: Date.now(), stream, tls, headers: [], messages: [], sendOpen: clientStreams(stream) };
      const ran = pre.length > 0 || post.length > 0;
      // into the project the call started in, should another one be open by now
      applyToProject(pid, (d) => ({
        tabs: patchTab(d.tabs, tabId, (t) => ({
          ...t,
          inflightId: callId,
          error: undefined,
          response: undefined,
          fromHistory: undefined,
          grpc: fresh,
          scripts: ran ? run : undefined,
        })),
      }));

      await session<GrpcResult, GrpcEvent>(
        {
          pid,
          tabId,
          id: callId,
          request,
          ref: tab.savedRef?.nodeId,
          slot: GRPC_SLOT,
          fresh,
          limit: GRPC_MESSAGE_LIMIT,
          reduce: reduceGrpc,
          urgent: (e) => e.type === "end",
          // the end event comes first; should it ever not, close the call rather than spin forever
          lost: (elapsedMs) => ({ type: "end", code: 2, status: "UNKNOWN", message: "The call ended without a status", trailers: [], elapsedMs }),
          summary: (g) => ({ status: g.end?.code, elapsedMs: g.end?.elapsedMs }),
          keepResult: (id, g) => keepGrpc(id, g, get().settings, notify),
          recordsFailure: () => true,
          // the call ended (or was cancelled): the post-response scripts read it as it ended
          onEnd: post.length
            ? async (g) => {
                const after = await scripts.post(post, wire, { grpc: { methodPath, result: g } }, locals, run);
                // only onto this call's result: a newer call replaced it
                applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.grpc?.callId === callId ? { ...t, scripts: after.run } : t)) }));
              }
            : undefined,
        },
        deps,
        get,
      ).run((onEvent) => invokeGrpc(callId, call, settings.timeoutMs, onEvent), { stop: () => void grpcCancel(callId).catch(() => undefined) });
    },

    async sendGrpcMessage(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.grpc?.sendOpen) return;
      try {
        const { message } = prepareGrpc(tab.request, get().scopeFor(tabId), get().settings);
        await grpcSend(tab.inflightId, message);
      } catch (e) {
        get().notify(String(e));
      }
    },

    endGrpcSending(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.grpc) return;
      grpcEndSending(tab.inflightId).catch((e) => get().notify(String(e)));
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => (t.grpc ? { ...t, grpc: { ...t.grpc, sendOpen: false } } : t)) }));
    },

    clearGrpcMessages(tabId) {
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => (t.grpc ? { ...t, grpc: { ...t.grpc, messages: [], dropped: 0 } } : t)),
      }));
    },

    async openSocket(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab || tab.example || tab.inflightId) return;
      if (isKafka(tab.request)) return get().openKafka(tabId);
      if (isMqtt(tab.request)) return get().openMqtt(tabId);
      if (isPubsub(tab.request)) return get().openPubsub(tabId);
      const pid = get().currentProjectId;
      const connId = uid();
      const settings = get().settings;
      const request = get().effectiveRequest(tabId, structuredClone(tab.request));
      const sio = isSio(request);
      let prepared: ReturnType<typeof prepareWs> | PreparedSio;
      try {
        const sendable = await get().authorize(tabId, request);
        prepared = sio ? prepareSio(sendable, get().scopeFor(tabId), settings) : prepareWs(sendable, get().scopeFor(tabId), settings);
      } catch (e) {
        return get().notify((e as Error).message);
      }
      if (requestTab(get().tabs, tabId)?.inflightId) return;
      loadingRun.delete(tabId);
      const fresh: WsResult = {
        connId,
        startedAt: Date.now(),
        url: prepared.url,
        messages: [],
        ...("eio" in prepared && { sio: { eio: prepared.eio, namespace: prepared.namespace || "/", auth: maskAuth(prepared.auth) } }),
      };
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: connId, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, ws: fresh })),
      }));

      const p = prepared;
      await socketSession({ pid, tabId, connId, request, ref: tab.savedRef?.nodeId, fresh }).run(
        (onEvent) => ("eio" in p ? connectSio(connId, p, onEvent) : connectWs(connId, p, onEvent)),
        { stop: () => void ("eio" in p ? sioClose : wsClose)(connId).catch(() => undefined) },
      );
    },

    async openKafka(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab || tab.example || tab.inflightId) return;
      const pid = get().currentProjectId;
      const connId = uid();
      const request = structuredClone(tab.request);
      const def = request.kafka ?? defaultKafka();
      const keep = keepOf(def.keep);
      const prepared = prepareKafka(request, get().scopeFor(tabId), get().settings);
      if (!prepared.brokers) return get().notify("Enter the bootstrap brokers, host:port");
      if (!prepared.topic) return get().notify("Enter a topic");
      loadingRun.delete(tabId);
      const fresh: WsResult = { connId, startedAt: Date.now(), url: prepared.brokers, messages: [], kafka: { topic: prepared.topic, from: prepared.from } };
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: connId, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, ws: fresh })),
      }));

      await session<WsResult, KafkaEvent>(
        {
          pid,
          tabId,
          id: connId,
          request,
          ref: tab.savedRef?.nodeId,
          slot: WS_SLOT,
          fresh,
          limit: keep,
          reduce: reduceKafka,
          urgent: (e) => e.type === "close" || e.type === "failed" || e.type === "connected" || e.type === "seeked",
          lost: brokerLost,
          summary: (w) => ({ status: w.kafka?.cluster && !w.kafka.failed ? 0 : undefined, elapsedMs: w.close?.elapsedMs ?? w.kafka?.failed?.elapsedMs }),
          keepResult: (id, w) => keepWs(id, w, get().settings, notify),
          recordsFailure: () => true,
        },
        deps,
        get,
      ).run((onEvent) => connectKafka(connId, prepared, onEvent), { stop: () => void kafkaClose(connId).catch(() => undefined) });
    },

    async openPubsub(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab || tab.example || tab.inflightId) return;
      const pid = get().currentProjectId;
      const connId = uid();
      const request = structuredClone(tab.request);
      const def = request.pubsub ?? defaultPubsub();
      const keep = keepOf(def.keep);
      const prepared = preparePubsub(request, get().scopeFor(tabId), get().settings);
      if (!prepared.project) return get().notify("Enter the Google Cloud project ID");
      if (!prepared.topic) return get().notify("Enter a topic");
      if ((prepared.mode === "peek" || prepared.mode === "consume") && !prepared.subscription) return get().notify("Pick the subscription to read in the Read tab");
      if (prepared.auth.kind === "key" && !prepared.auth.file) return get().notify("Choose the service account key file in the Auth tab");
      if (prepared.auth.kind === "token" && !prepared.auth.token) return get().notify("Enter an access token in the Auth tab");
      loadingRun.delete(tabId);
      const fresh: WsResult = {
        connId,
        startedAt: Date.now(),
        url: prepared.project,
        messages: [],
        pubsub: { project: prepared.project, topic: prepared.topic, mode: prepared.mode },
      };
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: connId, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, ws: fresh })),
      }));

      await session<WsResult, PubsubEvent>(
        {
          pid,
          tabId,
          id: connId,
          request,
          ref: tab.savedRef?.nodeId,
          slot: WS_SLOT,
          fresh,
          limit: keep,
          reduce: reducePubsub,
          urgent: (e) => e.type === "close" || e.type === "failed" || e.type === "connected" || e.type === "pulled",
          lost: brokerLost,
          summary: (w) => ({ status: w.pubsub?.info && !w.pubsub.failed ? 0 : undefined, elapsedMs: w.close?.elapsedMs ?? w.pubsub?.failed?.elapsedMs }),
          keepResult: (id, w) => keepWs(id, w, get().settings, notify),
          recordsFailure: () => true,
        },
        deps,
        get,
      ).run((onEvent) => connectPubsub(connId, prepared, onEvent), { stop: () => void pubsubClose(connId).catch(() => undefined) });
    },

    async openMqtt(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab || tab.example || tab.inflightId) return;
      const pid = get().currentProjectId;
      const connId = uid();
      const request = structuredClone(tab.request);
      const def = request.mqtt ?? defaultMqtt();
      const keep = keepOf(def.keep);
      let prepared;
      try {
        prepared = prepareMqtt(request, get().scopeFor(tabId), get().settings);
      } catch (e) {
        return get().notify(e instanceof Error ? e.message : String(e));
      }
      if (!prepared.url) return get().notify("Enter the broker URL, e.g. mqtt://broker.example.com:1883");
      loadingRun.delete(tabId);
      const fresh: WsResult = { connId, startedAt: Date.now(), url: prepared.url, messages: [], mqtt: { subs: {} } };
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: connId, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, ws: fresh })),
      }));

      const p = prepared;
      await session<WsResult, MqttEvent>(
        {
          pid,
          tabId,
          id: connId,
          request,
          ref: tab.savedRef?.nodeId,
          slot: WS_SLOT,
          fresh,
          limit: keep,
          reduce: reduceMqtt,
          urgent: (e) => e.type === "close" || e.type === "failed" || e.type === "connected",
          lost: brokerLost,
          summary: (w) => ({ status: w.mqtt?.conn && !w.mqtt.failed ? 0 : undefined, elapsedMs: w.close?.elapsedMs ?? w.mqtt?.failed?.elapsedMs }),
          keepResult: (id, w) => keepWs(id, w, get().settings, notify),
          recordsFailure: () => true,
        },
        deps,
        get,
      ).run((onEvent) => connectMqtt(connId, p, onEvent), { stop: () => void mqttClose(connId).catch(() => undefined) });
    },

    syncMqttSubs(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.mqtt?.conn || tab.ws.close || !isMqtt(tab.request)) return;
      const subs = subsOf(tab.request.mqtt ?? defaultMqtt(), get().scopeFor(tabId));
      // answers for filters no longer on the list (renamed, switched off, removed) go now, not at UNSUBACK
      const want = new Set(subs.map((s) => s.filter));
      const known = tab.ws.mqtt.subs;
      if (Object.keys(known).some((f) => !want.has(f)))
        set((s) => ({
          tabs: patchTab(s.tabs, tabId, (t) =>
            t.ws?.mqtt ? { ...t, ws: { ...t.ws, mqtt: { ...t.ws.mqtt, subs: Object.fromEntries(Object.entries(t.ws.mqtt.subs).filter(([f]) => want.has(f))) } } } : t,
          ),
        }));
      mqttSubscriptions(tab.inflightId, subs).catch((e) => get().notify(String(e)));
    },

    pullPubsub(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.pubsub?.info || tab.ws.close) return;
      const max = Math.min(1000, Math.max(1, Math.floor(tab.request.pubsub?.pullMax || 10)));
      pubsubPull(tab.inflightId, max).catch((e) => get().notify(String(e)));
    },

    pausePubsub(tabId, paused) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.pubsub?.info) return;
      pubsubPause(tab.inflightId, paused).catch((e) => get().notify(String(e)));
    },

    refreshPubsub(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.pubsub?.info) return;
      pubsubRefresh(tab.inflightId).catch((e) => get().notify(String(e)));
    },

    seekKafka(tabId, from) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.kafka?.cluster) return;
      kafkaSeek(tab.inflightId, from).catch((e) => get().notify(String(e)));
    },

    pauseKafka(tabId, paused) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.kafka?.cluster) return;
      kafkaPause(tab.inflightId, paused).catch((e) => get().notify(String(e)));
    },

    refreshKafka(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.ws?.kafka?.cluster) return;
      kafkaRefresh(tab.inflightId).catch((e) => get().notify(String(e)));
    },

    async sendSocketMessage(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (tab && isPubsub(tab.request)) {
        if (!tab.inflightId || !tab.ws?.pubsub?.info || tab.ws.close) return;
        try {
          await pubsubPublish(tab.inflightId, pubsubMessageOf(tab.request, get().scopeFor(tabId), ++produceSeq));
        } catch (e) {
          get().notify(e instanceof Error ? e.message : String(e));
        }
        return;
      }
      if (tab && isMqtt(tab.request)) {
        if (!tab.inflightId || !tab.ws?.mqtt?.conn || tab.ws.close) return;
        try {
          await mqttPublish(tab.inflightId, publishOf(tab.request, get().scopeFor(tabId), ++produceSeq));
        } catch (e) {
          get().notify(e instanceof Error ? e.message : String(e));
        }
        return;
      }
      if (tab && isKafka(tab.request)) {
        if (!tab.inflightId || !tab.ws?.kafka?.cluster || tab.ws.close) return;
        try {
          await kafkaProduce(tab.inflightId, produceOf(tab.request, get().scopeFor(tabId), ++produceSeq));
        } catch (e) {
          get().notify(e instanceof Error ? e.message : String(e));
        }
        return;
      }
      if (!tab?.inflightId || !tab.ws?.handshake || tab.ws.close) return;
      if (isSio(tab.request)) {
        if (tab.ws.sio?.joinedMs === undefined) return;
        const def = tab.request.sio;
        try {
          const { event, args } = sioEmitOf(tab.request, get().scopeFor(tabId));
          if (!event) return get().notify("Enter an event name");
          await sioEmit(tab.inflightId, event, args, def?.ack ? Math.max(0, Math.floor(def.ackTimeoutMs || 0)) : null);
        } catch (e) {
          get().notify(e instanceof Error ? e.message : String(e));
        }
        return;
      }
      const text = wsMessageText(tab.request, get().scopeFor(tabId));
      if (!text.trim()) return get().notify("The message is empty");
      try {
        await wsSend(tab.inflightId, text);
      } catch (e) {
        get().notify(String(e));
      }
    },

    closeSocket(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (tab?.inflightId) closeOf(tab.request.method)(tab.inflightId).catch((e) => get().notify(String(e)));
    },

    clearSocketMessages(tabId) {
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => (t.ws ? { ...t, ws: { ...t.ws, messages: [], dropped: 0 } } : t)),
      }));
    },
  };

  return { actions, subscribeGql };
}
