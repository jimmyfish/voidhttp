/**
 * Hoppscotch: import of collection exports (one collection or a list, REST or GraphQL) and environment exports.
 * `<<variable>>` references become `{{variable}}`; `pw.*` scripts are rewritten to `pm.*`; collection and folder
 * auth and headers stay where they are, and requests set to inherit take them (src/lib/inherit.ts).
 */
import type { Auth, Collection, Environment, Example, Inherited, KV, MultipartField, OAuth2Grant, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, pathVarsFromUrl, uid } from "../model";
import { blankJwt, blankOAuth2, DEFAULT_CALLBACK } from "../auth";
import { plural } from "../text";
import { arr, dropFilePaths, descriptionOf, grantOf, ImportTally, jwtAlgOf, requestsOf, str, type Any, type ImportFormat, type ImportPlan, type Note } from "./common";
import { collectionLevel, exampleFrom, mergeQuery, reqVarLines, rewriter, scriptsOf, scriptTag } from "./build";
import { pwToPm } from "./scripts";

class Ctx extends ImportTally {
  /** `<<name>>` references rewritten */
  vars = 0;
  /** binary bodies, which come without their file */
  binary = 0;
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

const GRANTS: Record<string, OAuth2Grant> = {
  AUTHORIZATION_CODE: "authorization_code",
  CLIENT_CREDENTIALS: "client_credentials",
  PASSWORD: "password",
  IMPLICIT: "implicit",
};

/** Hoppscotch's OAuth 2.0: `grantTypeInfo` in newer exports, a PKCE authorization code in older ones. The token stays behind. */
function oauth2Of(a: Any, ctx: Ctx): Auth {
  const g: Any = a.grantTypeInfo && typeof a.grantTypeInfo === "object" ? a.grantTypeInfo : undefined;
  const grant = grantOf(str(g?.grantType), GRANTS, ctx);
  const query = /query/i.test(str(a.addTo));
  // Hoppscotch's sign-in comes back to its own page; voidHTTP listens on this computer
  if (grant === "authorization_code" || grant === "implicit")
    ctx.lose(`An OAuth 2.0 sign-in comes back to \`${DEFAULT_CALLBACK}\` instead of Hoppscotch's page. Allow it at the provider.`);
  if (!g)
    // older exports: authorization code with PKCE, no secret
    return { ...blankOAuth2(), authUrl: v(a.authURL, ctx), tokenUrl: v(a.accessTokenURL, ctx), clientId: v(a.clientID, ctx), scope: v(a.scope, ctx), in: query ? "query" : "header" };
  // client credentials and password keep the token URL in authEndpoint
  const tokenUrl = grant === "authorization_code" ? g.tokenEndpoint : (g.tokenEndpoint ?? g.authEndpoint);
  return {
    ...blankOAuth2(),
    grant,
    authUrl: grant === "authorization_code" || grant === "implicit" ? v(g.authEndpoint, ctx) : "",
    tokenUrl: v(tokenUrl, ctx),
    clientId: v(g.clientID, ctx),
    clientSecret: v(g.clientSecret, ctx),
    scope: v(g.scopes, ctx),
    callbackUrl: DEFAULT_CALLBACK,
    pkce: grant === "authorization_code" && g.isPKCE === true,
    username: v(g.username, ctx),
    password: v(g.password, ctx),
    clientAuth: g.clientAuthentication === "AS_BASIC_AUTH_HEADERS" ? "header" : "body",
    in: query ? "query" : "header",
  };
}

function jwtOf(a: Any, ctx: Ctx): Auth {
  const alg = jwtAlgOf(str(a.algorithm) || "HS256", str(a.privateKey), ctx);
  const query = /query/i.test(str(a.addTo));
  const key = str(a.paramName) || "token";
  if (query && key !== "token") ctx.lose(`A JWT sent as the \`${key}\` query param goes as \`token\`.`);
  return {
    ...blankJwt(),
    alg,
    secret: v(a.secret, ctx),
    secretBase64: a.isSecretBase64Encoded === true,
    header: v(a.jwtHeaders, ctx),
    payload: v(a.payload, ctx) || "{}",
    // Hoppscotch signs the payload as written: no iat or exp of its own
    claims: false,
    prefix: a.headerPrefix === undefined ? "Bearer" : v(a.headerPrefix, ctx),
    in: query ? "query" : "header",
  };
}

/** undefined: inherit from the collection or folder above */
function convertAuth(a: Any, ctx: Ctx): Auth | undefined {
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
      return oauth2Of(a, ctx);
    case "jwt":
      return jwtOf(a, ctx);
    case "digest":
      return { type: "digest", username: v(a.username, ctx), password: v(a.password, ctx) };
    case "aws-signature":
      return {
        type: "awsv4",
        accessKey: v(a.accessKey, ctx),
        secretKey: v(a.secretKey, ctx),
        sessionToken: v(a.serviceToken, ctx),
        region: v(a.region, ctx),
        service: v(a.serviceName, ctx),
        in: /query/i.test(str(a.addTo)) ? "query" : "header",
      };
    default:
      ctx.skipAuth(type);
      return { type: "none" };
  }
}

const pickAuth = (a: Any, ctx: Ctx): Auth => convertAuth(a, ctx) ?? { type: "inherit" };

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
  // Hoppscotch keeps the file in the browser, not a path: the body comes in as binary with no file yet
  if (type.includes("octet-stream")) {
    ctx.binary++;
    return { ...body, mode: "binary" };
  }
  const raw = v(b.body, ctx);
  return { ...body, mode: type.includes("json") ? "json" : type.includes("xml") ? "xml" : "text", raw };
}

function examplesOf(responses: unknown, req: RequestNode, ctx: Ctx): Example[] {
  if (!responses || typeof responses !== "object") return [];
  return Object.values(responses as Record<string, Any>)
    .filter((r) => r && typeof r === "object")
    .map((r) =>
      exampleFrom(req, {
        name: str(r.name) || `${r.code ?? ""} ${r.status ?? ""}`.trim() || "Example",
        status: Number(r.code ?? 0) || 0,
        statusText: str(r.status),
        headers: arr(r.headers).map((h) => ({ key: v(h.key, ctx), value: v(h.value, ctx) })),
        body: str(r.body),
        elapsedMs: 0,
      }),
    );
}

function convertRequest(r: Any, ctx: Ctx): RequestNode {
  const node = convertRequestOnly(r, ctx);
  const description = descriptionOf(r.description);
  return description ? { ...node, description } : node;
}

function convertRequestOnly(r: Any, ctx: Ctx): RequestNode {
  const headers = rows(r.headers, ctx);
  const auth = pickAuth(r.auth, ctx);
  // a GraphQL collection's request: a url, a query and its variables
  if (typeof r.query === "string" && r.endpoint === undefined) {
    const req = newRequest({ name: str(r.name) || "Request", method: "GQL", url: v(r.url, ctx), headers, auth });
    req.gql = { query: v(r.query, ctx), variables: v(r.variables, ctx) };
    return { type: "request", ...req };
  }
  const { url, params } = mergeQuery(v(r.endpoint, ctx), rows(r.params, ctx));
  const body = convertBody(r.body, ctx);
  const req = newRequest({ name: str(r.name) || "Request", method: str(r.method).toUpperCase() || "GET", url, headers, auth, body });
  req.params = params;
  const pathVars = pathVarsFromUrl(url);
  if (pathVars) req.pathVars = pathVars;
  // request variables: voidHTTP has none, so they are set by the pre-request script
  const reqVars = rows(r.requestVariables, ctx).filter((x) => x.key);
  ctx.reqVars += reqVars.length;
  const code = rewriter(pwToPm, ctx);
  const pre = [reqVarLines(reqVars), code(str(r.preRequestScript))].filter((s) => s.trim()).join("\n\n");
  const post = code(str(r.testScript));
  const scripts = ctx.countScripts(scriptsOf(pre, post));
  if (scripts) req.scripts = scripts;
  ctx.tag(req.id, scriptTag(pre, post) || (body.mode === "multipart" ? "multipart" : ""));
  const node: RequestNode = { type: "request", ...req };
  const examples = examplesOf(r.responses, node, ctx);
  return examples.length ? { ...node, examples } : node;
}

/** A collection's or folder's auth and headers, kept on it for the requests below to inherit. */
function levelOf(c: Any, ctx: Ctx): Inherited {
  const auth = convertAuth(c.auth, ctx);
  const headers = rows(c.headers, ctx).filter((h) => h.key);
  return { ...(auth && { auth }), ...(headers.length && { headers }) };
}

/** The folders and requests in a collection or folder. */
function convertFolder(c: Any, ctx: Ctx, depth: number): TreeNode[] {
  if (depth > 64) return [];
  return [
    ...arr(c.folders).map((f): TreeNode => ({ type: "folder", id: uid(), name: str(f.name) || "Folder", ...levelOf(f, ctx), children: convertFolder(f, ctx, depth + 1) })),
    ...arr(c.requests).map((r) => convertRequest(r, ctx)),
  ];
}

/** A collection's own variables (newer exports): the initial value, a secret one empty. */
function varsOf(list: unknown, ctx: Ctx): KV[] {
  return arr(list)
    .filter((x) => str(x.key))
    .map((x) => {
      if (x.secret) ctx.secrets++;
      return kv(str(x.key), x.secret ? "" : v(x.initialValue ?? x.value ?? x.currentValue, ctx), true);
    });
}

const SECRETS_WHY = "Hoppscotch does not export their values.";

export function importHoppscotch(doc: Any): ImportPlan {
  const ctx = new Ctx();
  const list = Array.isArray(doc) ? arr(doc) : [doc];
  const collections: Collection[] = list.map((c) => {
    const variables = varsOf(c.variables, ctx);
    const level = collectionLevel(levelOf(c, ctx));
    const children = convertFolder(c, ctx, 0);
    return { id: uid(), name: str(c.name) || "Hoppscotch collection", ...level, children, variables };
  });
  const files = dropFilePaths(collections);
  const notes: Note[] = [];
  const rewritten = ctx.rewrites.note("pw");
  if (rewritten) notes.push({ level: "warn", text: rewritten });
  notes.push(...files.notes, ...ctx.scriptNotes(["folder", "folders"]), ...ctx.authNotes());
  if (ctx.binary) notes.push({ level: "warn", text: `${plural(ctx.binary, "binary body", "binary bodies")} came in without ${ctx.binary === 1 ? "its file" : "their files"}: Hoppscotch exports don't carry them. Choose the file in Body before sending.` });
  if (ctx.vars) notes.push({ level: "info", text: "`<<variable>>` references become `{{variable}}`." });
  notes.push(...ctx.varNotes("the pre-request script", SECRETS_WHY));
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
  const ctx = new Ctx();
  const environments: Environment[] = (Array.isArray(doc) ? arr(doc) : [doc]).map((e) => ({ id: uid(), name: str(e.name) || "Environment", variables: varsOf(e.variables, ctx) }));
  const notes: Note[] = [];
  if (ctx.vars) notes.push({ level: "info", text: "`<<variable>>` references become `{{variable}}`." });
  notes.push(...ctx.varNotes("the pre-request script", SECRETS_WHY));
  return {
    format: "hoppscotch-env",
    label: "Hoppscotch environment",
    detail: environments.length === 1 ? `${environments[0].name} · ${plural(environments[0].variables.length, "variable")}` : plural(environments.length, "environment"),
    collections: [],
    environments,
    notes,
  };
}

// ---------- detection ----------

/** Hoppscotch exports one collection or environment, or a list of them. */
const listOf = (doc: Any): Any[] => (Array.isArray(doc) ? doc : [doc]);

/** Collections: folders and requests. */
export const hoppscotchFormat: ImportFormat = {
  id: "hoppscotch",
  sniff: (doc) => {
    const list = listOf(doc);
    return list.length > 0 && list.every((x) => x && typeof x === "object" && (Array.isArray(x.requests) || Array.isArray(x.folders)));
  },
  read: (doc) => ({ kind: "plan", plan: importHoppscotch(doc) }),
};

/** Environments: a name and variables. Loose enough to match other files, so it is tried last. */
export const hoppscotchEnvFormat: ImportFormat = {
  id: "hoppscotch-env",
  sniff: (doc) => {
    const list = listOf(doc);
    return list.length > 0 && list.every((x) => x && typeof x === "object" && typeof x.name === "string" && Array.isArray(x.variables));
  },
  read: (doc) => ({ kind: "plan", plan: importHoppscotchEnv(doc) }),
};
