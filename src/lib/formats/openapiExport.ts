/**
 * OpenAPI 3.0 export: one spec from one collection, written as YAML or JSON in the app (no Node, no converter).
 * Folders become tags, `:name` and `{{name}}` in a path become `{name}` parameters, bodies get a schema read from
 * their JSON, auth becomes a security scheme (never its values), saved examples become responses by status code,
 * and the address in front of the path becomes a server, one per chosen environment.
 */
import { stringify as stringifyYaml } from "yaml";
import type { Auth, Collection, Environment, KV, RequestNode, TreeNode } from "../../types";
import { isGql } from "../graphql";
import { grantUses } from "../auth";
import { isNonHttp } from "../kinds";
import { parseJsoncLoose } from "../jsonc";
import { parseQuery } from "../model";
import { buildScope, resolve, VAR_RE, type VarScope } from "../vars";
import { uniqueName } from "./common";

type JsonObj = Record<string, unknown>;
type SchemaObj = Record<string, unknown>;
interface OAuthFlow {
  authorizationUrl?: string;
  tokenUrl?: string;
  scopes: Record<string, string>;
}
type SecurityScheme =
  | { type: "http"; scheme: string; bearerFormat?: string }
  | { type: "apiKey"; in: string; name: string; "x-amazon-apigateway-authtype"?: string }
  | { type: "oauth2"; flows: Record<string, OAuthFlow> };
interface OpenApiParam {
  name: string;
  in: string;
  required: boolean;
  schema: SchemaObj;
  example?: string;
}
interface OpenApiServer {
  url: string;
  description?: string;
  variables?: Record<string, { default: string }>;
}

export interface OpenApiExportOptions {
  as: "yaml" | "json";
}

export interface OpenApiExport {
  text: string;
  /** requests written as extra examples of an earlier one with the same method and path */
  merged: number;
  /** requests OpenAPI has no operation for: gRPC, WebSocket, Socket.IO, Kafka, MQTT, Pub/Sub, a non-standard method */
  skipped: number;
}

const METHODS = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);
/** header parameters OpenAPI ignores: they are described by `requestBody`, `responses` and `security` */
const RESERVED_HEADER = /^(accept|content-type|authorization)$/i;

// ---------- values ----------

/** A value for `example`: variables filled in from the exported scope; nothing when one is missing or generated. */
function exampleOf(value: string, scope: VarScope): string | undefined {
  if (/\{\{\s*\$/.test(value)) return undefined; // {{$guid}} and friends: a new value every send
  const v = value.includes("{{") ? resolve(value, scope) : value;
  return v === "" || v.includes("{{") ? undefined : v;
}

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A schema read from one JSON value: types and properties, arrays from their first item. */
function schemaOf(v: unknown, depth = 0): SchemaObj {
  if (depth > 32) return {};
  if (v === null) return { nullable: true };
  if (Array.isArray(v)) return { type: "array", items: v.length ? schemaOf(v[0], depth + 1) : {} };
  switch (typeof v) {
    case "string":
      return ISO_DATE_TIME.test(v) ? { type: "string", format: "date-time" } : UUID.test(v) ? { type: "string", format: "uuid" } : { type: "string" };
    case "number":
      return { type: Number.isInteger(v) ? "integer" : "number" };
    case "boolean":
      return { type: "boolean" };
    case "object": {
      const properties: Record<string, SchemaObj> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) properties[k] = schemaOf(x, depth + 1);
      return { type: "object", properties };
    }
    default:
      return {};
  }
}

const mediaOf = (headers: { key: string; value: string }[]) =>
  headers
    .find((h) => h.key.toLowerCase() === "content-type")
    ?.value.split(";")[0]
    .trim()
    .toLowerCase() || undefined;

// ---------- URL ----------

/** `{{baseUrl}}/customers/:id?x=1` → prefix `{{baseUrl}}`, path `/customers/{id}`, and the path's parameter names. */
function splitUrl(url: string): { prefix: string; path: string; names: string[] } {
  const end = url.search(/[?#]/);
  const noQuery = end === -1 ? url : url.slice(0, end);
  const prefix = /^(?:[a-z][a-z0-9+.-]*:\/\/)?[^/]*/i.exec(noQuery)?.[0] ?? "";
  let rest = noQuery.slice(prefix.length) || "/";
  const names: string[] = [];
  const add = (n: string) => {
    if (!names.includes(n)) names.push(n);
    return `{${n}}`;
  };
  rest = rest.replace(/\/:([A-Za-z_][\w-]*)/g, (_, n: string) => `/${add(n)}`).replace(VAR_RE, (m, n: string) => (n.trim() ? add(n.trim()) : m));
  return { prefix, path: rest, names };
}

// ---------- auth ----------

interface Schemes {
  defs: Record<string, SecurityScheme>;
  used: Set<string>;
  byKey: Map<string, string>;
  /** variables in OAuth 2.0 URLs are filled in from here */
  scope: VarScope;
}

const FLOW = { authorization_code: "authorizationCode", client_credentials: "clientCredentials", password: "password", implicit: "implicit" } as const;

/** A URL for a scheme: variables filled in, as written when one is missing. */
const schemeUrl = (s: Schemes, url: string) => {
  const v = url.includes("{{") ? resolve(url, s.scope) : url;
  return v.includes("{{") ? url : v;
};

/** The scheme's name and definition for an auth that has none yet. */
function schemeDef(s: Schemes, a: Exclude<Auth, { type: "none" | "inherit" }>): [string, SecurityScheme] {
  switch (a.type) {
    case "bearer":
      return ["bearerAuth", { type: "http", scheme: "bearer" }];
    case "basic":
      return ["basicAuth", { type: "http", scheme: "basic" }];
    case "apikey":
      return ["apiKey", { type: "apiKey", in: a.in, name: a.key }];
    case "digest":
      return ["digestAuth", { type: "http", scheme: "digest" }];
    case "ntlm":
      return ["ntlmAuth", { type: "http", scheme: "ntlm" }];
    case "jwt":
      return a.in === "query" ? ["jwtAuth", { type: "apiKey", in: "query", name: "token" }] : ["jwtAuth", { type: "http", scheme: "bearer", bearerFormat: "JWT" }];
    case "awsv4":
      // the form API Gateway writes for Signature Version 4
      return ["sigv4", { type: "apiKey", in: "header", name: "Authorization", "x-amazon-apigateway-authtype": "awsSigv4" }];
    case "oauth2": {
      const flow: OAuthFlow = { scopes: {} };
      const uses = grantUses(a.grant);
      if (uses.browser) flow.authorizationUrl = schemeUrl(s, a.authUrl ?? "");
      if (uses.tokenEndpoint) flow.tokenUrl = schemeUrl(s, a.tokenUrl ?? "");
      return ["oauth2", { type: "oauth2", flows: { [FLOW[a.grant] ?? "authorizationCode"]: flow } }];
    }
  }
}

/** The scopes an OAuth 2.0 auth asks for, as a security requirement lists them. */
const scopesOf = (a: Auth) => (a.type === "oauth2" ? (a.scope ?? "").split(/\s+/).filter(Boolean) : []);

/** The security scheme for one request's auth, added on first use; undefined for none. OAuth 2.0 scopes join the scheme's list. */
function schemeFor(s: Schemes, a: Auth): string | undefined {
  // export hands over requests with inherited auth already resolved (flattenInherited); one left over sends none
  if (a.type === "none" || a.type === "inherit") return undefined;
  const key =
    a.type === "apikey"
      ? `apikey:${a.in}:${a.key.toLowerCase()}`
      : a.type === "oauth2"
        ? `oauth2:${a.grant}:${a.authUrl}:${a.tokenUrl}`
        : a.type === "jwt"
          ? `jwt:${a.in}`
          : a.type;
  let name = s.byKey.get(key);
  if (!name) {
    const [base, def] = schemeDef(s, a);
    name = uniqueName(base, s.used);
    s.defs[name] = def;
    s.byKey.set(key, name);
  }
  const scheme = s.defs[name];
  if (a.type === "oauth2" && scheme.type === "oauth2") {
    const flow = Object.values(scheme.flows)[0];
    for (const sc of scopesOf(a)) flow.scopes[sc] ??= "";
  }
  return name;
}

// ---------- examples collected per media type, written as `example` or `examples` ----------

type Media = { schema?: SchemaObj; examples: { name: string; value: unknown }[] };

function addExample(content: Map<string, Media>, media: string, schema: SchemaObj | undefined, name: string, value: unknown) {
  const m = content.get(media) ?? { examples: [] };
  if (!m.schema && schema) m.schema = schema;
  if (value !== undefined) m.examples.push({ name, value });
  content.set(media, m);
}

function writeContent(content: Map<string, Media>): Record<string, JsonObj> {
  const out: Record<string, JsonObj> = {};
  for (const [media, m] of content) {
    const obj: JsonObj = { schema: m.schema ?? {} };
    if (m.examples.length === 1) obj.example = m.examples[0].value;
    else if (m.examples.length > 1) {
      const examples: Record<string, { value: unknown }> = {};
      const used = new Set<string>();
      for (const e of m.examples) {
        const k = uniqueName(e.name.trim() || "example", used, (b, i) => `${b} ${i}`);
        examples[k] = { value: e.value };
      }
      obj.examples = examples;
    }
    out[media] = obj;
  }
  return out;
}

// ---------- operations ----------

interface Op {
  method: string;
  path: string;
  prefix: string;
  summary: string;
  /** the first request's description for this method and path */
  description?: string;
  operationId: string;
  tag?: string;
  params: Map<string, OpenApiParam>;
  body: Map<string, Media>;
  bodyRequired: boolean;
  security?: string;
  /** OAuth 2.0 scopes the operation asks for */
  scopes: string[];
  responses: Map<string, { description: string; content: Map<string, Media> }>;
}

function addBody(op: Op, r: RequestNode) {
  const name = r.name;
  if (isGql(r)) {
    const vars = parseJsoncLoose(r.gql?.variables || "{}");
    const value: JsonObj = { query: r.gql?.query ?? "" };
    if (vars.ok && vars.value && typeof vars.value === "object" && Object.keys(vars.value).length) value.variables = vars.value;
    if (r.gql?.operation) value.operationName = r.gql.operation;
    const schema: SchemaObj = {
      type: "object",
      required: ["query"],
      properties: { query: { type: "string" }, variables: { type: "object" }, operationName: { type: "string" } },
    };
    addExample(op.body, "application/json", schema, name, value);
    op.bodyRequired = true;
    return;
  }
  const b = r.body;
  const declared = mediaOf(r.headers);
  switch (b.mode) {
    case "none":
      return;
    case "json": {
      const p = parseJsoncLoose(b.raw);
      const media = declared ?? "application/json";
      if (p.ok) addExample(op.body, media, schemaOf(p.value), name, p.value);
      else addExample(op.body, media, {}, name, b.raw || undefined);
      break;
    }
    case "xml":
    case "text":
      addExample(op.body, declared ?? (b.mode === "xml" ? "application/xml" : "text/plain"), { type: "string" }, name, b.raw || undefined);
      break;
    case "form": {
      const rows = b.form.filter((f) => f.key);
      const value = Object.fromEntries(rows.filter((f) => f.enabled).map((f) => [f.key, f.value]));
      const schema = { type: "object", properties: Object.fromEntries(rows.map((f) => [f.key, { type: "string" }])) };
      addExample(op.body, "application/x-www-form-urlencoded", schema, name, Object.keys(value).length ? value : undefined);
      break;
    }
    case "multipart": {
      const rows = b.multipart.filter((f) => f.key);
      const schema = {
        type: "object",
        properties: Object.fromEntries(rows.map((f) => [f.key, f.kind === "file" ? { type: "string", format: "binary" } : { type: "string" }])),
      };
      // a file's value is a path on this Mac: never an example
      const value = Object.fromEntries(rows.filter((f) => f.enabled && f.kind === "text").map((f) => [f.key, f.value]));
      addExample(op.body, "multipart/form-data", schema, name, Object.keys(value).length ? value : undefined);
      break;
    }
    case "binary":
      // the file is a path on this Mac: never an example
      addExample(op.body, declared ?? b.file?.type ?? "application/octet-stream", { type: "string", format: "binary" }, name, undefined);
      break;
  }
  op.bodyRequired = true;
}

function addParams(op: Op, r: RequestNode, names: string[], scope: VarScope) {
  const put = (inn: string, name: string, required: boolean, value: string | undefined) => {
    const id = `${inn}:${name}`;
    const known = op.params.get(id);
    if (known) {
      if (known.example === undefined && value !== undefined) known.example = value;
      return;
    }
    op.params.set(id, { name, in: inn, required, schema: { type: "string" }, ...(value !== undefined && { example: value }) });
  };
  for (const n of names) {
    const row = r.pathVars?.find((p) => p.key === n);
    put("path", n, true, exampleOf(row ? row.value : `{{${n}}}`, scope));
  }
  // the params table, plus anything only the URL's own query holds
  const rows: KV[] = [...r.params];
  for (const q of parseQuery(r.url)) if (!rows.some((p) => p.key === q.key)) rows.push({ id: "", key: q.key, value: q.value, enabled: true });
  for (const p of rows) if (p.key) put("query", p.key, p.enabled, exampleOf(p.value, scope));
  const apiKeyHeader = r.auth.type === "apikey" && r.auth.in === "header" ? r.auth.key.toLowerCase() : "";
  for (const h of r.headers) {
    if (!h.key || RESERVED_HEADER.test(h.key) || h.key.toLowerCase() === apiKeyHeader) continue;
    if (h.key.toLowerCase() === "cookie") {
      for (const part of h.value.split(";")) {
        const eq = part.indexOf("=");
        const k = (eq === -1 ? part : part.slice(0, eq)).trim();
        if (k) put("cookie", k, h.enabled, eq === -1 ? undefined : exampleOf(part.slice(eq + 1).trim(), scope));
      }
      continue;
    }
    put("header", h.key, h.enabled, exampleOf(h.value, scope));
  }
}

function addResponses(op: Op, r: RequestNode) {
  for (const ex of r.examples ?? []) {
    const res = ex.response;
    if (!res) continue;
    const code = String(res.status);
    const entry = op.responses.get(code) ?? { description: res.statusText || ex.name || "Response", content: new Map() };
    op.responses.set(code, entry);
    const media = mediaOf(res.headers) ?? (res.bodyEncoding === "base64" ? "application/octet-stream" : "text/plain");
    if (res.bodyEncoding === "base64") {
      addExample(entry.content, media, { type: "string", format: "binary" }, ex.name, undefined);
      continue;
    }
    if (!res.body) {
      // a 204: no body, no content
      continue;
    }
    const p = /json/.test(media) ? parseJsoncLoose(res.body) : ({ ok: false } as const);
    if (p.ok) addExample(entry.content, media, schemaOf(p.value), ex.name, p.value);
    else addExample(entry.content, media, { type: "string" }, ex.name, res.body);
  }
}

const camel = (s: string) => {
  const words = s.replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  return words.map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1))).join("");
};

// ---------- servers ----------

/** Servers for one address prefix: one per environment it resolves in, else the collection's own value. */
function serversFor(prefix: string, collectionScope: VarScope, envs: Environment[]): OpenApiServer[] {
  const out: OpenApiServer[] = [];
  const seen = new Set<string>();
  const push = (url: string, description?: string) => {
    const u = url.replace(/\/+$/, "");
    if (!u || seen.has(u)) return;
    seen.add(u);
    out.push({ url: u, ...(description && { description }) });
  };
  if (!prefix.includes("{{")) {
    push(prefix);
    return out;
  }
  for (const e of envs) {
    const u = resolve(prefix, buildScope([...collectionScope].map(([key, value]) => ({ id: "", key, value, enabled: true })), e.variables));
    if (!u.includes("{{")) push(u, e.name);
  }
  if (!out.length) {
    const u = resolve(prefix, collectionScope);
    if (u && !u.includes("{{")) push(u);
    else {
      // still a variable: an OpenAPI server variable, left for the reader to fill in
      const variables: Record<string, { default: string }> = {};
      const url = u.replace(VAR_RE, (_, n: string) => {
        const name = n.trim();
        variables[name] = { default: "" };
        return `{${name}}`;
      });
      out.push({ url, variables });
    }
  }
  return out;
}

// ---------- export ----------

export function exportOpenApi(c: Collection, envs: Environment[], opts: OpenApiExportOptions): OpenApiExport {
  // examples: collection values under the first chosen environment, the same precedence as a send
  const scope = buildScope(c.variables, envs[0]?.variables);
  const collectionScope = buildScope(c.variables);
  const schemes: Schemes = { defs: {}, used: new Set(), byKey: new Map(), scope: collectionScope };
  const ops = new Map<string, Op>();
  const ids = new Set<string>();
  const tags: string[] = [];
  const prefixUse = new Map<string, number>();
  let merged = 0;
  let skipped = 0;

  const walk = (nodes: TreeNode[], folders: string[]) => {
    for (const n of nodes) {
      if (n.type === "folder") {
        walk(n.children, [...folders, n.name]);
        continue;
      }
      if (isNonHttp(n.method)) {
        skipped++;
        continue;
      }
      const method = isGql(n) ? "post" : n.method.toLowerCase();
      if (!METHODS.has(method)) {
        skipped++;
        continue;
      }
      const { prefix, path, names } = splitUrl(n.url);
      const key = `${method} ${path}`;
      let op = ops.get(key);
      if (op) merged++;
      else {
        const tag = folders.length ? folders.join(" / ") : undefined;
        if (tag && !tags.includes(tag)) tags.push(tag);
        const base = camel(n.name) || camel(`${method} ${path}`) || method;
        const id = uniqueName(base, ids);
        op = {
          method,
          path,
          prefix,
          summary: n.name,
          ...(n.description && { description: n.description }),
          operationId: id,
          tag,
          params: new Map(),
          body: new Map(),
          bodyRequired: false,
          security: schemeFor(schemes, n.auth),
          scopes: scopesOf(n.auth),
          responses: new Map(),
        };
        ops.set(key, op);
        prefixUse.set(prefix, (prefixUse.get(prefix) ?? 0) + 1);
      }
      addParams(op, n, names, scope);
      addBody(op, n);
      addResponses(op, n);
    }
  };
  walk(c.children, []);

  // the address most requests share is the spec's server; the others go on their operations
  const main = [...prefixUse].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const paths: Record<string, Record<string, JsonObj>> = {};
  for (const op of ops.values()) {
    const responses: Record<string, JsonObj> = {};
    for (const [code, r] of [...op.responses].sort((a, b) => Number(a[0]) - Number(b[0]))) {
      responses[code] = { description: r.description, ...(r.content.size && { content: writeContent(r.content) }) };
    }
    if (!Object.keys(responses).length) responses.default = { description: "No saved example" };
    const operation: JsonObj = {
      ...(op.tag && { tags: [op.tag] }),
      summary: op.summary,
      ...(op.description && { description: op.description }),
      operationId: op.operationId,
      ...(op.params.size && { parameters: [...op.params.values()] }),
      ...(op.body.size && { requestBody: { required: op.bodyRequired, content: writeContent(op.body) } }),
      responses,
      ...(op.security && { security: [{ [op.security]: op.scopes }] }),
      ...(op.prefix !== main && { servers: serversFor(op.prefix, collectionScope, envs) }),
    };
    (paths[op.path] ??= {})[op.method] = operation;
  }

  const doc: JsonObj = {
    openapi: "3.0.3",
    info: { title: c.name, version: "1.0.0" },
    ...(main && { servers: serversFor(main, collectionScope, envs) }),
    ...(tags.length && { tags: tags.map((name) => ({ name })) }),
    paths,
    ...(Object.keys(schemes.defs).length && { components: { securitySchemes: schemes.defs } }),
  };
  const text = opts.as === "json" ? JSON.stringify(doc, null, 2) + "\n" : stringifyYaml(doc, { lineWidth: 0, aliasDuplicateObjects: false });
  return { text, merged, skipped };
}
