/**
 * OpenAPI 3.x and Swagger 2 import. One collection: folders from tags (or the first path segment),
 * `{{baseUrl}}` from the first server, `{{name}}` for path parameters, bodies from examples or built from the schema,
 * and response examples saved under their request. `$ref` is followed inside the file and into files beside it.
 */
import type { Auth, Collection, Example, KV, MultipartField, OAuth2Grant, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, pathVarNames, pathVarsFromUrl, toRequestDef, uid, urlWithParams } from "../model";
import { blankOAuth2 } from "../auth";
import { arr, asObj, isObj, parseDoc, descriptionOf, requestsOf, str, type ImportFormat, type ImportPlan, type Note, type Obj, type Source } from "./common";

export interface OpenApiOptions {
  folders: "tags" | "paths";
  examples: boolean;
}

/** Reads a file or URL named by a `$ref`, already resolved to an absolute key. */
export type RefLoader = (key: string) => Promise<string>;

// ---------- $ref: documents by key, pointers into them ----------

const isUrl = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s);

/** A Windows path (C:\… or \\server\…) with / between its parts, so it joins and compares like the others. Any other key is unchanged. */
const slashed = (key: string) => (/^(?:[a-z]:\\|\\\\)/i.test(key) ? key.replace(/\\/g, "/") : key);

/**
 * Resolves `rel` against the document key `base` (a file path or URL). A spec may point at files beside it
 * or at URLs, but not at an absolute path on this Mac: null refuses it.
 */
function joinKey(base: string, rel: string): string | null {
  if (isUrl(rel)) return rel;
  if (isUrl(base)) return new URL(rel, base).toString();
  if (rel.startsWith("/") || rel.startsWith("~") || /^[a-z]:[\\/]/i.test(rel)) return null;
  const parts = slashed(base).split("/").slice(0, -1);
  for (const seg of rel.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== "." && seg !== "") parts.push(seg);
  }
  return parts.join("/");
}

/**
 * A local `$ref` file must sit in the root spec's folder or below it. Without this, `../` walks to any file
 * on this Mac (the voidHTTP vault included), and its values land in requests sent to the spec's server.
 */
function insideRoot(rootKey: string, target: string): boolean {
  if (target === rootKey || isUrl(target)) return true;
  if (isUrl(rootKey)) return false;
  const root = slashed(rootKey);
  const dir = root.slice(0, root.lastIndexOf("/") + 1);
  return dir !== "" && target.startsWith(dir);
}

const unescapePtr = (s: string) => decodeURIComponent(s).replace(/~1/g, "/").replace(/~0/g, "~");

export class Refs {
  readonly docs = new Map<string, unknown>();
  readonly missing = new Set<string>();
  /** `$ref` files refused because they are outside the root spec's folder. */
  readonly outside = new Set<string>();
  constructor(
    root: unknown,
    readonly rootKey: string,
  ) {
    this.docs.set(rootKey, root);
  }

  /** Loads every file reachable through `$ref`, breadth first. */
  async preload(load: RefLoader | undefined) {
    const queue = [this.rootKey];
    while (queue.length) {
      const key = queue.shift()!;
      for (const ref of collectRefs(this.docs.get(key))) {
        const file = ref.split("#")[0];
        if (!file) continue;
        const target = joinKey(key, file);
        if (target === null) {
          this.missing.add(file);
          continue;
        }
        if (!insideRoot(this.rootKey, target)) {
          this.outside.add(file);
          continue;
        }
        if (this.docs.has(target) || this.missing.has(target)) continue;
        if (!load || !this.rootKey) {
          this.missing.add(target);
          continue;
        }
        try {
          const doc = parseDoc(await load(target));
          if (doc === undefined) throw new Error("unreadable");
          this.docs.set(target, doc);
          queue.push(target);
        } catch {
          this.missing.add(target);
        }
      }
    }
  }

  /** Follows `$ref` chains from `node`, which sits in document `file`. Returns the value and the document it came from. */
  deref(node: unknown, file: string): [unknown, string] {
    for (let hops = 0; isObj(node) && typeof node.$ref === "string" && hops < 32; hops++) {
      const [path, frag = ""] = node.$ref.split("#");
      const target = path ? joinKey(file, path) : file;
      if (target === null || !insideRoot(this.rootKey, target)) return [undefined, file];
      let v: unknown = this.docs.get(target);
      if (v === undefined) return [undefined, target];
      for (const seg of frag.split("/").filter(Boolean)) {
        const key = unescapePtr(seg);
        v = isObj(v) ? v[key] : Array.isArray(v) ? v[Number(key)] : undefined;
      }
      node = v;
      file = target;
    }
    return [node, file];
  }
}

function collectRefs(v: unknown, out = new Set<string>(), depth = 0): Set<string> {
  if (!v || typeof v !== "object" || depth > 200) return out;
  if (Array.isArray(v)) v.forEach((x) => collectRefs(x, out, depth + 1));
  else
    for (const [k, x] of Object.entries(v)) {
      if (k === "$ref" && typeof x === "string") out.add(x);
      else collectRefs(x, out, depth + 1);
    }
  return out;
}

/** Parses and loads everything the importer needs; the result is turned into a plan by `buildOpenApi`. */
export interface LoadedSpec {
  refs: Refs;
  doc: Obj;
  v2: boolean;
  source: Source;
}

export async function loadOpenApi(doc: unknown, source: Source, load?: RefLoader): Promise<LoadedSpec> {
  const d = asObj(doc);
  const key = source.path ?? source.url ?? "";
  const refs = new Refs(d, key);
  await refs.preload(load);
  return { refs, doc: d, v2: !!d.swagger, source };
}

// ---------- values: examples first, then built from the schema ----------

const SAMPLE_STRING: Record<string, string> = {
  "date-time": "2026-01-01T00:00:00Z",
  date: "2026-01-01",
  time: "00:00:00",
  uuid: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  email: "user@example.com",
  uri: "https://example.com",
  url: "https://example.com",
  hostname: "example.com",
  ipv4: "192.0.2.1",
  ipv6: "2001:db8::1",
  byte: "",
  binary: "",
  password: "",
};

type Ctx = { refs: Refs; dir: "request" | "response" };

function sample(ctx: Ctx, schema: unknown, file: string, depth = 0, seen = new Set<string>()): unknown {
  if (!isObj(schema)) return undefined;
  const ref = typeof schema.$ref === "string" ? `${file}#${schema.$ref}` : null;
  if (ref) {
    if (seen.has(ref) || depth > 12) return undefined;
    seen = new Set(seen).add(ref);
  }
  const [s, f] = ctx.refs.deref(schema, file);
  if (!isObj(s)) return undefined;
  if (s.example !== undefined) return s.example;
  if (Array.isArray(s.examples) && s.examples.length) return s.examples[0];
  if (s.default !== undefined) return s.default;
  if (s.const !== undefined) return s.const;
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  if (Array.isArray(s.allOf)) {
    const parts = s.allOf.map((x) => sample(ctx, x, f, depth + 1, seen));
    if (parts.every(isObj)) return Object.assign({}, ...parts);
    return parts.find((p) => p !== undefined);
  }
  const alt = s.oneOf ?? s.anyOf;
  if (Array.isArray(alt) && alt.length) return sample(ctx, alt.find((x) => !isObj(x) || x.type !== "null") ?? alt[0], f, depth + 1, seen);
  const type = Array.isArray(s.type) ? s.type.find((t): t is string => typeof t === "string" && t !== "null") : s.type;
  if (type === "object" || (!type && s.properties)) {
    const out: Obj = {};
    for (const [k, p] of Object.entries(asObj(s.properties))) {
      const [prop] = ctx.refs.deref(p, f);
      if (ctx.dir === "request" && isObj(prop) && prop.readOnly) continue;
      if (ctx.dir === "response" && isObj(prop) && prop.writeOnly) continue;
      const v = sample(ctx, p, f, depth + 1, seen);
      out[k] = v === undefined ? null : v;
    }
    return out;
  }
  if (type === "array") {
    const v = sample(ctx, s.items, f, depth + 1, seen);
    return v === undefined ? [] : [v];
  }
  if (type === "string") return typeof s.format === "string" ? (SAMPLE_STRING[s.format] ?? "string") : "string";
  if (type === "integer" || type === "number") return typeof s.minimum === "number" ? s.minimum : 0;
  if (type === "boolean") return false;
  if (type === "null") return null;
  return undefined;
}

/** A parameter's value as text: its example, default or enum, else empty. */
function paramValue(ctx: Ctx, p: Obj, file: string): string {
  const firstExample = isObj(p.examples) ? Object.values(p.examples)[0] : undefined;
  const derefEx = firstExample !== undefined ? ctx.refs.deref(firstExample, file)[0] : undefined;
  const v =
    p.example ??
    (isObj(derefEx) ? derefEx.value : undefined) ??
    p["x-example"] ??
    (() => {
      const [s] = ctx.refs.deref(p.schema ?? p, file);
      if (!isObj(s)) return undefined;
      return s.example ?? s.default ?? (Array.isArray(s.enum) ? s.enum[0] : undefined);
    })();
  if (v === undefined || v === null) return "";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

// ---------- Swagger 2 → the OpenAPI 3 shapes the importer reads ----------

const SWAGGER_FLOW: Record<string, string> = { accessCode: "authorizationCode", application: "clientCredentials", password: "password", implicit: "implicit" };

function fromSwagger(doc: Obj): Obj {
  const schemes = Array.isArray(doc.schemes) ? doc.schemes : ["https"];
  const scheme = schemes[0];
  const servers = doc.host ? [{ url: `${scheme}://${doc.host}${doc.basePath ?? ""}` }] : doc.basePath ? [{ url: doc.basePath }] : [];
  const securitySchemes: Obj = {};
  for (const [name, d0] of Object.entries(asObj(doc.securityDefinitions))) {
    const d = asObj(d0);
    if (d.type === "basic") securitySchemes[name] = { type: "http", scheme: "basic" };
    else if (d.type === "apiKey") securitySchemes[name] = { ...d, type: "apiKey", name: d.name, in: d.in };
    else if (d.type === "oauth2") {
      // Swagger 2 has one flow per scheme, under older names
      const flow = SWAGGER_FLOW[String(d.flow)] ?? "authorizationCode";
      securitySchemes[name] = { type: "oauth2", flows: { [flow]: { authorizationUrl: d.authorizationUrl, tokenUrl: d.tokenUrl, scopes: d.scopes ?? {} } } };
    } else securitySchemes[name] = { type: d.type };
  }
  const paths: Obj = {};
  for (const [path, item0] of Object.entries(asObj(doc.paths))) {
    const item = asObj(item0);
    const out: Obj = { parameters: item.parameters };
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      const consumesRaw = op.consumes ?? doc.consumes;
      const consumes = Array.isArray(consumesRaw) ? consumesRaw.filter((c): c is string => typeof c === "string") : ["application/json"];
      const params = arr(op.parameters);
      const body = params.find((p) => p.in === "body");
      const form = params.filter((p) => p.in === "formData");
      let requestBody: Obj | undefined;
      if (body) requestBody = { content: { [consumes.find((c) => /json/.test(c)) ?? consumes[0]]: { schema: body.schema, example: body["x-example"] } } };
      else if (form.length) {
        const multipart = form.some((p) => p.type === "file") || consumes.includes("multipart/form-data");
        const properties: Obj = {};
        for (const p of form) properties[str(p.name)] = { type: p.type === "file" ? "string" : p.type, format: p.type === "file" ? "binary" : p.format, example: p["x-example"] ?? p.default };
        requestBody = { content: { [multipart ? "multipart/form-data" : "application/x-www-form-urlencoded"]: { schema: { type: "object", properties } } } };
      }
      const responses: Obj = {};
      for (const [code, r0] of Object.entries(asObj(op.responses))) {
        const r = asObj(r0);
        const content: Obj = {};
        for (const [ct, ex] of Object.entries(asObj(r.examples))) content[ct] = { example: ex };
        responses[code] = { ...r, content };
      }
      out[m] = { ...op, parameters: params.filter((p) => p.in !== "body" && p.in !== "formData"), requestBody, responses };
    }
    paths[path] = out;
  }
  return { ...doc, servers, paths, components: { securitySchemes } };
}

// ---------- operations → requests ----------

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;

/** `{id}` filling a whole segment becomes a `:id` path variable (Params tab); one inside a segment (`{id}.json`, `{a}-{b}`) a `{{variable}}`. */
const pathToUrl = (path: string) =>
  path
    .split("/")
    .map((seg) => {
      const whole = /^\{([A-Za-z_][\w-]*)\}$/.exec(seg);
      return whole ? `:${whole[1]}` : seg.replace(/\{([^}]+)\}/g, "{{$1}}");
    })
    .join("/");

interface Build {
  ctx: Ctx;
  vars: Map<string, string>;
  notes: { oidc: Map<string, string>; cookieKeys: Set<string>; schemaBodies: number; examples: number; missingSchemes: Set<string> };
}

function chooseMedia(content: unknown): [string, unknown] | undefined {
  const entries = Object.entries(asObj(content));
  if (!entries.length) return undefined;
  const pref = [/^application\/(.+\+)?json/i, /x-www-form-urlencoded/i, /multipart\/form-data/i, /xml/i, /^text\//i];
  for (const re of pref) {
    const hit = entries.find(([ct]) => re.test(ct));
    if (hit) return hit;
  }
  return entries[0];
}

function mediaValue(b: Build, media: unknown, file: string): { value: unknown; fromSchema: boolean } {
  const m = asObj(media);
  if (m.example !== undefined) return { value: m.example, fromSchema: false };
  const first = isObj(m.examples) ? Object.values(m.examples)[0] : undefined;
  if (first !== undefined) {
    const [ex] = b.ctx.refs.deref(first, file);
    return { value: isObj(ex) ? ex.value : undefined, fromSchema: false };
  }
  return { value: sample(b.ctx, m.schema, file), fromSchema: true };
}

function buildBody(b: Build, rb: unknown, file: string, headers: KV[]): RequestBody {
  const body: RequestBody = { mode: "none", raw: "", form: [], multipart: [] };
  const [req, f] = b.ctx.refs.deref(rb, file);
  const hit = chooseMedia(isObj(req) ? req.content : undefined);
  if (!hit) return body;
  const [ct, media] = hit;
  const mObj = asObj(media);
  const { value, fromSchema } = mediaValue(b, mObj, f);
  if (fromSchema && value !== undefined) b.notes.schemaBodies++;
  const obj = isObj(value) ? value : {};
  const text = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  if (/json/i.test(ct)) {
    body.mode = "json";
    body.raw = value === undefined ? "" : JSON.stringify(value, null, 2);
    if (!/^application\/json$/i.test(ct)) headers.push(kv("Content-Type", ct));
  } else if (/x-www-form-urlencoded/i.test(ct)) {
    body.mode = "form";
    body.form = Object.entries(obj).map(([k, v]) => kv(k, text(v)));
  } else if (/multipart\/form-data/i.test(ct)) {
    body.mode = "multipart";
    const [schema, sf] = b.ctx.refs.deref(mObj.schema, f);
    const props = asObj(asObj(schema).properties);
    const keys = Object.keys(props).length ? Object.keys(props) : Object.keys(obj);
    body.multipart = keys.map((k): MultipartField => {
      const [p0] = b.ctx.refs.deref(props[k], sf);
      const p = asObj(p0);
      const file = p.format === "binary" || p.format === "base64" || p.type === "file";
      return { ...kv(k, file ? "" : text(obj[k])), kind: file ? "file" : "text" };
    });
  } else if (/octet-stream|^(image|audio|video)\//i.test(ct) || /^application\/(pdf|zip|gzip)$/i.test(ct) || asObj(b.ctx.refs.deref(mObj.schema, f)[0]).format === "binary") {
    // a file upload: binary, with no file until the person picks one
    body.mode = "binary";
    if (!/^application\/octet-stream$/i.test(ct)) headers.push(kv("Content-Type", ct));
  } else {
    body.mode = /xml/i.test(ct) ? "xml" : "text";
    body.raw = typeof value === "string" ? value : "";
    if (body.mode === "text" && !/^text\/plain/i.test(ct)) headers.push(kv("Content-Type", ct));
  }
  return body;
}

function buildAuth(b: Build, doc: Obj, op: Obj): Auth {
  const reqs = op.security ?? doc.security ?? [];
  if (!Array.isArray(reqs) || !reqs.length) return { type: "none" };
  const firstReq = asObj(reqs[0]);
  const name = Object.keys(firstReq)[0];
  if (!name) return { type: "none" };
  const [scheme] = b.ctx.refs.deref(asObj(asObj(doc.components).securitySchemes)[name], b.ctx.refs.rootKey);
  if (!isObj(scheme)) {
    b.notes.missingSchemes.add(name);
    return { type: "none" };
  }
  const need = (v: string) => (b.vars.has(v) ? undefined : b.vars.set(v, ""));
  if (scheme.type === "http" && /^basic$/i.test(str(scheme.scheme))) {
    need("username");
    need("password");
    return { type: "basic", username: "{{username}}", password: "{{password}}" };
  }
  // API Gateway's Signature Version 4 scheme
  if (scheme.type === "apiKey" && /^awsSigv4$/i.test(str(scheme["x-amazon-apigateway-authtype"]))) {
    need("accessKey");
    need("secretKey");
    need("region");
    return { type: "awsv4", accessKey: "{{accessKey}}", secretKey: "{{secretKey}}", sessionToken: "", region: "{{region}}", service: "execute-api", in: "header" };
  }
  if (scheme.type === "apiKey" && (scheme.in === "header" || scheme.in === "query")) {
    need("apiKey");
    return { type: "apikey", key: String(scheme.name ?? "X-API-Key"), value: "{{apiKey}}", in: scheme.in };
  }
  if (scheme.type === "apiKey" && scheme.in === "cookie") {
    b.notes.cookieKeys.add(String(scheme.name));
    return { type: "none" };
  }
  if (scheme.type === "http" && /^digest$/i.test(str(scheme.scheme))) {
    need("username");
    need("password");
    return { type: "digest", username: "{{username}}", password: "{{password}}" };
  }
  if (scheme.type === "http" && /^ntlm$/i.test(str(scheme.scheme))) {
    need("username");
    need("password");
    return { type: "ntlm", username: "{{username}}", password: "{{password}}", domain: "", workstation: "" };
  }
  if (scheme.type === "oauth2" || scheme.type === "openIdConnect") {
    const scopes = firstReq[name];
    const scope = Array.isArray(scopes) ? scopes.map(String).join(" ") : "";
    return oauth2From(b, name, scheme, scope, need);
  }
  need("token");
  return { type: "bearer", token: "{{token}}" };
}

/** The flows voidHTTP prefers, best first: authorization code with PKCE for a person, then the machine ones. */
const FLOWS: [string, OAuth2Grant][] = [
  ["authorizationCode", "authorization_code"],
  ["clientCredentials", "client_credentials"],
  ["password", "password"],
  ["implicit", "implicit"],
];

/** An `oauth2` scheme's first flow voidHTTP runs; OpenID Connect becomes an authorization code grant whose URLs are left to fill. */
function oauth2From(b: Build, name: string, scheme: Obj, scope: string, need: (v: string) => void): Auth {
  const flows = asObj(scheme.flows);
  const [key, grant] = FLOWS.find(([k]) => flows[k]) ?? FLOWS[0];
  const flow = scheme.type === "oauth2" ? asObj(flows[key]) : {};
  if (scheme.type === "openIdConnect") b.notes.oidc.set(name, str(scheme.openIdConnectUrl));
  need("clientId");
  if (grant !== "implicit") need("clientSecret");
  if (grant === "password") {
    need("username");
    need("password");
  }
  return {
    ...blankOAuth2(),
    grant,
    authUrl: str(flow.authorizationUrl),
    tokenUrl: str(flow.tokenUrl),
    clientId: "{{clientId}}",
    clientSecret: grant === "implicit" ? "" : "{{clientSecret}}",
    scope,
    pkce: grant === "authorization_code",
    ...(grant === "password" && { username: "{{username}}", password: "{{password}}" }),
  };
}

function buildExamples(b: Build, op: Obj, file: string, node: RequestNode): Example[] {
  const out: Example[] = [];
  for (const [code, r0] of Object.entries(asObj(op.responses))) {
    const [rRaw, rf] = b.ctx.refs.deref(r0, file);
    const r = asObj(rRaw);
    for (const [ct, media0] of Object.entries(asObj(r.content))) {
      const [mediaRaw, mf] = b.ctx.refs.deref(media0, rf);
      const media = asObj(mediaRaw);
      const found: [string, unknown][] = [];
      if (media.example !== undefined) found.push(["", media.example]);
      for (const [name, ex] of Object.entries(asObj(media.examples))) {
        const [exVal] = b.ctx.refs.deref(ex, mf);
        found.push([name, isObj(exVal) ? exVal.value : undefined]);
      }
      for (const [name, value] of found) {
        if (value === undefined) continue;
        const body = typeof value === "string" ? value : JSON.stringify(value, null, 2);
        const status = /^\d{3}$/.test(code) ? Number(code) : 200;
        out.push({
          id: uid(),
          name: [code, name || str(r.description)].filter(Boolean).join(" · ").slice(0, 80) || "Example",
          savedAt: Date.now(),
          request: toRequestDef(node),
          response: {
            status,
            statusText: String(r.description ?? ""),
            httpVersion: "HTTP/1.1",
            url: "",
            headers: [{ key: "Content-Type", value: ct }],
            body,
            bodyEncoding: "utf8",
            size: new TextEncoder().encode(body).length,
            elapsedMs: 0,
          },
          masked: [],
        });
      }
    }
  }
  b.notes.examples += out.length;
  return out;
}

/** Folder name for an operation that has no tag, from its first literal path segment. */
const firstSegment = (path: string) => path.split("/").find((s) => s && !s.startsWith("{")) ?? "";

/** The plan for a loaded spec, built again whenever the options change. */
export function buildOpenApi(spec: LoadedSpec, opts: OpenApiOptions): ImportPlan {
  const doc = spec.v2 ? fromSwagger(spec.doc) : spec.doc;
  const info = asObj(doc.info);
  const file = spec.refs.rootKey;
  const b: Build = {
    ctx: { refs: spec.refs, dir: "request" },
    vars: new Map(),
    notes: { oidc: new Map(), cookieKeys: new Set(), schemaBodies: 0, examples: 0, missingSchemes: new Set() },
  };
  const notes: Note[] = [];

  // base URL: the first server, its {variables} as collection variables
  const server = arr(doc.servers)[0];
  let base = String(server?.url ?? "");
  for (const [name, v] of Object.entries(asObj(server?.variables))) {
    base = base.split(`{${name}}`).join(`{{${name}}}`);
    b.vars.set(name, String(asObj(v).default ?? ""));
  }
  if (base && !/^[a-z]+:\/\//i.test(base) && !base.startsWith("{{")) {
    const from = spec.source.url;
    if (from) base = new URL(base, from).toString().replace(/\/$/, "");
    else notes.push({ level: "warn", text: `The server URL \`${base}\` is relative. Set \`{{baseUrl}}\` to the full address.` });
  }
  b.vars.set("baseUrl", base.replace(/\/$/, ""));

  // folders in the order the spec lists its tags, then as they appear
  const folders = new Map<string, TreeNode[]>();
  for (const t of arr(doc.tags)) if (t.name) folders.set(String(t.name), []);
  const root: TreeNode[] = [];
  let callbacks = 0;

  for (const [path, item0] of Object.entries(asObj(doc.paths))) {
    const [itemRaw, itemFile] = spec.refs.deref(item0, file);
    if (!isObj(itemRaw)) continue;
    const item = itemRaw;
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      if (isObj(op.callbacks)) callbacks += Object.keys(op.callbacks).length;

      // path-level parameters, overridden by the operation's own (same name and place)
      const params = new Map<string, Obj>();
      for (const p0 of [...arr(item.parameters), ...arr(op.parameters)]) {
        const [p] = spec.refs.deref(p0, itemFile);
        if (isObj(p) && p.name && p.in) params.set(`${p.in}:${p.name}`, p);
      }
      const query: KV[] = [];
      const headers: KV[] = [];
      const cookies: string[] = [];
      const pathParams: KV[] = [];
      const segVars = new Set(pathVarNames(pathToUrl(path)));
      for (const p of params.values()) {
        const value = paramValue(b.ctx, p, itemFile);
        if (p.in === "query") query.push(kv(String(p.name), value, !!p.required));
        else if (p.in === "header" && !/^(accept|content-type|authorization)$/i.test(str(p.name))) headers.push(kv(String(p.name), value, !!p.required));
        else if (p.in === "path" && segVars.has(String(p.name))) pathParams.push(kv(String(p.name), value));
        else if (p.in === "path" && !b.vars.has(str(p.name))) b.vars.set(str(p.name), value);
        else if (p.in === "cookie") cookies.push(`${p.name}=${value}`);
      }
      if (cookies.length) headers.push(kv("Cookie", cookies.join("; ")));

      const body = op.requestBody ? buildBody(b, op.requestBody, itemFile, headers) : newRequest().body;
      const url = urlWithParams(`{{baseUrl}}${pathToUrl(path)}`, query);
      const node: RequestNode = {
        type: "request",
        ...newRequest({
          name: String(op.summary || op.operationId || path).trim(),
          method: m.toUpperCase(),
          url,
          params: query,
          pathVars: pathVarsFromUrl(url, pathParams),
          headers,
          body,
          auth: buildAuth(b, doc, op),
        }),
      };
      // the summary names the request, the description describes it
      const description = descriptionOf(op.description);
      if (description) node.description = description;
      if (opts.examples) {
        b.ctx.dir = "response";
        const ex = buildExamples(b, op, itemFile, node);
        b.ctx.dir = "request";
        if (ex.length) node.examples = ex;
      }
      const folder = opts.folders === "tags" ? (Array.isArray(op.tags) ? op.tags[0] : undefined) : firstSegment(path);
      if (!folder) root.push(node);
      else {
        if (!folders.has(String(folder))) folders.set(String(folder), []);
        folders.get(String(folder))!.push(node);
      }
    }
  }

  const children: TreeNode[] = [
    ...[...folders].filter(([, kids]) => kids.length).map(([name, kids]): TreeNode => ({ type: "folder", id: uid(), name, children: kids })),
    ...root,
  ];
  const collection: Collection = {
    id: uid(),
    name: String(info.title ?? spec.source.name ?? "Imported API"),
    children,
    variables: [...b.vars].map(([k, v]) => kv(k, v)),
  };

  for (const [name, url] of b.notes.oidc)
    notes.push({
      level: "warn",
      text: `Security scheme \`${name}\` (OpenID Connect) becomes OAuth 2.0 with no URLs. Copy the authorization and token URLs from ${url ? `\`${url}\`` : "its discovery document"}.`,
    });
  for (const name of b.notes.cookieKeys) notes.push({ level: "warn", text: `Cookie API key \`${name}\` is left out. Add it as a \`Cookie\` header.` });
  for (const name of b.notes.missingSchemes) notes.push({ level: "warn", text: `Security scheme \`${name}\` is not defined in the spec; those requests have no auth.` });
  if (callbacks) notes.push({ level: "warn", text: `${callbacks} callback${callbacks === 1 ? "" : "s"} (webhooks the API calls) left out.` });
  const webhooks = Object.keys(asObj(doc.webhooks)).length;
  if (webhooks) notes.push({ level: "warn", text: `${webhooks} webhook${webhooks === 1 ? "" : "s"} left out.` });
  // every local file a `$ref` read is named, so a spec cannot quietly pull values out of files beside it
  const read = [...spec.refs.docs.keys()].filter((k) => k !== spec.refs.rootKey && !isUrl(k));
  if (read.length) notes.push({ level: "warn", text: `Values were read from ${read.map((k) => `\`${k}\``).join(", ")} through \`$ref\`. Check them before sending.` });
  for (const m of spec.refs.outside) notes.push({ level: "warn", text: `\`$ref\` file \`${m}\` is outside the spec's folder and was not read; parts that use it are empty.` });
  for (const m of spec.refs.missing) notes.push({ level: "warn", text: `\`$ref\` file \`${m.split("/").pop()}\` could not be read; parts that use it are empty.` });
  if (b.notes.schemaBodies)
    notes.push({ level: "info", text: `${b.notes.schemaBodies} request bod${b.notes.schemaBodies === 1 ? "y is" : "ies are"} built from the schema, because the spec has no example.` });

  const version = spec.v2 ? `Swagger ${spec.doc.swagger}` : `OpenAPI ${spec.doc.openapi}`;
  const title = [info.title, info.version && `v${info.version}`].filter(Boolean).join(" ");
  const files = spec.refs.docs.size;
  return {
    format: spec.v2 ? "swagger" : "openapi",
    label: version,
    detail: [title, files > 1 && `${files} files joined by $ref`].filter(Boolean).join(" · "),
    collections: [collection],
    environments: [],
    notes,
  };
}

/** How many response examples a build found (for the option row). */
export const exampleCount = (plan: ImportPlan) => plan.collections.reduce((n, c) => n + requestsOf(c.children).reduce((m, r) => m + (r.examples?.length ?? 0), 0), 0);

const readSpec: ImportFormat["read"] = async (doc, src, load) => ({ kind: "openapi", spec: await loadOpenApi(doc, src, load) });

export const openApiFormat: ImportFormat = { id: "openapi", sniff: (doc) => isObj(doc) && typeof doc.openapi === "string", read: readSpec };

export const swaggerFormat: ImportFormat = { id: "swagger", sniff: (doc) => isObj(doc) && !!doc.swagger, read: readSpec };
