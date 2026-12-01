import type { TagColor } from "./lib/tags";

export type KV = { id: string; key: string; value: string; enabled: boolean };

export type MultipartField = KV & { kind: "text" | "file" };

export type BodyMode = "none" | "json" | "text" | "xml" | "form" | "multipart" | "binary";

export type Auth =
  /** use the auth of the nearest folder or collection above that sets one (src/lib/inherit.ts); none when nothing does */
  | { type: "inherit" }
  | { type: "none" }
  | { type: "bearer"; token: string }
  | { type: "basic"; username: string; password: string }
  | { type: "apikey"; key: string; value: string; in: "header" | "query" }
  | OAuth2Auth
  | JwtAuth
  | { type: "digest"; username: string; password: string }
  | { type: "ntlm"; username: string; password: string; domain: string; workstation: string }
  | AwsAuth;

export type OAuth2Grant = "authorization_code" | "client_credentials" | "password" | "implicit";

/**
 * OAuth 2.0: the grant's settings. The token it gets is not kept here but in `tokens.json`, by the id of the
 * request, folder or collection that sets the auth (src/lib/auth.ts), so a refresh never makes a request unsaved.
 */
export interface OAuth2Auth {
  type: "oauth2";
  grant: OAuth2Grant;
  authUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  scope: string;
  /** a loopback URL voidHTTP listens on while the user signs in (authorization code, implicit) */
  callbackUrl: string;
  pkce: boolean;
  /** password grant */
  username: string;
  password: string;
  /** how the client authenticates at the token URL: HTTP Basic or client_id/client_secret in the body */
  clientAuth: "header" | "body";
  audience: string;
  resource: string;
  /** before the token in the Authorization header; empty sends the bare token */
  prefix: string;
  in: "header" | "query";
  /** on Send: get a token when there is none, refresh it when it expired */
  auto: boolean;
}

/** An OAuth 2.0 token as kept in tokens.json. */
export interface OAuth2Token {
  accessToken: string;
  tokenType?: string;
  refreshToken?: string;
  /** ms since epoch; missing = the server did not say */
  expiresAt?: number;
  scope?: string;
  obtainedAt: number;
}

export type JwtAlg = "HS256" | "HS384" | "HS512" | "RS256" | "RS384" | "RS512" | "PS256" | "PS384" | "PS512" | "ES256" | "ES384" | "EdDSA";

/** JWT Bearer: signed on every send. */
export interface JwtAuth {
  type: "jwt";
  alg: JwtAlg;
  /** HS*: the shared secret */
  secret: string;
  secretBase64: boolean;
  /** RS*, PS*, ES*, EdDSA: a PEM private key file, kept by path */
  keyFile: string;
  /** extra header fields, JSON */
  header: string;
  /** the claims, JSON */
  payload: string;
  /** add iat, and exp = now + expiresIn seconds, unless the payload sets them */
  claims: boolean;
  expiresIn: number;
  prefix: string;
  in: "header" | "query";
}

/** AWS Signature v4: signed by the HTTP engine as the request goes out. */
export interface AwsAuth {
  type: "awsv4";
  accessKey: string;
  secretKey: string;
  sessionToken: string;
  region: string;
  service: string;
  in: "header" | "query";
}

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

export interface RequestScripts {
  pre?: string;
  post?: string;
}

/** What an assertion reads from the response. */
export type AssertTarget = "status" | "statusText" | "time" | "size" | "header" | "body";

/** How an assertion compares what it read with `value`. */
export type AssertRule =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in"
  | "notIn"
  | "contains"
  | "notContains"
  | "exists"
  | "notExists"
  | "type"
  | "length"
  | "matches";

/** One row of the Assert tab: a check on the response with no script, e.g. `body $.id matches ^cus_`. */
export interface Assertion {
  id: string;
  enabled: boolean;
  target: AssertTarget;
  /** the header name for `header`; a JSONPath for `body` (empty = the whole body); unused otherwise */
  path: string;
  rule: AssertRule;
  /** what to compare with: JSON (`200`, `"ok"`, `[1, 2]`) or plain text; `{{variables}}` resolve at send */
  value: string;
}

/** One line of a script's console: console.* output, a variable it changed ("var"), or the error that stopped it. */
export interface ScriptLog {
  level: "log" | "info" | "warn" | "error" | "var";
  text: string;
  /** ms since that script started */
  at: number;
  src: "pre" | "post";
  /** set when a collection's or folder's script wrote the line */
  from?: string;
}

export interface ScriptTest {
  name: string;
  passed: boolean;
  skipped?: boolean;
  /** why it failed, e.g. "AssertionError: expected 'EUR' to deeply equal 'IDR'" */
  error?: string;
  /** the line of the post-response script it failed on */
  line?: number;
  /** set when a collection's or folder's script ran the test: its name */
  from?: string;
  /** set when a row of the Assert tab ran the check: that row's id */
  assert?: string;
  /** an assertion's view of what the response had, e.g. `"EUR"` or `184 ms` */
  actual?: string;
}

/** What the scripts of the last send left: tests, console lines, and the error that stopped one of them. */
export interface ScriptRun {
  tests: ScriptTest[];
  logs: ScriptLog[];
  failed?: { src: "pre" | "post"; name: string; message: string; line?: number; from?: ScriptLevel };
}

/** A collection's or folder's script that ran around the request's own; missing means the request's own. */
export interface ScriptLevel {
  collectionId: string;
  folderId?: string;
  name: string;
}

/** A GraphQL request: sent as an HTTP POST of `{ query, variables, operationName }` as JSON. */
export interface GqlDef {
  /** the document: one or more operations, fragments, `#` comments */
  query: string;
  /** JSON for `variables`; `{{name}}` resolves like anywhere else; empty sends none */
  variables: string;
  /** which named operation Send runs when the document holds several */
  operation?: string;
  /** how a subscription operation goes out: over a WebSocket, not HTTP */
  sub?: GqlSubDef;
}

/** A GraphQL subscription's WebSocket settings; every field left out takes its default. */
export interface GqlSubDef {
  /** "graphql-ws" speaks graphql-transport-ws (the graphql-ws library); "legacy" Apollo's subscriptions-transport-ws */
  protocol?: "graphql-ws" | "legacy";
  /** where subscriptions live; empty takes the request URL with ws:// or wss:// */
  url?: string;
  /** seconds between keep-alive pings while subscribed; 0 or absent sends none */
  pingSec?: number;
  /** JSON for connection_init's payload; `{{name}}` resolves; empty sends none */
  payload?: string;
}

export interface SioDef {
  /** the namespace to join; empty or "/" takes the URL's path, as socket.io-client does */
  namespace: string;
  /** where the server mounts Socket.IO */
  path: string;
  /** Engine.IO version: 4 for Socket.IO 3 and 4, 3 for Socket.IO 2 */
  eio: 3 | 4;
  /** JSON sent as `auth` with the namespace CONNECT (Engine.IO 4); empty sends none */
  auth: string;
  /** the next emit's event name */
  event: string;
  /** emits ask for an ack */
  ack: boolean;
  /** how long to wait for it; 0 waits as long as the socket is open */
  ackTimeoutMs: number;
}

/** How a Pub/Sub tab gets a Google access token. Pub/Sub takes no API keys. */
export type PubsubAuthKind = "key" | "adc" | "token" | "emulator";

/** How a Pub/Sub tab reads: its own temporary subscription, a look into an existing one that hands
 *  every message back, an existing one read and acked like a real subscriber, or not at all. */
export type PubsubMode = "temp" | "peek" | "consume" | "publish";

export interface PubsubDef {
  /** the topic's short id; the project is the request's `url` */
  topic: string;
  /** the next published message's ordering key; empty sends none */
  orderingKey: string;
  auth: PubsubAuthKind;
  /** a service account key file, kept by path only */
  keyFile: string;
  /** an Application Default Credentials file; empty = gcloud's default */
  adcFile: string;
  /** optional service account to act as (key and ADC) */
  impersonate: string;
  /** a bearer access token; best kept in a variable */
  token: string;
  /** the Pub/Sub emulator, host:port */
  emulatorHost: string;
  /** emulator only: make the topic on Connect when it is missing */
  createTopic: boolean;
  mode: PubsubMode;
  /** peek / consume: the existing subscription's short id */
  subscription: string;
  /** temp: an attribute filter, e.g. attributes.eventType = "x" */
  filter: string;
  /** temp: messages with the same ordering key arrive in order */
  ordering: boolean;
  /** peek: messages per Pull */
  pullMax: number;
  /** empty = pubsub.googleapis.com; a regional endpoint keeps messages in that region */
  endpoint: string;
  /** seconds a message stays with voidHTTP (temp, consume) */
  ackDeadline: number;
  /** messages the list keeps; older ones drop off */
  keep: number;
}

/** A subscription on the topic, as the Topic tab lists it. */
export interface PubsubSubInfo {
  name: string;
  delivery: "Pull" | "Push" | "BigQuery" | "Cloud Storage";
  endpoint?: string;
  ackDeadline: number;
  filter?: string;
  deadLetter?: string;
  ordering: boolean;
}

/** What Connect found. See src-tauri/src/pubsub.rs Info. */
export interface PubsubInfo {
  project: string;
  topic: string;
  endpoint: string;
  emulator: boolean;
  /** who it signed in as, when known */
  identity?: string;
  authKind: PubsubAuthKind;
  mode: PubsubMode;
  /** the subscription being read; temp: the one made for this connection */
  subscription?: string;
  deadLetter?: { topic: string; maxAttempts: number };
  /** e.g. "7 days"; absent when the topic keeps no acked messages */
  retention?: string;
  schema?: string;
  kms?: string;
  labels: { key: string; value: string }[];
  /** every subscription on the topic; absent with `subsError` when listing was refused */
  subscriptions?: PubsubSubInfo[];
  subsError?: string;
}

export interface PubsubSession {
  project: string;
  topic: string;
  mode: PubsubMode;
  /** set once signed in and the topic (and subscription) were found */
  info?: PubsubInfo;
  /** ms from Connect until then */
  connectedMs?: number;
  paused?: boolean;
  /** peek: one line per Pull */
  pulls?: { n: number; count: number; skipped: number; atMs: number; after: number }[];
  /** the connection never got to reading */
  failed?: { stage: "auth" | "topic" | "subscription"; message: string; hint?: string; elapsedMs: number };
}

/** How the Key field's text becomes the record key's bytes. */
export type KafkaKeyType = "string" | "json" | "base64" | "hex";

/** Where reading starts. `time` is ms since the epoch. */
export type KafkaSeek =
  | { kind: "latest" }
  | { kind: "earliest" }
  | { kind: "last"; n: number }
  | { kind: "time"; ms: number }
  | { kind: "offset"; partition: number; offset: number };

export interface KafkaDef {
  topic: string;
  /** the next produced record's key; empty sends none */
  key: string;
  keyType: KafkaKeyType;
  /** the partition to produce to; null lets the key pick (murmur2), round robin without a key */
  partition: number | null;
  sasl: "none" | "plain" | "scram-sha-256" | "scram-sha-512";
  username: string;
  password: string;
  tls: boolean;
  clientId: string;
  /** where reading starts on Connect */
  from: "latest" | "earliest";
  /** 0 none, 1 the leader, -1 all in-sync replicas */
  acks: 0 | 1 | -1;
  compression: "none" | "gzip" | "lz4" | "snappy" | "zstd";
  /** records the list keeps; older ones drop off */
  keep: number;
}

export type MqttQos = 0 | 1 | 2;

/** One row of the Topics tab. */
export interface MqttSub {
  id: string;
  /** a topic filter: + one level, # the rest, $share/<group>/<filter> */
  filter: string;
  qos: MqttQos;
  /** off rows stay in the list but aren't subscribed */
  enabled: boolean;
  /** MQTT 5: skip messages this connection published */
  noLocal: boolean;
  /** MQTT 5: keep the publisher's retain flag */
  retainAsPublished: boolean;
  /** MQTT 5: retained messages on subscribe: 0 send, 1 only for a new subscription, 2 never */
  retainHandling: 0 | 1 | 2;
}

export interface MqttDef {
  version: "5" | "3.1.1";
  /** where Publish sends the payload (`body.raw`) */
  topic: string;
  qos: MqttQos;
  retain: boolean;
  /** MQTT 5 publish properties; user properties are the request's `headers` */
  contentType: string;
  /** payload format indicator: the payload is UTF-8 text */
  utf8: boolean;
  /** seconds; null never expires */
  messageExpiry: number | null;
  responseTopic: string;
  correlation: string;
  subs: MqttSub[];
  username: string;
  password: string;
  /** empty: a random one on every Connect */
  clientId: string;
  cleanStart: boolean;
  /** MQTT 5, seconds */
  sessionExpiry: number;
  /** seconds; 0 sends no pings */
  keepAlive: number;
  will: MqttWill;
  /** messages the list keeps; older ones drop off */
  keep: number;
}

export interface MqttWill {
  enabled: boolean;
  topic: string;
  payload: string;
  json: boolean;
  qos: MqttQos;
  retain: boolean;
  /** MQTT 5, seconds */
  delay: number;
}

export interface WsDef {
  /** offered in Sec-WebSocket-Protocol */
  subprotocols: string[];
  /** keep-alive ping every this many seconds; 0 sends none */
  pingSec: number;
}

export interface WsMessage {
  dir: "in" | "out";
  /** "binary" holds `data` in base64; Socket.IO: "event", or "ack" answering emit `ackId`; Kafka: "record", or "ack" answering produce `ackId`; MQTT: "publish", or "ack" answering publish `ackId` */
  kind: "text" | "binary" | "event" | "ack" | "record" | "publish";
  /** the text, or base64 for binary; Socket.IO: the arguments as a JSON array */
  data: string;
  /** Socket.IO: the event name */
  event?: string;
  /** Socket.IO: how many arguments `data` holds */
  argc?: number;
  /** Socket.IO: an event's ack id (its sender waits on it); an ack's emit */
  ackId?: number;
  /** Socket.IO: an emit waiting for an ack, how long; 0 for no limit. Kafka: an ack, how long the broker took */
  ackMs?: number;
  /** Kafka: the record's partition (an ack's too) */
  partition?: number;
  /** Kafka: the record's offset; an ack's is where the broker stored the record */
  offset?: number;
  /** Kafka: the record's time, ms since the epoch; Pub/Sub: the publish time */
  ts?: number;
  /** Kafka: the key as text, or base64 when `keyBin`; absent for a record without a key. Pub/Sub: the ordering key */
  key?: string;
  keyBin?: boolean;
  /** Kafka, MQTT, Pub/Sub: `data` holds the value (payload) in base64 */
  valueBin?: boolean;
  /** Kafka: a tombstone, a record with no value */
  valueNull?: boolean;
  headers?: { key: string; value: string; bin?: boolean }[];
  /** Kafka ack: the acks setting it was produced with */
  acks?: number;
  /** Kafka ack: why the produce failed; MQTT ack: why the publish failed */
  error?: string;
  /** MQTT: the message's topic */
  topic?: string;
  /** MQTT: the QoS it travelled at */
  qos?: number;
  /** Pub/Sub: the message ID (a publish answer's too) */
  messageId?: string;
  /** Pub/Sub: the delivery attempt, when the subscription counts them (dead-letter policy) */
  attempt?: number;
  /** Pub/Sub: what voidHTTP did with a received message: acked, or handed back (Peek) */
  handed?: "acked" | "returned";
  /** MQTT: the broker kept it (on a received message: a retained one sent on subscribe) */
  retain?: boolean;
  dup?: boolean;
  /** MQTT 5 properties */
  props?: MqttMsgProps;
  /** MQTT ack: "PUBACK" or "PUBREC → PUBCOMP" */
  ack?: string;
  packetId?: number;
  /** MQTT ack: a reason code that isn't plain Success, e.g. "0x10 No matching subscribers" */
  reason?: string;
  size: number;
  /** ms since the socket opened */
  atMs: number;
}

/** The upgrade request and the server's answer: 101, or the HTTP status it refused with. */
export interface WsHandshake {
  status: number;
  statusText: string;
  requestHeaders: { key: string; value: string }[];
  responseHeaders: { key: string; value: string }[];
  protocol?: string | null;
  /** a refused upgrade's body */
  body?: string;
  elapsedMs: number;
}

export interface WsClose {
  code: number;
  reason: string;
  /** who closed it; "lost" when it dropped without a close */
  by: "server" | "client" | "lost";
  /** ms the socket was open */
  elapsedMs: number;
}

/** One WebSocket connection as the response pane shows it: grows while the socket is open. */
export interface WsResult {
  /** the connection this belongs to; events of an older one are ignored */
  connId?: string;
  startedAt: number;
  url: string;
  handshake?: WsHandshake;
  /** the server answered the upgrade with plain HTTP */
  refused?: boolean;
  messages: WsMessage[];
  /** older messages left out to keep a long session light */
  dropped?: number;
  close?: WsClose;
  /** Socket.IO: the Engine.IO session and the namespace */
  sio?: SioSession;
  /** Kafka: the cluster, the topic and where reading stands */
  kafka?: KafkaSession;
  /** MQTT: the broker's answer and the subscriptions */
  mqtt?: MqttSession;
  /** Pub/Sub: the project, topic and subscription being read */
  pubsub?: PubsubSession;
  /** GraphQL subscription: the protocol and how the operation went */
  gql?: GqlSubSession;
}

/** A GraphQL subscription over a WebSocket, beside its raw messages. */
export interface GqlSubSession {
  protocol: "graphql-ws" | "legacy";
  /** the operation's name; empty for an anonymous one */
  operation: string;
  /** ms after the socket opened that connection_ack came */
  ackMs?: number;
  /** the server ended the subscription with complete */
  completed?: boolean;
  /** the server answered subscribe (or connection_init) with error */
  errors?: { message: string; path?: string; code?: string; line?: number }[];
  /** no connection_ack within this many ms */
  ackTimeoutMs?: number;
}

export interface MqttMsgProps {
  contentType?: string;
  utf8?: boolean;
  messageExpiry?: number;
  responseTopic?: string;
  /** text, or base64 when `correlationBin` */
  correlation?: string;
  correlationBin?: boolean;
  user?: { key: string; value: string }[];
  subscriptionIds?: number[];
}

/** What the broker said in CONNACK, and what was asked for. See src-tauri/src/mqtt.rs ConnInfo. */
export interface MqttConnInfo {
  broker: string;
  ip?: string;
  transport: string;
  path?: string;
  version: string;
  clientId: string;
  randomId: boolean;
  assignedId: boolean;
  cleanStart: boolean;
  keepAlive: number;
  serverKeepAlive?: number;
  sessionExpiry: number;
  sessionPresent: boolean;
  username?: string;
  will?: string;
  maxQos?: number;
  retainAvailable?: boolean;
  wildcards?: boolean;
  shared?: boolean;
  subIds?: boolean;
  receiveMax?: number;
  maxPacketSize?: number;
  topicAliasMax?: number;
  responseInfo?: string;
  reason?: string;
  user?: { key: string; value: string }[];
  connectMs: number;
}

/** A subscription as the broker answered it. */
export interface MqttSubState {
  /** the QoS asked for */
  qos: number;
  granted?: number;
  /** "0x87 Not authorized", or why it was never sent */
  error?: string;
}

export interface MqttSession {
  /** the broker accepted */
  conn?: MqttConnInfo;
  /** by topic filter */
  subs: Record<string, MqttSubState>;
  /** the connection never got to the broker's yes */
  failed?: { stage: "connect" | "tls" | "ws" | "mqtt" | "refused"; broker: string; message: string; hint?: string; code?: number; elapsedMs: number };
}

export interface KafkaBroker {
  id: number;
  host: string;
  port: number;
  rack?: string;
}

export interface KafkaPartition {
  partition: number;
  leader: number;
  replicas: number[];
  isr: number[];
  earliest?: number;
  latest?: number;
  error?: string;
}

export interface KafkaCluster {
  clusterId?: string;
  controllerId?: number;
  brokers: KafkaBroker[];
  topic: string;
  partitions: KafkaPartition[];
  /** every topic on the cluster */
  topics: string[];
  /** the bootstrap broker that answered */
  bootstrap: string;
  sasl?: string;
  tls: boolean;
}

export interface KafkaSession {
  topic: string;
  /** set once the cluster answered and the topic was found */
  cluster?: KafkaCluster;
  /** ms from Connect until then */
  connectedMs?: number;
  /** where the current reading started */
  from: KafkaSeek;
  paused?: boolean;
  /** while paused: records on the topic past where reading stopped */
  waiting?: number;
  /** the connection never got to reading */
  failed?: { stage: "connect" | "tls" | "sasl" | "broker" | "topic"; broker?: string; message: string; hint?: string; topics?: string[]; elapsedMs: number };
}

export interface SioSession {
  eio: 3 | 4;
  namespace: string;
  /** the handshake auth as sent, its strings masked */
  auth?: string;
  /** Engine.IO's open packet */
  engine?: { sid: string; upgrades: string[]; pingInterval: number; pingTimeout: number; maxPayload?: number };
  /** the namespace's socket id, once joined */
  sid?: string;
  /** ms after the socket opened that the namespace was joined */
  joinedMs?: number;
  /** the namespace refused the join */
  error?: { message: string; data?: string };
  /** emits whose ack did not come in time */
  late?: number[];
}

/** How a gRPC method streams: one message each way, or a stream from the server, the client, or both. */
export type GrpcStream = "unary" | "server" | "client" | "bidi";

export interface GrpcDef {
  /** full service name, e.g. customer.v1.CustomerService; empty until a method is picked */
  service: string;
  method: string;
  /** remembered with the method, so the request knows its shape before the schema loads */
  stream?: GrpcStream;
  inputType?: string;
  tls: boolean;
  /** where the method list comes from */
  source: "reflection" | "protos";
  /** absolute paths of .proto files, and folders their imports are looked up in */
  protoFiles: string[];
  importPaths: string[];
}

export interface GrpcMessage {
  dir: "in" | "out";
  json: string;
  size: number;
  /** ms since the call started */
  atMs: number;
}

export interface GrpcEnd {
  code: number;
  status: string;
  message: string;
  /** google.rpc.Status details as a JSON array, when the server sent any */
  details?: string | null;
  trailers: { key: string; value: string }[];
  elapsedMs: number;
}

/** One gRPC call as the response pane shows it: grows while the call runs. */
export interface GrpcResult {
  /** the call this belongs to; events of an older call are ignored */
  callId?: string;
  startedAt: number;
  stream: GrpcStream;
  tls: boolean;
  headers: { key: string; value: string }[];
  messages: GrpcMessage[];
  /** older messages left out to keep a long stream light */
  dropped?: number;
  /** the client can still send (client and bidi streams, until End sending) */
  sendOpen?: boolean;
  end?: GrpcEnd;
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
 * Only HTTP, GraphQL, gRPC, WebSocket and Socket.IO requests take it; scripts run around HTTP and GraphQL sends.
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

export interface Tab {
  id: string;
  request: RequestDef;
  savedRef?: SavedRef;
  dirty: boolean;
  /** The tab shows a saved example: read-only, no Send. */
  example?: ExampleRef;
  /** The tab edits a collection's or folder's inherited settings, not a request: no Send. `request` is a stand-in. */
  settings?: SettingsRef;
  /** the settings as edited in the tab, saved to the collection or folder on Save */
  draft?: Inherited;
  /** Pinned: sits in the group at the left of the strip, which never scrolls away.
   * ⌘W, middle-click and the bulk closes (other / to the right / to the left) leave it open. */
  pinned?: boolean;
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

/** What a response is compared with: an earlier run (a history entry id) or a saved example of the request. */
export interface CompareRef {
  kind: "run" | "example";
  id: string;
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

export interface Settings {
  timeoutMs: number;
  followRedirects: boolean;
  insecure: boolean;
  /** Type overrides, written to the four type tokens on :root. Empty = the token default. */
  fontUi?: string;
  fontMono?: string;
  fontSizeUi?: number;
  fontSizeCode?: number;
  /** Sidebar width in px; hidden when the edge is dragged past the minimum or toggled off. */
  sidebarWidth?: number;
  sidebarHidden?: boolean;
  /** Where the response sits: below the request (stacked) or beside it (split). */
  layout?: "stacked" | "split";
  /** auto follows the OS appearance */
  theme?: "auto" | "light" | "dark";
  /** colour scheme id (src/lib/themes.ts) used while the look is light: Auto with a light Mac, or Theme Light. Any scheme fits either slot. */
  lightScheme?: string;
  /** colour scheme id used while the look is dark */
  darkScheme?: string;
  /** Compact mode: same sizes and spacing, fewer icons (no folder or project icons; methods as coloured dots in the sidebar and tabs). */
  compact?: boolean;
  /** Store each response with its history entry (default on). */
  keepResponses?: boolean;
  /** Bodies bigger than this many MB keep only status and headers (default 1). */
  keepResponseMaxMb?: number;
  /** how the Variables dialog shows variables; remembered between openings */
  variablesFormat?: "table" | "json" | "env";
  /** Soft-wrap long lines in the request body editor (default off) and the response body (default on). */
  wrapRequestBody?: boolean;
  wrapResponseBody?: boolean;
  /** Soft-wrap long lines in the Variables dialog's JSON and .env views (default off). */
  wrapVariables?: boolean;
  /** How static response bodies open: Pretty (default), Raw or Table; remembered between responses and launches. */
  responseView?: "pretty" | "raw" | "table";
  /** Comparing responses: one column (default) or side by side, and whether JSON key order is ignored (default on). */
  diffView?: "unified" | "split";
  diffIgnoreKeyOrder?: boolean;
  /** Request descriptions show their first line only (default on); remembered app-wide. */
  descFolded?: boolean;
  /** The language Generate code opened with last. */
  codeLang?: "curl" | "httpie" | "fetch" | "python" | "go";
  /** Run pre-request and post-response scripts on send (default on). */
  runScripts?: boolean;
  /** Look for a new version when the app opens (default on). */
  autoUpdateCheck?: boolean;
  /** Page zoom (⌘+ / ⌘− / ⌘0), 0.5 to 2; missing = 100%. */
  zoom?: number;
  /** Settings > Network; missing fields take DEFAULT_NET (src/lib/net.ts): all off. */
  network?: NetSettings;
  /** Settings > Certificates; missing = nothing added. */
  certs?: CertSettings;
}

/** Settings > Certificates for every TLS connection (HTTP, WebSocket, gRPC). Files are kept by path;
 * passphrases live in the macOS Keychain, never here. */
export interface CertSettings {
  /** Trust caFiles on top of the public CAs. */
  caEnabled?: boolean;
  /** PEM files with the certificate of a self-signed server or of a company / dev CA (mkcert). */
  caFiles?: string[];
  /** Client certificates for mutual TLS, picked by host and port. */
  clients?: ClientCert[];
}

export interface ClientCert {
  /** Stable id; also the Keychain account of its passphrase. */
  id: string;
  /** api.example.com, or *.example.com for its subdomains */
  host: string;
  /** missing: any port */
  port?: number;
  /** pem: certificate file + key file; pfx: one PKCS#12 file */
  format: "pem" | "pfx";
  cert?: string;
  /** empty: the key is in the certificate file */
  key?: string;
  pfx?: string;
}

/** Secure DNS and proxy for every request (HTTP, WebSocket, gRPC). */
export interface NetSettings {
  /** Look up hostnames over HTTPS (DoH) instead of the Mac's resolver. */
  secureDns?: boolean;
  /** cloudflare | google | quad9 | adguard | custom */
  provider?: string;
  /** DoH endpoint when provider is custom */
  dohUrl?: string;
  /** When secure DNS has no answer, ask the Mac's resolver (intranet names on a VPN). Default on. */
  fallback?: boolean;
  /** Domains that always use the Mac's resolver, comma separated; each covers its subdomains. */
  systemDomains?: string;
  proxy?: "none" | "socks5" | "http";
  /** host:port, optionally user:pass@host:port */
  proxyAddr?: string;
  /** Hosts reached directly, comma separated; each covers its subdomains. */
  proxySkip?: string;
}

/** A project: the unit shown as a tab in the title strip and as a card on Home. */
export interface ProjectMeta {
  id: string;
  name: string;
  /** Lucide icon name from PROJECT_ICONS */
  icon: string;
  /** 1..6, the --proj-N-fg / --proj-N-bg token pair */
  color: number;
  createdAt: number;
  openedAt: number;
}

/** Everything a project owns. The open project's copy lives at the top of the store. */
export interface ProjectData {
  collections: Collection[];
  environments: Environment[];
  /** variables every request in the project sees; collection variables and environments override them */
  globals: KV[];
  activeEnvironmentId: string | null;
  history: HistoryEntry[];
  tabs: Tab[];
  activeTabId: string | null;
}

/** workspace.json, version 2: settings plus every project's collections and environments. */
export interface WorkspaceV2 {
  version: 2;
  settings: Settings;
  projects: (ProjectMeta & Pick<ProjectData, "collections" | "environments" | "activeEnvironmentId"> & { globals?: KV[] })[];
  /** variables every project shares, always on, under each project's own globals */
  appGlobals?: KV[];
  /** environments every project can pick, beside its own */
  appEnvironments?: Environment[];
}

/** session.json, version 2: what was open, per project. */
export interface SessionV2 {
  view: "home" | "project";
  currentProjectId: string | null;
  openProjectIds: string[];
  perProject: Record<string, { tabs: Tab[]; activeTabId: string | null }>;
}

/** workspace.json, version 1 (before projects); migrated into one project on first load. */
export interface Workspace {
  version: 1;
  collections: Collection[];
  environments: Environment[];
  activeEnvironmentId: string | null;
  settings: Settings;
}
