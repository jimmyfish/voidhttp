/**
 * GraphQL subscriptions over a WebSocket. The socket is the WebSocket engine's (src-tauri/src/ws.rs);
 * the GraphQL protocol on top of it runs here: connection_init, wait for connection_ack, subscribe,
 * answer pings, and complete or stop on Unsubscribe. Every frame either way lands in the message list,
 * so the response pane reads events straight from it.
 *
 * Two protocols:
 * - "graphql-ws": graphql-transport-ws, what the graphql-ws library speaks (subscribe / next / error / complete, ping / pong)
 * - "legacy": Apollo's subscriptions-transport-ws, offered as subprotocol "graphql-ws" (start / data / error / complete / stop, ka)
 */
import type { GqlDef, GqlSubDef, GqlSubSession, RequestDef, Settings } from "../types";
import { defaultGql, GQL_ACCEPT, gqlErrors, isGql, pickedOperation, type GqlError } from "./graphql";
import { effectiveOptions, prepare } from "./http";
import { stripJsonComments } from "./jsonc";
import { resolve, type VarScope } from "./vars";
import type { PreparedWs, WsEvent } from "./ws";

export type GqlSubProtocol = NonNullable<GqlSubDef["protocol"]>;

/** Offered in Sec-WebSocket-Protocol, per protocol. */
export const SUBPROTOCOL: Record<GqlSubProtocol, string> = { "graphql-ws": "graphql-transport-ws", legacy: "graphql-ws" };

/** The one subscription a connection carries. */
const SUB_ID = "1";

/** A GraphQL request whose picked operation is a subscription: it goes out over a WebSocket, not as a POST. */
export function isGqlSub(r: Pick<RequestDef, "method" | "gql">): boolean {
  if (!isGql(r)) return false;
  return pickedOperation(r.gql ?? defaultGql())?.kind === "subscription";
}

export const subProtocol = (def: GqlDef | undefined): GqlSubProtocol => def?.sub?.protocol ?? "graphql-ws";

/** graphql-ws close codes (its CloseCode enum), named; others fall back to the RFC 6455 names. */
export const GQL_CLOSE_NAMES: Record<number, string> = {
  4400: "Bad request",
  4401: "Unauthorized",
  4403: "Forbidden",
  4406: "Subprotocol not acceptable",
  4408: "Connection initialisation timeout",
  4409: "Subscriber already exists",
  4429: "Too many initialisation requests",
  4500: "Internal server error",
  4504: "Connection acknowledgement timeout",
};

/** The address a subscription connects to: http(s) becomes ws(s), as the engine does; for display before Subscribe. */
export function wsAddress(url: string): string {
  const s = url.trim();
  if (/^https:\/\//i.test(s)) return `wss://${s.slice(8)}`;
  if (/^http:\/\//i.test(s)) return `ws://${s.slice(7)}`;
  return s;
}

/** The `type` of a protocol message, or undefined when the text is not one. */
export function frameType(text: string): string | undefined {
  if (!text.startsWith("{")) return undefined;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && typeof v.type === "string" ? v.type : undefined;
  } catch {
    return undefined;
  }
}

/** Messages that carry an event: graphql-ws `next`, legacy `data`. */
export const isEventType = (type: string | undefined) => type === "next" || type === "data";

/** An event message's `payload` (`{ data, errors }`) as text, and its GraphQL errors. */
export function eventPayload(text: string): { payload: string; data: string; errors: GqlError[] } {
  try {
    const v = JSON.parse(text) as { payload?: { data?: unknown } };
    const payload = JSON.stringify(v.payload ?? null);
    const data = v.payload && typeof v.payload === "object" && "data" in v.payload ? JSON.stringify(v.payload.data) : payload;
    return { payload, data, errors: gqlErrors(payload) };
  } catch {
    return { payload: text, data: text, errors: [] };
  }
}

/** A protocol message's payload as one line for the list; empty when it has none. */
export function framePayload(text: string): string {
  try {
    const v = JSON.parse(text) as { payload?: unknown };
    return v.payload === undefined ? "" : JSON.stringify(v.payload);
  } catch {
    return text;
  }
}

/** An `error` message's payload (graphql-ws: a list of errors; legacy: one error or a list) as rows. */
function errorsOf(payload: unknown): GqlError[] {
  const list = Array.isArray(payload) ? payload : payload && typeof payload === "object" ? [payload] : [{ message: String(payload ?? "Unknown error") }];
  const rows = gqlErrors(JSON.stringify({ errors: list }));
  return rows.length ? rows : [{ message: "The server refused the subscription" }];
}

// ---------- prepare ----------

export interface PreparedGqlSub {
  ws: PreparedWs;
  protocol: GqlSubProtocol;
  /** connection_init's payload; absent sends none */
  init?: Record<string, unknown>;
  /** subscribe's payload: query, operationName, variables */
  subscribe: Record<string, unknown>;
  /** graphql-ws: seconds between `ping` messages (legacy pings with WebSocket frames instead) */
  pingSec: number;
  ackTimeoutMs: number;
  operation: string;
}

const parseJson = (raw: string, what: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`${what} is not valid JSON: ${(e as Error).message}`);
  }
};

/**
 * `wire` is what scripts saw and auth signed: the GraphQL request as its POST (see gqlAsHttp), so a pre-request
 * script that changed the URL, a header or the body changes the subscription too. `def` is the request's GraphQL
 * definition, for the subscription settings.
 */
export function prepareGqlSub(wire: RequestDef, def: GqlDef, scope: VarScope, settings: Settings): PreparedGqlSub {
  const sub = def.sub ?? {};
  const protocol = sub.protocol ?? "graphql-ws";
  const p = prepare({ ...wire, body: { ...wire.body, mode: "none" } }, scope);
  const options = effectiveOptions(p.options, settings);
  // the Accept GraphQL adds for a POST means nothing on an upgrade
  const headers = p.headers.filter((h) => !(h.key.toLowerCase() === "accept" && h.value === GQL_ACCEPT));
  const own = sub.url?.trim();
  const url = own ? resolve(own, scope).trim() : p.url.trim();

  const subscribe = parseJson(resolve(stripJsonComments(wire.body.raw), scope), "The request");
  if (!subscribe || typeof subscribe !== "object" || Array.isArray(subscribe)) throw new Error("The request is not a GraphQL payload");
  const raw = sub.payload?.trim() ? resolve(stripJsonComments(sub.payload), scope).trim() : "";
  const init = raw ? parseJson(raw, "The connection payload") : undefined;
  if (init !== undefined && (!init || typeof init !== "object" || Array.isArray(init))) throw new Error("The connection payload must be a JSON object");
  const pingSec = Math.max(0, Math.floor(sub.pingSec || 0));
  return {
    ws: {
      url,
      headers,
      subprotocols: [SUBPROTOCOL[protocol]],
      insecure: options.insecure,
      // legacy has no ping message: keep it alive with WebSocket pings
      pingSec: protocol === "legacy" ? pingSec : 0,
      timeoutMs: options.timeoutMs,
    },
    protocol,
    ...(init !== undefined && { init: init as Record<string, unknown> }),
    subscribe: subscribe as Record<string, unknown>,
    pingSec: protocol === "graphql-ws" ? pingSec : 0,
    ackTimeoutMs: options.timeoutMs,
    operation: pickedOperation(def)?.name ?? "",
  };
}

// ---------- the protocol ----------

export interface GqlSubDriver {
  /** every engine event goes through here first */
  onEvent(e: WsEvent): void;
  /** Unsubscribe: say so to the server, then close */
  stop(): void;
}

/**
 * Drives one subscription on an open-or-opening socket. `send` and `close` are the engine's; `onSession` gets
 * what the response pane shows beside the messages (ack, completion, errors).
 */
export function gqlSubDriver(
  p: PreparedGqlSub,
  io: { send: (text: string) => Promise<void>; close: () => Promise<void>; onSession: (patch: Partial<GqlSubSession>) => void },
): GqlSubDriver {
  const legacy = p.protocol === "legacy";
  let acked = false;
  let ended = false;
  let ackTimer: ReturnType<typeof setTimeout> | undefined;
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  // one after another: two engine calls in flight could land out of order, and Close must follow the last send
  let last: Promise<unknown> = Promise.resolve();
  const send = (msg: Record<string, unknown>) => {
    last = last.then(() => io.send(JSON.stringify(msg))).catch(() => undefined);
  };
  const stopTimers = () => {
    clearTimeout(ackTimer);
    clearInterval(pingTimer);
  };
  const end = () => {
    if (ended) return;
    ended = true;
    stopTimers();
    last = last.then(() => io.close()).catch(() => undefined);
  };

  return {
    onEvent(e) {
      if (e.type === "open") {
        send({ type: "connection_init", ...(p.init && { payload: p.init }) });
        if (p.ackTimeoutMs > 0)
          ackTimer = setTimeout(() => {
            if (acked) return;
            io.onSession({ ackTimeoutMs: p.ackTimeoutMs });
            end();
          }, p.ackTimeoutMs);
        return;
      }
      if (e.type === "close" || e.type === "refused") {
        ended = true;
        stopTimers();
        return;
      }
      if (e.type !== "message" || e.dir !== "in" || e.kind !== "text" || ended) return;
      let msg: { type?: unknown; payload?: unknown };
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      switch (msg.type) {
        case "connection_ack":
          if (acked) return;
          acked = true;
          clearTimeout(ackTimer);
          io.onSession({ ackMs: e.atMs });
          send({ id: SUB_ID, type: legacy ? "start" : "subscribe", payload: p.subscribe });
          if (p.pingSec > 0) pingTimer = setInterval(() => send({ type: "ping" }), p.pingSec * 1000);
          return;
        case "ping":
          if (!legacy) send({ type: "pong", ...(msg.payload !== undefined && { payload: msg.payload }) });
          return;
        case "error":
        case "connection_error":
          io.onSession({ errors: errorsOf(msg.payload) });
          end();
          return;
        case "complete":
          io.onSession({ completed: true });
          // graphql-ws: the operation is over and nothing else rides this socket; legacy says goodbye first
          if (legacy) send({ type: "connection_terminate" });
          end();
          return;
      }
    },
    stop() {
      if (ended) return;
      if (acked) {
        send({ id: SUB_ID, type: legacy ? "stop" : "complete" });
        if (legacy) send({ type: "connection_terminate" });
      }
      end();
    },
  };
}
