/**
 * The live sessions a tab can hold: gRPC calls, WebSocket and Socket.IO, GraphQL subscriptions, Kafka, MQTT and Pub/Sub.
 * Each sets its tab up and folds its engine's events; runSession does the batching, trimming and history around them.
 */
import type { RequestDef, RequestTab, ScriptRun, WsResult } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { collectionIdOf, requestTab } from "../lib/tabs";
import { levelsFor, withInherited } from "../lib/inherit";
import { tokenKeyFor } from "../lib/auth";
import type { VarScope } from "../lib/vars";
import { connectWs, prepareWs, wsClose, wsMessageText, wsSend, type WsEvent } from "../lib/ws";
import { gqlSubDriver, prepareGqlSub } from "../lib/gqlSub";
import { connectSio, isSio, maskAuth, prepareSio, sioClose, sioEmit, sioEmitOf, type PreparedSio, type SioEvent } from "../lib/sio";
import { connectKafka, defaultKafka, isKafka, kafkaClose, kafkaPause, kafkaProduce, kafkaRefresh, kafkaSeek, prepareKafka, produceOf, type KafkaEvent } from "../lib/kafka";
import { connectMqtt, defaultMqtt, isMqtt, mqttClose, mqttPublish, mqttSubscriptions, prepareMqtt, publishOf, subsOf, type MqttEvent } from "../lib/mqtt";
import { connectPubsub, defaultPubsub, isPubsub, preparePubsub, pubsubClose, pubsubPause, pubsubPublish, pubsubPull, pubsubRefresh, publishOf as pubsubMessageOf, type PubsubEvent } from "../lib/pubsub";
import { keepResult, loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";
import { session, WS_SLOT, type SessionSpec } from "./runSession";
import { reduceKafka, reduceMqtt, reducePubsub, reduceSocket, withoutMessages } from "./sessionReducers";
import { createGrpcActions } from "./grpcActions";

export { reduceGrpc, reduceKafka, reduceMqtt, reducePubsub, reduceSocket } from "./sessionReducers";

/** A WebSocket keeps this many messages on screen, the same way as GRPC_MESSAGE_LIMIT (grpcActions.ts). */
const WS_MESSAGE_LIMIT = 2000;

/** Kafka, MQTT and Pub/Sub keep the Keep setting's count on screen, within bounds. */
const keepOf = (keep: number | undefined) => Math.min(100_000, Math.max(50, Math.floor(keep || 1000)));

/** Kafka produces and MQTT publishes are numbered so each ack finds its message. */
let produceSeq = 0;

/** Each session kind's engine close, by method; anything else is a WebSocket. */
const CLOSE = new Map<string, (id: string) => Promise<void>>([
  ["KAFKA", kafkaClose],
  ["MQTT", mqttClose],
  ["PUBSUB", pubsubClose],
  ["SIO", sioClose],
  ["WS", wsClose],
]);
const closeOf = (method: string) => CLOSE.get(method) ?? wsClose;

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
  const { applyToProject, projectOf, fakeFor, varsIn } = deps;

  /** Stores a WebSocket session (or Socket.IO, Kafka, MQTT, Pub/Sub) with its history entry, like keepGrpc (grpcActions.ts). */
  const keepWs = (id: string, w: WsResult) => keepResult<WsResult>(get, id, w.messages.reduce((n, m) => n + m.data.length, 0), { ...w, connId: undefined }, withoutMessages);

  /**
   * Kafka, MQTT or Pub/Sub, once its request is checked: the tab shows `fresh`, and the session that `run` connects
   * keeps `keep` messages on screen.
   */
  const brokerSession = <E>(
    o: { pid: string | null; tabId: string; connId: string; request: RequestDef; ref?: string; fresh: WsResult; keep: number },
    spec: Pick<SessionSpec<WsResult, E>, "reduce" | "urgent" | "lost" | "summary">,
  ) => {
    loadingRun.delete(o.tabId);
    applyToProject(o.pid, (d) => ({
      tabs: patchTab(d.tabs, o.tabId, (t) => ({ ...t, inflightId: o.connId, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, ws: o.fresh })),
    }));
    return session<WsResult, E>(
      { ...o, id: o.connId, slot: WS_SLOT, limit: o.keep, keepResult: keepWs, recordsFailure: () => true, ...spec },
      deps,
      get,
    );
  };

  /**
   * Runs `fn` on the engine of tab `tabId`'s session when it is open and `ready` says it is up (connected, not closed);
   * a refusal becomes a toast. Resolves once the engine took it.
   */
  const onEngine = async (tabId: string, ready: (w: WsResult) => unknown, fn: (id: string, tab: RequestTab) => Promise<unknown>) => {
    const tab = requestTab(get().tabs, tabId);
    if (!tab?.inflightId || !tab.ws || !ready(tab.ws)) return;
    try {
      await fn(tab.inflightId, tab);
    } catch (e) {
      get().notify(e instanceof Error ? e.message : String(e));
    }
  };
  const kafkaUp = (w: WsResult) => w.kafka?.cluster;
  const pubsubUp = (w: WsResult) => w.pubsub?.info;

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
        keepResult: keepWs,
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
    ...createGrpcActions(set, get, deps),

    async openSocket(tabId) {
      const pid = get().currentProjectId;
      await fakeFor(tabId);
      const proj = projectOf(pid);
      const tab = requestTab(proj?.tabs ?? [], tabId);
      if (!tab || tab.example || tab.inflightId) return;
      if (isKafka(tab.request)) return get().openKafka(tabId);
      if (isMqtt(tab.request)) return get().openMqtt(tabId);
      if (isPubsub(tab.request)) return get().openPubsub(tabId);
      const connId = uid();
      const settings = get().settings;
      const levels = levelsFor(proj?.collections ?? [], tab.savedRef);
      const request = withInherited(structuredClone(tab.request), levels);
      const colId = collectionIdOf(tab);
      const envId = proj?.activeEnvironmentId ?? null;
      const tokenKey = tokenKeyFor(levels, tab.request.auth, tab.savedRef, tabId);
      const sio = isSio(request);
      let prepared: ReturnType<typeof prepareWs> | PreparedSio;
      try {
        const scope = varsIn(pid, colId, envId).scope;
        const sendable = await get().authorize(tabId, request, { scope, tokenKey });
        const freshScope = varsIn(pid, colId, projectOf(pid)?.activeEnvironmentId ?? envId).scope;
        prepared = sio ? prepareSio(sendable, freshScope, settings) : prepareWs(sendable, freshScope, settings);
      } catch (e) {
        return get().notify((e as Error).message);
      }
      const now = requestTab(projectOf(pid)?.tabs ?? [], tabId);
      if (!now || now.inflightId) return;
      loadingRun.delete(tabId);
      const fresh: WsResult = {
        connId,
        startedAt: Date.now(),
        url: prepared.url,
        messages: [],
        ...("eio" in prepared && { sio: { eio: prepared.eio, namespace: prepared.namespace || "/", auth: maskAuth(prepared.auth) } }),
      };
      applyToProject(pid, (d) => ({
        tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: connId, error: undefined, response: undefined, grpc: undefined, fromHistory: undefined, ws: fresh })),
      }));

      const p = prepared;
      await socketSession({ pid, tabId, connId, request, ref: tab.savedRef?.nodeId, fresh }).run(
        (onEvent) => ("eio" in p ? connectSio(connId, p, onEvent) : connectWs(connId, p, onEvent)),
        { stop: () => void ("eio" in p ? sioClose : wsClose)(connId).catch(() => undefined) },
      );
    },

    async openKafka(tabId) {
      const pid = get().currentProjectId;
      await fakeFor(tabId);
      const proj = projectOf(pid);
      const tab = requestTab(proj?.tabs ?? [], tabId);
      if (!tab || tab.example || tab.inflightId) return;
      const connId = uid();
      const request = structuredClone(tab.request);
      const def = request.kafka ?? defaultKafka();
      const keep = keepOf(def.keep);
      const scope = varsIn(pid, collectionIdOf(tab), proj?.activeEnvironmentId ?? null).scope;
      const prepared = prepareKafka(request, scope, get().settings);
      if (!prepared.brokers) return get().notify("Enter the bootstrap brokers, host:port");
      if (!prepared.topic) return get().notify("Enter a topic");
      const fresh: WsResult = { connId, startedAt: Date.now(), url: prepared.brokers, messages: [], kafka: { topic: prepared.topic, from: prepared.from } };

      await brokerSession<KafkaEvent>(
        { pid, tabId, connId, request, ref: tab.savedRef?.nodeId, fresh, keep },
        {
          reduce: reduceKafka,
          lost: brokerLost,
          urgent: (e) => e.type === "close" || e.type === "failed" || e.type === "connected" || e.type === "seeked",
          summary: (w) => ({ status: w.kafka?.cluster && !w.kafka.failed ? 0 : undefined, elapsedMs: w.close?.elapsedMs ?? w.kafka?.failed?.elapsedMs }),
        },
      ).run((onEvent) => connectKafka(connId, prepared, onEvent), { stop: () => void kafkaClose(connId).catch(() => undefined) });
    },

    async openPubsub(tabId) {
      const pid = get().currentProjectId;
      await fakeFor(tabId);
      const proj = projectOf(pid);
      const tab = requestTab(proj?.tabs ?? [], tabId);
      if (!tab || tab.example || tab.inflightId) return;
      const connId = uid();
      const request = structuredClone(tab.request);
      const def = request.pubsub ?? defaultPubsub();
      const keep = keepOf(def.keep);
      const scope = varsIn(pid, collectionIdOf(tab), proj?.activeEnvironmentId ?? null).scope;
      const prepared = preparePubsub(request, scope, get().settings);
      if (!prepared.project) return get().notify("Enter the Google Cloud project ID");
      if (!prepared.topic) return get().notify("Enter a topic");
      if ((prepared.mode === "peek" || prepared.mode === "consume") && !prepared.subscription) return get().notify("Pick the subscription to read in the Read tab");
      if (prepared.auth.kind === "key" && !prepared.auth.file) return get().notify("Choose the service account key file in the Auth tab");
      if (prepared.auth.kind === "token" && !prepared.auth.token) return get().notify("Enter an access token in the Auth tab");
      const fresh: WsResult = {
        connId,
        startedAt: Date.now(),
        url: prepared.project,
        messages: [],
        pubsub: { project: prepared.project, topic: prepared.topic, mode: prepared.mode },
      };

      await brokerSession<PubsubEvent>(
        { pid, tabId, connId, request, ref: tab.savedRef?.nodeId, fresh, keep },
        {
          reduce: reducePubsub,
          lost: brokerLost,
          urgent: (e) => e.type === "close" || e.type === "failed" || e.type === "connected" || e.type === "pulled",
          summary: (w) => ({ status: w.pubsub?.info && !w.pubsub.failed ? 0 : undefined, elapsedMs: w.close?.elapsedMs ?? w.pubsub?.failed?.elapsedMs }),
        },
      ).run((onEvent) => connectPubsub(connId, prepared, onEvent), { stop: () => void pubsubClose(connId).catch(() => undefined) });
    },

    async openMqtt(tabId) {
      const pid = get().currentProjectId;
      await fakeFor(tabId);
      const proj = projectOf(pid);
      const tab = requestTab(proj?.tabs ?? [], tabId);
      if (!tab || tab.example || tab.inflightId) return;
      const connId = uid();
      const request = structuredClone(tab.request);
      const def = request.mqtt ?? defaultMqtt();
      const keep = keepOf(def.keep);
      const scope = varsIn(pid, collectionIdOf(tab), proj?.activeEnvironmentId ?? null).scope;
      let prepared;
      try {
        prepared = prepareMqtt(request, scope, get().settings);
      } catch (e) {
        return get().notify(e instanceof Error ? e.message : String(e));
      }
      if (!prepared.url) return get().notify("Enter the broker URL, e.g. mqtt://broker.example.com:1883");
      const fresh: WsResult = { connId, startedAt: Date.now(), url: prepared.url, messages: [], mqtt: { subs: {} } };

      const p = prepared;
      await brokerSession<MqttEvent>(
        { pid, tabId, connId, request, ref: tab.savedRef?.nodeId, fresh, keep },
        {
          reduce: reduceMqtt,
          lost: brokerLost,
          urgent: (e) => e.type === "close" || e.type === "failed" || e.type === "connected",
          summary: (w) => ({ status: w.mqtt?.conn && !w.mqtt.failed ? 0 : undefined, elapsedMs: w.close?.elapsedMs ?? w.mqtt?.failed?.elapsedMs }),
        },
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
      void onEngine(
        tabId,
        (w) => pubsubUp(w) && !w.close,
        (id, tab) => pubsubPull(id, Math.min(1000, Math.max(1, Math.floor(tab.request.pubsub?.pullMax || 10)))),
      );
    },

    pausePubsub(tabId, paused) {
      void onEngine(tabId, pubsubUp, (id) => pubsubPause(id, paused));
    },

    refreshPubsub(tabId) {
      void onEngine(tabId, pubsubUp, pubsubRefresh);
    },

    seekKafka(tabId, from) {
      void onEngine(tabId, kafkaUp, (id) => kafkaSeek(id, from));
    },

    pauseKafka(tabId, paused) {
      void onEngine(tabId, kafkaUp, (id) => kafkaPause(id, paused));
    },

    refreshKafka(tabId) {
      void onEngine(tabId, kafkaUp, kafkaRefresh);
    },

    async sendSocketMessage(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (tab && isPubsub(tab.request))
        return onEngine(tabId, (w) => pubsubUp(w) && !w.close, (id, t) => pubsubPublish(id, pubsubMessageOf(t.request, get().scopeFor(tabId), ++produceSeq)));
      if (tab && isMqtt(tab.request)) return onEngine(tabId, (w) => w.mqtt?.conn && !w.close, (id, t) => mqttPublish(id, publishOf(t.request, get().scopeFor(tabId), ++produceSeq)));
      if (tab && isKafka(tab.request)) return onEngine(tabId, (w) => kafkaUp(w) && !w.close, (id, t) => kafkaProduce(id, produceOf(t.request, get().scopeFor(tabId), ++produceSeq)));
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
