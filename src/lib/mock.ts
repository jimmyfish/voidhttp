/**
 * The local mock server's pure parts: a collection's mock settings with their defaults, its requests as routes
 * (path, method, the examples they answer with), what Rust gets of them, and the log's per-route counts.
 * Starting, stopping and the live sync live in src/store/mock.ts; the server itself in src-tauri/src/mock.rs.
 */
import { Channel, invoke } from "@tauri-apps/api/core";
import { pickedOperation, gqlOperations } from "./graphql";
import { isGqlSubscription } from "./kinds";
import type { Collection, MockConfig, MockExample, MockHit, MockRoute, RequestNode, TreeNode } from "../types";

/** What a mock server does when Collection.mock leaves a setting out. */
export const MOCK_DEFAULTS: Required<Omit<MockConfig, "skip" | "picks">> & { skip: string[]; picks: Record<string, string> } = {
  port: 4010,
  latencyMinMs: 40,
  latencyMaxMs: 180,
  errorRate: 0,
  errorStatus: 500,
  cors: true,
  lan: false,
  skip: [],
  picks: {},
};

/** The most hits a server's log keeps; older ones drop off the top. */
export const MOCK_LOG_MAX = 1000;

/** The request header that picks another example of the matched route by name. */
export const MOCK_HEADER = "x-mock-example";

/** The collection's mock config with every setting filled in; skip and picks are fresh copies. */
export function mockConfigOf(col: Collection | undefined): typeof MOCK_DEFAULTS {
  const m = col?.mock ?? {};
  // a key saved as undefined takes its default, like a missing one
  const set = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) as MockConfig;
  return { ...MOCK_DEFAULTS, ...set, skip: [...(set.skip ?? [])], picks: { ...set.picks } };
}

/** A path segment that is all one `{{var}}`, or holds one: it matches anything, as `:var`. */
const VAR_IN = /\{\{\s*([^}]*?)\s*\}\}/;

/**
 * The path a request's URL serves on the mock: what comes after its base (a leading `{{var}}`, or scheme and host),
 * query and fragment dropped, `{{var}}` segments as `:var`. "{{baseUrl}}/v1/c/{{id}}?x=1" -> "/v1/c/:id"; "" -> "/".
 */
export function mockPath(url: string): string {
  let rest = url.trim().replace(/[?#].*$/, "");
  const lead = /^\{\{[^}]*\}\}/.exec(rest);
  if (lead) {
    rest = rest.slice(lead[0].length);
    // "{{host}}:8080/x": the port belongs to the base
    rest = rest.replace(/^:\d+(?=\/|$)/, "");
  } else {
    const scheme = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i.exec(rest);
    if (scheme) rest = rest.slice(scheme[0].length);
    // "localhost:3000/x" or "api.example.com/x": a host with no scheme
    else if (!rest.startsWith("/") && /^[^/]*[.:]/.test(rest.split("/")[0]) && !rest.startsWith(":")) rest = rest.slice(rest.split("/")[0].length);
  }
  const segs = rest
    .split("/")
    .filter(Boolean)
    .map((s) => {
      const v = VAR_IN.exec(s);
      return v ? `:${v[1] || "var"}` : s;
    });
  return `/${segs.join("/")}`;
}

/** The `{{var}}` most of the collection's request URLs start with ("baseUrl"); undefined when none starts with one. */
export function mockBaseVar(col: Collection): string | undefined {
  const counts = new Map<string, number>();
  const walk = (nodes: TreeNode[]) => {
    for (const n of nodes) {
      if (n.type === "folder") walk(n.children);
      else {
        const m = /^\s*\{\{\s*([^}]+?)\s*\}\}/.exec(n.url);
        if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
      }
    }
  };
  walk(col.children);
  let best: string | undefined;
  let most = 0;
  // ties go to the one met first in tree order
  for (const [name, n] of counts) if (n > most) [best, most] = [name, n];
  return best;
}

// a Map, not an object: a typed-in method like "constructor" must not find a prototype key
const LIVE = new Map<string, string>([
  ["GRPC", "gRPC"],
  ["WS", "WebSocket"],
  ["SIO", "Socket.IO"],
  ["KAFKA", "Kafka"],
  ["MQTT", "MQTT"],
  ["PUBSUB", "Pub/Sub"],
]);

/** What a request is when the mock can't serve it (a live connection); undefined when it can. */
function liveKind(n: RequestNode): string | undefined {
  const kind = LIVE.get(n.method.toUpperCase());
  if (kind) return kind;
  // a subscription goes out over a WebSocket, not a POST the mock could answer
  if (isGqlSubscription(n)) return "GraphQL subscription";
  return undefined;
}

/** The GraphQL operation a request sends: the picked one, or the saved name when the document has none yet. */
function gqlOperation(n: RequestNode): string | undefined {
  if (!n.gql) return undefined;
  return pickedOperation(n.gql, gqlOperations(n.gql.query))?.name || n.gql.operation || undefined;
}

/** A request's saved HTTP examples, in their order, as the mock replays them; gRPC examples have no response and are left out. */
function examplesOf(n: RequestNode): MockExample[] {
  return (n.examples ?? []).flatMap((e) =>
    e.response
      ? [
          {
            id: e.id,
            name: e.name,
            status: e.response.status,
            statusText: e.response.statusText,
            headers: e.response.headers,
            body: e.response.body,
            bodyEncoding: e.response.bodyEncoding,
          },
        ]
      : [],
  );
}

/** Every request of the collection in tree order, as a route; the ones the mock can't serve carry `live`. */
export function buildMockItems(col: Collection, cfg: typeof MOCK_DEFAULTS = mockConfigOf(col)): MockRoute[] {
  const skip = new Set(cfg.skip);
  const out: MockRoute[] = [];
  const walk = (nodes: TreeNode[], path: string[]) => {
    for (const n of nodes) {
      if (n.type === "folder") {
        walk(n.children, [...path, n.name]);
        continue;
      }
      const live = liveKind(n);
      const gql = n.method.toUpperCase() === "GQL";
      const examples = examplesOf(n);
      const picked = cfg.picks[n.id];
      const pick = Math.max(0, picked ? examples.findIndex((e) => e.id === picked) : 0);
      const operation = gql && !live ? gqlOperation(n) : undefined;
      out.push({
        id: n.id,
        name: n.name,
        folder: path.join(" / "),
        requestMethod: n.method,
        method: gql ? "POST" : n.method.toUpperCase(),
        path: mockPath(n.url),
        ...(operation && { operation }),
        enabled: !skip.has(n.id),
        pick,
        examples,
        ...(live && { live }),
      });
    }
  };
  walk(col.children, []);
  return out;
}

/** The routes Rust serves: every item without `live`. */
export function servedRoutes(items: MockRoute[]): MockRoute[] {
  return items.filter((i) => !i.live);
}

/** What mock_start and mock_update take as settings (src-tauri MockSettings). */
export interface MockSettings {
  cors: boolean;
  latencyMinMs: number;
  latencyMaxMs: number;
  /** percent, 0 to 100 */
  errorRate: number;
  errorStatus: number;
}

/** The server's settings out of a filled-in config: whole milliseconds, max never under min, the rate kept in 0..100. */
export function mockSettings(cfg: Pick<typeof MOCK_DEFAULTS, "cors" | "latencyMinMs" | "latencyMaxMs" | "errorRate" | "errorStatus">): MockSettings {
  const min = Math.max(0, Math.round(cfg.latencyMinMs || 0));
  const max = Math.max(min, Math.round(cfg.latencyMaxMs || 0));
  return {
    cors: cfg.cors,
    latencyMinMs: min,
    latencyMaxMs: max,
    errorRate: Math.min(100, Math.max(0, cfg.errorRate || 0)),
    errorStatus: cfg.errorStatus,
  };
}

/** Hits per route id: a served answer counts (ok, inject, noex); a miss or a turned-off route doesn't. */
export function hitsByRoute(log: MockHit[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of log) {
    if (!h.routeId || (h.outcome !== "ok" && h.outcome !== "inject" && h.outcome !== "noex")) continue;
    out[h.routeId] = (out[h.routeId] ?? 0) + 1;
  }
  return out;
}

// ---------- wire (see src-tauri/src/mock.rs) ----------

/** What mock_start's channel sends. */
export type MockEvent = { kind: "hit"; hit: MockHit } | { kind: "stopped"; error?: string | null };

/** Where a started server listens. */
export interface MockStarted {
  url: string;
  port: number;
}

/** The prefix of mock_start's error when something else listens on the port. */
export const PORT_IN_USE = "port_in_use:";

/** Starts (or restarts) collection `id`'s server; hits and its end arrive on `onEvent`. */
export function mockStart(
  args: { id: string; port: number; lan: boolean; settings: MockSettings; routes: MockRoute[] },
  onEvent: (e: MockEvent) => void,
): Promise<MockStarted> {
  const channel = new Channel<MockEvent>();
  channel.onmessage = onEvent;
  return invoke<MockStarted>("mock_start", { args, onEvent: channel });
}

/** Swaps a running server's settings and routes without a restart. */
export const mockUpdate = (id: string, settings: MockSettings, routes: MockRoute[]) => invoke<void>("mock_update", { id, settings, routes });

/** Stops collection `id`'s server. */
export const mockStop = (id: string) => invoke<void>("mock_stop", { id });
