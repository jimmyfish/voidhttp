/**
 * voidHTTP's own export: collections and environments exactly as stored, so nothing is lost
 * (gRPC calls, saved examples, environment colours). Ids are made fresh on import.
 */
import { saneAssertions } from "../assert";
import type { Auth, BodyMode, Collection, Environment, GqlDef, GqlSubDef, GrpcDef, GrpcResult, Inherited, KafkaDef, KV, MqttDef, MqttSub, MultipartField, OAuth2Grant, PubsubDef, RequestNode, RequestOptions, RequestScripts, SioDef, TreeNode, WsDef } from "../../types";
import { defaultSio } from "../sio";
import { defaultKafka } from "../kafka";
import { defaultMqtt } from "../mqtt";
import { defaultPubsub } from "../pubsub";
import { cloneNode, uid } from "../model";
import { newRequest } from "../model";
import { blankAuth, blankJwt, blankOAuth2, GRANT_NAME, JWT_ALGS } from "../auth";
import { arr, asObj, descriptionOf, dropFilePaths, isObj, requestsOf, str as text, type ImportFormat, type ImportPlan, type Obj } from "./common";
import { TAG_COLORS, type TagColor } from "../tags";
import { plural } from "../text";

export const NATIVE_VERSION = 1;

export interface NativeFile {
  voidhttp: number;
  exportedAt: string;
  collections: Collection[];
  environments: Environment[];
}

export function exportNative(collections: Collection[], environments: Environment[]): string {
  // runner configs hold local paths (the data file) and node ids that are fresh on import: they stay on this machine,
  // and so do the cookie jar switches, which go with this device's jar
  const shared = collections.map(({ runners: _runners, cookies: _cookies, ...c }) => c);
  const file: NativeFile = { voidhttp: NATIVE_VERSION, exportedAt: new Date().toISOString(), collections: shared, environments };
  return JSON.stringify(file, null, 2);
}

/** Key/value rows: anything that is not an object is dropped, and every field gets the type the app expects. */
function rows<T extends KV>(list: unknown, extra: (r: Obj) => Partial<T> = () => ({})): T[] {
  return arr(list).map((r) => ({ id: text(r.id) || uid(), key: text(r.key), value: text(r.value), enabled: r.enabled !== false, ...extra(r) }) as T);
}

/** Each field of `blank` taken from `a` when it has the same type (a finite number for a number), else the blank's. */
function fill<T extends object>(blank: T, a: Obj): T {
  const out: Obj = {};
  for (const [k, d] of Object.entries(blank)) {
    const v = a[k];
    if (typeof d === "string") out[k] = text(v, d);
    else if (typeof d === "boolean") out[k] = typeof v === "boolean" ? v : d;
    else if (typeof d === "number") out[k] = typeof v === "number" && Number.isFinite(v) ? v : d;
    else out[k] = d;
  }
  return out as T;
}

const isTagColor = (v: unknown): v is TagColor => typeof v === "string" && TAG_COLORS.some((t) => t.id === v);

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const strOnly = (x: unknown, fallback: string) => (typeof x === "string" ? x : fallback);
const clampInt = (x: unknown, fallback: number, min: number, max: number) =>
  typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.floor(x))) : fallback;
const where = (v: unknown) => oneOf(v, ["header", "query"] as const, "header");
const BODY_MODES: readonly BodyMode[] = ["none", "json", "text", "xml", "form", "multipart", "binary"];

/** Auth with the fields of its type, as strings; an unknown type becomes none. An OAuth 2.0 token is never in it. */
function saneAuth(a: unknown): Auth {
  if (!isObj(a)) return { type: "none" };
  if (a.type === "bearer") return { type: "bearer", token: text(a.token) };
  if (a.type === "basic") return { type: "basic", username: text(a.username), password: text(a.password) };
  if (a.type === "apikey") return { type: "apikey", key: text(a.key), value: text(a.value), in: where(a.in) };
  if (a.type === "inherit") return { type: "inherit" };
  if (a.type === "oauth2") {
    const o = fill(blankOAuth2(), a);
    return { ...o, grant: oneOf(a.grant, Object.keys(GRANT_NAME) as OAuth2Grant[], "authorization_code"), clientAuth: oneOf(a.clientAuth, ["header", "body"] as const, "header"), in: where(a.in) };
  }
  if (a.type === "jwt") return { ...fill(blankJwt(), a), alg: oneOf(a.alg, JWT_ALGS, "HS256"), in: where(a.in) };
  if (a.type === "digest" || a.type === "ntlm" || a.type === "awsv4") {
    const out = fill(blankAuth(a.type), a);
    return out.type === "awsv4" ? { ...out, in: where(a.in) } : out;
  }
  return { type: "none" };
}

/** A collection's or folder's inherited settings (src/lib/inherit.ts), each part only when the file has it. */
function saneInherited(n: Obj): Inherited {
  const headers = rows(n.headers);
  const scripts = saneScripts(n.scripts);
  return {
    ...(isObj(n.auth) && { auth: saneAuth(n.auth) }),
    ...(headers.length && { headers }),
    ...(scripts && { scripts }),
  };
}

/** A request's own timeout, redirects and TLS check: only fields of the right type; none at all is undefined. */
function saneOptions(o: unknown): RequestOptions | undefined {
  if (!isObj(o)) return undefined;
  const out: RequestOptions = {
    ...(typeof o.timeoutMs === "number" && Number.isFinite(o.timeoutMs) && o.timeoutMs >= 1 && { timeoutMs: Math.floor(o.timeoutMs) }),
    ...(typeof o.followRedirects === "boolean" && { followRedirects: o.followRedirects }),
    ...(typeof o.insecure === "boolean" && { insecure: o.insecure }),
  };
  return Object.keys(out).length ? out : undefined;
}

/** A gRPC call's settings with every field of the type the app expects; anything that is not an object is dropped. */
function saneGrpc(g: unknown): GrpcDef | undefined {
  if (!isObj(g)) return undefined;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const stream = g.stream === "unary" || g.stream === "server" || g.stream === "client" || g.stream === "bidi" ? g.stream : undefined;
  return {
    service: text(g.service),
    method: text(g.method),
    stream,
    inputType: typeof g.inputType === "string" ? g.inputType : undefined,
    tls: g.tls === true,
    source: g.source === "protos" ? "protos" : "reflection",
    protoFiles: list(g.protoFiles),
    importPaths: list(g.importPaths),
  };
}

/** GraphQL settings with every field of the type the app expects. */
function saneGql(v: unknown): GqlDef | undefined {
  if (!isObj(v)) return undefined;
  return {
    query: typeof v.query === "string" ? v.query : "",
    variables: typeof v.variables === "string" ? v.variables : "",
    ...(typeof v.operation === "string" && v.operation && { operation: v.operation }),
    ...(saneGqlSub(v.sub) && { sub: saneGqlSub(v.sub) }),
  };
}

/** A subscription's WebSocket settings; undefined when nothing in them is usable. */
function saneGqlSub(v: unknown): GqlSubDef | undefined {
  if (!isObj(v)) return undefined;
  const out: GqlSubDef = {
    ...(v.protocol === "legacy" && { protocol: "legacy" as const }),
    ...(typeof v.url === "string" && v.url.trim() && { url: v.url }),
    ...(typeof v.pingSec === "number" && v.pingSec > 0 && { pingSec: Math.floor(v.pingSec) }),
    ...(typeof v.payload === "string" && v.payload.trim() && { payload: v.payload }),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Kafka settings with every field of the type the app expects. */
function saneKafka(v: unknown): KafkaDef | undefined {
  if (!isObj(v)) return undefined;
  const d = defaultKafka();
  return {
    topic: strOnly(v.topic, d.topic),
    key: strOnly(v.key, d.key),
    keyType: oneOf(v.keyType, ["string", "json", "base64", "hex"] as const, d.keyType),
    partition: typeof v.partition === "number" && Number.isInteger(v.partition) && v.partition >= 0 ? v.partition : null,
    sasl: oneOf(v.sasl, ["none", "plain", "scram-sha-256", "scram-sha-512"] as const, d.sasl),
    username: strOnly(v.username, ""),
    password: strOnly(v.password, ""),
    tls: v.tls === true,
    clientId: strOnly(v.clientId, d.clientId),
    from: v.from === "earliest" ? "earliest" : "latest",
    acks: v.acks === 0 || v.acks === 1 ? v.acks : -1,
    compression: oneOf(v.compression, ["none", "gzip", "lz4", "snappy", "zstd"] as const, d.compression),
    keep: typeof v.keep === "number" && Number.isFinite(v.keep) && v.keep > 0 ? Math.floor(v.keep) : d.keep,
  };
}

/** Pub/Sub settings with every field of the type the app expects. */
function sanePubsub(v: unknown): PubsubDef | undefined {
  if (!isObj(v)) return undefined;
  const d = defaultPubsub();
  return {
    topic: strOnly(v.topic, d.topic),
    orderingKey: strOnly(v.orderingKey, ""),
    auth: oneOf(v.auth, ["key", "adc", "token", "emulator"] as const, d.auth),
    keyFile: strOnly(v.keyFile, ""),
    adcFile: strOnly(v.adcFile, ""),
    impersonate: strOnly(v.impersonate, ""),
    token: strOnly(v.token, ""),
    emulatorHost: strOnly(v.emulatorHost, d.emulatorHost),
    createTopic: v.createTopic !== false,
    mode: oneOf(v.mode, ["temp", "peek", "consume", "publish"] as const, d.mode),
    subscription: strOnly(v.subscription, ""),
    filter: strOnly(v.filter, ""),
    ordering: v.ordering === true,
    pullMax: clampInt(v.pullMax, d.pullMax, 1, 1000),
    endpoint: strOnly(v.endpoint, ""),
    ackDeadline: clampInt(v.ackDeadline, d.ackDeadline, 10, 600),
    keep: clampInt(v.keep, d.keep, 50, 100_000),
  };
}

/** MQTT settings with every field of the type the app expects. */
function saneMqtt(v: unknown): MqttDef | undefined {
  if (!isObj(v)) return undefined;
  const d = defaultMqtt();
  const qos = (x: unknown): 0 | 1 | 2 => (x === 1 || x === 2 ? x : 0);
  const w = asObj(v.will);
  const subs: MqttSub[] = arr(v.subs)
    .filter((x): x is Obj & { filter: string } => typeof x.filter === "string")
    .map((x) => ({
      id: typeof x.id === "string" && x.id ? x.id : uid(),
      filter: x.filter,
      qos: qos(x.qos),
      enabled: x.enabled !== false,
      noLocal: x.noLocal === true,
      retainAsPublished: x.retainAsPublished === true,
      retainHandling: x.retainHandling === 1 || x.retainHandling === 2 ? x.retainHandling : 0,
    }));
  return {
    version: v.version === "3.1.1" ? "3.1.1" : "5",
    topic: strOnly(v.topic, d.topic),
    qos: qos(v.qos),
    retain: v.retain === true,
    contentType: strOnly(v.contentType, ""),
    utf8: v.utf8 === true,
    messageExpiry: typeof v.messageExpiry === "number" && v.messageExpiry > 0 ? Math.floor(v.messageExpiry) : null,
    responseTopic: strOnly(v.responseTopic, ""),
    correlation: strOnly(v.correlation, ""),
    subs,
    username: strOnly(v.username, ""),
    password: strOnly(v.password, ""),
    clientId: strOnly(v.clientId, ""),
    cleanStart: v.cleanStart !== false,
    sessionExpiry: clampInt(v.sessionExpiry, 0, 0, 4_294_967_295),
    keepAlive: clampInt(v.keepAlive, d.keepAlive, 0, 65_535),
    will: {
      enabled: w.enabled === true,
      topic: strOnly(w.topic, ""),
      payload: strOnly(w.payload, ""),
      json: w.json !== false,
      qos: qos(w.qos),
      retain: w.retain === true,
      delay: clampInt(w.delay, 0, 0, 4_294_967_295),
    },
    keep: typeof v.keep === "number" && Number.isFinite(v.keep) && v.keep > 0 ? Math.floor(v.keep) : d.keep,
  };
}

/** Socket.IO settings with every field of the type the app expects. */
function saneSio(v: unknown): SioDef | undefined {
  if (!isObj(v)) return undefined;
  const d = defaultSio();
  return {
    namespace: strOnly(v.namespace, d.namespace),
    path: strOnly(v.path, d.path),
    eio: v.eio === 3 ? 3 : 4,
    auth: strOnly(v.auth, ""),
    event: strOnly(v.event, d.event),
    ack: v.ack === true,
    ackTimeoutMs: typeof v.ackTimeoutMs === "number" && Number.isFinite(v.ackTimeoutMs) && v.ackTimeoutMs >= 0 ? Math.floor(v.ackTimeoutMs) : d.ackTimeoutMs,
  };
}

/** A WebSocket's settings with every field of the type the app expects. */
function saneWs(w: unknown): WsDef | undefined {
  if (!isObj(w)) return undefined;
  return {
    subprotocols: Array.isArray(w.subprotocols) ? w.subprotocols.filter((x): x is string => typeof x === "string") : [],
    pingSec: typeof w.pingSec === "number" && Number.isFinite(w.pingSec) && w.pingSec > 0 ? Math.floor(w.pingSec) : 0,
  };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const pairs = (list: unknown) => arr(list).map((r) => ({ key: text(r.key), value: text(r.value) }));

/**
 * The ended gRPC call of a gRPC example, with every field of the type the app expects. A call without an end
 * is dropped: an example is a finished call. Error details are kept only when they parse, since the pane reads them as JSON.
 */
function saneGrpcResult(g: unknown): GrpcResult | undefined {
  if (!isObj(g) || !isObj(g.end)) return undefined;
  const e = g.end;
  let details: string | undefined;
  if (typeof e.details === "string") {
    try {
      JSON.parse(e.details);
      details = e.details;
    } catch {
      details = undefined;
    }
  }
  return {
    startedAt: num(g.startedAt),
    stream: g.stream === "unary" || g.stream === "server" || g.stream === "client" || g.stream === "bidi" ? g.stream : "unary",
    tls: g.tls === true,
    headers: pairs(g.headers),
    messages: arr(g.messages).map((m) => ({ dir: m.dir === "out" ? "out" : "in", json: text(m.json), size: num(m.size), atMs: num(m.atMs) })),
    dropped: num(g.dropped) || undefined,
    end: { code: num(e.code), status: text(e.status), message: text(e.message), details, trailers: pairs(e.trailers), elapsedMs: num(e.elapsedMs) },
  };
}

function saneScripts(v: unknown): RequestScripts | undefined {
  if (!isObj(v)) return undefined;
  const pre = typeof v.pre === "string" && v.pre ? v.pre : undefined;
  const post = typeof v.post === "string" && v.post ? v.post : undefined;
  return pre || post ? { ...(pre && { pre }), ...(post && { post }) } : undefined;
}

function saneRequest(n: Obj, withExamples: boolean): RequestNode {
  const base = newRequest();
  const body = asObj(n.body);
  const f = isObj(body.file) ? body.file : undefined;
  const file = f
    ? {
        path: text(f.path),
        ...(typeof f.size === "number" && Number.isFinite(f.size) && { size: f.size }),
        ...(typeof f.type === "string" && f.type && { type: f.type }),
      }
    : undefined;
  const node: RequestNode = {
    type: "request",
    id: base.id,
    name: text(n.name, base.name),
    method: text(n.method, base.method),
    url: text(n.url),
    params: rows(n.params),
    pathVars: Array.isArray(n.pathVars) && n.pathVars.length ? rows(n.pathVars) : undefined,
    headers: rows(n.headers),
    body: {
      mode: oneOf(body.mode, BODY_MODES, base.body.mode),
      raw: text(body.raw),
      form: rows(body.form),
      multipart: rows<MultipartField>(body.multipart, (r) => ({ kind: r.kind === "file" ? "file" : "text" })),
      ...(file && { file }),
    },
    auth: saneAuth(n.auth),
    grpc: saneGrpc(n.grpc),
    ws: saneWs(n.ws),
    sio: saneSio(n.sio),
    kafka: saneKafka(n.kafka),
    mqtt: saneMqtt(n.mqtt),
    pubsub: sanePubsub(n.pubsub),
    gql: saneGql(n.gql),
    scripts: saneScripts(n.scripts),
    assertions: saneAssertions(n.assertions),
    description: descriptionOf(n.description),
    options: saneOptions(n.options),
    examples:
      withExamples && Array.isArray(n.examples)
        ? arr(n.examples)
            // an HTTP example has a response; a gRPC example has an ended call instead
            .filter((e) => isObj(e.request) && (isObj(e.response) || saneGrpcResult(e.grpc)))
            .map((e) => {
              // the saved request gets the same checks; it has no examples of its own
              const { type: _t, examples: _e, ...request } = saneRequest(asObj(e.request), false);
              const r = isObj(e.response) ? e.response : undefined;
              const head = {
                id: text(e.id) || uid(),
                name: text(e.name, "Example"),
                savedAt: num(e.savedAt),
                masked: Array.isArray(e.masked) ? e.masked.map((m: unknown) => text(m)) : [],
                request,
              };
              if (!r) return { ...head, response: undefined, grpc: saneGrpcResult(e.grpc) };
              return {
                ...head,
                grpc: undefined,
                response: {
                  status: num(r.status),
                  statusText: text(r.statusText),
                  httpVersion: text(r.httpVersion),
                  url: text(r.url),
                  headers: rows(r.headers),
                  body: text(r.body),
                  bodyEncoding: r.bodyEncoding === "base64" ? ("base64" as const) : ("utf8" as const),
                  size: num(r.size),
                  elapsedMs: num(r.elapsedMs),
                },
              };
            })
        : undefined,
  };
  return cloneNode(node) as RequestNode;
}

/** Fills fields a hand-edited or older file may miss, and gives every field its type, so the rest of the app can trust the shape. */
function sane(n: unknown): TreeNode | null {
  if (!isObj(n)) return null;
  if (n.type === "folder")
    return {
      type: "folder",
      id: uid(),
      name: text(n.name, "Folder"),
      ...saneInherited(n),
      children: (Array.isArray(n.children) ? n.children : []).map(sane).filter((x): x is TreeNode => x !== null),
    };
  if (n.type !== "request") return null;
  return saneRequest(n, true);
}

export function importNative(doc: unknown): ImportPlan {
  const d = asObj(doc);
  if (Number(d.voidhttp) > NATIVE_VERSION) throw new Error("This file is from a newer voidHTTP. Update the app to import it.");
  const files = dropFilePaths(
    arr(d.collections).map((c) => ({
      id: uid(),
      name: text(c.name, "Imported collection"),
      ...saneInherited(c),
      // never `runners`: a file's runner config is not ours to trust (local paths, old ids)
      children: (Array.isArray(c.children) ? c.children : []).map(sane).filter((x): x is TreeNode => x !== null),
      variables: rows(c.variables),
    })),
  );
  const collections: Collection[] = files.collections;
  const environments: Environment[] = arr(d.environments).map((e) => ({
    id: uid(),
    name: text(e.name, "Imported environment"),
    variables: rows(e.variables),
    ...(isTagColor(e.color) && { color: e.color }),
  }));
  const n = collections.reduce((m, c) => m + requestsOf(c.children).length, 0);
  const parts = [
    collections.length === 1 ? collections[0].name : `${collections.length} collections`,
    plural(n, "request"),
    environments.length && plural(environments.length, "environment"),
  ].filter(Boolean);
  return { format: "voidhttp", label: "voidHTTP", detail: parts.join(" · "), collections, environments, notes: files.notes };
}

export const nativeFormat: ImportFormat = {
  id: "voidhttp",
  sniff: (doc) => isObj(doc) && !!doc.voidhttp,
  read: (doc) => ({ kind: "plan", plan: importNative(doc) }),
};
