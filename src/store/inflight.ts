import type { Tab } from "../types";

/**
 * What a send is doing, by its inflight id (`tab.inflightId`):
 * - "script": a pre-request script is running; nothing is on the wire yet
 * - "starting": a GraphQL subscription past Send without a socket yet (scripts, sign-in)
 * - "send": an HTTP or GraphQL request, signing in or on the wire
 * - "live": a gRPC call, or a session (WebSocket, Socket.IO, Kafka, MQTT, Pub/Sub, GraphQL subscription)
 */
export type Phase = "script" | "starting" | "send" | "live";

export interface Inflight {
  phase: Phase;
  /** Cancel, a closing tab or a deleted project: what stopping means in this phase */
  stop(): void;
}

const inflight = new Map<string, Inflight>();

/** `id` is now in `phase`, replacing whatever it was in; `release` takes the entry returned. */
export function track(id: string, phase: Phase, stop: () => void): Inflight {
  const entry: Inflight = { phase, stop };
  inflight.set(id, entry);
  return entry;
}

/** Forgets `entry`, unless a later phase of the same id took its place (a subscription's socket after its start). */
export function release(id: string, entry: Inflight) {
  if (inflight.get(id) === entry) inflight.delete(id);
}

/** Stops whatever a tab has in flight: an HTTP request, a gRPC call, a WebSocket or a Socket.IO connection. */
export function stopInflight(t: Tab) {
  if (t.kind === "request" && t.inflightId) inflight.get(t.inflightId)?.stop();
}
