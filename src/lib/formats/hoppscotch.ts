/**
 * Hoppscotch: import of collection exports (one collection or a list, REST or GraphQL) and environment exports.
 * `<<variable>>` references become `{{variable}}`; `pw.*` scripts are rewritten to `pm.*`; collection and folder
 * auth and headers stay where they are, and requests set to inherit take them (src/lib/inherit.ts).
 */
import type { Auth, Collection, Environment, Example, Inherited, KV, MultipartField, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, paramsFromUrl, parseQuery, pathVarsFromUrl, uid, urlWithParams } from "../model";
import { dropFilePaths, requestsOf, str, type Any, type ImportPlan, type Note } from "./common";
import { pwToPm, RewriteTally } from "./scripts";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const arr = (v: unknown): Any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

interface Ctx {
  vars: number;
  tally: RewriteTally;
  scripts: number;
  reqVars: number;
  oauthFolders: { name: string; n: number }[];
  oauthRequests: number;
  auth: Map<string, number>;
  binary: number;
  tags: Record<string, string>;
}

/** `<<name>>` as `{{name}}`. */
function v(s: unknown, ctx: Ctx): string {
  const t = str(s);
  if (!t.includes("<<")) return t;
  return t.replace(/<<\s*([\w.$-]+)\s*>>/g, (_, name: string) => {
    ctx.vars++;
    return `{{${name}}}`;
  });
}

const rows = (list: unknown, ctx: Ctx): KV[] => arr(list).map((x) => kv(v(x.key, ctx), v(x.value, ctx), x.active !== false));

const OAUTH: Auth = { type: "bearer", token: "{{token}}" };

/** undefined: inherit from the collection or folder above */
function convertAuth(a: Any, ctx: Ctx): Auth | "oauth2" | undefined {
  if (!a || typeof a !== "object") return undefined;
  const type = str(a.authType);
  if (type === "inherit") return undefined;
  if (a.authActive === false || type === "none" || !type) return { type: "none" };
  switch (type) {
    case "bearer":
      return { type: "bearer", token: v(a.token, ctx) };
    case "basic":
      return { type: "basic", username: v(a.username, ctx), password: v(a.password, ctx) };
    case "api-key":
      return { type: "apikey", key: v(a.key, ctx), value: v(a.value, ctx), in: /query/i.test(str(a.addTo)) ? "query" : "header" };
    case "oauth-2":
      return "oauth2";
    default:
      ctx.auth.set(type, (ctx.auth.get(type) ?? 0) + 1);
      return { type: "none" };
  }
}

function pickAuth(a: Any, ctx: Ctx): Auth {
  const own = convertAuth(a, ctx);
  if (own === "oauth2") {
    ctx.oauthRequests++;
    return OAUTH;
  }
  return own ?? { type: "inherit" };
}

/** Hoppscotch keeps a url-encoded body as `key: value` lines, `#` in front of a disabled one. */
function rawKeyValues(text: string, ctx: Ctx): KV[] {
  return text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      const off = l.trimStart().startsWith("#");
      const line = off ? l.trimStart().slice(1) : l;
      const c = line.indexOf(":");
      return kv(v(c === -1 ? line.trim() : line.slice(0, c).trim(), ctx), v(c === -1 ? "" : line.slice(c + 1).trim(), ctx), !off);
    });
}

function convertBody(b: Any, ctx: Ctx): RequestBody {
  const body: RequestBody = { mode: "none", raw: "", form: [], multipart: [] };
  const type = str(b?.contentType).toLowerCase();
  if (!type) return body;
  if (type.includes("multipart")) {
    const multipart: MultipartField[] = arr(b.body).map((f) => ({
      ...kv(v(f.key, ctx), f.isFile ? str(Array.isArray(f.value) ? f.value[0] : f.value) : v(f.value, ctx), f.active !== false),
      kind: f.isFile ? "file" : "text",
    }));
    return { ...body, mode: "multipart", multipart };
  }
  if (type.includes("x-www-form-urlencoded")) return { ...body, mode: "form", form: Array.isArray(b.body) ? rows(b.body, ctx) : rawKeyValues(str(b.body), ctx) };
  if (type.includes("octet-stream")) {
    ctx.binary++;
    return body;
  }
  const raw = v(b.body, ctx);
  return { ...body, mode: type.includes("json") ? "json" : type.includes("xml") ? "xml" : "text", raw };
}

function examplesOf(responses: unknown, req: RequestNode, ctx: Ctx): Example[] {
  if (!responses || typeof responses !== "object") return [];
  return Object.values(responses as Record<string, Any>)
    .filter((r) => r && typeof r === "object")
    .map((r): Example => {
      const body = str(r.body);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { type, examples, ...plain } = req;
      return {
        id: uid(),
        name: str(r.name) || `${r.code ?? ""} ${r.status ?? ""}`.trim() || "Example",
        savedAt: Date.now(),
        request: structuredClone(plain),
        response: {
          status: Number(r.code ?? 0) || 0,
          statusText: str(r.status),
          httpVersion: "HTTP/1.1",
          url: req.url,
          headers: arr(r.headers).map((h) => ({ key: v(h.key, ctx), value: v(h.value, ctx) })),
          body,
          bodyEncoding: "utf8",
          size: new TextEncoder().encode(body).length,
          elapsedMs: 0,
        },
        masked: [],
      };
    });
}

function convertRequest(r: Any, ctx: Ctx): RequestNode {
  const headers = rows(r.headers, ctx);
  const auth = pickAuth(r.auth, ctx);
  // a GraphQL collection's request: a url, a query and its variables
  if (typeof r.query === "string" && r.endpoint === undefined) {
    const req = newRequest({ name: str(r.name) || "Request", method: "GQL", url: v(r.url, ctx), headers, auth });
    req.gql = { query: v(r.query, ctx), variables: v(r.variables, ctx) };
    return { type: "request", ...req };
  }
  const params = rows(r.params, ctx);
  let url = v(r.endpoint, ctx);
  const on = params.filter((p) => p.enabled);
  if (on.length) url = urlWithParams(url, [...parseQuery(url).map((p) => kv(p.key, p.value)), ...on]);
  const body = convertBody(r.body, ctx);
  const req = newRequest({ name: str(r.name) || "Request", method: str(r.method).toUpperCase() || "GET", url, headers, auth, body });
  req.params = [...paramsFromUrl(url, []), ...params.filter((p) => !p.enabled)];
  const pathVars = pathVarsFromUrl(url);
  if (pathVars) req.pathVars = pathVars;
  // request variables: voidHTTP has none, so they are set by the pre-request script
  const reqVars = rows(r.requestVariables, ctx).filter((x) => x.key);
  ctx.reqVars += reqVars.length;
  const varLines = reqVars.map((x) => `${x.enabled ? "" : "// "}pm.variables.set(${JSON.stringify(x.key)}, ${JSON.stringify(x.value)});`).join("\n");
  const code = (s: unknown) => {
    const t = str(s);
    if (!t.trim()) return "";
    const rw = pwToPm(t);
    ctx.tally.add(rw);
    return rw.code;
  };
  const pre = [varLines, code(r.preRequestScript)].filter((s) => s.trim()).join("\n\n");
  const post = code(r.testScript);
  if (pre || post) {
    req.scripts = { ...(pre && { pre }), ...(post && { post }) };
    ctx.scripts += Number(!!pre) + Number(!!post);
    ctx.tags[req.id] = "script";
  } else if (body.mode === "multipart") ctx.tags[req.id] = "multipart";
  const node: RequestNode = { type: "request", ...req };
  const examples = examplesOf(r.responses, node, ctx);
  return examples.length ? { ...node, examples } : node;
}

/** A collection's or folder's auth and headers, kept on it for the requests below to inherit. */
function levelOf(c: Any, ctx: Ctx): Inherited {
  const own = convertAuth(c.auth, ctx);
  const auth = own === "oauth2" ? OAUTH : own;
  const headers = rows(c.headers, ctx).filter((h) => h.key);
  return { ...(auth && { auth }), ...(headers.length && { headers }) };
}

/** The folders and requests in a collection or folder; `c.auth` "oauth-2" is counted for the report once its requests are known. */
function convertFolder(c: Any, ctx: Ctx, depth: number): TreeNode[] {
  if (depth > 64) return [];
  const children = [
    ...arr(c.folders).map((f): TreeNode => ({ type: "folder", id: uid(), name: str(f.name) || "Folder", ...levelOf(f, ctx), children: convertFolder(f, ctx, depth + 1) })),
    ...arr(c.requests).map((r) => convertRequest(r, ctx)),
  ];
  if (str(c.auth?.authType) === "oauth-2" && c.auth?.authActive !== false) ctx.oauthFolders.push({ name: str(c.name), n: requestsOf(children).length });
  return children;
}

const newCtx = (): Ctx => ({ vars: 0, tally: new RewriteTally(), scripts: 0, reqVars: 0, oauthFolders: [], oauthRequests: 0, auth: new Map(), binary: 0, tags: {} });

/** A collection's own variables (newer exports): the initial value, a secret one empty. */
function varsOf(list: unknown, ctx: Ctx): { vars: KV[]; secrets: number } {
  let secrets = 0;
  const vars = arr(list)
    .filter((x) => str(x.key))
    .map((x) => {
      if (x.secret) secrets++;
      return kv(str(x.key), x.secret ? "" : v(x.initialValue ?? x.value ?? x.currentValue, ctx), true);
    });
  return { vars, secrets };
}

export function importHoppscotch(doc: Any): ImportPlan {
  const ctx = newCtx();
  let secrets = 0;
  const list = Array.isArray(doc) ? arr(doc) : [doc];
  const collections: Collection[] = list.map((c) => {
    const own = varsOf(c.variables, ctx);
    secrets += own.secrets;
    const level = levelOf(c, ctx);
    // "None" on the collection is the same as none set
    if (level.auth?.type === "none") delete level.auth;
    const children = convertFolder(c, ctx, 0);
    return { id: uid(), name: str(c.name) || "Hoppscotch collection", ...level, children, variables: own.vars };
  });
  if (ctx.oauthFolders.length || ctx.oauthRequests) for (const c of collections) if (!c.variables.some((x) => x.key === "token")) c.variables.push(kv("token", ""));
  const files = dropFilePaths(collections);
  const notes: Note[] = [];
  const rewritten = ctx.tally.note("pw");
  if (rewritten) notes.push({ level: "warn", text: rewritten });
  notes.push(...files.notes);
  if (ctx.scripts) notes.push({ level: "warn", text: `${plural(ctx.scripts, "request script")} kept. They run on every send: read them first, or turn scripts off in Settings › Requests.` });
  for (const f of ctx.oauthFolders) notes.push({ level: "warn", text: `OAuth 2.0 on the **${f.name}** folder becomes Bearer \`{{token}}\` on its ${plural(f.n, "request")}. voidHTTP has no OAuth 2 flow yet.` });
  if (ctx.oauthRequests) notes.push({ level: "warn", text: `OAuth 2.0 on ${plural(ctx.oauthRequests, "request")} becomes Bearer \`{{token}}\`. voidHTTP has no OAuth 2 flow yet.` });
  for (const [type, n] of ctx.auth) notes.push({ level: "warn", text: `\`${type}\` auth on ${plural(n, "item")} is left out.` });
  if (ctx.binary) notes.push({ level: "warn", text: `${plural(ctx.binary, "binary body", "binary bodies")} left out. voidHTTP has no binary body yet.` });
  if (ctx.vars) notes.push({ level: "info", text: "`<<variable>>` references become `{{variable}}`." });
  if (ctx.reqVars) notes.push({ level: "info", text: `${plural(ctx.reqVars, "request variable")} ${ctx.reqVars === 1 ? "becomes a `pm.variables.set` line" : "become `pm.variables.set` lines"} in the pre-request script.` });
  if (secrets) notes.push({ level: "info", text: `${plural(secrets, "secret variable")} come${secrets === 1 ? "s" : ""} in empty. Hoppscotch does not export their values.` });
  const n = files.collections.reduce((m, c) => m + requestsOf(c.children).length, 0);
  return {
    format: "hoppscotch",
    label: "Hoppscotch",
    detail: `${files.collections.length === 1 ? files.collections[0].name : plural(files.collections.length, "collection")} · ${plural(n, "request")}`,
    collections: files.collections,
    environments: [],
    notes,
    tags: ctx.tags,
  };
}

export function importHoppscotchEnv(doc: Any): ImportPlan {
  const ctx = newCtx();
  let secrets = 0;
  const environments: Environment[] = (Array.isArray(doc) ? arr(doc) : [doc]).map((e) => {
    const own = varsOf(e.variables, ctx);
    secrets += own.secrets;
    return { id: uid(), name: str(e.name) || "Environment", variables: own.vars };
  });
  const notes: Note[] = [];
  if (ctx.vars) notes.push({ level: "info", text: "`<<variable>>` references become `{{variable}}`." });
  if (secrets) notes.push({ level: "info", text: `${plural(secrets, "secret variable")} come${secrets === 1 ? "s" : ""} in empty. Hoppscotch does not export their values.` });
  return {
    format: "hoppscotch-env",
    label: "Hoppscotch environment",
    detail: environments.length === 1 ? `${environments[0].name} · ${plural(environments[0].variables.length, "variable")}` : plural(environments.length, "environment"),
    collections: [],
    environments,
    notes,
  };
}
