/**
 * Postman Collection v2.0/v2.1 and Environment: import and export.
 * Request scripts (pre-request and tests) come along as the request's Pre-request and Post-response scripts.
 * Folder and collection auth and scripts stay on the folder or collection, and requests without auth of their own
 * inherit them, as in Postman (src/lib/inherit.ts). Export writes each request's inherited auth, headers and scripts
 * into the request instead (see ExportModal), since Postman folders have no headers.
 */
import type { Auth, AwsAuth, Collection, Environment, Example, Inherited, JwtAlg, JwtAuth, KV, OAuth2Auth, OAuth2Grant, RequestBody, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, paramsFromUrl, parseQuery, pathVarNames, pathVarsFromUrl, uid } from "../model";
import { blankJwt, blankOAuth2, DEFAULT_CALLBACK, JWT_ALGS, jwtUsesSecret, withDefaults } from "../auth";
import { AuthLoss, callbackNote, dropFilePaths, loopbackCallback, descriptionOf, requestsOf, str, type Any, type ImportPlan, type Note } from "./common";
import { isGql } from "../graphql";

const toKV = (list: Any[] | undefined): KV[] =>
  (Array.isArray(list) ? list : []).filter((x) => x && typeof x === "object").map((x) => kv(str(x.key), str(x.value), !x.disabled && x.enabled !== false));

const entry = (list: Any[] | undefined, key: string): Any => (Array.isArray(list) ? list : []).find((x) => x?.key === key);

function pick(list: Any[] | undefined, key: string): string {
  const v = entry(list, key)?.value;
  // audience and resource may be kept as an object (per request): its first text value
  if (v && typeof v === "object") return String(Object.values(v).find((x) => typeof x === "string") ?? "");
  return String(v ?? "");
}

/** A Postman flag, kept as a boolean or as "true". */
const flag = (list: Any[] | undefined, key: string) => /^true$/i.test(pick(list, key));
/** A value Postman gives a default when the key is missing (a header prefix). */
const pickOr = (list: Any[] | undefined, key: string, fallback: string) => (entry(list, key) ? pick(list, key) : fallback);

/** `scripts`: folder and collection scripts brought in; `kept`: request scripts brought in; `auth`: auth types left out */
type Seen = { scripts: number; kept: number; auth: Map<string, number>; loss: AuthLoss; callbacks: Set<string> };

const GRANTS: Record<string, OAuth2Grant> = {
  authorization_code: "authorization_code",
  authorization_code_with_pkce: "authorization_code",
  client_credentials: "client_credentials",
  password_credentials: "password",
  implicit: "implicit",
};

/** Postman's OAuth 2.0 settings; the access token it holds stays behind, voidHTTP gets its own. */
function oauth2Of(o: Any[], seen: Seen): Auth {
  const type = pick(o, "grant_type") || "authorization_code";
  const grant = GRANTS[type] ?? "authorization_code";
  if (!GRANTS[type]) seen.loss.add(`OAuth 2.0 grant \`${type}\` becomes Authorization code.`);
  const browser = grant === "authorization_code" || grant === "implicit";
  const query = /query/i.test(pick(o, "addTokenTo"));
  return {
    ...blankOAuth2(),
    grant,
    authUrl: pick(o, "authUrl"),
    tokenUrl: pick(o, "accessTokenUrl"),
    clientId: pick(o, "clientId"),
    clientSecret: pick(o, "clientSecret"),
    scope: pick(o, "scope"),
    callbackUrl: browser ? loopbackCallback(pick(o, "redirect_uri"), seen.callbacks) : DEFAULT_CALLBACK,
    pkce: type === "authorization_code_with_pkce",
    username: pick(o, "username"),
    password: pick(o, "password"),
    clientAuth: pick(o, "client_authentication") === "body" ? "body" : "header",
    audience: pick(o, "audience"),
    resource: pick(o, "resource"),
    prefix: pickOr(o, "headerPrefix", "Bearer"),
    in: query ? "query" : "header",
  };
}

function jwtOf(j: Any[], seen: Seen): Auth {
  const alg = pick(j, "algorithm") || "HS256";
  const known = (JWT_ALGS as readonly string[]).includes(alg);
  if (!known) seen.loss.add(`JWT algorithm \`${alg}\` is not supported and becomes HS256.`);
  if (!jwtUsesSecret(alg) && pick(j, "privateKey").trim())
    seen.loss.add("A JWT private key is left out: voidHTTP reads the key from a PEM file. Choose the file in the auth before sending.");
  const query = /query/i.test(pick(j, "addTokenTo"));
  const key = pick(j, "queryParamKey") || "token";
  if (query && key !== "token") seen.loss.add(`A JWT sent as the \`${key}\` query param goes as \`token\`.`);
  return {
    ...blankJwt(),
    alg: known ? (alg as JwtAlg) : "HS256",
    secret: pick(j, "secret"),
    secretBase64: flag(j, "isSecretBase64Encoded"),
    header: pick(j, "header"),
    payload: pick(j, "payload") || "{}",
    // Postman signs the payload as written: no iat or exp of its own
    claims: false,
    prefix: pickOr(j, "headerPrefix", "Bearer"),
    in: query ? "query" : "header",
  };
}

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
      return oauth2Of(a.oauth2, seen);
    case "jwt":
      return jwtOf(a.jwt, seen);
    case "digest":
      return { type: "digest", username: pick(a.digest, "username"), password: pick(a.digest, "password") };
    case "ntlm":
      return { type: "ntlm", username: pick(a.ntlm, "username"), password: pick(a.ntlm, "password"), domain: pick(a.ntlm, "domain"), workstation: pick(a.ntlm, "workstation") };
    case "awsv4":
      return {
        type: "awsv4",
        accessKey: pick(a.awsv4, "accessKey"),
        secretKey: pick(a.awsv4, "secretKey"),
        sessionToken: pick(a.awsv4, "sessionToken"),
        region: pick(a.awsv4, "region"),
        service: pick(a.awsv4, "service"),
        in: flag(a.awsv4, "addAuthDataToQuery") ? "query" : "header",
      };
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
  } else if (b.mode === "file") {
    // the path is dropped with the others (dropFilePaths); the mode stays so the person picks the file again
    body.mode = "binary";
    body.file = { path: String(b.file?.src ?? "") };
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
    // Postman's per-request settings: redirects and the certificate check
    const ppb = it.protocolProfileBehavior;
    if (ppb && typeof ppb === "object") {
      const options = {
        ...(typeof ppb.followRedirects === "boolean" && { followRedirects: ppb.followRedirects }),
        ...(typeof ppb.strictSSL === "boolean" && { insecure: !ppb.strictSSL }),
      };
      if (Object.keys(options).length) req.options = options;
    }
    const description = typeof r === "object" ? descriptionOf(r.description) : undefined;
    if (description) req.description = description;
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
  const seen: Seen = { scripts: 0, kept: 0, auth: new Map(), loss: new AuthLoss(), callbacks: new Set() };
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
  for (const [type, n] of seen.auth) notes.push({ level: "warn", text: `\`${type}\` auth on ${count(n, "item")} is left out.` });
  notes.push(...seen.loss.notes(), ...callbackNote(seen.callbacks));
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

/** Postman's `[{ key, value, type }]` list; booleans stay booleans. */
const pmList = (fields: Record<string, string | boolean>) =>
  Object.entries(fields).map(([key, value]) => ({ key, value, type: typeof value === "boolean" ? "boolean" : "string" }));

function pmAuth(a: Auth): Any {
  switch (a.type) {
    // export hands over requests with inherited auth already resolved (flattenInherited); a missing auth inherits in Postman
    case "inherit":
    case "none":
      return undefined;
    case "bearer":
      return { type: "bearer", bearer: pmList({ token: a.token }) };
    case "basic":
      return { type: "basic", basic: pmList({ username: a.username, password: a.password }) };
    case "apikey":
      return { type: "apikey", apikey: pmList({ key: a.key, value: a.value, in: a.in }) };
    case "oauth2": {
      const o = withDefaults(a) as OAuth2Auth;
      const grant = o.grant === "password" ? "password_credentials" : o.grant === "authorization_code" && o.pkce ? "authorization_code_with_pkce" : o.grant;
      const browser = o.grant === "authorization_code" || o.grant === "implicit";
      return {
        type: "oauth2",
        oauth2: pmList({
          grant_type: grant,
          ...(browser && { authUrl: o.authUrl, redirect_uri: o.callbackUrl }),
          ...(o.grant !== "implicit" && { accessTokenUrl: o.tokenUrl, clientSecret: o.clientSecret, client_authentication: o.clientAuth }),
          clientId: o.clientId,
          scope: o.scope,
          ...(o.grant === "password" && { username: o.username, password: o.password }),
          ...(o.pkce && o.grant === "authorization_code" && { challengeAlgorithm: "S256" }),
          ...(o.audience && { audience: o.audience }),
          ...(o.resource && { resource: o.resource }),
          headerPrefix: o.prefix,
          addTokenTo: o.in === "query" ? "queryParams" : "header",
        }),
      };
    }
    case "jwt": {
      // a key file stays here: Postman wants the PEM text, which is not read into an export
      const j = withDefaults(a) as JwtAuth;
      return {
        type: "jwt",
        jwt: pmList({
          algorithm: j.alg,
          ...(jwtUsesSecret(j.alg) && { secret: j.secret, isSecretBase64Encoded: j.secretBase64 }),
          payload: j.payload,
          ...(j.header.trim() && { header: j.header }),
          headerPrefix: j.prefix,
          addTokenTo: j.in === "query" ? "queryParam" : "header",
          ...(j.in === "query" && { queryParamKey: "token" }),
        }),
      };
    }
    case "digest":
      return { type: "digest", digest: pmList({ username: a.username, password: a.password }) };
    case "ntlm":
      return { type: "ntlm", ntlm: pmList({ username: a.username, password: a.password, domain: a.domain ?? "", workstation: a.workstation ?? "" }) };
    case "awsv4": {
      const w = withDefaults(a) as AwsAuth;
      return {
        type: "awsv4",
        awsv4: pmList({ accessKey: w.accessKey, secretKey: w.secretKey, region: w.region, service: w.service, sessionToken: w.sessionToken, addAuthDataToQuery: w.in === "query" }),
      };
    }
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
    case "binary":
      return { mode: "file", file: { src: b.file?.path ?? "" } };
  }
}

function pmRequest(r: Omit<RequestNode, "type" | "examples">): Any {
  const q = r.url.indexOf("?");
  const raw = r.url;
  return {
    // GraphQL: Postman's own graphql body on a POST
    method: isGql(r) ? "POST" : r.method,
    header: pmKv(r.headers),
    ...(r.description && { description: r.description }),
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
        ...((n.options?.followRedirects !== undefined || n.options?.insecure !== undefined) && {
          protocolProfileBehavior: {
            ...(n.options.followRedirects !== undefined && { followRedirects: n.options.followRedirects }),
            ...(n.options.insecure !== undefined && { strictSSL: !n.options.insecure }),
          },
        }),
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
