/**
 * What a request's method makes it, in one place: how it goes out, and what it takes from its collection and folders.
 * Every other method (GET, POST… and "GQL") is a plain request and response.
 */
import type { RequestDef } from "../types";
import { defaultGql, isGql, pickedOperation } from "./graphql";

export interface Kind {
  /** a connection that stays open (socket, topic, broker): it lands as a session in `tab.ws`, not as a response */
  session: boolean;
  /** takes auth and headers from above */
  inherits: boolean;
  /** its connection can only carry auth as a header or param */
  headerOnly: boolean;
  /** its scripts (and the ones above) run around its send */
  runsScripts: boolean;
}

const REQUEST: Kind = { session: false, inherits: true, headerOnly: false, runsScripts: true };
const SOCKET: Kind = { session: true, inherits: true, headerOnly: true, runsScripts: false };
// Kafka, MQTT and Pub/Sub have auth of their own kind and headers that mean something else: they take nothing
const BROKER: Kind = { session: true, inherits: false, headerOnly: false, runsScripts: false };

// a Map, not an object: a typed-in method like "constructor" must not find a prototype key
const KINDS = new Map<string, Kind>([
  ["GRPC", { session: false, inherits: true, headerOnly: true, runsScripts: true }],
  ["WS", SOCKET],
  ["SIO", SOCKET],
  ["KAFKA", BROKER],
  ["MQTT", BROKER],
  ["PUBSUB", BROKER],
]);

export const kindOf = (method: string): Kind => KINDS.get(method) ?? REQUEST;

/** gRPC, WebSocket, Socket.IO, Kafka, MQTT or Pub/Sub: anything that is not an HTTP request (GraphQL is one). */
export const isNonHttp = (method: string): boolean => KINDS.has(method);

const NAMES = new Map([
  ["GQL", "GraphQL"],
  ["GRPC", "gRPC"],
  ["WS", "WebSocket"],
  ["SIO", "Socket.IO"],
  ["KAFKA", "Kafka"],
  ["MQTT", "MQTT"],
  ["PUBSUB", "Pub/Sub"],
]);

/** How a method is named for people: HTTP methods as they are, the other protocols by name (GRPC is gRPC). */
export const kindName = (method: string): string => NAMES.get(method) ?? method;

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
