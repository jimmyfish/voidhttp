/**
 * Insomnia: import of v4 exports (JSON or YAML, a flat list of resources) and v5 exports (a YAML tree, Insomnia 10
 * and later), and export as v5. The base environment holds collection variables; its sub environments are environments.
 * Scripts use `insomnia.*`, the same API as `pm.*`, so only the name changes. Folder auth is flattened onto requests.
 */
import { stringify as toYaml } from "yaml";
import type { Auth, Collection, Environment, GqlDef, KV, MultipartField, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, paramsFromUrl, parseQuery, pathVarNames, pathVarsFromUrl, uid, urlWithParams } from "../model";
import { defaultGrpc } from "../grpc";
import { defaultWs } from "../ws";
import { isGql } from "../graphql";
import { dropFilePaths, requestsOf, str, type Any, type ImportPlan, type Note } from "./common";
import { insomniaToPm, pmToInsomnia, usesInsomnia } from "./scripts";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const arr = (v: unknown): Any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

// ---------- templates: Nunjucks in, {{variables}} out ----------

/** What the template conversion met, for the report. */
interface Seen {
  /** `{% response %}` tags: the variable each became, and the first tag as written */
  responses: Map<string, string>;
  responseTags: number;
  /** other `{% tags %}` kept as text, by tag name */
  otherTags: Map<string, number>;
  /** OAuth 2 on a folder (its name and request count) or on requests */
  oauthFolders: { name: string; n: number }[];
  oauthRequests: number;
  /** other auth types left out, by type */
  auth: Map<string, number>;
  folderScripts: number;
  folderVars: number;
  scripts: number;
  insomniaApi: boolean;
  protoFiles: number;
  fileBodies: number;
}

const newSeen = (): Seen => ({
  responses: new Map(),
  responseTags: 0,
  otherTags: new Map(),
  oauthFolders: [],
  oauthRequests: 0,
  auth: new Map(),
  folderScripts: 0,
  folderVars: 0,
  scripts: 0,
  insomniaApi: false,
  protoFiles: 0,
  fileBodies: 0,
});

/** Insomnia keeps the JSONPath of a response tag as `b64::<base64>::46b` in newer versions. */
function tagArg(a: string): string {
  const b = /^b64::(.*)::46b$/.exec(a);
  if (!b) return a;
  try {
    return atob(b[1]);
  } catch {
    return a;
  }
}

/** The quoted arguments of a `{% tag 'a', "b", 60 %}`. */
const tagArgs = (body: string): string[] => [...body.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([^\s,]+)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");

/** A variable name from the end of a JSONPath (`$.data.access_token` → access_token) or a header name. */
function nameFromPath(path: string): string {
  const parts = path.split(/[.[\]'"]+/).filter((p) => p && p !== "$" && !/^\d+$/.test(p) && p !== "*");
  const last = (parts.pop() ?? "").replace(/[^\w-]/g, "");
  return last || "response";
}

/** Insomnia's template text as voidHTTP's: `{{ _.name }}` → `{{name}}`, known `{% tags %}` → dynamic variables. */
function fromNunjucks(s: unknown, seen: Seen): string {
  const t = str(s);
  if (!t.includes("{")) return t;
  return t
    .replace(/\{%\s*(\w+)\s*([\s\S]*?)%\}/g, (whole, tag: string, body: string) => {
      const args = tagArgs(body);
      if (tag === "response") {
        const name = nameFromPath(tagArg(args[2] ?? ""));
        seen.responseTags++;
        if (!seen.responses.has(name)) seen.responses.set(name, whole.replace(/'req_[^']*'/, "'req_…'").replace(/'b64::[^']*'/, `'${tagArg(args[2] ?? "")}'`));
        return `{{${name}}}`;
      }
      if (tag === "uuid") return "{{$guid}}";
      if (tag === "now") return /iso/i.test(args[0] ?? "") ? "{{$isoTimestamp}}" : "{{$timestamp}}";
      if (tag === "faker" && args[0]) return `{{$${args[0]}}}`;
      seen.otherTags.set(tag, (seen.otherTags.get(tag) ?? 0) + 1);
      return whole;
    })
    .replace(/\{\{\s*_\.([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\}\}/g, "{{$1}}")
    .replace(/\{\{\s*_\[\s*(['"])(.*?)\1\s*\]\s*\}\}/g, "{{$2}}")
    .replace(/\{\{\s*([A-Za-z_$][\w$.-]*)\s*\}\}/g, "{{$1}}");
}

/** voidHTTP's `{{name}}` as Insomnia's `{{ _.name }}`; dynamic variables as Insomnia's own tags. */
function toNunjucks(s: string): string {
  return s.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, name: string) => {
    if (name === "$guid" || name === "$randomUUID") return "{% uuid 'v4' %}";
    if (name === "$timestamp") return "{% now 'unix' %}";
    if (name === "$isoTimestamp") return "{% now 'iso-8601' %}";
    if (name.startsWith("$")) return `{% faker '${name.slice(1)}' %}`;
    return /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(name) ? `{{ _.${name} }}` : `{{ _['${name.replace(/'/g, "\\'")}'] }}`;
  });
}

// ---------- import ----------

const rowsOf = (list: unknown, seen: Seen): KV[] =>
  arr(list).map((x) => kv(fromNunjucks(x.name, seen), fromNunjucks(x.value, seen), !x.disabled));

/** An environment's data as variables; nested objects become dotted names (`{{ _.db.host }}` → `{{db.host}}`). */
function dataVars(data: unknown, seen: Seen, prefix = ""): KV[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  return Object.entries(data as Record<string, unknown>).flatMap(([k, v]) =>
    v && typeof v === "object" && !Array.isArray(v) ? dataVars(v, seen, `${prefix}${k}.`) : [kv(prefix + k, typeof v === "string" ? fromNunjucks(v, seen) : Array.isArray(v) ? JSON.stringify(v) : str(v))],
  );
}

/** undefined: inherit from the folder above */
function convertAuth(a: Any, seen: Seen): Auth | undefined | "oauth2" {
  if (!a || typeof a !== "object" || !a.type) return undefined;
  if (a.disabled) return { type: "none" };
  switch (a.type) {
    case "none":
      return { type: "none" };
    case "bearer":
      return { type: "bearer", token: fromNunjucks(a.token, seen) };
    case "basic":
      return { type: "basic", username: fromNunjucks(a.username, seen), password: fromNunjucks(a.password, seen) };
    case "apikey":
      if (a.addTo === "cookie") {
        seen.auth.set("apikey (cookie)", (seen.auth.get("apikey (cookie)") ?? 0) + 1);
        return { type: "none" };
      }
      return { type: "apikey", key: fromNunjucks(a.key, seen), value: fromNunjucks(a.value, seen), in: a.addTo === "queryParams" ? "query" : "header" };
    case "oauth2":
      return "oauth2";
    default:
      seen.auth.set(String(a.type), (seen.auth.get(String(a.type)) ?? 0) + 1);
      return { type: "none" };
  }
}

const OAUTH: Auth = { type: "bearer", token: "{{token}}" };

function convertBody(b: Any, seen: Seen): { body: RequestBody; gql?: GqlDef } {
  const body: RequestBody = { mode: "none", raw: "", form: [], multipart: [] };
  if (!b || typeof b !== "object") return { body };
  const mime = str(b.mimeType).toLowerCase();
  const text = fromNunjucks(b.text, seen);
  if (mime === "application/graphql") {
    let doc: Any = {};
    try {
      doc = JSON.parse(str(b.text) || "{}");
    } catch {
      doc = { query: str(b.text) };
    }
    const vars = doc.variables && typeof doc.variables === "object" && Object.keys(doc.variables).length ? JSON.stringify(doc.variables, null, 2) : typeof doc.variables === "string" ? doc.variables : "";
    return { body, gql: { query: fromNunjucks(doc.query, seen), variables: fromNunjucks(vars, seen), ...(typeof doc.operationName === "string" && doc.operationName && { operation: doc.operationName }) } };
  }
  if (mime.includes("x-www-form-urlencoded")) return { body: { ...body, mode: "form", form: rowsOf(b.params, seen) } };
  if (mime.includes("multipart")) {
    const multipart: MultipartField[] = arr(b.params).map((p) => ({
      ...kv(fromNunjucks(p.name, seen), p.type === "file" ? str(p.fileName) : fromNunjucks(p.value, seen), !p.disabled),
      kind: p.type === "file" ? "file" : "text",
    }));
    return { body: { ...body, mode: "multipart", multipart } };
  }
  if (b.fileName && !text) {
    seen.fileBodies++;
    return { body };
  }
  if (!text) return { body };
  const mode = mime.includes("json") ? "json" : mime.includes("xml") ? "xml" : !mime && /^\s*[[{]/.test(text) ? "json" : "text";
  return { body: { ...body, mode, raw: text } };
}

/** A request, gRPC call or WebSocket of either version, already in one shape. */
interface Node {
  kind: "folder" | "request" | "grpc" | "ws";
  raw: Any;
  name: string;
  children: Node[];
  pre: string;
  post: string;
}

function convertRequest(n: Node, seen: Seen, tags: Record<string, string>): RequestNode | null {
  const r = n.raw;
  const own = convertAuth(r.authentication, seen);
  // no auth of its own: it takes its folder's, as in Insomnia (src/lib/inherit.ts); folder headers are inherited the same way
  let auth: Auth = { type: "inherit" };
  if (own === "oauth2") {
    seen.oauthRequests++;
    auth = OAUTH;
  } else if (own) auth = own;
  const headers = rowsOf(n.kind === "grpc" ? r.metadata : r.headers, seen);
  let url = fromNunjucks(r.url, seen);
  if (n.kind === "grpc") {
    const tls = /^grpcs:\/\//i.test(url) ? true : /^grpc:\/\//i.test(url) ? false : undefined;
    url = url.replace(/^grpcs?:\/\//i, "");
    const [service, method] = str(r.protoMethodName).replace(/^\//, "").split("/");
    if (r.protoFileId) seen.protoFiles++;
    const req = newRequest({ name: n.name, method: "GRPC", url, headers, auth, body: { mode: "json", raw: fromNunjucks(r.body?.text, seen), form: [], multipart: [] } });
    req.grpc = { ...defaultGrpc(url), ...(tls !== undefined && { tls }), service: service ?? "", method: method ?? "" };
    tags[req.id] = "reflection";
    return { type: "request", ...req };
  }
  // query params: enabled ones join the URL, disabled ones stay as rows
  const params = rowsOf(r.parameters, seen);
  const on = params.filter((p) => p.enabled);
  if (on.length) url = urlWithParams(url, [...parseQuery(url).map((p) => kv(p.key, p.value)), ...on]);
  if (n.kind === "ws") {
    const req = newRequest({ name: n.name, method: "WS", url, headers, auth });
    req.ws = defaultWs();
    req.params = [...paramsFromUrl(url, []), ...params.filter((p) => !p.enabled)];
    return { type: "request", ...req };
  }
  const { body, gql } = convertBody(r.body, seen);
  // a GraphQL request sends its JSON Content-Type by itself
  const sent = gql ? headers.filter((h) => !(h.key.toLowerCase() === "content-type" && /^application\/json\s*$/i.test(h.value))) : headers;
  const req = newRequest({ name: n.name, method: gql ? "GQL" : str(r.method).toUpperCase() || "GET", url, headers: sent, auth, body });
  if (gql) req.gql = gql;
  req.params = [...paramsFromUrl(url, []), ...params.filter((p) => !p.enabled)];
  const pathVars = pathVarsFromUrl(url, rowsOf(r.pathParameters, seen).map((p) => ({ ...p, enabled: true })));
  if (pathVars) req.pathVars = pathVars;
  const pre = insomniaToPm(n.pre);
  const post = insomniaToPm(n.post);
  if (pre.trim() || post.trim()) {
    req.scripts = { ...(pre.trim() && { pre }), ...(post.trim() && { post }) };
    seen.scripts += Number(!!pre.trim()) + Number(!!post.trim());
    if (usesInsomnia(n.pre) || usesInsomnia(n.post)) seen.insomniaApi = true;
    tags[req.id] = pre.trim() && post.trim() ? "scripts" : pre.trim() ? "pre-request script" : "post-response script";
  }
  if (body.mode === "multipart" && !tags[req.id]) tags[req.id] = "multipart";
  return { type: "request", ...req };
}

function convertNodes(nodes: Node[], seen: Seen, tags: Record<string, string>, vars: KV[]): TreeNode[] {
  return nodes.flatMap((n): TreeNode[] => {
    if (n.kind !== "folder") {
      const r = convertRequest(n, seen, tags);
      return r ? [r] : [];
    }
    const f = n.raw;
    // the folder keeps its auth, headers and scripts; the requests inside inherit them
    const own = convertAuth(f.authentication, seen);
    const auth = own === "oauth2" ? OAUTH : own;
    const headers = rowsOf(f.headers, seen).filter((h) => h.key);
    const pre = insomniaToPm(n.pre);
    const post = insomniaToPm(n.post);
    if (pre.trim() || post.trim()) {
      seen.folderScripts++;
      if (usesInsomnia(n.pre) || usesInsomnia(n.post)) seen.insomniaApi = true;
    }
    // folder variables: voidHTTP has none, so they join the collection's (the first one of a name wins)
    const fv = dataVars(f.environment, seen);
    if (fv.length) {
      seen.folderVars++;
      for (const v of fv) if (!vars.some((x) => x.key === v.key)) vars.push(v);
    }
    const children = convertNodes(n.children, seen, tags, vars);
    if (own === "oauth2") seen.oauthFolders.push({ name: n.name, n: requestsOf(children).length });
    return [
      {
        type: "folder",
        id: uid(),
        name: n.name || "Folder",
        ...(auth && { auth }),
        ...(headers.length && { headers }),
        ...((pre.trim() || post.trim()) && { scripts: { ...(pre.trim() && { pre }), ...(post.trim() && { post }) } }),
        children,
      },
    ];
  });
}

// ---------- the two versions, read into one shape ----------

const sortKey = (r: Any) => Number(r?.metaSortKey ?? r?.meta?.sortKey ?? 0) || 0;

/** v4: resources point at their parent by id. */
function v4Tree(resources: Any[], parentId: string, depth = 0): Node[] {
  if (depth > 64) return [];
  return resources
    .filter((r) => r.parentId === parentId && /^(request_group|request|grpc_request|websocket_request)$/.test(r._type))
    .sort((a, b) => sortKey(a) - sortKey(b))
    .map((r): Node => ({
      kind: r._type === "request_group" ? "folder" : r._type === "grpc_request" ? "grpc" : r._type === "websocket_request" ? "ws" : "request",
      raw: r,
      name: str(r.name),
      children: r._type === "request_group" ? v4Tree(resources, r._id, depth + 1) : [],
      pre: str(r.preRequestScript),
      post: str(r.afterResponseScript),
    }));
}

/** v5: folders hold their children; the id prefix says what an item is. */
function v5Tree(items: unknown, depth = 0): Node[] {
  if (depth > 64) return [];
  return arr(items).map((r): Node => {
    const id = str(r.meta?.id);
    const kind = Array.isArray(r.children) || id.startsWith("fld_") ? "folder" : id.startsWith("greq_") || r.protoMethodName !== undefined ? "grpc" : id.startsWith("ws-req_") ? "ws" : "request";
    return { kind, raw: r, name: str(r.name), children: kind === "folder" ? v5Tree(r.children, depth + 1) : [], pre: str(r.scripts?.preRequest), post: str(r.scripts?.afterResponse) };
  });
}

interface Workspace {
  name: string;
  nodes: Node[];
  base: Any;
  subs: Any[];
}

function workspaces(doc: Any): { version: "v4" | "v5"; source: string; list: Workspace[]; envOnly: boolean } {
  if (Array.isArray(doc.resources)) {
    const res = arr(doc.resources);
    const source = /v?(\d+(\.\d+)*)$/.exec(str(doc.__export_source))?.[1];
    const list = res
      .filter((r) => r._type === "workspace")
      .map((w): Workspace => {
        const base = res.find((r) => r._type === "environment" && r.parentId === w._id);
        const subs = base ? res.filter((r) => r._type === "environment" && r.parentId === base._id).sort((a, b) => sortKey(a) - sortKey(b)) : [];
        return { name: str(w.name) || "Insomnia collection", nodes: v4Tree(res, w._id), base, subs };
      });
    return { version: "v4", source: source ? `Insomnia ${source}` : "", list, envOnly: false };
  }
  const envOnly = /^environment\./.test(str(doc.type));
  const env = doc.environments && typeof doc.environments === "object" ? doc.environments : undefined;
  return {
    version: "v5",
    source: "",
    envOnly,
    list: [{ name: str(doc.name) || "Insomnia collection", nodes: v5Tree(doc.collection), base: env, subs: arr(env?.subEnvironments) }],
  };
}

export function importInsomnia(doc: Any): ImportPlan {
  const seen = newSeen();
  const tags: Record<string, string> = {};
  const { version, source, list, envOnly } = workspaces(doc);
  const collections: Collection[] = [];
  const environments: Environment[] = [];
  let subCount = 0;
  let baseUsed = false;
  for (const w of list) {
    const vars = dataVars(w.base?.data, seen);
    if (envOnly) {
      if (vars.length) environments.push({ id: uid(), name: str(w.base?.name) || w.name, variables: vars });
    } else {
      baseUsed ||= vars.length > 0;
      const children = convertNodes(w.nodes, seen, tags, vars);
      // a response tag becomes a variable of its own, empty until something sets it
      for (const name of seen.responses.keys()) if (!vars.some((v) => v.key === name)) vars.push(kv(name, ""));
      collections.push({ id: uid(), name: w.name, children, variables: vars });
    }
    for (const e of w.subs) {
      subCount++;
      environments.push({ id: uid(), name: str(e.name) || "Environment", variables: dataVars(e.data, seen) });
    }
  }
  const files = dropFilePaths(collections);
  const notes: Note[] = [...files.notes];
  const all = files.collections.flatMap((c) => requestsOf(c.children));
  if (seen.responseTags) {
    const [first] = seen.responses.values();
    const names = [...seen.responses.keys()];
    const one = names.length === 1;
    // a script that sets the variable already stands in for the chain
    const setter = one ? all.find((r) => new RegExp(`\\.set\\(\\s*["'\`]${names[0].replace(/[$.*+?^()[\]{}|\\-]/g, "\\$&")}["'\`]`).test(r.scripts?.post ?? "")) : undefined;
    notes.push({
      level: "warn",
      text:
        `${plural(seen.responseTags, "template tag")} like \`${first}\` become${seen.responseTags === 1 ? "s" : ""} ${names.map((n) => `\`{{${n}}}\``).join(", ")}, ${one ? "an empty collection variable" : "empty collection variables"}. ` +
        `voidHTTP has no request chaining: ${setter ? `the **${setter.name}** script sets it instead.` : `set ${one ? "it" : "them"} from a post-response script instead.`}`,
    });
  }
  for (const f of seen.oauthFolders)
    notes.push({ level: "warn", text: `OAuth 2.0 on the **${f.name}** folder becomes Bearer \`{{token}}\` on its ${plural(f.n, "request")}. voidHTTP has no OAuth 2 flow yet.` });
  if (seen.oauthRequests) notes.push({ level: "warn", text: `OAuth 2.0 on ${plural(seen.oauthRequests, "request")} becomes Bearer \`{{token}}\`. voidHTTP has no OAuth 2 flow yet.` });
  if (seen.oauthFolders.length || seen.oauthRequests) {
    const c = files.collections[0];
    if (c && !c.variables.some((v) => v.key === "token")) c.variables.push(kv("token", ""));
  }
  for (const [type, n] of seen.auth) notes.push({ level: "warn", text: `\`${type}\` auth on ${plural(n, "item")} is left out.` });
  if (seen.scripts) notes.push({ level: "warn", text: `${plural(seen.scripts, "request script")} kept. They run on every send: read them first, or turn scripts off in Settings › Requests.` });
  if (seen.folderScripts) notes.push({ level: "warn", text: `Scripts on ${plural(seen.folderScripts, "folder")} kept. They run around every request inside: read them first.` });
  if (seen.otherTags.size) {
    const [tag] = seen.otherTags.keys();
    const n = [...seen.otherTags.values()].reduce((a, b) => a + b, 0);
    notes.push({ level: "warn", text: `${n === 1 ? `The \`{% ${tag} %}\` template tag is` : `${plural(n, "template tag")} like \`{% ${tag} %}\` are`} kept as text. voidHTTP does not run them.` });
  }
  if (seen.protoFiles) notes.push({ level: "warn", text: `${plural(seen.protoFiles, "gRPC call")} used a \`.proto\` file in Insomnia. ${seen.protoFiles === 1 ? "It reads" : "They read"} methods by reflection here, or pick the file again.` });
  if (seen.fileBodies) notes.push({ level: "warn", text: `${plural(seen.fileBodies, "file body", "file bodies")} left out. voidHTTP has no binary body yet.` });
  if (envOnly) {
    if (environments.length) notes.push({ level: "info", text: `The base environment and its sub environments become environments.` });
  } else if (baseUsed || subCount)
    notes.push({
      level: "info",
      text: `The base environment becomes collection variables.${subCount ? ` Its ${subCount === 1 ? "sub environment becomes an environment" : `${subCount} sub environments become environments`}.` : ""}`,
    });
  if (seen.folderVars) notes.push({ level: "info", text: `Variables on ${plural(seen.folderVars, "folder")} become collection variables.` });
  if (seen.insomniaApi) notes.push({ level: "info", text: "Scripts use `insomnia.*`, which is read as `pm.*`." });
  const detail = [source, envOnly ? "" : plural(collections.length, "collection"), plural(environments.length, "environment")].filter(Boolean).join(", ").replace(/^(Insomnia [^,]+),/, "$1 ·");
  return {
    format: "insomnia",
    label: `Insomnia ${version}`,
    detail,
    collections: files.collections,
    environments,
    notes,
    tags,
  };
}

// ---------- export: v5 YAML ----------

const idOf = (prefix: string) => `${prefix}_${uid().replace(/-/g, "")}`;

const insKv = (rows: KV[]) => rows.filter((r) => r.key || r.value).map((r) => ({ name: toNunjucks(r.key), value: toNunjucks(r.value), ...(!r.enabled && { disabled: true }) }));

function insAuth(a: Auth): Any {
  switch (a.type) {
    case "none":
      return undefined;
    case "bearer":
      return { type: "bearer", token: toNunjucks(a.token), prefix: "" };
    case "basic":
      return { type: "basic", username: toNunjucks(a.username), password: toNunjucks(a.password) };
    case "apikey":
      return { type: "apikey", key: toNunjucks(a.key), value: toNunjucks(a.value), addTo: a.in === "query" ? "queryParams" : "header" };
  }
}

function insBody(r: RequestNode): Any {
  if (isGql(r)) {
    let variables: unknown = {};
    try {
      variables = r.gql?.variables.trim() ? JSON.parse(r.gql.variables) : {};
    } catch {
      variables = {};
    }
    return { mimeType: "application/graphql", text: JSON.stringify({ query: toNunjucks(r.gql?.query ?? ""), variables, ...(r.gql?.operation && { operationName: r.gql.operation }) }) };
  }
  const b = r.body;
  switch (b.mode) {
    case "none":
      return undefined;
    case "json":
      return { mimeType: "application/json", text: toNunjucks(b.raw) };
    case "xml":
      return { mimeType: "application/xml", text: toNunjucks(b.raw) };
    case "text":
      return { mimeType: "text/plain", text: toNunjucks(b.raw) };
    case "form":
      return { mimeType: "application/x-www-form-urlencoded", params: insKv(b.form) };
    case "multipart":
      return {
        mimeType: "multipart/form-data",
        params: b.multipart.map((f) =>
          f.kind === "file"
            ? { name: toNunjucks(f.key), value: "", type: "file", fileName: f.value, ...(!f.enabled && { disabled: true }) }
            : { name: toNunjucks(f.key), value: toNunjucks(f.value), type: "text", ...(!f.enabled && { disabled: true }) },
        ),
      };
  }
}

/** Requests Insomnia has no place for: Socket.IO, Kafka, MQTT and Pub/Sub. */
export const insomniaLeavesOut = (method: string) => method === "SIO" || method === "KAFKA" || method === "MQTT" || method === "PUBSUB";

function insNodes(nodes: TreeNode[], now: number): Any[] {
  return nodes.flatMap((n, i): Any[] => {
    const meta = (prefix: string) => ({ id: idOf(prefix), created: now, modified: now, isPrivate: false, sortKey: -(now - i), description: "" });
    if (n.type === "folder") return [{ name: n.name, meta: meta("fld"), children: insNodes(n.children, now) }];
    if (insomniaLeavesOut(n.method)) return [];
    if (n.method === "GRPC") {
      const g = n.grpc;
      return [
        {
          url: (g?.tls ? "grpcs://" : "") + toNunjucks(n.url),
          name: n.name,
          meta: meta("greq"),
          body: { text: toNunjucks(n.body.raw) },
          metadata: insKv(n.headers),
          protoFileId: "",
          protoMethodName: g?.service && g.method ? `/${g.service}/${g.method}` : "",
        },
      ];
    }
    const auth = insAuth(n.auth);
    const disabled = insKv(n.params.filter((p) => !p.enabled));
    const pre = n.scripts?.pre?.trim() ? pmToInsomnia(n.scripts.pre) : "";
    const post = n.scripts?.post?.trim() ? pmToInsomnia(n.scripts.post) : "";
    const common = {
      url: toNunjucks(n.url),
      name: n.name,
      meta: meta(n.method === "WS" ? "ws-req" : "req"),
      ...(n.method !== "WS" && { method: isGql(n) ? "POST" : n.method }),
      ...(n.method !== "WS" && insBody(n) && { body: insBody(n) }),
      ...(disabled.length && { parameters: disabled }),
      ...(n.method !== "WS" &&
        pathVarNames(n.url).length && { pathParameters: pathVarNames(n.url).map((name) => ({ name, value: toNunjucks(n.pathVars?.find((p) => p.key === name)?.value ?? "") })) }),
      headers: [...(isGql(n) && !n.headers.some((h) => h.key.toLowerCase() === "content-type") ? [{ name: "Content-Type", value: "application/json" }] : []), ...insKv(n.headers)],
      ...(auth && { authentication: auth }),
      ...(n.method !== "WS" && (pre || post) && { scripts: { preRequest: pre, afterResponse: post } }),
      settings: { renderRequestBody: true, encodeUrl: true, followRedirects: "global", cookies: { send: true, store: true }, rebuildPath: true },
    };
    return [common];
  });
}

/** Variables as Insomnia environment data; disabled ones have no place there and stay out. */
const envData = (vars: KV[]) => Object.fromEntries(vars.filter((v) => v.enabled && v.key).map((v) => [v.key, toNunjucks(v.value)]));

/** One YAML file: the collection, its variables as the base environment, each environment a sub environment. */
export function exportInsomnia(c: Collection, envs: Environment[], opts: { examples: boolean }): string {
  void opts; // Insomnia v5 has no saved responses
  const now = Date.now();
  const doc = {
    type: "collection.insomnia.rest/5.0",
    name: c.name,
    meta: { id: idOf("wrk"), created: now, modified: now, description: "" },
    collection: insNodes(c.children, now),
    cookieJar: { name: "Default Jar", meta: { id: idOf("jar"), created: now, modified: now } },
    environments: {
      name: "Base Environment",
      meta: { id: idOf("env"), created: now, modified: now, isPrivate: false },
      data: envData(c.variables),
      ...(envs.length && {
        subEnvironments: envs.map((e, i) => ({ name: e.name, meta: { id: idOf("env"), created: now, modified: now, isPrivate: false, sortKey: i }, data: envData(e.variables) })),
      }),
    },
  };
  return toYaml(doc, { lineWidth: 0 });
}
