/**
 * What a request's method makes it, in one place: how it goes out, and what it takes from its collection and folders.
 * Every other method (GET, POST… and "GQL") is a plain request and response.
 */
import type { RequestDef } from "../types";
import { defaultGql, isGql, pickedOperation } from "./graphql";

export type ProtocolBag = "gql" | "grpc" | "ws" | "sio" | "kafka" | "mqtt" | "pubsub";

export const PROTOCOL_BAGS: readonly ProtocolBag[] = ["gql", "grpc", "ws", "sio", "kafka", "mqtt", "pubsub"];

export interface Kind {
  /** a connection that stays open (socket, topic, broker): it lands as a session in `tab.ws`, not as a response */
  session: boolean;
  /** takes auth and headers from above */
  inherits: boolean;
  /** its connection can only carry auth as a header or param */
  headerOnly: boolean;
  /** its scripts (and the ones above) run around its send */
  runsScripts: boolean;
  /** gRPC, WebSocket, Socket.IO, Kafka, MQTT or Pub/Sub: anything that is not an HTTP request (GraphQL is one) */
  nonHttp: boolean;
  /** whether the collection runner can send it (HTTP and GraphQL queries/mutations) */
  runnable: boolean;
  /** whether the local mock server can serve it (HTTP and GraphQL queries/mutations) */
  mockable: boolean;
  /** how a history entry's numeric status is read: HTTP (<400), gRPC (0 is OK, else code), or broker (0 is OK, else ERR) */
  statusKind: "http" | "grpc" | "broker";
  /** display name when it differs from the method string (e.g. "GraphQL", "gRPC", "WebSocket") */
  name?: string;
  /** short label for tight places (tree, tabs, history) */
  shortLabel?: string;
  /** the protocol-specific settings bag on RequestDef */
  bag?: ProtocolBag;
  /** identity key for matching unsaved history entries */
  runKeyOf?: (r: RequestDef) => string;
}

const REQUEST: Kind = {
  session: false,
  inherits: true,
  headerOnly: false,
  runsScripts: true,
  nonHttp: false,
  runnable: true,
  mockable: true,
  statusKind: "http",
};
const SOCKET: Kind = {
  session: true,
  inherits: true,
  headerOnly: true,
  runsScripts: false,
  nonHttp: true,
  runnable: false,
  mockable: false,
  statusKind: "http",
};
// Kafka, MQTT and Pub/Sub have auth of their own kind and headers that mean something else: they take nothing
const BROKER: Kind = {
  session: true,
  inherits: false,
  headerOnly: false,
  runsScripts: false,
  nonHttp: true,
  runnable: false,
  mockable: false,
  statusKind: "broker",
};

// a Map, not an object: a typed-in method like "constructor" must not find a prototype key
const KINDS = new Map<string, Kind>([
  ["GQL", { ...REQUEST, name: "GraphQL", bag: "gql", runKeyOf: (r) => `GQL ${r.url} ${r.gql?.operation ?? ""}` }],
  [
    "GRPC",
    {
      session: false,
      inherits: true,
      headerOnly: true,
      runsScripts: true,
      nonHttp: true,
      runnable: false,
      mockable: false,
      statusKind: "grpc",
      name: "gRPC",
      shortLabel: "gRPC",
      bag: "grpc",
      runKeyOf: (r) => `GRPC ${r.url} ${r.grpc?.service}/${r.grpc?.method}`,
    },
  ],
  ["WS", { ...SOCKET, name: "WebSocket", bag: "ws" }],
  ["SIO", { ...SOCKET, name: "Socket.IO", bag: "sio" }],
  ["KAFKA", { ...BROKER, name: "Kafka", bag: "kafka", runKeyOf: (r) => `KAFKA ${r.url} ${r.kafka?.topic ?? ""}` }],
  ["MQTT", { ...BROKER, name: "MQTT", bag: "mqtt", runKeyOf: (r) => `MQTT ${r.url}` }],
  ["PUBSUB", { ...BROKER, name: "Pub/Sub", shortLabel: "PSUB", bag: "pubsub", runKeyOf: (r) => `PUBSUB ${r.url} ${r.pubsub?.topic ?? ""}` }],
]);

const HTTP_SHORT_LABELS = new Map<string, string>([
  ["DELETE", "DEL"],
  ["OPTIONS", "OPT"],
]);

export const kindOf = (method: string): Kind => KINDS.get(method) ?? REQUEST;

/** gRPC, WebSocket, Socket.IO, Kafka, MQTT or Pub/Sub: anything that is not an HTTP request (GraphQL is one). */
export const isNonHttp = (method: string): boolean => kindOf(method).nonHttp;

/** How a method is named for people: HTTP methods as they are, the other protocols by name (GRPC is gRPC). */
export const kindName = (method: string): string => kindOf(method).name ?? method;

/** Short method label for tight places: tree, tabs, history. */
export const shortMethodLabel = (method: string): string => {
  const u = method.toUpperCase();
  return kindOf(u).shortLabel ?? HTTP_SHORT_LABELS.get(u) ?? u;
};

/** What makes two history entries the same request when neither names its saved request. */
export const runKeyOf = (r: RequestDef): string => kindOf(r.method).runKeyOf?.(r) ?? `${r.method} ${r.url}`;

/** WebSocket, Socket.IO, Kafka, MQTT or Pub/Sub: Connect opens it and ⌘Enter sends on it. */
export const isSession = (r: { method: string }) => kindOf(r.method).session;

/**
 * A GraphQL request whose picked operation is a subscription: it goes out over a WebSocket, not as a POST.
 * It lives here, not in gqlSub.ts (which re-exports it as isGqlSub): gqlSub reaches inherit.ts through http.ts
 * and auth.ts, and inherit.ts imports this file, so this file must not import gqlSub.
 */
export const isGqlSubscription = (r: Pick<RequestDef, "method" | "gql">): boolean => isGql(r) && pickedOperation(r.gql ?? defaultGql())?.kind === "subscription";

/** Whatever lands as a live session in `tab.ws`: the session kinds and GraphQL subscriptions. */
export const isStreaming = (r: Pick<RequestDef, "method" | "gql">) => isSession(r) || isGqlSubscription(r);
