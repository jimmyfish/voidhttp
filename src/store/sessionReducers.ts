/**
 * The pure halves of the live sessions: each folds one batch of its engine's events into a copy of the tab's result.
 * runSession calls them; sessions.ts re-exports them.
 */
import type { GrpcEnd, GrpcMessage, GrpcResult, WsClose, WsMessage, WsResult } from "../types";
import type { GrpcEvent } from "../lib/grpc";
import type { WsEvent } from "../lib/ws";
import type { SioEvent } from "../lib/sio";
import type { KafkaEvent } from "../lib/kafka";
import type { MqttEvent } from "../lib/mqtt";
import type { PubsubEvent } from "../lib/pubsub";
import type { Reduced } from "./runSession";

/** A call or session over the size limit keeps everything but its messages, which are counted as left out. */
export const withoutMessages = <R extends GrpcResult | WsResult>(r: R): R => ({ ...r, messages: [], dropped: (r.dropped ?? 0) + r.messages.length });

// ---------- reducers: one batch of engine events into a copy of the tab's result ----------

export function reduceGrpc(prev: GrpcResult, batch: GrpcEvent[]): Reduced<GrpcResult> {
  const g: GrpcResult = { ...prev };
  const incoming: GrpcMessage[] = [];
  let ended = false;
  for (const e of batch) {
    if (e.type === "headers") g.headers = e.metadata;
    else if (e.type === "message") incoming.push({ dir: e.dir, json: e.json, size: e.size, atMs: e.atMs });
    else if (e.type === "timing") g.timing = e.timing;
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
      if (e.kind === "event") {
        const { type: _, ...m } = e;
        incoming.push(m);
      } else if (e.kind === "ack") {
        const { type: _, ...m } = e;
        incoming.push(m);
      } else {
        const { type: _, ...m } = e;
        incoming.push(m);
      }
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
      if (e.kind === "ack") {
        const { type: _, ...m } = e;
        incoming.push(m);
      } else {
        const { type: _, ...m } = e;
        incoming.push(m);
      }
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
      if (e.kind === "ack") {
        const { type: _, ...m } = e;
        incoming.push(m);
      } else {
        const { type: _, ...m } = e;
        incoming.push(m);
      }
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
      if (e.kind === "ack") {
        const { type: _, ...msg } = e;
        incoming.push(msg);
      } else {
        const { type: _, ...msg } = e;
        incoming.push(msg);
      }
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
