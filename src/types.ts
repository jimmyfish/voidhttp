import type { TagColor } from "./lib/tags";
import type { Auth } from "./types/auth";
import type { GqlDef, GrpcDef, GrpcResult, KafkaDef, MqttDef, PubsubDef, SioDef, WsDef, WsResult } from "./types/protocols";
import type { Assertion, RequestScripts, ScriptLog, ScriptRun, ScriptTest } from "./types/scripts";

// the types live by area under src/types/; importers keep using "./types"
export * from "./types/auth";
export * from "./types/scripts";
export * from "./types/protocols";
export * from "./types/workspace";

export type KV = { id: string; key: string; value: string; enabled: boolean };

export type MultipartField = KV & { kind: "text" | "file" };

export type BodyMode = "none" | "json" | "text" | "xml" | "form" | "multipart" | "binary";

export interface RequestBody {
  mode: BodyMode;
  raw: string;
  form: KV[];
  multipart: MultipartField[];
  /** binary mode: the file sent as the body, read from disk on every send */
  file?: BinaryFile;
}

/** A file on this Mac sent byte for byte as the body. Kept by path; an import never brings one in. */
export interface BinaryFile {
  path: string;
  /** bytes when it was chosen, to say what went missing */
  size?: number;
  /** the Content-Type its extension says, sent unless Headers sets one */
  type?: string;
}

export interface RequestDef {
  id: string;
  name: string;
  /** An HTTP method, "GQL" for GraphQL over HTTP (see `gql`), "GRPC" for a gRPC call (see `grpc`), "WS" for a WebSocket (see `ws`), "SIO" for Socket.IO (see `sio`), "KAFKA" for a Kafka topic (see `kafka`), "MQTT" for an MQTT broker (see `mqtt`) or "PUBSUB" for a Google Cloud Pub/Sub topic (see `pubsub`). */
  method: string;
  /** The URL; for gRPC the server address, host:port; for WebSocket a ws:// or wss:// URL; for Kafka the bootstrap brokers; for MQTT the broker, mqtt:// mqtts:// ws:// or wss://; for Pub/Sub the Google Cloud project ID. */
  url: string;
  params: KV[];
  /** HTTP: values for the URL path's `:name` segments, one row per name in URL order. Left out when the URL has none. */
  pathVars?: KV[];
  /** HTTP headers; for gRPC the request metadata; for Kafka the produced record's headers; for MQTT 5 the published message's user properties; for Pub/Sub the published message's attributes. */
  headers: KV[];
  /** For gRPC, `raw` holds the request message as JSON; for WebSocket, the next message to send; for Socket.IO, the next emit's argument; for Kafka, the next produced record's value; for MQTT, the next published payload; for Pub/Sub, the next published message's data. */
  body: RequestBody;
  auth: Auth;
  grpc?: GrpcDef;
  ws?: WsDef;
  sio?: SioDef;
  kafka?: KafkaDef;
  mqtt?: MqttDef;
  pubsub?: PubsubDef;
  gql?: GqlDef;
  /** Postman-style JavaScript run around an HTTP send: `pre` before it, `post` once the response arrives. */
  scripts?: RequestScripts;
  /** HTTP and GraphQL: checks on the response written as data (the Assert tab), run after the post-response script. */
  assertions?: Assertion[];
  /** Free text about the request, shown under its title; `code` in backticks shows as code. */
  description?: string;
  /** HTTP and GraphQL: Settings › Requests overridden for this request; a missing field follows the app. */
  options?: RequestOptions;
}

export interface RequestOptions {
  timeoutMs?: number;
  followRedirects?: boolean;
  insecure?: boolean;
}

export interface RequestNode extends RequestDef {
  type: "request";
  /** Saved responses, each with the request that produced it. Sensitive values were masked when it was saved. */
  examples?: Example[];
}

export interface Example {
  id: string;
  name: string;
  savedAt: number;
  request: RequestDef;
  /** An HTTP example holds `response`, a gRPC example holds `grpc` (an ended call); never both. */
  response?: HttpResponse;
  grpc?: GrpcResult;
  /** What was masked before saving, e.g. "Response body $.email" */
  masked: string[];
}

/** Points at one example: the request node that holds it, and the example. */
export interface ExampleRef {
  collectionId: string;
  nodeId: string;
  exampleId: string;
}

/**
 * What a collection or folder hands down to the requests inside it (src/lib/inherit.ts).
 * Only HTTP, GraphQL, gRPC, WebSocket and Socket.IO requests take it; scripts run around HTTP, GraphQL and gRPC sends.
 */
export interface Inherited {
  /** a folder: missing or "inherit" passes on the one above; a collection: missing means no auth */
  auth?: Auth;
  /** sent before the request's own; a row of the same name lower down replaces it */
  headers?: KV[];
  /** run before the request's own (pre) and before its own after the response (post), collection first */
  scripts?: RequestScripts;
}

export interface FolderNode extends Inherited {
  type: "folder";
  id: string;
  name: string;
  children: TreeNode[];
}

export type TreeNode = RequestNode | FolderNode;

export interface Collection extends Inherited {
  id: string;
  name: string;
  children: TreeNode[];
  variables: KV[];
  /** how the collection ("") and each folder (by folder id) run in a runner tab; never exported or imported */
  runners?: Record<string, RunnerConfig>;
  /** the collection's cookie jar switches; missing = COOKIE_DEFAULTS (src/lib/cookies.ts) */
  cookies?: CookieSettings;
  /** how the collection's local mock server serves its examples (src/lib/mock.ts); never exported or imported */
  mock?: MockConfig;
}

/** a collection's cookie jar switches (src/lib/cookies.ts); missing = COOKIE_DEFAULTS */
export interface CookieSettings {
  /** attach the jar's cookies to requests */
  send: boolean;
  /** keep the cookies responses set */
  store: boolean;
  /** save the jar to disk on this device (app data, never the vault), so it outlives a restart */
  persist: boolean;
}

export interface Environment {
  id: string;
  name: string;
  variables: KV[];
  /** tag colour (src/lib/tags.ts) so an environment reads at a glance, e.g. Alizarin for Production */
  color?: TagColor;
}

export interface HttpResponse {
  status: number;
  statusText: string;
  httpVersion: string;
  url: string;
  headers: { key: string; value: string }[];
  body: string;
  bodyEncoding: "utf8" | "base64";
  size: number;
  elapsedMs: number;
  /** where the time went (src-tauri/src/timing.rs); missing on responses kept before 0.1.10 */
  timing?: Timing;
}

/** One send's phases, in ms from its start. Only the last hop's phases: earlier ones (redirects, auth challenges) add up to beforeMs. */
export interface Timing {
  totalMs: number;
  beforeMs: number;
  redirects: number;
  challenges: number;
  /** the last hop reused a kept-alive connection: no dns, tcp or tls phase */
  reused: boolean;
  phases: TimingPhase[];
  /** where the address came from, e.g. "system DNS" or "Cloudflare over HTTPS" */
  dns?: string;
  /** "TLS 1.3" or "TLS 1.2" */
  tls?: string;
  /** ip:port the response came from */
  remote?: string;
}

export interface TimingPhase {
  name: "dns" | "tcp" | "tls" | "wait" | "download";
  startMs: number;
  ms: number;
  /** still running when the send ended: the phase a timeout or error hit */
  open?: boolean;
}

export interface SavedRef {
  collectionId: string;
  nodeId: string;
}

/** A collection (no folderId) or one of its folders, opened in a tab to edit what its requests inherit. */
export interface SettingsRef {
  collectionId: string;
  folderId?: string;
}

/** What every tab has, whatever it shows. */
interface TabBase {
  id: string;
  dirty: boolean;
  /** Pinned: sits in the group at the left of the strip, which never scrolls away.
   * ⌘W, middle-click and the bulk closes (other / to the right / to the left) leave it open. */
  pinned?: boolean;
}

/** A tab that holds a request: sent from here, or a saved example shown read-only. */
export interface RequestTab extends TabBase {
  kind: "request";
  request: RequestDef;
  savedRef?: SavedRef;
  /** The tab shows a saved example: read-only, no Send. */
  example?: ExampleRef;
  // runtime only (not persisted)
  inflightId?: string;
  response?: HttpResponse;
  /** the last gRPC call of a gRPC tab, live while it runs */
  grpc?: GrpcResult;
  /** the last connection of a WebSocket tab, live while it is open */
  ws?: WsResult;
  error?: string;
  /** how far a failed send got (shown with `error`) */
  errorTiming?: Timing;
  /** what the pre-request and post-response scripts of the last send reported */
  scripts?: ScriptRun;
  /** The response came from history, not from a send in this tab. Cleared by the next send. */
  fromHistory?: { at: number; bodyDropped: boolean; entryId?: string };
  /** The response pane compares the shown response with this one. Kept across sends, so a fix can be watched. */
  compare?: CompareRef;
}

/** A tab that edits a collection's or folder's inherited settings (auth, headers, scripts): no request, no Send. */
export interface SettingsTab extends TabBase {
  kind: "settings";
  /** the collection's or folder's name, kept in step with the tree */
  name: string;
  settings: SettingsRef;
  /** the settings as edited in the tab, saved to the collection or folder on Save */
  draft: Inherited;
}

/** A collection (no folderId) or one of its folders, run in order in a runner tab. */
export type RunnerRef = SettingsRef;

/** How a collection or folder runs (Collection.runners). Anything missing takes RUNNER_DEFAULTS (src/lib/runner.ts). */
export interface RunnerConfig {
  /** request node ids in run order; ids missing here follow in tree order, ids no longer in the tree are ignored */
  order?: string[];
  /** request node ids left unchecked */
  skip?: string[];
  /** default 1; a data file sets it to its row count instead */
  iterations?: number;
  /** wait between two requests, default 0 */
  delayMs?: number;
  /** default false */
  stopOnFailure?: boolean;
  /** save what scripts set during the run, as Send does; default true. Off puts the variables back when the run ends */
  keepVariables?: boolean;
  /** keep each response (with its body) on the result; default true */
  keepBodies?: boolean;
  /** absolute path of a .csv or .json file: one iteration per row, its columns as variables. Kept by path */
  dataFile?: string;
}

/** One request sent by a run. */
export interface RunResult {
  /** 1-based */
  iteration: number;
  nodeId: string;
  name: string;
  method: string;
  /** folders between the run's collection and the request, " / " between them; "" at the top */
  folder: string;
  /** the URL as it went out, variables resolved */
  url?: string;
  status?: number;
  statusText?: string;
  elapsedMs?: number;
  size?: number;
  /** the request could not be sent (network, auth, a pre-request script that threw) */
  error?: string;
  /** script tests, then assertions */
  tests: ScriptTest[];
  logs: ScriptLog[];
  scriptError?: ScriptRun["failed"];
  /** only when the run keeps bodies */
  response?: HttpResponse;
  /** no error, no script error, no failed test (resultPassed in src/lib/runner.ts) */
  passed: boolean;
}

/** A run in a runner tab: runtime only, never saved. */
export interface RunState {
  id: string;
  status: "running" | "done" | "stopped";
  /** user: Stop; failure: stop on first failure; error: the run itself could not go on (e.g. the data file went missing) */
  stopReason?: "user" | "failure" | "error";
  stopMessage?: string;
  startedAt: number;
  endedAt?: number;
  /** every send the run means to make, in order */
  plan: { iteration: number; nodeId: string }[];
  iterations: number;
  /** environment active when the run started; undefined for none */
  envName?: string;
  /** the data file as read at the start */
  data?: { file: string; columns: string[]; rows: Record<string, string>[] };
  keepBodies: boolean;
  results: RunResult[];
}

/** A tab that runs a collection or folder: its order, data file and settings live in Collection.runners, the run on the tab. */
export interface RunnerTab extends TabBase {
  kind: "runner";
  /** the collection's or folder's name, kept in step with the tree */
  name: string;
  runner: RunnerRef;
  // runtime only (not persisted)
  run?: RunState;
}

/** A tab that runs a collection's local mock server: its settings live in Collection.mock, the server in State.mocks. */
export interface MockTab extends TabBase {
  kind: "mock";
  /** the collection's name, kept in step with the tree */
  name: string;
  collectionId: string;
}

export type Tab = RequestTab | SettingsTab | RunnerTab | MockTab;

/** How a collection's mock server serves (Collection.mock). Anything missing takes MOCK_DEFAULTS (src/lib/mock.ts). */
export interface MockConfig {
  /** default 4010 */
  port?: number;
  /** each answer waits a random time in [latencyMinMs, latencyMaxMs]; defaults 40 and 180 */
  latencyMinMs?: number;
  latencyMaxMs?: number;
  /** percent (0 to 100) of matched requests that get `errorStatus` instead of their example; default 0 */
  errorRate?: number;
  /** 500, 502, 503 or 504; default 500 */
  errorStatus?: number;
  /** answer CORS preflights and add Access-Control-Allow-Origin; default true */
  cors?: boolean;
  /** listen on 0.0.0.0 instead of 127.0.0.1; default false */
  lan?: boolean;
  /** request node ids not served (turned off in Routes) */
  skip?: string[];
  /** request node id -> id of the example it answers with; the first example when missing or gone */
  picks?: Record<string, string>;
}

/** A saved example as the mock replays it. */
export interface MockExample {
  /** the Example's id */
  id: string;
  name: string;
  status: number;
  statusText: string;
  headers: { key: string; value: string }[];
  body: string;
  bodyEncoding: "utf8" | "base64";
}

/** One request of a collection as a mock route (buildMockItems in src/lib/mock.ts); the HTTP ones go to mock_start / mock_update. */
export interface MockRoute {
  /** request node id */
  id: string;
  name: string;
  /** folders between the collection and the request, " / " between them; "" at the top */
  folder: string;
  /** the request's own method (RequestDef.method: "GET", "GQL", "WS", …), for display */
  requestMethod: string;
  /** the method matched on the wire: "POST" for GraphQL */
  method: string;
  /** the URL's path after its base, query dropped, `{{var}}` and `:var` segments as `:var`, e.g. "/v1/customers/:customerId" */
  path: string;
  /** GraphQL: the operation the request sends; requests to the same path are told apart by the body's operationName */
  operation?: string;
  /** false when turned off (MockConfig.skip) */
  enabled: boolean;
  /** index into `examples` of the one it answers with (MockConfig.picks) */
  pick: number;
  examples: MockExample[];
  /** set for a request the mock can't serve (a live connection: "WebSocket", "gRPC", …); never sent to Rust */
  live?: string;
}

/** What happened to one request the mock got. */
export type MockOutcome = "ok" | "miss" | "off" | "noex" | "inject";

/** One request the mock answered: the "hit" event of mock_start's channel. */
export interface MockHit {
  /** 1-based, per server start */
  seq: number;
  /** epoch ms when the request came in */
  at: number;
  method: string;
  /** with the query string */
  path: string;
  /** the route it matched (also for "off" and "noex") */
  routeId?: string;
  /** ok: an example; miss: no route; off: the route is turned off; noex: the route has no example; inject: the error rate fired */
  outcome: MockOutcome;
  /** ok: the example's name */
  example?: string;
  /** ok: picked by the x-mock-example header, not the route's pick */
  byHeader: boolean;
  status: number;
  statusText: string;
  /** latency included */
  elapsedMs: number;
  requestHeaders: { key: string; value: string }[];
  requestBody: string;
  requestBodyEncoding: "utf8" | "base64";
  responseHeaders: { key: string; value: string }[];
  responseBody: string;
  responseBodyEncoding: "utf8" | "base64";
}

/** A collection's mock server (State.mocks, by collection id): runtime only, never saved. */
export interface MockServer {
  status: "starting" | "on" | "off" | "failed";
  /** the port it listens (or tried to listen) on */
  port: number;
  /** while on: e.g. "http://127.0.0.1:4010" (the Mac's LAN address when MockConfig.lan) */
  url?: string;
  /** failed: why */
  error?: string;
  /** failed because something else listens on the port */
  portInUse?: boolean;
  /** newest last, at most MOCK_LOG_MAX (src/lib/mock.ts) */
  log: MockHit[];
  startedAt?: number;
  stoppedAt?: number;
  /** "Send them here" switched the project to the Mock environment: the environment id active before (null for none), put back by Back / Stop */
  envBefore?: string | null;
}

/** What a response is compared with: an earlier run (a history entry id) or a saved example of the request. */
export interface CompareRef {
  kind: "run" | "example";
  id: string;
}

/**
 * Requests sent per local day: "YYYY-MM-DD" -> send kind -> count. The kind is the request's `method` upper-cased:
 * an HTTP method, or GQL, GRPC, WS, SIO, KAFKA, MQTT, PUBSUB.
 */
export type ActivityDays = Record<string, Record<string, number>>;

/** Ping the void on Home: the best 2xx streak and the teapots (418) found. */
export interface VoidScore {
  best: number;
  teapots: number;
}

/** activity.json in the vault. Kept apart from history, which keeps only its latest HISTORY_LIMIT entries per project. */
export interface ActivityDoc {
  version: 1;
  days: ActivityDays;
  void?: VoidScore;
}

export interface HistoryEntry {
  id: string;
  at: number;
  request: RequestDef;
  /** HTTP status, the gRPC status code for a gRPC call (0 is OK), or the handshake status for a WebSocket (101 is OK) */
  status?: number;
  elapsedMs?: number;
  /** The response is stored in responses/<id>.json: "full", or "meta" when the body was over the size limit and left out. */
  kept?: "full" | "meta";
  /** the saved request (node id) whose tab sent it; entries without one match on method and address */
  ref?: string;
  /** response body bytes (gRPC: received messages) */
  size?: number;
}

