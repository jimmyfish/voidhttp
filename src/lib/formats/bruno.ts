/**
 * Bruno: import of a collection folder of `.bru` files (read by the Rust side, see `read_bruno_folder`) and of
 * Bruno's JSON export, and export as a new folder of `.bru` files. Both imports are read into the shape of Bruno's
 * JSON export first, then converted once. Scripts are rewritten between `bru` / `req` / `res` and `pm`; `assert`
 * lines become Assert tab rows (or `pm.test` checks when no row matches); folder and collection auth, headers and
 * scripts stay where they are, and the requests below inherit them (src/lib/inherit.ts).
 */
import type { Auth, AwsAuth, Collection, Environment, Inherited, KV, MultipartField, OAuth2Auth, OAuth2Grant, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, paramsFromUrl, pathVarNames, pathVarsFromUrl, uid } from "../model";
import { isGql } from "../graphql";
import { AUTH_NAME, blankOAuth2, DEFAULT_CALLBACK, withDefaults } from "../auth";
import { AuthLoss, callbackNote, dropFilePaths, loopbackCallback, descriptionOf, requestsOf, str, type Any, type ImportPlan, type Note } from "./common";
import { assertToPmTest, bruToPm, pmToBru, RewriteTally } from "./scripts";
import { assertionAsPmTest, newAssertion, normalPath, pathAsJs } from "../assert";
import type { Assertion, AssertRule } from "../../types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const arr = (v: unknown): Any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

// ---------- the .bru format ----------

export interface BruEntry {
  key: string;
  value: string;
  enabled: boolean;
}

/** One block: `name { … }` (a dictionary or a text) or `name [ … ]` (a list). */
export interface BruBlock {
  name: string;
  /** the content, the block's two-space indent taken off */
  text: string;
  /** the content read as `key: value` lines (or list items), `~` marking a disabled one */
  entries: BruEntry[];
}

const dedent = (lines: string[], n: number) => lines.map((l) => (l.slice(0, n).trim() ? l.trimStart() : l.slice(n)));

function dictEntries(body: string[]): BruEntry[] {
  const out: BruEntry[] = [];
  for (let i = 0; i < body.length; i++) {
    let line = body[i].trim();
    if (!line) continue;
    const enabled = !line.startsWith("~");
    if (!enabled) line = line.slice(1);
    let key: string;
    let rest: string;
    const q = line.startsWith('"') ? /^"((?:[^"\\]|\\.)*)"\s*:?/.exec(line) : null;
    if (q) {
      try {
        key = JSON.parse(`"${q[1]}"`);
      } catch {
        key = q[1];
      }
      rest = line.slice(q[0].length);
    } else {
      const c = line.indexOf(":");
      key = (c === -1 ? line : line.slice(0, c)).trim();
      rest = c === -1 ? "" : line.slice(c + 1);
    }
    let value = rest.trim();
    // a value over several lines: `key: '''` … `'''`
    if (value === "'''") {
      const lines: string[] = [];
      for (i++; i < body.length && body[i].trim() !== "'''"; i++) lines.push(body[i]);
      const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length), 99);
      value = dedent(lines, indent === 99 ? 0 : indent).join("\n");
    }
    out.push({ key, value, enabled });
  }
  return out;
}

const listEntries = (body: string[]): BruEntry[] =>
  body
    .map((l) => l.trim().replace(/,$/, "").trim())
    .filter(Boolean)
    .map((l) => ({ key: l.replace(/^~/, ""), value: "", enabled: !l.startsWith("~") }));

/** The blocks of a `.bru` file. A block ends at a `}` (or `]`) at the start of a line, so braces inside a body never end it. */
export function parseBru(src: string): BruBlock[] {
  const lines = src.replace(/^﻿/, "").split(/\r?\n/);
  const out: BruBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const empty = /^([A-Za-z][\w:.-]*)\s*(\{\s*\}|\[\s*\])$/.exec(line);
    if (empty) {
      out.push({ name: empty[1], text: "", entries: [] });
      continue;
    }
    const head = /^([A-Za-z][\w:.-]*)\s*([{[])$/.exec(line);
    if (!head) continue;
    const close = head[2] === "{" ? "}" : "]";
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length && lines[j].trimEnd() !== close; j++) body.push(lines[j]);
    i = j;
    out.push({ name: head[1], text: dedent(body, 2).join("\n"), entries: close === "]" ? listEntries(body) : dictEntries(body) });
  }
  return out;
}

const keyOut = (k: string) => (k && k.trim() === k && !/^[~"]/.test(k) && !k.includes(":") ? k : JSON.stringify(k));
const oneLine = (s: string) => s.replace(/\r?\n/g, " ");

function dictBlock(name: string, rows: BruEntry[]): string {
  const lines = rows
    .filter((r) => r.key || r.value)
    .map((r) => {
      const v = r.value.includes("\n") ? `'''\n${r.value.split("\n").map((l) => (l ? `    ${l}` : "")).join("\n")}\n  '''` : r.value;
      return `  ${r.enabled ? "" : "~"}${keyOut(r.key)}: ${v}`;
    });
  return `${name} {\n${lines.join("\n")}\n}`;
}

const textBlock = (name: string, text: string) => `${name} {\n${text.split("\n").map((l) => (l ? `  ${l}` : "")).join("\n")}\n}`;

// ---------- one shape for both imports: Bruno's JSON export ----------

type Row = { name: string; value: string; enabled: boolean; type?: string; secret?: boolean };

interface BrRequest {
  url: string;
  method: string;
  headers: Row[];
  params: Row[];
  body: Any;
  auth: Any;
  script: { req?: string; res?: string };
  vars: { req?: Row[]; res?: Row[] };
  assertions: Row[];
  tests?: string;
  docs?: string;
}

interface BrItem {
  type: string;
  name: string;
  seq?: number;
  request?: BrRequest;
  items?: BrItem[];
  root?: { request?: Partial<BrRequest>; docs?: string };
}

const HTTP = ["get", "post", "put", "delete", "patch", "options", "head", "connect", "trace"];

const rowsOf = (b: BruBlock | undefined): Row[] => (b?.entries ?? []).map((e) => ({ name: e.key, value: e.value, enabled: e.enabled }));
const dictOf = (b: BruBlock | undefined): Record<string, string> => Object.fromEntries((b?.entries ?? []).filter((e) => e.enabled).map((e) => [e.key, e.value]));

/** Request-level settings that also sit in folder.bru and collection.bru. */
function settingsOf(blocks: BruBlock[], authMode: string | undefined): Partial<BrRequest> {
  const get = (n: string) => blocks.find((b) => b.name === n);
  const auth: Any = { mode: authMode ?? "none" };
  for (const m of ["bearer", "basic", "apikey", "oauth2", "digest", "awsv4", "ntlm", "wsse"]) {
    const b = get(`auth:${m}`);
    if (b) auth[m] = dictOf(b);
  }
  return {
    headers: rowsOf(get("headers")),
    auth,
    script: { req: get("script:pre-request")?.text, res: get("script:post-response")?.text },
    vars: { req: rowsOf(get("vars:pre-request")), res: rowsOf(get("vars:post-response")) },
    tests: get("tests")?.text,
    docs: get("docs")?.text,
  };
}

/** A request `.bru` file; null when it holds no request; `type: "other"` for a gRPC or WebSocket request. */
function bruItem(src: string, fallback: string): BrItem | null {
  const blocks = parseBru(src);
  const get = (n: string) => blocks.find((b) => b.name === n);
  const meta = dictOf(get("meta"));
  const name = meta.name || fallback;
  const seq = Number(meta.seq) || undefined;
  const mb = blocks.find((b) => HTTP.includes(b.name));
  if (!mb) return blocks.some((b) => b.name === "grpc" || b.name === "ws" || b.name === "websocket") ? { type: "other", name, seq } : null;
  const m = dictOf(mb);
  const multipart = rowsOf(get("body:multipart-form")).map((r) => {
    const f = /^@file\((.*)\)$/.exec(r.value);
    return f ? { ...r, type: "file", value: f[1].split("|")[0] } : { ...r, type: "text" };
  });
  return {
    type: meta.type === "graphql" ? "graphql-request" : "http-request",
    name,
    seq,
    request: {
      ...(settingsOf(blocks, m.auth) as BrRequest),
      url: m.url ?? "",
      method: mb.name.toUpperCase(),
      params: [...rowsOf(get("params:query") ?? get("query")).map((r) => ({ ...r, type: "query" })), ...rowsOf(get("params:path")).map((r) => ({ ...r, type: "path" }))],
      body: {
        mode: m.body ?? "none",
        json: get("body:json")?.text,
        text: get("body:text")?.text,
        xml: get("body:xml")?.text,
        sparql: get("body:sparql")?.text,
        formUrlEncoded: rowsOf(get("body:form-urlencoded")),
        multipartForm: multipart,
        // body:file { file: @file(path) @contentType(type) }, one row per file, the enabled one is sent
        file: rowsOf(get("body:file")).map((r) => ({
          filePath: /@file\(([^)]*)\)/.exec(r.value)?.[1] ?? "",
          contentType: /@contentType\(([^)]*)\)/.exec(r.value)?.[1] ?? "",
          selected: r.enabled !== false,
        })),
        graphql: { query: get("body:graphql")?.text ?? "", variables: get("body:graphql:vars")?.text ?? "" },
      },
      assertions: rowsOf(get("assert")),
    },
  };
}

/** folder.bru or collection.bru: a name and order, plus settings for the requests below. */
function bruRoot(src: string): { name?: string; seq?: number; root: BrItem["root"] } {
  const blocks = parseBru(src);
  const meta = dictOf(blocks.find((b) => b.name === "meta"));
  const auth = dictOf(blocks.find((b) => b.name === "auth"));
  // a folder with no auth of its own passes on the one above
  const s = settingsOf(blocks, auth.mode ?? "inherit");
  return { name: meta.name, seq: Number(meta.seq) || undefined, root: { request: s, docs: s.docs } };
}

const bySeq = (a: BrItem, b: BrItem) => (a.seq ?? Infinity) - (b.seq ?? Infinity) || a.name.localeCompare(b.name);

const stem = (path: string) => (path.split("/").pop() ?? path).replace(/\.bru$/i, "");

/** A collection folder, as the files `read_bruno_folder` returns (paths inside it, `/` between parts). */
export function importBrunoFolder(name: string, files: { path: string; text: string }[]): ImportPlan {
  const text = new Map(files.map((f) => [f.path, f.text]));
  let title = name.split("/").pop() || "Bruno collection";
  try {
    const bj = JSON.parse(text.get("bruno.json") ?? "{}");
    if (typeof bj.name === "string" && bj.name) title = bj.name;
  } catch {
    // no bruno.json, or one we cannot read: the folder's name stands
  }
  const bru = files.filter((f) => /\.bru$/i.test(f.path));
  if (!bru.length && !text.has("bruno.json")) throw new Error("No Bruno collection in this folder: no bruno.json and no .bru files.");
  const root = text.has("collection.bru") ? bruRoot(text.get("collection.bru")!).root : undefined;
  const environments: Any[] = [];
  const top: BrItem = { type: "folder", name: title, items: [] };
  const folders = new Map<string, BrItem>([["", top]]);
  const folderOf = (dir: string): BrItem => {
    const hit = folders.get(dir);
    if (hit) return hit;
    const parent = folderOf(dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "");
    const f: BrItem = { type: "folder", name: dir.split("/").pop()!, items: [] };
    const fb = text.get(`${dir}/folder.bru`);
    if (fb) {
      const r = bruRoot(fb);
      if (r.name) f.name = r.name;
      f.seq = r.seq;
      f.root = r.root;
    }
    parent.items!.push(f);
    folders.set(dir, f);
    return f;
  };
  let skipped = 0;
  for (const f of bru) {
    if (/^environments\/[^/]+\.bru$/i.test(f.path)) {
      const blocks = parseBru(f.text);
      const secret = blocks.find((b) => b.name === "vars:secret")?.entries ?? [];
      environments.push({
        name: stem(f.path),
        variables: [...rowsOf(blocks.find((b) => b.name === "vars")), ...secret.map((s) => ({ name: s.key, value: "", enabled: s.enabled, secret: true }))],
      });
      continue;
    }
    const base = f.path.split("/").pop()!.toLowerCase();
    if (f.path.toLowerCase() === "collection.bru") continue;
    // a folder with nothing in it yet still comes along
    if (base === "folder.bru") {
      if (f.path.includes("/")) folderOf(f.path.slice(0, f.path.lastIndexOf("/")));
      continue;
    }
    const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    const item = bruItem(f.text, stem(f.path));
    if (!item) {
      skipped++;
      continue;
    }
    folderOf(dir).items!.push(item);
  }
  const sort = (items: BrItem[]): BrItem[] =>
    [...items.filter((i) => i.type === "folder").sort(bySeq).map((i) => ({ ...i, items: sort(i.items ?? []) })), ...items.filter((i) => i.type !== "folder").sort(bySeq)];
  return brunoPlan({
    name: title,
    items: sort(top.items!),
    root,
    environments,
    label: "Bruno collection",
    detail: (_, envs) => `${plural(bru.length, "`.bru` file")} · ${plural(envs, "environment")}`,
    skipped,
  });
}

/** Bruno's own JSON export of a collection. */
export function importBrunoJson(doc: Any): ImportPlan {
  const item = (x: Any): BrItem => ({
    type: str(x.type),
    name: str(x.name) || "Untitled",
    seq: Number(x.seq) || undefined,
    items: Array.isArray(x.items) ? arr(x.items).map(item) : undefined,
    root: x.root,
    request: x.request && {
      ...x.request,
      params: arr(x.request.params ?? x.request.query).map((p) => ({ ...p, type: p.type ?? "query" })),
      body: x.request.body ?? { mode: "none" },
    },
  });
  const items = arr(doc.items).map(item);
  return brunoPlan({
    name: str(doc.name) || "Bruno collection",
    items,
    root: doc.root,
    environments: arr(doc.environments),
    label: "Bruno export",
    detail: (n, envs) => `${str(doc.name) || "Bruno collection"} · ${plural(n, "request")} · ${plural(envs, "environment")}`,
    skipped: 0,
  });
}

// ---------- into voidHTTP ----------

interface Ctx {
  tally: RewriteTally;
  tags: Record<string, string>;
  vars: KV[];
  asserts: number;
  /** assert lines with no Assert tab row to match: kept as pm.test checks */
  assertScripts: number;
  docs: number;
  reqVars: number;
  folderScripts: number;
  folderVars: number;
  scripts: number;
  auth: Map<string, number>;
  loss: AuthLoss;
  callbacks: Set<string>;
  other: number;
}

/** A field of Bruno's auth: snake_case in a `.bru` file, camelCase in the JSON export. */
const field = (o: Any, snake: string, camel: string): string => str(o?.[snake] ?? o?.[camel]);
/** A flag, `true` in the JSON export and "true" in a `.bru` file; `fallback` when missing. */
const yes = (o: Any, snake: string, camel: string, fallback: boolean) => {
  const v = o?.[snake] ?? o?.[camel];
  return v === undefined || v === "" ? fallback : v === true || /^true$/i.test(str(v));
};

const GRANTS: OAuth2Grant[] = ["authorization_code", "client_credentials", "password", "implicit"];

/** Bruno's OAuth 2.0 settings; a token it fetched stays behind. */
function oauth2Of(o: Any, ctx: Ctx): Auth {
  const type = field(o, "grant_type", "grantType") || "authorization_code";
  const grant = GRANTS.includes(type as OAuth2Grant) ? (type as OAuth2Grant) : "authorization_code";
  if (grant !== type) ctx.loss.add(`OAuth 2.0 grant \`${type}\` becomes Authorization code.`);
  const browser = grant === "authorization_code" || grant === "implicit";
  const query = /url|query/i.test(field(o, "token_placement", "tokenPlacement"));
  const key = field(o, "token_query_key", "tokenQueryKey") || "access_token";
  if (query && key !== "access_token") ctx.loss.add(`An OAuth 2.0 token sent as the \`${key}\` query param goes as \`access_token\`.`);
  return {
    ...blankOAuth2(),
    grant,
    authUrl: field(o, "authorization_url", "authorizationUrl"),
    tokenUrl: field(o, "access_token_url", "accessTokenUrl"),
    clientId: field(o, "client_id", "clientId"),
    clientSecret: field(o, "client_secret", "clientSecret"),
    scope: field(o, "scope", "scope"),
    callbackUrl: browser ? loopbackCallback(field(o, "callback_url", "callbackUrl"), ctx.callbacks) : DEFAULT_CALLBACK,
    pkce: grant === "authorization_code" && yes(o, "pkce", "pkce", false),
    username: field(o, "username", "username"),
    password: field(o, "password", "password"),
    clientAuth: /body/i.test(field(o, "credentials_placement", "credentialsPlacement")) ? "body" : "header",
    prefix: (o?.token_header_prefix ?? o?.tokenHeaderPrefix) !== undefined ? field(o, "token_header_prefix", "tokenHeaderPrefix") : "Bearer",
    in: query ? "query" : "header",
    auto: yes(o, "auto_fetch_token", "autoFetchToken", true),
  };
}

function awsOf(o: Any, ctx: Ctx): Auth {
  const profile = field(o, "profileName", "profileName");
  if (profile) ctx.loss.add(`AWS profile \`${profile}\` is left out: voidHTTP signs with the keys in the auth.`);
  return {
    type: "awsv4",
    accessKey: field(o, "accessKeyId", "accessKeyId"),
    secretKey: field(o, "secretAccessKey", "secretAccessKey"),
    sessionToken: field(o, "sessionToken", "sessionToken"),
    region: field(o, "region", "region"),
    service: field(o, "service", "service"),
    in: "header",
  };
}

/** undefined: inherit from the folder above */
function convertAuth(a: Any, ctx: Ctx): Auth | undefined {
  const mode = str(a?.mode) || "none";
  switch (mode) {
    case "inherit":
      return undefined;
    case "none":
      return { type: "none" };
    case "bearer":
      return { type: "bearer", token: str(a.bearer?.token) };
    case "basic":
      return { type: "basic", username: str(a.basic?.username), password: str(a.basic?.password) };
    case "apikey":
      return { type: "apikey", key: str(a.apikey?.key), value: str(a.apikey?.value), in: /query/i.test(str(a.apikey?.placement)) ? "query" : "header" };
    case "oauth2":
      return oauth2Of(a.oauth2, ctx);
    case "digest":
      return { type: "digest", username: str(a.digest?.username), password: str(a.digest?.password) };
    case "ntlm":
      return { type: "ntlm", username: str(a.ntlm?.username), password: str(a.ntlm?.password), domain: str(a.ntlm?.domain), workstation: "" };
    case "awsv4":
      return awsOf(a.awsv4, ctx);
    default:
      ctx.auth.set(mode, (ctx.auth.get(mode) ?? 0) + 1);
      return { type: "none" };
  }
}

const kvRows = (rows: unknown): KV[] => arr(rows).map((r) => kv(str(r.name), str(r.value), r.enabled !== false));

/** `vars:pre-request` and `vars:post-response` as script lines: voidHTTP has no request variables. */
function varLines(rows: Row[] | undefined, post: boolean): string {
  return arr(rows)
    .filter((r) => str(r.name))
    .map((r) => {
      const value = post ? bruToPm(str(r.value)).code : JSON.stringify(str(r.value));
      const line = `pm.variables.set(${JSON.stringify(str(r.name))}, ${value});`;
      return r.enabled === false ? `// ${line}` : line;
    })
    .join("\n");
}

function convertBody(b: Any): RequestBody {
  const body: RequestBody = { mode: "none", raw: "", form: [], multipart: [] };
  switch (str(b?.mode)) {
    case "json":
      return { ...body, mode: "json", raw: str(b.json) };
    case "xml":
      return { ...body, mode: "xml", raw: str(b.xml) };
    case "text":
      return { ...body, mode: "text", raw: str(b.text) };
    case "sparql":
      return { ...body, mode: "text", raw: str(b.sparql) };
    case "formUrlEncoded":
      return { ...body, mode: "form", form: kvRows(b.formUrlEncoded) };
    case "multipartForm":
      return {
        ...body,
        mode: "multipart",
        multipart: arr(b.multipartForm).map(
          (f): MultipartField => ({ ...kv(str(f.name), f.type === "file" ? str(Array.isArray(f.value) ? f.value[0] : f.value) : str(f.value), f.enabled !== false), kind: f.type === "file" ? "file" : "text" }),
        ),
      };
    case "file": {
      // the path is dropped with the others (dropFilePaths); the mode stays so the person picks the file again
      const files = arr(b.file);
      const f = files.find((x) => x?.selected !== false) ?? files[0];
      return { ...body, mode: "binary", file: { path: str(f?.filePath), ...(str(f?.contentType) && { type: str(f.contentType) }) } };
    }
    default:
      return body;
  }
}

function convertRequest(it: BrItem, ctx: Ctx): RequestNode | null {
  const r = it.request;
  if (!r || (it.type !== "http-request" && it.type !== "graphql-request")) {
    ctx.other++;
    return null;
  }
  const own = convertAuth(r.auth, ctx);
  // "inherit" stays inherit: the folder or collection keeps its auth and headers (src/lib/inherit.ts)
  const auth: Auth = own ?? { type: "inherit" };
  const headers = kvRows(r.headers);
  const url = str(r.url);
  const gql = it.type === "graphql-request" || str(r.body?.mode) === "graphql";
  const body = gql ? { mode: "none" as const, raw: "", form: [], multipart: [] } : convertBody(r.body);
  const req = newRequest({ name: it.name, method: gql ? "GQL" : str(r.method).toUpperCase() || "GET", url, headers, auth, body });
  if (gql) req.gql = { query: str(r.body?.graphql?.query), variables: str(r.body?.graphql?.variables) };
  const params = arr(r.params);
  req.params = [...paramsFromUrl(url, []), ...kvRows(params.filter((p) => p.type !== "path" && p.enabled === false))];
  const pathVars = pathVarsFromUrl(url, kvRows(params.filter((p) => p.type === "path")).map((p) => ({ ...p, enabled: true })));
  if (pathVars) req.pathVars = pathVars;
  // scripts: request variables, the scripts themselves, tests, then the assert lines
  const preVars = varLines(r.vars?.req, false);
  const postVars = varLines(r.vars?.res, true);
  ctx.reqVars += arr(r.vars?.req).length + arr(r.vars?.res).length;
  const code = (s: unknown) => {
    const t = str(s);
    if (!t.trim()) return "";
    const rw = bruToPm(t);
    ctx.tally.add(rw);
    return rw.code;
  };
  const asserts = arr(r.assertions).filter((a) => str(a.name));
  // each assert line becomes an Assert tab row; one with no row to match stays a pm.test check
  const rows: Assertion[] = [];
  const unmatched: Any[] = [];
  for (const a of asserts) {
    const row = assertFromBruno(str(a.name), str(a.value), a.enabled !== false);
    if (row) rows.push(row);
    else unmatched.push(a);
  }
  if (rows.length) req.assertions = rows;
  ctx.asserts += rows.length;
  ctx.assertScripts += unmatched.length;
  // a request's docs block is its description
  const description = descriptionOf(r.docs);
  if (description) req.description = description;
  const pre = [preVars, code(r.script?.req)].filter((s) => s.trim()).join("\n\n");
  const post = [postVars, code(r.script?.res), code(r.tests), unmatched.map((a) => assertToPmTest(str(a.name), str(a.value), a.enabled !== false)).join("\n")]
    .filter((s) => s.trim())
    .join("\n\n");
  if (pre || post) {
    req.scripts = { ...(pre && { pre }), ...(post && { post }) };
    ctx.scripts += Number(!!pre) + Number(!!post);
  }
  ctx.tags[req.id] = asserts.length ? plural(asserts.length, "assert") : pre || post ? "script" : body.mode === "multipart" ? "multipart" : "";
  if (!ctx.tags[req.id]) delete ctx.tags[req.id];
  return { type: "request", ...req };
}

/** A folder's (or the collection's) auth, headers and scripts, kept on it for the requests below to inherit. */
function levelOf(root: BrItem["root"], ctx: Ctx): Inherited {
  const s = root?.request;
  if (!s) return {};
  if (str(root?.docs ?? s.docs).trim()) ctx.docs++;
  const auth = s.auth ? convertAuth(s.auth, ctx) : undefined;
  const headers = kvRows(s.headers).filter((h) => h.key);
  const code = (v: unknown) => {
    const t = str(v);
    if (!t.trim()) return "";
    const rw = bruToPm(t);
    ctx.tally.add(rw);
    return rw.code;
  };
  const pre = code(s.script?.req);
  const post = [code(s.script?.res), code(s.tests)].filter((x) => x.trim()).join("\n\n");
  if (pre || post) ctx.folderScripts++;
  return {
    ...(auth && { auth }),
    ...(headers.length && { headers }),
    ...((pre || post) && { scripts: { ...(pre && { pre }), ...(post && { post }) } }),
  };
}

function convertItems(items: BrItem[], ctx: Ctx): TreeNode[] {
  return items.flatMap((it): TreeNode[] => {
    if (it.type !== "folder") {
      const r = convertRequest(it, ctx);
      return r ? [r] : [];
    }
    const level = levelOf(it.root, ctx);
    // folder variables: voidHTTP has none, so they join the collection's (the first one of a name wins)
    const fv = kvRows(it.root?.request?.vars?.req);
    if (fv.length) {
      ctx.folderVars++;
      for (const v of fv) if (!ctx.vars.some((x) => x.key === v.key)) ctx.vars.push(v);
    }
    const children = convertItems(it.items ?? [], ctx);
    return [{ type: "folder", id: uid(), name: it.name || "Folder", ...level, children }];
  });
}

function brunoPlan(p: {
  name: string;
  items: BrItem[];
  root?: BrItem["root"];
  environments: Any[];
  label: string;
  detail: (requests: number, envs: number) => string;
  skipped: number;
}): ImportPlan {
  const ctx: Ctx = {
    tally: new RewriteTally(),
    tags: {},
    vars: kvRows(p.root?.request?.vars?.req),
    asserts: 0,
    assertScripts: 0,
    docs: 0,
    reqVars: 0,
    folderScripts: 0,
    folderVars: 0,
    scripts: 0,
    auth: new Map(),
    loss: new AuthLoss(),
    callbacks: new Set(),
    other: 0,
  };
  // the collection's own settings stay on the collection; "No auth" there is the same as none set
  const root = levelOf(p.root, ctx);
  if (root.auth?.type === "none") delete root.auth;
  const children = convertItems(p.items, ctx);
  let secrets = 0;
  const environments: Environment[] = p.environments.map((e) => ({
    id: uid(),
    name: str(e.name) || "Environment",
    variables: arr(e.variables)
      .filter((v) => str(v.name))
      .map((v) => {
        if (v.secret) secrets++;
        return kv(str(v.name), v.secret ? "" : str(v.value), v.enabled !== false);
      }),
  }));
  const files = dropFilePaths([{ id: uid(), name: p.name, ...root, children, variables: ctx.vars }]);
  const collection = files.collections[0];
  const notes: Note[] = [];
  const rewritten = ctx.tally.note("bru");
  if (rewritten) notes.push({ level: "warn", text: rewritten });
  notes.push(...files.notes);
  if (ctx.docs) notes.push({ level: "warn", text: `${plural(ctx.docs, "folder or collection `docs` block", "folder and collection `docs` blocks")} left out: in voidHTTP only requests have a description.` });
  if (ctx.scripts) notes.push({ level: "warn", text: `${plural(ctx.scripts, "request script")} kept. They run on every send: read them first, or turn scripts off in Settings › Requests.` });
  if (ctx.folderScripts)
    notes.push({ level: "warn", text: `Scripts on ${plural(ctx.folderScripts, "folder or the collection", "folders or the collection")} kept. They run around every request inside: read them first.` });
  for (const [type, n] of ctx.auth) notes.push({ level: "warn", text: `\`${type}\` auth on ${plural(n, "item")} is left out.` });
  notes.push(...ctx.loss.notes(), ...callbackNote(ctx.callbacks));
  if (ctx.other) notes.push({ level: "warn", text: `${plural(ctx.other, "gRPC or WebSocket request")} ${ctx.other === 1 ? "is" : "are"} left out. voidHTTP reads only HTTP and GraphQL requests from Bruno.` });
  if (p.skipped) notes.push({ level: "warn", text: `${plural(p.skipped, "`.bru` file")} with no request ${p.skipped === 1 ? "is" : "are"} skipped.` });
  if (ctx.asserts) notes.push({ level: "info", text: `${plural(ctx.asserts, "`assert` line")} ${ctx.asserts === 1 ? "becomes a row" : "become rows"} in the Assert tab.` });
  if (ctx.assertScripts)
    notes.push({
      level: "info",
      text: `${plural(ctx.assertScripts, "`assert` line")} with no Assert tab rule ${ctx.assertScripts === 1 ? "becomes a `pm.test` check" : "become `pm.test` checks"} in the post-response script.`,
    });
  if (ctx.reqVars) notes.push({ level: "info", text: `${plural(ctx.reqVars, "request variable")} ${ctx.reqVars === 1 ? "becomes a `pm.variables.set` line" : "become `pm.variables.set` lines"} in the scripts.` });
  if (secrets) notes.push({ level: "info", text: `${plural(secrets, "secret variable")} come${secrets === 1 ? "s" : ""} in empty. Bruno keeps their values outside the folder.` });
  if (ctx.folderVars) notes.push({ level: "info", text: `Variables on ${plural(ctx.folderVars, "folder")} become collection variables.` });
  return {
    format: "bruno",
    label: p.label,
    detail: p.detail(requestsOf(collection.children).length, environments.length),
    collections: [collection],
    environments,
    notes,
    tags: ctx.tags,
  };
}

// ---------- export: a folder of .bru files ----------

/** Requests a `.bru` file can't hold here: anything but HTTP (with Bruno's methods) and GraphQL. */
export const brunoLeavesOut = (method: string) => method !== "GQL" && !HTTP.includes(method.toLowerCase());

/** Names that sit in a Bruno folder already, or that Bruno skips. */
const RESERVED = ["folder", "collection", "environments", "node_modules", "bruno"];

/** A file or folder name: no characters a file system refuses, not hidden, not taken in its folder (case ignored). */
function safeName(name: string, taken: Set<string>): string {
  const base =
    name
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
      .replace(/^[.\s]+|[.\s]+$/g, "")
      .slice(0, 120) || "untitled";
  let n = base;
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base} (${i})`;
  taken.add(n.toLowerCase());
  return n;
}

const bruRows = (rows: KV[]): BruEntry[] => rows.map((r) => ({ key: r.key, value: r.value, enabled: r.enabled }));

const on = (rows: Record<string, string>): BruEntry[] => Object.entries(rows).map(([key, value]) => ({ key, value, enabled: true }));

/** Bruno's `auth:oauth2` block: the fields its grant uses, as Bruno writes them. */
function bruOAuth2(a: OAuth2Auth): string {
  const browser = a.grant === "authorization_code" || a.grant === "implicit";
  return dictBlock(
    "auth:oauth2",
    on({
      grant_type: a.grant,
      ...(browser && { callback_url: a.callbackUrl, authorization_url: a.authUrl }),
      ...(a.grant !== "implicit" && { access_token_url: a.tokenUrl, refresh_token_url: "" }),
      ...(a.grant === "password" && { username: a.username, password: a.password }),
      client_id: a.clientId,
      ...(a.grant !== "implicit" && { client_secret: a.clientSecret }),
      scope: a.scope,
      ...(browser && { state: "" }),
      ...(a.grant === "authorization_code" && { pkce: String(a.pkce) }),
      ...(a.grant !== "implicit" && { credentials_placement: a.clientAuth === "body" ? "body" : "basic_auth_header" }),
      credentials_id: "credentials",
      token_placement: a.in === "query" ? "url" : "header",
      ...(a.in === "query" ? { token_query_key: "access_token" } : { token_header_prefix: a.prefix }),
      auto_fetch_token: String(a.auto),
      auto_refresh_token: String(a.auto),
    }),
  );
}

/** The auth mode, its block, and a line for the `docs` block when Bruno has no such auth. */
function bruAuth(a: Auth): { mode: string; block?: string; lost?: string } {
  switch (a.type) {
    // Bruno has the same idea: the request takes its folder's or collection's auth
    case "inherit":
      return { mode: "inherit" };
    case "none":
      return { mode: "none" };
    case "bearer":
      return { mode: "bearer", block: dictBlock("auth:bearer", [{ key: "token", value: a.token, enabled: true }]) };
    case "basic":
      return {
        mode: "basic",
        block: dictBlock("auth:basic", [
          { key: "username", value: a.username, enabled: true },
          { key: "password", value: a.password, enabled: true },
        ]),
      };
    case "apikey":
      return {
        mode: "apikey",
        block: dictBlock("auth:apikey", [
          { key: "key", value: a.key, enabled: true },
          { key: "value", value: a.value, enabled: true },
          { key: "placement", value: a.in === "query" ? "queryparams" : "header", enabled: true },
        ]),
      };
    case "oauth2":
      return { mode: "oauth2", block: bruOAuth2(withDefaults(a) as OAuth2Auth) };
    case "digest":
      return { mode: "digest", block: dictBlock("auth:digest", on({ username: a.username, password: a.password })) };
    case "ntlm":
      // Bruno's NTLM has no workstation
      return { mode: "ntlm", block: dictBlock("auth:ntlm", on({ username: a.username, password: a.password, domain: a.domain ?? "" })) };
    case "awsv4": {
      // Bruno signs into headers only
      const w = withDefaults(a) as AwsAuth;
      return {
        mode: "awsv4",
        block: dictBlock("auth:awsv4", on({ accessKeyId: w.accessKey, secretAccessKey: w.secretKey, sessionToken: w.sessionToken, service: w.service, region: w.region, profileName: "" })),
      };
    }
    case "jwt":
      return { mode: "none", lost: `${AUTH_NAME.jwt} (${a.alg}) is left out: Bruno has no JWT auth. Sign the token in a pre-request script, or send it as a Bearer token.` };
  }
}

// ---------- Bruno assert lines and Assert tab rows ----------

/** Bruno's check words that have an Assert tab rule of the same meaning. */
const BRU_RULE: Record<string, AssertRule> = {
  eq: "eq",
  neq: "neq",
  gt: "gt",
  gte: "gte",
  lt: "lt",
  lte: "lte",
  in: "in",
  notIn: "notIn",
  contains: "contains",
  notContains: "notContains",
  length: "length",
  matches: "matches",
};
const BRU_TYPE: Record<string, string> = { isString: "string", isNumber: "number", isBoolean: "boolean", isArray: "array", isJson: "object" };

/** One assert line (`res.body.id: isDefined`) as an Assert tab row; null when the tab has no row for it. */
export function assertFromBruno(subject: string, value: string, enabled: boolean): Assertion | null {
  const subj = subject.trim();
  const m = /^\s*(\w+)\s*(.*)$/s.exec(value);
  if (!m) return null;
  const [, op, arg] = m;
  let rule: AssertRule;
  let val = arg.trim();
  if (BRU_RULE[op]) rule = BRU_RULE[op];
  else if (op === "isDefined" || op === "isUndefined") [rule, val] = [op === "isDefined" ? "exists" : "notExists", ""];
  else if (op === "isNull") [rule, val] = ["eq", "null"];
  else if (BRU_TYPE[op]) [rule, val] = ["type", BRU_TYPE[op]];
  else return null;
  let row: Assertion;
  const header = /^res\.headers(?:\.([\w-]+)|\[(["'])(.+)\2\])$/.exec(subj);
  if (subj === "res.status") row = newAssertion("status", rule, val);
  else if (subj === "res.responseTime") row = newAssertion("time", rule, val);
  else if (header) row = newAssertion("header", rule, val, header[1] ?? header[3]);
  else if (subj === "res.body") row = newAssertion("body", rule, val);
  else if (/^res\.body[.[]/.test(subj)) {
    const path = `$${subj.slice("res.body".length)}`;
    if (pathAsJs(path) === null) return null;
    row = newAssertion("body", rule, val, path);
  } else return null;
  return { ...row, enabled };
}

/** One Assert tab row as an assert line; null where Bruno has no such check (status text, body size, JSONPath filters). */
function assertToBruno(a: Assertion): BruEntry | null {
  let key: string;
  if (a.target === "status") key = "res.status";
  else if (a.target === "time") key = "res.responseTime";
  else if (a.target === "header" && /^[\w-]+$/.test(a.path.trim())) key = `res.headers.${a.path.trim().toLowerCase()}`;
  else if (a.target === "body") {
    const js = pathAsJs(a.path);
    if (js === null) return null;
    key = `res.body${normalPath(a.path) === "$" ? "" : js.replace(/\?\.\[/g, "[").replace(/\?\./g, ".")}`;
  } else return null;
  const t = a.value.trim();
  const value =
    a.rule === "exists"
      ? "isDefined"
      : a.rule === "notExists"
        ? "isUndefined"
        : a.rule === "type"
          ? ({ string: "isString", number: "isNumber", boolean: "isBoolean", array: "isArray", object: "isJson", null: "isNull" } as Record<string, string>)[t.toLowerCase()]
          : `${a.rule} ${t}`;
  return value ? { key, value, enabled: a.enabled } : null;
}

/** One request as a `.bru` file. */
export function requestToBru(r: RequestNode, seq: number): string {
  const gql = isGql(r);
  const b = r.body;
  const mode = gql ? "graphql" : b.mode === "form" ? "formUrlEncoded" : b.mode === "multipart" ? "multipartForm" : b.mode === "binary" ? "file" : b.mode;
  const auth = bruAuth(r.auth);
  const blocks = [
    dictBlock("meta", [
      { key: "name", value: oneLine(r.name), enabled: true },
      { key: "type", value: gql ? "graphql" : "http", enabled: true },
      { key: "seq", value: String(seq), enabled: true },
    ]),
    dictBlock(gql ? "post" : r.method.toLowerCase(), [
      { key: "url", value: oneLine(r.url), enabled: true },
      { key: "body", value: mode, enabled: true },
      { key: "auth", value: auth.mode, enabled: true },
    ]),
  ];
  if (r.params.length) blocks.push(dictBlock("params:query", bruRows(r.params)));
  const names = pathVarNames(r.url);
  if (names.length) blocks.push(dictBlock("params:path", names.map((key) => ({ key, value: r.pathVars?.find((p) => p.key === key)?.value ?? "", enabled: true }))));
  if (r.headers.length) blocks.push(dictBlock("headers", bruRows(r.headers)));
  if (auth.block) blocks.push(auth.block);
  if (gql) {
    blocks.push(textBlock("body:graphql", r.gql?.query ?? ""));
    if (r.gql?.variables.trim()) blocks.push(textBlock("body:graphql:vars", r.gql.variables));
  } else if (b.mode === "json" || b.mode === "xml" || b.mode === "text") blocks.push(textBlock(`body:${b.mode}`, b.raw));
  else if (b.mode === "form") blocks.push(dictBlock("body:form-urlencoded", bruRows(b.form)));
  else if (b.mode === "multipart") blocks.push(dictBlock("body:multipart-form", b.multipart.map((f) => ({ key: f.key, value: f.kind === "file" ? `@file(${f.value})` : f.value, enabled: f.enabled }))));
  else if (b.mode === "binary" && b.file?.path) blocks.push(dictBlock("body:file", [{ key: "file", value: `@file(${b.file.path}) @contentType(${b.file.type || "application/octet-stream"})`, enabled: true }]));
  if (r.scripts?.pre?.trim()) blocks.push(textBlock("script:pre-request", pmToBru(r.scripts.pre).code));
  // Assert tab rows: Bruno assert lines where Bruno has the check, pm.test lines after the script where it has not
  const asserts = (r.assertions ?? []).map((a) => ({ a, line: assertToBruno(a) }));
  const extra = asserts.filter((x) => !x.line).map((x) => assertionAsPmTest(x.a));
  const post = [r.scripts?.post?.trim() ? r.scripts.post : "", extra.length ? `// from the Assert tab\n${extra.join("\n")}` : ""].filter(Boolean).join("\n\n");
  if (post) blocks.push(textBlock("script:post-response", pmToBru(post).code));
  const lines = asserts.flatMap((x) => (x.line ? [x.line] : []));
  if (lines.length) blocks.push(dictBlock("assert", lines));
  const docs = [r.description, auth.lost].filter(Boolean).join("\n\n");
  if (docs) blocks.push(textBlock("docs", docs));
  return blocks.join("\n\n") + "\n";
}

/**
 * The files of a new Bruno collection folder, by path inside it: `bruno.json`, collection variables in
 * `collection.bru`, folders as folders with a `folder.bru`, requests as `.bru` files, environments in `environments/`.
 */
export function exportBruno(c: Collection, envs: Environment[]): { path: string; text: string }[] {
  const files: { path: string; text: string }[] = [
    { path: "bruno.json", text: JSON.stringify({ version: "1", name: c.name, type: "collection", ignore: ["node_modules", ".git"] }, null, 2) + "\n" },
  ];
  if (c.variables.length) files.push({ path: "collection.bru", text: dictBlock("vars:pre-request", bruRows(c.variables)) + "\n" });
  const walk = (nodes: TreeNode[], dir: string) => {
    const taken = new Set(RESERVED);
    let seq = 0;
    for (const n of nodes) {
      if (n.type === "folder") {
        const name = safeName(n.name, taken);
        const path = dir + name;
        files.push({ path: `${path}/folder.bru`, text: dictBlock("meta", [{ key: "name", value: oneLine(n.name), enabled: true }, { key: "seq", value: String(++seq), enabled: true }]) + "\n" });
        walk(n.children, `${path}/`);
      } else if (!brunoLeavesOut(n.method)) files.push({ path: `${dir}${safeName(n.name, taken)}.bru`, text: requestToBru(n, ++seq) });
    }
  };
  walk(c.children, "");
  const taken = new Set<string>();
  for (const e of envs) files.push({ path: `environments/${safeName(e.name, taken)}.bru`, text: dictBlock("vars", bruRows(e.variables)) + "\n" });
  return files;
}
