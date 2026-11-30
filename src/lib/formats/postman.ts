/**
 * Postman Collection v2.0/v2.1 and Environment: import and export.
 * Request scripts (pre-request and tests) come along as the request's Pre-request and Post-response scripts.
 * Folder and collection auth and scripts stay on the folder or collection, and requests without auth of their own
 * inherit them, as in Postman (src/lib/inherit.ts). Export writes each request's inherited auth, headers and scripts
 * into the request instead (see ExportModal), since Postman folders have no headers.
 */
import type { Auth, Collection, Environment, Example, Inherited, KV, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, paramsFromUrl, parseQuery, pathVarNames, pathVarsFromUrl, uid } from "../model";
import { dropFilePaths, requestsOf, str, type Any, type ImportPlan, type Note } from "./common";
import { isGql } from "../graphql";

const toKV = (list: Any[] | undefined): KV[] =>
  (Array.isArray(list) ? list : []).filter((x) => x && typeof x === "object").map((x) => kv(str(x.key), str(x.value), !x.disabled && x.enabled !== false));

function pick(list: Any[] | undefined, key: string): string {
  return String((Array.isArray(list) ? list : []).find((x) => x.key === key)?.value ?? "");
}

/** Postman auth types voidHTTP has no form for, counted for the report. */
/** `scripts`: folder and collection scripts brought in; `kept`: request scripts brought in */
type Seen = { scripts: number; kept: number; auth: Map<string, number> };

function convertAuth(a: Any, seen: Seen): Auth | undefined {
  if (!a || !a.type) return undefined;
  switch (a.type) {
    case "noauth":
      return { type: "none" };
    case "bearer":
      return { type: "bearer", token: pick(a.bearer, "token") };
    case "basic":
      return { type: "basic", username: pick(a.basic, "username"), password: pick(a.basic, "password") };
    case "apikey":
      return {
        type: "apikey",
        key: pick(a.apikey, "key"),
        value: pick(a.apikey, "value"),
        in: pick(a.apikey, "in") === "query" ? "query" : "header",
      };
    case "oauth2":
      seen.auth.set("oauth2", (seen.auth.get("oauth2") ?? 0) + 1);
      return { type: "bearer", token: pick(a.oauth2, "accessToken") || "{{token}}" };
    default:
      seen.auth.set(a.type, (seen.auth.get(a.type) ?? 0) + 1);
      return undefined;
  }
}

function convertBody(b: Any): RequestBody {
  const body: RequestBody = { mode: "none", raw: "", form: [], multipart: [] };
  if (!b || b.disabled) return body;
  if (b.mode === "raw") {
    const lang = b.options?.raw?.language;
    body.raw = String(b.raw ?? "");
    body.mode = lang === "json" ? "json" : lang === "xml" ? "xml" : looksJson(body.raw) ? "json" : "text";
  } else if (b.mode === "urlencoded") {
    body.mode = "form";
    body.form = toKV(b.urlencoded);
  } else if (b.mode === "formdata") {
    body.mode = "multipart";
    body.multipart = (b.formdata ?? []).map((f: Any) => ({
      ...kv(String(f.key ?? ""), String(f.type === "file" ? (Array.isArray(f.src) ? f.src[0] ?? "" : f.src ?? "") : f.value ?? ""), !f.disabled),
      kind: f.type === "file" ? "file" : "text",
    }));
  } else if (b.mode === "graphql") {
    body.mode = "json";
    body.raw = JSON.stringify({ query: b.graphql?.query ?? "", variables: safeJson(b.graphql?.variables) }, null, 2);
  }
  return body;
}

const looksJson = (s: string) => /^\s*[[{]/.test(s);
const safeJson = (s: string | undefined) => {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
};

/** The code of one event ("prerequest" or "test"), joined: Postman keeps it as an array of lines or one string. */
const scriptOf = (events: Any, listen: string): string =>
  (Array.isArray(events) ? events : [])
    .filter((e: Any) => e?.listen === listen && !e?.disabled)
    .map((e: Any) => [e?.script?.exec].flat().filter((l: Any) => typeof l === "string").join("\n"))
    .filter((code: string) => code.trim())
    .join("\n\n");

/** A folder's or the collection's auth and scripts, which the requests inside inherit. Missing auth inherits. */
function convertLevel(it: Any, seen: Seen): Inherited {
  const auth = convertAuth(it.auth, seen);
  const pre = scriptOf(it.event, "prerequest");
  const post = scriptOf(it.event, "test");
  if (pre || post) seen.scripts++;
  return { ...(auth && { auth }), ...((pre || post) && { scripts: { ...(pre && { pre }), ...(post && { post }) } }) };
}

function convertExamples(responses: Any, req: RequestNode): Example[] {
  if (!Array.isArray(responses)) return [];
  return responses.map((r: Any) => {
    const body = String(r.body ?? "");
    return {
      id: uid(),
      name: String(r.name ?? `${r.code ?? ""} ${r.status ?? ""}`.trim()) || "Example",
      savedAt: Date.now(),
      request: { ...newRequest(), ...stripNode(req) },
      response: {
        status: Number(r.code ?? 0),
        statusText: String(r.status ?? ""),
        httpVersion: "HTTP/1.1",
        url: req.url,
        headers: (Array.isArray(r.header) ? r.header : []).map((h: Any) => ({ key: String(h.key ?? ""), value: String(h.value ?? "") })),
        body,
        bodyEncoding: "utf8",
        size: new TextEncoder().encode(body).length,
        elapsedMs: Number(r.responseTime ?? 0) || 0,
      },
      masked: [],
    };
  });
}

const stripNode = (n: RequestNode) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { type, examples, ...req } = n;
  return structuredClone(req);
};

function convertItems(items: Any[], seen: Seen): TreeNode[] {
  return (items ?? []).map((it: Any): TreeNode => {
    if (Array.isArray(it.item)) return { type: "folder", id: uid(), name: String(it.name ?? "Folder"), ...convertLevel(it, seen), children: convertItems(it.item, seen) };
    const r = it.request ?? {};
    const url = typeof r === "string" ? r : typeof r.url === "string" ? r.url : String(r.url?.raw ?? "");
    const req = newRequest({
      name: String(it.name ?? "Request"),
      method: String(r.method ?? "GET").toUpperCase(),
      url,
      headers: typeof r === "string" ? [] : toKV(r.header),
      body: convertBody(r.body),
      // no auth of its own: it takes its folder's or the collection's, like Postman's "Inherit auth from parent"
      auth: convertAuth(r.auth, seen) ?? { type: "inherit" },
    });
    // a GraphQL body makes a GraphQL request; its POST is implied
    if (r.body?.mode === "graphql" && !r.body.disabled) {
      const g = r.body.graphql ?? {};
      req.method = "GQL";
      req.gql = { query: str(g.query), variables: typeof g.variables === "string" ? g.variables : g.variables ? JSON.stringify(g.variables, null, 2) : "" };
      req.body = { ...req.body, mode: "none", raw: "" };
    }
    const pre = scriptOf(it.event, "prerequest");
    const post = scriptOf(it.event, "test");
    if (pre || post) {
      req.scripts = { ...(pre && { pre }), ...(post && { post }) };
      seen.kept += Number(!!pre) + Number(!!post);
    }
    req.params = paramsFromUrl(url, []);
    // :name values from the structured url; Postman has no "disabled" for them, so every row counts
    const pathVars = pathVarsFromUrl(url, typeof r.url === "object" ? toKV(r.url?.variable).map((v) => ({ ...v, enabled: true })) : []);
    if (pathVars) req.pathVars = pathVars;
    // carry over disabled query params from the structured url
    for (const qp of Array.isArray(r.url?.query) ? r.url.query : []) if (qp?.disabled) req.params.push(kv(str(qp.key), str(qp.value), false));
    const node: RequestNode = { type: "request", ...req };
    const examples = convertExamples(it.response, node);
    return examples.length ? { ...node, examples } : node;
  });
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function importPostman(doc: Any): ImportPlan {
  const seen: Seen = { scripts: 0, kept: 0, auth: new Map() };
  const root = convertLevel(doc, seen);
  const files = dropFilePaths([
    {
      id: uid(),
      name: String(doc.info?.name ?? "Imported collection"),
      // "No auth" on the collection is the same as none set
      ...root,
      ...(root.auth?.type === "none" && { auth: undefined }),
      children: convertItems(doc.item, seen),
      variables: toKV(doc.variable),
    },
  ]);
  const collection: Collection = files.collections[0];
  const notes: Note[] = [...files.notes];
  if (seen.kept) notes.push({ level: "warn", text: `${count(seen.kept, "request script")} kept. They run on every send: read them first, or turn scripts off in Settings › Requests.` });
  if (seen.scripts)
    notes.push({
      level: "warn",
      text: `Scripts on ${count(seen.scripts, "folder or the collection", "folders or the collection")} kept. They run around every request inside: read them first.`,
    });
  const oauth = seen.auth.get("oauth2");
  if (oauth) notes.push({ level: "warn", text: `OAuth2 auth on ${count(oauth, "item")} becomes Bearer \`{{token}}\`. voidHTTP has no OAuth2 flow yet.` });
  for (const [type, n] of seen.auth) if (type !== "oauth2") notes.push({ level: "warn", text: `\`${type}\` auth on ${count(n, "item")} is left out.` });
  const schema = String(doc.info?.schema ?? "");
  const version = /v2\.1/.test(schema) ? "v2.1" : /v2\.0/.test(schema) ? "v2.0" : "v2";
  const n = requestsOf(collection.children).length;
  return {
    format: "postman",
    label: `Postman ${version}`,
    detail: `${collection.name} · ${count(n, "request")}`,
    collections: [collection],
    environments: [],
    notes,
  };
}

export function importPostmanEnv(doc: Any): ImportPlan {
  const environment: Environment = { id: uid(), name: String(doc.name ?? "Imported environment"), variables: toKV(doc.values) };
  return {
    format: "postman-env",
    label: "Postman environment",
    detail: `${environment.name} · ${count(environment.variables.length, "variable")}`,
    collections: [],
    environments: [environment],
    notes: [],
  };
}

// ---------- export: Collection v2.1 ----------

const pmKv = (rows: KV[]) => rows.map((r) => ({ key: r.key, value: r.value, ...(!r.enabled && { disabled: true }) }));

function pmAuth(a: Auth): Any {
  switch (a.type) {
    case "none":
      return undefined;
    case "bearer":
      return { type: "bearer", bearer: [{ key: "token", value: a.token, type: "string" }] };
    case "basic":
      return {
        type: "basic",
        basic: [
          { key: "username", value: a.username, type: "string" },
          { key: "password", value: a.password, type: "string" },
        ],
      };
    case "apikey":
      return {
        type: "apikey",
        apikey: [
          { key: "key", value: a.key, type: "string" },
          { key: "value", value: a.value, type: "string" },
          { key: "in", value: a.in, type: "string" },
        ],
      };
  }
}

function pmBody(b: RequestBody): Any {
  switch (b.mode) {
    case "none":
      return undefined;
    case "json":
    case "xml":
    case "text":
      return { mode: "raw", raw: b.raw, options: { raw: { language: b.mode } } };
    case "form":
      return { mode: "urlencoded", urlencoded: pmKv(b.form) };
    case "multipart":
      return {
        mode: "formdata",
        formdata: b.multipart.map((f) =>
          f.kind === "file"
            ? { key: f.key, type: "file", src: f.value, ...(!f.enabled && { disabled: true }) }
            : { key: f.key, type: "text", value: f.value, ...(!f.enabled && { disabled: true }) },
        ),
      };
  }
}

function pmRequest(r: Omit<RequestNode, "type" | "examples">): Any {
  const q = r.url.indexOf("?");
  const raw = r.url;
  return {
    // GraphQL: Postman's own graphql body on a POST
    method: isGql(r) ? "POST" : r.method,
    header: pmKv(r.headers),
    ...(isGql(r)
      ? { body: { mode: "graphql", graphql: { query: r.gql?.query ?? "", variables: r.gql?.variables ?? "" } } }
      : pmBody(r.body) && { body: pmBody(r.body) }),
    ...(pmAuth(r.auth) && { auth: pmAuth(r.auth) }),
    url: {
      raw,
      ...(pathVarNames(raw).length && {
        variable: pathVarNames(raw).map((key) => ({ key, value: r.pathVars?.find((p) => p.key === key)?.value ?? "" })),
      }),
      ...(q !== -1 || r.params.length ? { query: [...parseQuery(raw).map((p) => ({ key: p.key, value: p.value })), ...pmKv(r.params.filter((p) => !p.enabled))] } : {}),
    },
  };
}

function pmItems(nodes: TreeNode[]): Any[] {
  return nodes.flatMap((n): Any[] => {
    if (n.type === "folder") return [{ name: n.name, item: pmItems(n.children) }];
    if (n.method === "GRPC" || n.method === "WS" || n.method === "SIO" || n.method === "KAFKA" || n.method === "MQTT" || n.method === "PUBSUB") return []; // v2.1 has no gRPC, WebSocket, Socket.IO, Kafka, MQTT or Pub/Sub request
    const event = (["pre", "post"] as const)
      .filter((k) => n.scripts?.[k]?.trim())
      .map((k) => ({ listen: k === "pre" ? "prerequest" : "test", script: { type: "text/javascript", exec: n.scripts![k]!.split("\n") } }));
    return [
      {
        name: n.name,
        ...(event.length && { event }),
        request: pmRequest(n),
        // only HTTP examples have a Postman form
        response: (n.examples ?? []).flatMap(({ name, request, response: r }) =>
          r
            ? [
                {
                  name,
                  originalRequest: pmRequest(request),
                  status: r.statusText,
                  code: r.status,
                  header: r.headers.map((h) => ({ key: h.key, value: h.value })),
                  body: r.bodyEncoding === "utf8" ? r.body : "",
                  ...(/json/i.test(r.headers.find((h) => h.key.toLowerCase() === "content-type")?.value ?? "") && { _postman_previewlanguage: "json" }),
                },
              ]
            : [],
        ),
      },
    ];
  });
}

export function exportPostman(c: Collection, opts: { examples: boolean }): string {
  const strip = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => (n.type === "folder" ? { ...n, children: strip(n.children) } : { ...n, examples: opts.examples ? n.examples : undefined }));
  return JSON.stringify(
    {
      info: { _postman_id: uid(), name: c.name, schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
      item: pmItems(strip(c.children)),
      variable: pmKv(c.variables),
    },
    null,
    2,
  );
}

export function exportPostmanEnv(e: Environment): string {
  return JSON.stringify(
    {
      id: uid(),
      name: e.name,
      values: e.variables.map((v) => ({ key: v.key, value: v.value, type: "default", enabled: v.enabled })),
      _postman_variable_scope: "environment",
    },
    null,
    2,
  );
}
