/**
 * Bruno: import of a collection folder of `.bru` files (read by the Rust side, see `read_bruno_folder`) and of
 * Bruno's JSON export. Both imports are read into the shape of Bruno's JSON export first, checked once
 * (brunoShape.ts), then converted once. Scripts are rewritten from `bru` / `req` / `res` to `pm`; `assert` lines become Assert tab rows
 * (or `pm.test` checks when no row matches); folder and collection auth, headers and scripts stay where they are,
 * and the requests below inherit them (src/lib/inherit.ts). Export is in brunoExport.ts, the file syntax in bruLang.ts.
 */
import type { Assertion, Auth, Environment, Inherited, KV, MultipartField, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, paramsFromUrl, pathVarsFromUrl, uid } from "../model";
import { blankOAuth2 } from "../auth";
import { plural } from "../text";
import { basename } from "../platform";
import { arr, dropFilePaths, descriptionOf, grantOf, ImportTally, requestsOf, SAME_GRANTS, str, type Any, type ImportFormat, type ImportPlan, type Note } from "./common";
import { collectionLevel, hoistVars, reqVarLines, rewriter, scriptsOf, scriptTag } from "./build";
import { parseBru } from "./bruLang";
import { bruItem, bruRoot, entriesOf, requestFrom, rootFrom, type BrAuth, type BrBody, type BrEnv, type BrItem, type BrOAuth2, type BrRoot, type Row } from "./brunoShape";
import { assertFromBruno, assertToPmTest } from "./brunoAssert";
import { bruToPm } from "./scripts";

const bySeq = (a: BrItem, b: BrItem) => (a.seq ?? Infinity) - (b.seq ?? Infinity) || a.name.localeCompare(b.name);

const stem = (path: string) => (path.split("/").pop() ?? path).replace(/\.bru$/i, "");

/** A collection folder, as the files `read_bruno_folder` returns (paths inside it, `/` between parts). */
export function importBrunoFolder(name: string, files: { path: string; text: string }[]): ImportPlan {
  const text = new Map(files.map((f) => [f.path, f.text]));
  let title = basename(name) || "Bruno collection";
  try {
    const bj = JSON.parse(text.get("bruno.json") ?? "{}");
    if (typeof bj.name === "string" && bj.name) title = bj.name;
  } catch {
    // no bruno.json, or one we cannot read: the folder's name stands
  }
  const bru = files.filter((f) => /\.bru$/i.test(f.path));
  if (!bru.length && !text.has("bruno.json")) throw new Error("No Bruno collection in this folder: no bruno.json and no .bru files.");
  const root = text.has("collection.bru") ? bruRoot(text.get("collection.bru")!).root : undefined;
  const environments: BrEnv[] = [];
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
        variables: [
          ...entriesOf(blocks.find((b) => b.name === "vars")).map((r) => ({ ...r, secret: false })),
          ...secret.map((s) => ({ name: s.key, value: "", enabled: s.enabled, secret: true })),
        ],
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
    root: x.root ? rootFrom(x.root) : undefined,
    request: x.request ? requestFrom(x.request) : undefined,
  });
  const items = arr(doc.items).map(item);
  return brunoPlan({
    name: str(doc.name) || "Bruno collection",
    items,
    root: doc.root ? rootFrom(doc.root) : undefined,
    environments: arr(doc.environments).map((e) => ({
      name: str(e.name),
      variables: arr(e.variables).map((v) => ({ name: str(v.name), value: str(v.value), enabled: v.enabled !== false, secret: !!v.secret })),
    })),
    label: "Bruno export",
    detail: (n, envs) => `${str(doc.name) || "Bruno collection"} · ${plural(n, "request")} · ${plural(envs, "environment")}`,
    skipped: 0,
  });
}

// ---------- into voidHTTP ----------

class Ctx extends ImportTally {
  /** the collection's variables, folder variables joined in */
  vars: KV[];
  asserts = 0;
  /** assert lines with no Assert tab row to match: kept as pm.test checks */
  assertScripts = 0;
  docs = 0;
  /** gRPC and WebSocket requests, left out */
  other = 0;
  constructor(vars: KV[]) {
    super();
    this.vars = vars;
  }
}

/** Bruno's OAuth 2.0 settings; a token it fetched stays behind. */
function oauth2Of(o: BrOAuth2, ctx: Ctx): Auth {
  const grant = grantOf(o.grantType, SAME_GRANTS, ctx);
  const query = /url|query/i.test(o.tokenPlacement);
  const key = o.tokenQueryKey || "access_token";
  if (query && key !== "access_token") ctx.lose(`An OAuth 2.0 token sent as the \`${key}\` query param goes as \`access_token\`.`);
  return {
    ...blankOAuth2(),
    grant,
    authUrl: o.authorizationUrl,
    tokenUrl: o.accessTokenUrl,
    clientId: o.clientId,
    clientSecret: o.clientSecret,
    scope: o.scope,
    callbackUrl: ctx.callbackFor(grant, () => o.callbackUrl),
    pkce: grant === "authorization_code" && (o.pkce ?? false),
    username: o.username,
    password: o.password,
    clientAuth: /body/i.test(o.credentialsPlacement) ? "body" : "header",
    prefix: o.tokenHeaderPrefix ?? "Bearer",
    in: query ? "query" : "header",
    auto: o.autoFetchToken ?? true,
  };
}

function awsOf(o: BrAuth["awsv4"], ctx: Ctx): Auth {
  if (o.profileName) ctx.lose(`AWS profile \`${o.profileName}\` is left out: voidHTTP signs with the keys in the auth.`);
  return { type: "awsv4", accessKey: o.accessKeyId, secretKey: o.secretAccessKey, sessionToken: o.sessionToken, region: o.region, service: o.service, in: "header" };
}

/** undefined: inherit from the folder above */
function convertAuth(a: BrAuth, ctx: Ctx): Auth | undefined {
  switch (a.mode) {
    case "inherit":
      return undefined;
    case "none":
      return { type: "none" };
    case "bearer":
      return { type: "bearer", token: a.bearer.token };
    case "basic":
      return { type: "basic", username: a.basic.username, password: a.basic.password };
    case "apikey":
      return { type: "apikey", key: a.apikey.key, value: a.apikey.value, in: /query/i.test(a.apikey.placement) ? "query" : "header" };
    case "oauth2":
      return oauth2Of(a.oauth2, ctx);
    case "digest":
      return { type: "digest", username: a.digest.username, password: a.digest.password };
    case "ntlm":
      return { type: "ntlm", username: a.ntlm.username, password: a.ntlm.password, domain: a.ntlm.domain, workstation: "" };
    case "awsv4":
      return awsOf(a.awsv4, ctx);
    default:
      ctx.skipAuth(a.mode);
      return { type: "none" };
  }
}

const kvRows = (rows: Row[]): KV[] => rows.map((r) => kv(r.name, r.value, r.enabled));

/** `vars:pre-request` and `vars:post-response` as script lines: voidHTTP has no request variables. */
function varLines(rows: Row[], post: boolean): string {
  const vars = rows.map((r) => ({ key: r.name, value: r.value, enabled: r.enabled }));
  // a post-response value is an expression on the response (`res.body.id`), a pre-request one a string
  return post ? reqVarLines(vars, (v) => bruToPm(v).code) : reqVarLines(vars);
}

function convertBody(b: BrBody): RequestBody {
  const body: RequestBody = { mode: "none", raw: "", form: [], multipart: [] };
  switch (b.mode) {
    case "json":
      return { ...body, mode: "json", raw: b.json };
    case "xml":
      return { ...body, mode: "xml", raw: b.xml };
    case "text":
      return { ...body, mode: "text", raw: b.text };
    case "sparql":
      return { ...body, mode: "text", raw: b.sparql };
    case "formUrlEncoded":
      return { ...body, mode: "form", form: kvRows(b.formUrlEncoded) };
    case "multipartForm":
      return { ...body, mode: "multipart", multipart: b.multipartForm.map((f): MultipartField => ({ ...kv(f.name, f.value, f.enabled), kind: f.type })) };
    case "file": {
      // the path is dropped with the others (dropFilePaths); the mode stays so the person picks the file again
      const f = b.file.find((x) => x.selected) ?? b.file[0];
      return { ...body, mode: "binary", file: { path: f?.filePath ?? "", ...(f?.contentType && { type: f.contentType }) } };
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
  const url = r.url;
  const gql = it.type === "graphql-request" || r.body.mode === "graphql";
  const body = gql ? { mode: "none" as const, raw: "", form: [], multipart: [] } : convertBody(r.body);
  const req = newRequest({ name: it.name, method: gql ? "GQL" : r.method.toUpperCase() || "GET", url, headers, auth, body });
  if (gql) req.gql = { query: r.body.graphql.query, variables: r.body.graphql.variables };
  req.params = [...paramsFromUrl(url, []), ...kvRows(r.params.filter((p) => p.type !== "path" && !p.enabled))];
  const pathVars = pathVarsFromUrl(url, kvRows(r.params.filter((p) => p.type === "path")).map((p) => ({ ...p, enabled: true })));
  if (pathVars) req.pathVars = pathVars;
  // scripts: request variables, the scripts themselves, tests, then the assert lines
  const preVars = varLines(r.vars.req, false);
  const postVars = varLines(r.vars.res, true);
  ctx.reqVars += r.vars.req.length + r.vars.res.length;
  const code = rewriter(bruToPm, ctx);
  const asserts = r.assertions.filter((a) => a.name);
  // each assert line becomes an Assert tab row; one with no row to match stays a pm.test check
  const rows: Assertion[] = [];
  const unmatched: Row[] = [];
  for (const a of asserts) {
    const row = assertFromBruno(a.name, a.value, a.enabled);
    if (row) rows.push(row);
    else unmatched.push(a);
  }
  if (rows.length) req.assertions = rows;
  ctx.asserts += rows.length;
  ctx.assertScripts += unmatched.length;
  // a request's docs block is its description
  const description = descriptionOf(r.docs);
  if (description) req.description = description;
  const pre = [preVars, code(r.script.req)].filter((s) => s.trim()).join("\n\n");
  const post = [postVars, code(r.script.res), code(r.tests), unmatched.map((a) => assertToPmTest(a.name, a.value, a.enabled)).join("\n")]
    .filter((s) => s.trim())
    .join("\n\n");
  const scripts = ctx.countScripts(scriptsOf(pre, post));
  if (scripts) req.scripts = scripts;
  ctx.tag(req.id, asserts.length ? plural(asserts.length, "assert") : scriptTag(pre, post) || (body.mode === "multipart" ? "multipart" : ""));
  return { type: "request", ...req };
}

/** A folder's (or the collection's) auth, headers and scripts, kept on it for the requests below to inherit. */
function levelOf(root: BrRoot | undefined, ctx: Ctx): Inherited {
  const s = root?.request;
  if (!s) return {};
  if ((root.docs ?? s.docs).trim()) ctx.docs++;
  const auth = s.auth ? convertAuth(s.auth, ctx) : undefined;
  const headers = kvRows(s.headers).filter((h) => h.key);
  const code = rewriter(bruToPm, ctx);
  const pre = code(s.script.req);
  const post = [code(s.script.res), code(s.tests)].filter((x) => x.trim()).join("\n\n");
  const scripts = scriptsOf(pre, post);
  if (scripts) ctx.folderScripts++;
  return {
    ...(auth && { auth }),
    ...(headers.length && { headers }),
    ...(scripts && { scripts }),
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
    const fv = kvRows(it.root?.request?.vars.req ?? []);
    if (fv.length) ctx.folderVars++;
    hoistVars(ctx.vars, fv);
    const children = convertItems(it.items ?? [], ctx);
    return [{ type: "folder", id: uid(), name: it.name || "Folder", ...level, children }];
  });
}

function brunoPlan(p: {
  name: string;
  items: BrItem[];
  root?: BrRoot;
  environments: BrEnv[];
  label: string;
  detail: (requests: number, envs: number) => string;
  skipped: number;
}): ImportPlan {
  const ctx = new Ctx(kvRows(p.root?.request?.vars.req ?? []));
  // the collection's own settings stay on the collection; "No auth" there is the same as none set
  const root = collectionLevel(levelOf(p.root, ctx));
  const children = convertItems(p.items, ctx);
  const environments: Environment[] = p.environments.map((e) => ({
    id: uid(),
    name: e.name || "Environment",
    variables: e.variables
      .filter((v) => v.name)
      .map((v) => {
        if (v.secret) ctx.secrets++;
        return kv(v.name, v.secret ? "" : v.value, v.enabled);
      }),
  }));
  const files = dropFilePaths([{ id: uid(), name: p.name, ...root, children, variables: ctx.vars }]);
  const collection = files.collections[0];
  const notes: Note[] = [];
  const rewritten = ctx.rewrites.note("bru");
  if (rewritten) notes.push({ level: "warn", text: rewritten });
  notes.push(...files.notes);
  if (ctx.docs) notes.push({ level: "warn", text: `${plural(ctx.docs, "folder or collection `docs` block", "folder and collection `docs` blocks")} left out: in voidHTTP only requests have a description.` });
  notes.push(...ctx.scriptNotes(["folder or the collection", "folders or the collection"]), ...ctx.authNotes());
  if (ctx.other) notes.push({ level: "warn", text: `${plural(ctx.other, "gRPC or WebSocket request")} ${ctx.other === 1 ? "is" : "are"} left out. voidHTTP reads only HTTP and GraphQL requests from Bruno.` });
  if (p.skipped) notes.push({ level: "warn", text: `${plural(p.skipped, "`.bru` file")} with no request ${p.skipped === 1 ? "is" : "are"} skipped.` });
  if (ctx.asserts) notes.push({ level: "info", text: `${plural(ctx.asserts, "`assert` line")} ${ctx.asserts === 1 ? "becomes a row" : "become rows"} in the Assert tab.` });
  if (ctx.assertScripts)
    notes.push({
      level: "info",
      text: `${plural(ctx.assertScripts, "`assert` line")} with no Assert tab rule ${ctx.assertScripts === 1 ? "becomes a `pm.test` check" : "become `pm.test` checks"} in the post-response script.`,
    });
  notes.push(...ctx.varNotes("the scripts", "Bruno keeps their values outside the folder."));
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

const asPlan = (plan: ImportPlan) => ({ kind: "plan" as const, plan });

export const brunoFormat: ImportFormat = {
  id: "bruno",
  // the JSON export: items with a type, plus a version or its config
  sniff: (doc) => Array.isArray(doc.items) && !!(doc.version || doc.brunoConfig || doc.items.some((i: Any) => /^(http-request|graphql-request|folder)$/.test(i?.type))),
  read: (doc) => asPlan(importBrunoJson(doc)),
  readFolder: (name, files) => asPlan(importBrunoFolder(name, files)),
};
