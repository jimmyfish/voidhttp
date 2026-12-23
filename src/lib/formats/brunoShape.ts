/**
 * Bruno's two imports read into one shape: the one of Bruno's JSON export, with every value checked here once, so
 * the conversion (bruno.ts) reads typed fields only. A `.bru` file is first read into that JSON shape.
 */
import { str, arr, asObj, isObj, type Obj } from "./common";
import { HTTP, parseBru, type BruBlock } from "./bruLang";

// ---------- one shape for both imports: Bruno's JSON export ----------

export type Row = { name: string; value: string; enabled: boolean };
export type ParamRow = Row & { type: string };
export type FieldRow = Row & { type: "file" | "text" };
export type EnvRow = Row & { secret: boolean };

/** Bruno's OAuth 2.0 settings, camelCase as the JSON export writes them (a `.bru` file uses snake_case). */
export interface BrOAuth2 {
  grantType: string;
  callbackUrl: string;
  authorizationUrl: string;
  accessTokenUrl: string;
  clientId: string;
  clientSecret: string;
  scope: string;
  username: string;
  password: string;
  credentialsPlacement: string;
  tokenPlacement: string;
  tokenQueryKey: string;
  /** none in the file: Bruno sends "Bearer" */
  tokenHeaderPrefix?: string;
  /** none in the file (or blank): Bruno's default applies */
  pkce?: boolean;
  autoFetchToken?: boolean;
}

/** Bruno's auth: the mode, and the settings of each kind it may name. */
export interface BrAuth {
  mode: string;
  bearer: { token: string };
  basic: { username: string; password: string };
  apikey: { key: string; value: string; placement: string };
  oauth2: BrOAuth2;
  digest: { username: string; password: string };
  ntlm: { username: string; password: string; domain: string };
  awsv4: { accessKeyId: string; secretAccessKey: string; sessionToken: string; region: string; service: string; profileName: string };
}

export interface BrBody {
  mode: string;
  json: string;
  text: string;
  xml: string;
  sparql: string;
  formUrlEncoded: Row[];
  multipartForm: FieldRow[];
  /** one row per file; the selected one is sent */
  file: { filePath: string; contentType: string; selected: boolean }[];
  graphql: { query: string; variables: string };
}

/** What a request shares with folder.bru and collection.bru. */
export interface BrSettings {
  headers: Row[];
  /** none on a folder or the collection: as written, it inherits */
  auth?: BrAuth;
  script: { req: string; res: string };
  vars: { req: Row[]; res: Row[] };
  tests: string;
  docs: string;
}

export interface BrRequest extends BrSettings {
  url: string;
  method: string;
  auth: BrAuth;
  params: ParamRow[];
  body: BrBody;
  assertions: Row[];
}

export interface BrRoot {
  request?: BrSettings;
  docs?: string;
}

export interface BrItem {
  type: string;
  name: string;
  seq?: number;
  request?: BrRequest;
  items?: BrItem[];
  root?: BrRoot;
}

export interface BrEnv {
  name: string;
  variables: EnvRow[];
}

// each check below runs once, on the shape of the JSON export; a .bru file is read into that shape first

const rowsOf = (list: unknown): Row[] => arr(list).map((r) => ({ name: str(r.name), value: str(r.value), enabled: r.enabled !== false }));

/** Bruno's auth: a `.bru` file's blocks (`auth:oauth2` in snake_case) or the JSON export's (camelCase, real booleans). */
function authOf(a: unknown): BrAuth {
  const auth = asObj(a);
  const o = asObj(auth.oauth2);
  const bearer = asObj(auth.bearer);
  const basic = asObj(auth.basic);
  const apikey = asObj(auth.apikey);
  const digest = asObj(auth.digest);
  const ntlm = asObj(auth.ntlm);
  const awsv4 = asObj(auth.awsv4);
  const raw = (snake: string, camel: string) => o[snake] ?? o[camel];
  const text = (snake: string, camel: string) => str(raw(snake, camel));
  /** `true` in the JSON export and "true" in a `.bru` file; undefined when missing or blank */
  const flag = (snake: string, camel: string) => {
    const v = raw(snake, camel);
    return v === undefined || v === "" ? undefined : v === true || /^true$/i.test(str(v));
  };
  const prefix = raw("token_header_prefix", "tokenHeaderPrefix");
  return {
    mode: str(auth.mode) || "none",
    bearer: { token: str(bearer.token) },
    basic: { username: str(basic.username), password: str(basic.password) },
    apikey: { key: str(apikey.key), value: str(apikey.value), placement: str(apikey.placement) },
    oauth2: {
      grantType: text("grant_type", "grantType"),
      callbackUrl: text("callback_url", "callbackUrl"),
      authorizationUrl: text("authorization_url", "authorizationUrl"),
      accessTokenUrl: text("access_token_url", "accessTokenUrl"),
      clientId: text("client_id", "clientId"),
      clientSecret: text("client_secret", "clientSecret"),
      scope: str(o.scope),
      username: str(o.username),
      password: str(o.password),
      credentialsPlacement: text("credentials_placement", "credentialsPlacement"),
      tokenPlacement: text("token_placement", "tokenPlacement"),
      tokenQueryKey: text("token_query_key", "tokenQueryKey"),
      tokenHeaderPrefix: prefix === undefined ? undefined : str(prefix),
      pkce: flag("pkce", "pkce"),
      autoFetchToken: flag("auto_fetch_token", "autoFetchToken"),
    },
    digest: { username: str(digest.username), password: str(digest.password) },
    ntlm: { username: str(ntlm.username), password: str(ntlm.password), domain: str(ntlm.domain) },
    awsv4: {
      accessKeyId: str(awsv4.accessKeyId),
      secretAccessKey: str(awsv4.secretAccessKey),
      sessionToken: str(awsv4.sessionToken),
      region: str(awsv4.region),
      service: str(awsv4.service),
      profileName: str(awsv4.profileName),
    },
  };
}

function settingsFrom(x: Obj): BrSettings {
  const script = asObj(x.script);
  const vars = asObj(x.vars);
  return {
    headers: rowsOf(x.headers),
    auth: x.auth ? authOf(x.auth) : undefined,
    script: { req: str(script.req), res: str(script.res) },
    vars: { req: rowsOf(vars.req), res: rowsOf(vars.res) },
    tests: str(x.tests),
    docs: str(x.docs),
  };
}

function bodyFrom(b: unknown): BrBody {
  const obj = asObj(b);
  const graphql = asObj(obj.graphql);
  return {
    mode: str(obj.mode),
    json: str(obj.json),
    text: str(obj.text),
    xml: str(obj.xml),
    sparql: str(obj.sparql),
    formUrlEncoded: rowsOf(obj.formUrlEncoded),
    multipartForm: arr(obj.multipartForm).map((f) => ({
      name: str(f.name),
      value: f.type === "file" ? str(Array.isArray(f.value) ? f.value[0] : f.value) : str(f.value),
      enabled: f.enabled !== false,
      type: f.type === "file" ? "file" : "text",
    })),
    file: arr(obj.file).map((f) => ({ filePath: str(f.filePath), contentType: str(f.contentType), selected: f.selected !== false })),
    graphql: { query: str(graphql.query), variables: str(graphql.variables) },
  };
}

export function requestFrom(x: unknown): BrRequest {
  const obj = asObj(x);
  return {
    ...settingsFrom(obj),
    url: str(obj.url),
    method: str(obj.method),
    auth: authOf(obj.auth),
    params: arr(obj.params ?? obj.query).map((p) => ({ name: str(p.name), value: str(p.value), enabled: p.enabled !== false, type: str(p.type ?? "query") })),
    body: bodyFrom(obj.body ?? { mode: "none" }),
    assertions: rowsOf(obj.assertions),
  };
}

export const rootFrom = (x: unknown): BrRoot => {
  const obj = asObj(x);
  return { request: isObj(obj.request) ? settingsFrom(obj.request) : undefined, docs: obj.docs == null ? undefined : str(obj.docs) };
};

// ---------- .bru files into that shape ----------

export const entriesOf = (b: BruBlock | undefined): Row[] => (b?.entries ?? []).map((e) => ({ name: e.key, value: e.value, enabled: e.enabled }));
const dictOf = (b: BruBlock | undefined): Record<string, string> => Object.fromEntries((b?.entries ?? []).filter((e) => e.enabled).map((e) => [e.key, e.value]));

/** Request-level settings that also sit in folder.bru and collection.bru, as the JSON export writes them. */
function settingsOf(blocks: BruBlock[], authMode: string | undefined): Obj {
  const get = (n: string) => blocks.find((b) => b.name === n);
  const auth: Obj = { mode: authMode ?? "none" };
  for (const m of ["bearer", "basic", "apikey", "oauth2", "digest", "awsv4", "ntlm"]) {
    const b = get(`auth:${m}`);
    if (b) auth[m] = dictOf(b);
  }
  return {
    headers: entriesOf(get("headers")),
    auth,
    script: { req: get("script:pre-request")?.text, res: get("script:post-response")?.text },
    vars: { req: entriesOf(get("vars:pre-request")), res: entriesOf(get("vars:post-response")) },
    tests: get("tests")?.text,
    docs: get("docs")?.text,
  };
}

/** A request `.bru` file; null when it holds no request; `type: "other"` for a gRPC or WebSocket request. */
export function bruItem(src: string, fallback: string): BrItem | null {
  const blocks = parseBru(src);
  const get = (n: string) => blocks.find((b) => b.name === n);
  const meta = dictOf(get("meta"));
  const name = meta.name || fallback;
  const seq = Number(meta.seq) || undefined;
  const mb = blocks.find((b) => HTTP.includes(b.name));
  if (!mb) return blocks.some((b) => b.name === "grpc" || b.name === "ws" || b.name === "websocket") ? { type: "other", name, seq } : null;
  const m = dictOf(mb);
  const multipart = entriesOf(get("body:multipart-form")).map((r) => {
    const f = /^@file\((.*)\)$/.exec(r.value);
    return f ? { ...r, type: "file", value: f[1].split("|")[0] } : { ...r, type: "text" };
  });
  return {
    type: meta.type === "graphql" ? "graphql-request" : "http-request",
    name,
    seq,
    request: requestFrom({
      ...settingsOf(blocks, m.auth),
      url: m.url ?? "",
      method: mb.name.toUpperCase(),
      params: [...entriesOf(get("params:query") ?? get("query")).map((r) => ({ ...r, type: "query" })), ...entriesOf(get("params:path")).map((r) => ({ ...r, type: "path" }))],
      body: {
        mode: m.body ?? "none",
        json: get("body:json")?.text,
        text: get("body:text")?.text,
        xml: get("body:xml")?.text,
        sparql: get("body:sparql")?.text,
        formUrlEncoded: entriesOf(get("body:form-urlencoded")),
        multipartForm: multipart,
        // body:file { file: @file(path) @contentType(type) }, one row per file, the enabled one is sent
        file: entriesOf(get("body:file")).map((r) => ({
          filePath: /@file\(([^)]*)\)/.exec(r.value)?.[1] ?? "",
          contentType: /@contentType\(([^)]*)\)/.exec(r.value)?.[1] ?? "",
          selected: r.enabled,
        })),
        graphql: { query: get("body:graphql")?.text ?? "", variables: get("body:graphql:vars")?.text ?? "" },
      },
      assertions: entriesOf(get("assert")),
    }),
  };
}

/** folder.bru or collection.bru: a name and order, plus settings for the requests below. */
export function bruRoot(src: string): { name?: string; seq?: number; root: BrRoot } {
  const blocks = parseBru(src);
  const meta = dictOf(blocks.find((b) => b.name === "meta"));
  const auth = dictOf(blocks.find((b) => b.name === "auth"));
  // a folder with no auth of its own passes on the one above
  const s = settingsOf(blocks, auth.mode ?? "inherit");
  return { name: meta.name, seq: Number(meta.seq) || undefined, root: rootFrom({ request: s, docs: s.docs }) };
}
