import type { Timing } from "../types";

/** What each non-HTTP request kind keeps (GraphQL, Socket.IO, Pub/Sub, Kafka, MQTT, WebSocket, gRPC) and its live results. */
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

/** Fields shared by every frame/record/publish/ack in a live stream's message list. */
export interface WsMessageBase {
  dir: "in" | "out";
  /** the text, or base64 for binary; Socket.IO: the arguments as a JSON array */
  data: string;
  size: number;
  /** ms since the socket opened */
  atMs: number;
}

export interface WsFrameMessage extends WsMessageBase {
  /** "binary" holds `data` in base64 */
  kind: "text" | "binary";
}

export interface SioEventMessage extends WsMessageBase {
  kind: "event";
  /** Socket.IO: the event name */
  event?: string;
  /** Socket.IO: how many arguments `data` holds */
  argc?: number;
  /** Socket.IO: the id its sender waits on an ack for */
  ackId?: number;
  /** Socket.IO: an emit waiting for an ack, how long; 0 for no limit */
  ackMs?: number;
}

export interface BrokerRecordMessage extends WsMessageBase {
  kind: "record";
  /** Kafka: the record's partition */
  partition?: number;
  /** Kafka: the record's offset */
  offset?: number;
  /** Kafka: the record's time, ms since the epoch; Pub/Sub: the publish time */
  ts?: number;
  /** Kafka: the key as text, or base64 when `keyBin`; absent for a record without a key. Pub/Sub: the ordering key */
  key?: string;
  keyBin?: boolean;
  /** Kafka, Pub/Sub: `data` holds the value (data) in base64 */
  valueBin?: boolean;
  /** Kafka: a tombstone, a record with no value */
  valueNull?: boolean;
  headers?: { key: string; value: string; bin?: boolean }[];
  /** Pub/Sub: the message ID */
  messageId?: string;
  /** Pub/Sub: the delivery attempt, when the subscription counts them (dead-letter policy) */
  attempt?: number;
  /** Pub/Sub: what voidHTTP did with a received message: acked, or handed back (Peek) */
  handed?: "acked" | "returned";
  /** Kafka produce / Pub/Sub publish: shared with the matching ack */
  ackId?: number;
}

export interface MqttPublishMessage extends WsMessageBase {
  kind: "publish";
  /** MQTT: the message's topic */
  topic?: string;
  /** MQTT: the QoS it travelled at */
  qos?: number;
  /** MQTT: the broker kept it (on a received message: a retained one sent on subscribe) */
  retain?: boolean;
  dup?: boolean;
  /** MQTT: `data` holds the payload in base64 */
  valueBin?: boolean;
  /** MQTT 5 properties */
  props?: MqttMsgProps;
  /** MQTT: a publish and its ack share this */
  ackId?: number;
  packetId?: number;
}

export interface StreamAckMessage extends WsMessageBase {
  kind: "ack";
  /** Socket.IO: how many arguments `data` holds */
  argc?: number;
  /** Socket.IO: the emit it answers; Kafka / MQTT / Pub/Sub: the produce or publish it answers */
  ackId?: number;
  /** Kafka, MQTT, Pub/Sub: how long the broker took */
  ackMs?: number;
  /** Kafka: the record's partition */
  partition?: number;
  /** Kafka: where the broker stored the record */
  offset?: number;
  /** Kafka: the acks setting it was produced with */
  acks?: number;
  /** Kafka, MQTT, Pub/Sub: why it failed */
  error?: string;
  /** Pub/Sub: the message ID returned by publish */
  messageId?: string;
  /** MQTT: "PUBACK" or "PUBREC → PUBCOMP" */
  ack?: string;
  packetId?: number;
  /** MQTT: a reason code that isn't plain Success, e.g. "0x10 No matching subscribers" */
  reason?: string;
  /** MQTT wire compat: Rust emits qos: 0 on acks because its event enum is flat */
  qos?: number;
}

export type WsMessage =
  | WsFrameMessage
  | SioEventMessage
  | BrokerRecordMessage
  | MqttPublishMessage
  | StreamAckMessage;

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
  /** where the call's time went; a stream's covers setup, up to the response headers */
  timing?: Timing;
}
