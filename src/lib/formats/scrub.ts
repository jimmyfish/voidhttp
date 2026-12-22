/**
 * Secrets on export: "Blank" empties literal tokens and passwords in requests, levels and variables, and finds the
 * variables a request uses as a credential, whatever they are called. `{{variables}}` stay; their values go instead.
 */
import type { Auth, Collection, Environment, Inherited, KV, RequestDef, TreeNode } from "../../types";
import { looksJson, scanComment, scanString, scanVar } from "../jsonc";
import { isSecretKey, scrubEchoes, scrubGrpcEchoes, sentSecrets } from "../mask";
import { kv, newRequest, parseQuery, urlWithParams } from "../model";
import { isVarRef, VAR_RE, varNamesIn } from "../vars";
import { mapCollection, requestsOf } from "./common";

// ---------- secrets on export ----------

const blankKv = (rows: KV[]) => rows.map((r) => ({ ...r, value: "" }));
export const blankSecretKv = <T extends KV>(rows: T[]) => rows.map((r) => (isSecretKey(r.key) && !isVarRef(r.value) ? { ...r, value: "" } : r));

/** Rust's `str::trim`: Unicode white space at both ends, U+0085 included (JS `\s` leaves it). */
function rustTrim(s: string): string {
  const ws = (c: string) => /\s/.test(c) || c === "\u0085";
  let a = 0;
  let b = s.length;
  while (a < b && ws(s[a])) a++;
  while (b > a && ws(s[b - 1])) b--;
  return s.slice(a, b);
}

/**
 * The URL as the sender parses it (`normalize_url`: trim, `http://` when there is no "://", then WHATWG parsing),
 * with each `{{variable}}` held by a placeholder so templates parse too. Null when it does not parse.
 */
function parseTemplateUrl(url: string): { u: URL; back: (s: string) => string } | null {
  const vars: string[] = [];
  const tag = Math.random().toString(36).slice(2, 8); // a placeholder no real password will spell
  const held = url.replace(VAR_RE, (m) => `zq${tag}v${vars.push(m) - 1}zq`);
  const t = rustTrim(held);
  try {
    const u = new URL(t.includes("://") ? t : `http://${t}`);
    return { u, back: (s: string) => s.replace(new RegExp(`zq${tag}v(\\d+)zq`, "g"), (_, i: string) => vars[Number(i)] ?? "") };
  } catch {
    return null;
  }
}

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * The user-info of a URL template the parser refuses until its variables are filled in (`{{host}}:{{port}}`,
 * `[{{ip}}]`): the authority after the first "//" runs to the next "/", "?", "#" or "\", and its user-info to the last "@".
 */
function userinfoByScan(url: string): { head: string; info: string; tail: string } | null {
  const t = rustTrim(url.replace(/[\t\n\r]/g, ""));
  // with no "://" the sender puts http:// in front, so the authority starts at the beginning
  const scheme = t.indexOf("://");
  let start = scheme === -1 ? 0 : scheme + 1;
  while (start < t.length && (t[start] === "/" || t[start] === "\\")) start++;
  let end = start;
  while (end < t.length && !"/?#\\".includes(t[end])) end++;
  const at = t.lastIndexOf("@", end - 1);
  return at < start ? null : { head: t.slice(0, start), info: t.slice(start, at), tail: t.slice(at + 1) };
}

/** The user name and password the sender would put in Basic auth for this URL, `{{variables}}` as written. */
function credentialsOf(url: string): { user: string; pass: string } | null {
  const p = parseTemplateUrl(url);
  if (p) return p.u.username || p.u.password ? { user: p.back(decode(p.u.username)), pass: p.back(decode(p.u.password)) } : null;
  const scan = userinfoByScan(url);
  if (!scan) return null;
  const colon = scan.info.indexOf(":");
  return colon === -1 ? { user: scan.info, pass: "" } : { user: scan.info.slice(0, colon), pass: scan.info.slice(colon + 1) };
}

/**
 * Whether a password leaves the user name as the credential itself: none, blank, a documented placeholder
 * (`x-oauth-basic`, `X`, `api_token`), or only `{{variables}}`, which may well be empty once filled in.
 */
const userIsKey = (pass: string) => !pass.trim() || onlyVars(pass) || DUMMY_PASSWORD.test(pass);

// placeholder passwords services document for "API key as the user name": GitHub x-oauth-basic, Freshdesk and
// BambooHR "X", Toggl api_token; any literal of three characters or fewer is read the same way
const DUMMY_PASSWORD = /^\s*(x-oauth-basic|api_token|\S{1,3})\s*$/i;

/** Only `{{variable}}` references (and white space): a template whose values are emptied instead. */
const onlyVars = (s: string) => /^\s*(\{\{[^{}]*\}\}\s*)+$/.test(s);

/** What stays of a user name and password: a literal password goes, and so does a user name that stands alone as a token. */
function keptCredentials(user: string, pass: string): { user: string; pass: string } | null {
  const passLiteral = !!pass.trim() && !onlyVars(pass);
  const userIsToken = !!user && !onlyVars(user) && userIsKey(pass);
  if (!passLiteral && !userIsToken) return null;
  return { user: userIsToken ? "" : user, pass: passLiteral ? "" : pass };
}

/**
 * The URL with literal credentials in its user-info emptied: the password of `user:pass@`, and a user name that
 * stands alone as a token (`token@`, `token:@`, `token:x-oauth-basic@`). `{{variables}}` stay; their values are emptied
 * instead. A URL without credentials comes back exactly as it was.
 */
export function stripUserinfo(url: string): string {
  const cred = credentialsOf(url);
  const kept = cred && keptCredentials(cred.user, cred.pass);
  if (!kept) return url;
  const p = url.includes("://") ? parseTemplateUrl(url) : null; // without a scheme the text is kept as written
  if (p) {
    p.u.username = kept.user ? p.u.username : "";
    p.u.password = kept.pass ? p.u.password : "";
    return p.back(p.u.href);
  }
  const scan = userinfoByScan(url);
  if (!scan) return url;
  const info = kept.user + (kept.pass ? `:${kept.pass}` : "");
  return scan.head + (info ? `${info}@` : "") + scan.tail;
}

/** A variable value is read as an address when it has a scheme or starts with `user:pass@`, so `alice@example.com` stays a value. */
const addressLike = (v: string) => v.includes("://") || SCHEMELESS_ADDRESS.test(v);

// `user:pass@host` with no scheme, where the host really is one (a dotted name, an IP or [IPv6], localhost, name:port,
// a {{variable}}, or a Go DSN tcp(...)), up to a path, a DSN separator (; ,) or the end: `acct:alice@example.com` or `nginx:1.25@sha256:…` are not
const SCHEMELESS_ADDRESS =
  /^\s*(?!(?:mailto|smtp|sips?|tel|xmpp|news|urn|data|acct|cid|mid|tag|im|pres):)[^\s/?#@:]+:[^\s/?#@]*@(?:\{\{|\w+\(|(?:localhost|[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+\.?|\[[0-9A-Fa-f:.]+\]|[\p{L}\p{N}_-]+(?=:\d))(?::\d+)?(?=[/?#;,]|\s*$))/iu;

/**
 * A variable value on "Blank": an address loses its user-info password and its secret query params (as a request
 * URL does), a JSON value loses its secret fields; anything else is kept.
 */
function scrubVarValue(v: string): string {
  if (looksJson(v)) return blankSecretJson(v);
  if (/^\s*</.test(v)) return blankSecretXml(v);
  // an address, whole or built from other variables ({{base}}/v1?api_key=…), with or without a scheme
  return scrubQuery(addressLike(v) ? stripUserinfo(v) : v);
}

/** The URL with the values of its secret-looking query params emptied; `{{variables}}` stay. Unchanged when there are none. */
function scrubQuery(url: string): string {
  const params = parseQuery(url);
  const hit = params.some((p) => isSecretKey(p.key) && p.value && !isVarRef(p.value));
  return hit ? urlWithParams(url, params.map((p) => kv(p.key, isSecretKey(p.key) && !isVarRef(p.value) ? "" : p.value))) : url;
}

/** Basic auth with what stays of it: a literal password goes, and a user name that stands alone as a token. */
function basicKept(a: Extract<Auth, { type: "basic" }>): Auth {
  const kept = keptCredentials(a.username, a.password);
  return kept ? { ...a, username: kept.user, password: kept.pass } : a;
}

/** An auth with its literal secrets emptied; `{{variables}}` stay. User names, client ids and access key ids stay. */
function scrubAuth(a: Auth): Auth {
  const blank = (v: string | undefined) => (isVarRef(String(v ?? "")) ? (v as string) : "");
  switch (a.type) {
    case "bearer":
      return isVarRef(a.token) ? a : { ...a, token: "" };
    case "basic":
      return basicKept(a); // same rule as user-info: `sk_live_…:` is the key itself
    case "apikey":
      return isVarRef(a.value) ? a : { ...a, value: "" };
    case "oauth2":
      return { ...a, clientSecret: blank(a.clientSecret), password: blank(a.password) };
    case "jwt":
      // the claims are JSON: their secret-looking fields go like a body's
      return { ...a, secret: blank(a.secret), payload: blankSecretJson(a.payload ?? "") };
    case "digest":
    case "ntlm":
      return { ...a, password: blank(a.password) };
    case "awsv4":
      return { ...a, secretKey: blank(a.secretKey), sessionToken: blank(a.sessionToken) };
    default:
      return a;
  }
}

const blankLit = (v: string) => (isVarRef(v) ? v : "");

const scrubWillPayload = (p: string, json: boolean) =>
  !p ? p : json || looksJson(p) ? blankSecretJson(p) : /^\s*</.test(p) ? blankSecretXml(p) : scrubVarValue(p);

/** Literal tokens and passwords in a request are emptied; `{{variables}}` stay. */
export function scrubRequest<T extends RequestDef>(r: T): T {
  const auth = scrubAuth(r.auth);
  const params = blankSecretKv(r.params);
  // the URL carries its own query, which the table may not list in full: its secret params are emptied there
  const rebuilt = scrubQuery(r.url);
  // a password in the URL itself (https://user:pass@host) goes too
  const url = stripUserinfo(rebuilt);
  return {
    ...r,
    url,
    auth,
    headers: blankSecretKv(r.headers),
    params,
    ...(r.pathVars && { pathVars: blankSecretKv(r.pathVars) }),
    body: {
      ...r.body,
      raw:
        r.body.mode === "json" || (r.body.mode === "text" && looksJson(r.body.raw))
          ? blankSecretJson(r.body.raw)
          : r.body.mode === "xml"
            ? blankSecretXml(r.body.raw)
            : r.body.mode === "text"
              ? r.body.raw
              : blankSecretXml(blankSecretJson(r.body.raw)), // text a form or no-body request keeps from an earlier mode
      form: blankSecretKv(r.body.form),
      multipart: blankSecretKv(r.body.multipart),
    },
    // GraphQL variables are a JSON body of their own
    ...(r.gql && {
      gql: {
        ...r.gql,
        variables: blankSecretJson(r.gql.variables),
        // a subscription's connection payload often carries the token
        ...(r.gql.sub?.payload && { sub: { ...r.gql.sub, payload: blankSecretJson(r.gql.sub.payload) } }),
      },
    }),
    ...(r.kafka && {
      kafka: {
        ...r.kafka,
        password: blankLit(r.kafka.password),
      },
    }),
    ...(r.mqtt && {
      mqtt: {
        ...r.mqtt,
        password: blankLit(r.mqtt.password),
        will: {
          ...r.mqtt.will,
          payload: scrubWillPayload(r.mqtt.will.payload, r.mqtt.will.json),
        },
      },
    }),
    ...(r.pubsub && {
      pubsub: {
        ...r.pubsub,
        token: blankLit(r.pubsub.token),
        keyFile: blankLit(r.pubsub.keyFile),
        adcFile: blankLit(r.pubsub.adcFile),
      },
    }),
    ...(r.sio && {
      sio: {
        ...r.sio,
        auth: blankSecretJson(r.sio.auth),
      },
    }),
  };
}

/**
 * A JSON body with the string values of secret-looking fields emptied, and every string inside an array or object
 * held by such a field. One pass over the text, so bodies the editor allows but JSON.parse refuses (comments,
 * unquoted `{{vars}}`) are covered, everything else keeps its exact text, and the time stays linear.
 */
function blankSecretJson(raw: string, onSecretRef?: (ref: string) => void): string {
  const n = raw.length;
  const skipBlank = (i: number) => {
    while (i < n) {
      if (/\s/.test(raw[i])) i++;
      else {
        const end = scanComment(raw, i);
        if (end > i) i = end;
        else break;
      }
    }
    return i;
  };
  let out = "";
  let i = 0;
  let depth = 0;
  let secretFrom = -1; // depth of the array or object a secret field holds; -1 outside one
  let secretName = ""; // that field's name
  let key: string | null = null; // the field whose value comes next
  while (i < n) {
    const c = raw[i];
    if (c === '"') {
      const end = scanString(raw, i, false);
      const after = skipBlank(end);
      if (raw[after] === ":") {
        key = raw.slice(i + 1, end - 1);
        out += raw.slice(i, after + 1);
        i = after + 1;
        continue;
      }
      const value = raw.slice(i + 1, end - 1);
      const secret = secretFrom >= 0 || (key !== null && isSecretKey(key));
      if (secret && value) onSecretRef?.(value);
      out += secret && value && !isVarRef(value) ? '""' : raw.slice(i, end);
      key = null;
      i = end;
      continue;
    }
    // an unquoted {{variable}} (the editor allows them): reported when it sits under a secret field
    const vEnd = scanVar(raw, i);
    if (vEnd > i) {
      const ref = raw.slice(i, vEnd);
      if (secretFrom >= 0 || (key !== null && isSecretKey(key))) onSecretRef?.(ref);
      out += ref;
      key = null;
      i = vEnd;
      continue;
    }
    // a number under a secret field (a pin, a cvv); "token" names are left alone, since those are mostly counts
    const numberOwner = key !== null && isSecretKey(key) ? key : secretFrom >= 0 ? secretName : null;
    if ((c === "-" || (c >= "0" && c <= "9")) && numberOwner !== null && !/token/i.test(numberOwner)) {
      let j = i + 1;
      while (j < n && /[\d.eE+-]/.test(raw[j])) j++;
      out += '""';
      key = null;
      i = j;
      continue;
    }
    const cEnd = scanComment(raw, i);
    if (cEnd > i) {
      out += raw.slice(i, cEnd);
      i = cEnd;
      continue;
    }
    if (c === "{" || c === "[") {
      if (secretFrom < 0 && key !== null && isSecretKey(key)) {
        secretFrom = depth;
        secretName = key;
      }
      depth++;
      key = null;
    } else if (c === "}" || c === "]") {
      depth--;
      if (depth === secretFrom) secretFrom = -1;
    } else if (c === ",") key = null;
    out += c;
    i++;
  }
  return out;
}

/** An XML body with the text of secret-looking elements (`<password>`, `<ns:apiKey>`) emptied. */
/** Each secret-looking XML element (`<password>`, `<ns:apiKey>`) with the content up to its closing tag. */
function* secretXmlElements(raw: string): Generator<{ open: string; tag: string; from: number; to: number; inner: string }> {
  // every closing tag, by exact name, in order: `</token>` is not `</tokenType>`
  const closes = new Map<string, number[]>();
  for (const m of raw.matchAll(/<\/([A-Za-z_][\w:.-]*)\s*>/g)) {
    const list = closes.get(m[1]) ?? [];
    list.push(m.index!);
    closes.set(m[1], list);
  }
  const next = new Map<string, number>(); // per tag, the first closing tag not yet passed
  const OPEN = /<([A-Za-z_][\w:.-]*)(\s[^<>]*)?>/g;
  for (let m = OPEN.exec(raw); m; m = OPEN.exec(raw)) {
    const tag = m[1];
    if (!isSecretKey(tag.split(":").pop() ?? tag)) continue;
    const from = m.index + m[0].length;
    const list = closes.get(tag) ?? [];
    let k = next.get(tag) ?? 0;
    while (k < list.length && list[k] < from) k++;
    next.set(tag, k);
    if (k === list.length) continue;
    const close = list[k];
    yield { open: m[0], tag, from, to: close, inner: raw.slice(from, close) };
    OPEN.lastIndex = close;
  }
}


/** An XML body with the content of secret-looking elements emptied, whatever it holds (text, CDATA, comments, child elements). */
function blankSecretXml(raw: string): string {
  let out = "";
  let at = 0;
  for (const el of secretXmlElements(raw)) {
    if (!el.inner.trim() || isVarRef(el.inner.trim())) continue;
    out += raw.slice(at, el.from);
    at = el.to;
  }
  return out + raw.slice(at);
}

/** Shorter pieces are left: emptying every "id" or "1" from a message would wreck it, and they carry no real secret. */
const MIN_SECRET_PIECE = 4;

/**
 * The values of the variables "Blank" treats as credentials (secret-looking names, and the ones `used` names),
 * as they may sit filled in inside a saved gRPC call. A value built from other variables (`Bearer {{t}}`) gives
 * its literal parts; the variables it uses are credentials too, so their values are in the list. Longest first,
 * so a shorter value never splits a longer one before it is replaced.
 */
function credentialValues(used: Set<string>, ...lists: KV[][]): string[] {
  const out = new Set<string>();
  for (const v of lists.flat()) {
    if (!used.has(v.key) && !isSecretKey(v.key)) continue;
    for (const piece of String(v.value ?? "").split(/\{\{[^{}]*\}\}/)) {
      for (const p of [piece, piece.trim()]) if (p.length >= MIN_SECRET_PIECE) out.add(p);
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** `secrets`: credential values to empty from saved gRPC calls, whose sent messages hold variables filled in. */
/** A collection's or folder's auth and headers as a request, so the rules for a request's credentials apply to them too. */
function levelAsRequest(l: Inherited): RequestDef {
  return newRequest({ auth: l.auth ?? { type: "none" }, headers: l.headers ?? [] });
}

/** The auth and headers a collection or folder hands down, with literal credentials emptied like a request's. */
function scrubLevel(l: Inherited): Inherited {
  if (!l.auth && !l.headers) return {};
  const r = scrubRequest(levelAsRequest(l));
  return { ...(l.auth && { auth: r.auth }), ...(l.headers && { headers: r.headers }) };
}

/** Every collection and folder level of a collection that hands down auth or headers. */
function levelsOf(c: Collection): Inherited[] {
  const walk = (nodes: TreeNode[]): Inherited[] => nodes.flatMap((n) => (n.type === "folder" ? [n, ...walk(n.children)] : []));
  return [c, ...walk(c.children)].filter((l) => l.auth || l.headers?.length);
}

/** A collection with its levels, requests and examples scrubbed. */
function scrubTree(c: Collection, secrets: string[]): Collection {
  return mapCollection(c, {
    level: (l) => ({ ...l, ...scrubLevel(l) }),
    request: scrubRequest,
    example: (e) => {
      const request = scrubRequest(e.request);
      // the response URL is the one sent, with variables filled in: the scrubbed template replaces it,
      // and its secrets are emptied wherever the server echoed them (Link headers, a "url" field)
      const response = e.response && { ...scrubEchoes(e.response, sentSecrets(e.response.url, e.request.auth), ""), url: request.url };
      // a gRPC example keeps the messages as sent, variables filled in: credential values are emptied there
      const grpc = e.grpc && scrubGrpcEchoes(e.grpc, secrets, "");
      return { ...e, request, response, grpc };
    },
  });
}


/**
 * Variables a request uses as a credential: in an auth field, a secret-looking header, param, form row or body field,
 * or the password of the URL, in a request or in one of its saved examples. Whatever they are called (`{{jwt}}`,
 * `{{pass}}`), their values are credentials, and so are the variables those values use in turn. `layers` are
 * further variable lists (an environment) whose values are followed too.
 */
export function secretVarNames(c: Collection, ...layers: KV[][]): Set<string> {
  const names = new Set<string>();
  const queue: string[] = []; // names whose own values are still to be read
  const take = (s: unknown) => {
    for (const n of varNamesIn(String(s ?? ""))) {
      if (!names.has(n)) {
        names.add(n);
        queue.push(n);
      }
    }
  };
  const requests = [
    ...requestsOf(c.children).flatMap((r): RequestDef[] => [r, ...(r.examples ?? []).map((e) => e.request).filter(Boolean)]),
    // auth and headers a collection or folder hands down hold credentials the same way
    ...levelsOf(c).map(levelAsRequest),
  ];
  for (const r of requests) {
    switch (r.auth.type) {
      case "inherit":
      case "none":
        break;
      case "bearer":
        take(r.auth.token);
        break;
      case "basic":
        // a user name with no real password is the credential itself (`curl -u sk_live_…:`, `token:x-oauth-basic`)
        if (userIsKey(r.auth.password)) take(r.auth.username);
        take(r.auth.password);
        break;
      case "apikey":
        take(r.auth.value);
        break;
      case "oauth2":
        take(r.auth.clientSecret);
        take(r.auth.password);
        break;
      case "jwt":
        take(r.auth.secret);
        blankSecretJson(r.auth.payload ?? "", take);
        break;
      case "digest":
      case "ntlm":
        take(r.auth.password);
        break;
      case "awsv4":
        take(r.auth.secretKey);
        take(r.auth.sessionToken);
        break;
      default: {
        const _exhaustive: never = r.auth;
        void _exhaustive;
      }
    }
    for (const row of [...r.headers, ...r.params, ...(r.pathVars ?? []), ...r.body.form, ...r.body.multipart]) if (isSecretKey(row.key)) take(row.value);
    // the URL's own query, which the params table may not list in full
    for (const p of parseQuery(r.url)) if (isSecretKey(p.key)) take(p.value);
    const cred = credentialsOf(r.url);
    if (cred && userIsKey(cred.pass)) take(cred.user);
    take(cred?.pass);
    for (const el of secretXmlElements(r.body.raw)) take(el.inner);
    blankSecretJson(r.body.raw, take);
    if (r.gql) blankSecretJson(r.gql.variables, take);
    if (r.gql?.sub?.payload) blankSecretJson(r.gql.sub.payload, take);
    if (r.kafka) take(r.kafka.password);
    if (r.mqtt) {
      take(r.mqtt.password);
      if (r.mqtt.will.payload) {
        if (r.mqtt.will.json || looksJson(r.mqtt.will.payload)) blankSecretJson(r.mqtt.will.payload, take);
        else if (/^\s*</.test(r.mqtt.will.payload)) for (const el of secretXmlElements(r.mqtt.will.payload)) take(el.inner);
      }
    }
    if (r.pubsub) {
      take(r.pubsub.token);
      take(r.pubsub.keyFile);
      take(r.pubsub.adcFile);
    }
    if (r.sio?.auth) blankSecretJson(r.sio.auth, take);
  }
  // a credential variable may be built from other variables: those hold the credential too
  const values = new Map<string, string[]>();
  for (const v of [...c.variables, ...layers.flat()]) {
    // a secret-looking variable that only points at another ({{token}} = {{bot}}): the one it points at holds the secret
    if (isSecretKey(v.key)) take(v.value);
    const list = values.get(v.key);
    if (list) list.push(v.value);
    else values.set(v.key, [v.value]);
    // a variable holding a whole address may carry {{user}}:{{pass}}@ in it
    const cred = addressLike(v.value) ? credentialsOf(v.value) : null;
    take(cred?.user);
    take(cred?.pass);
    // an address held in a variable may carry ?token={{t}}; a JSON value may hold "password": "{{p}}"
    for (const p of parseQuery(v.value)) if (isSecretKey(p.key)) take(p.value);
    if (looksJson(v.value)) blankSecretJson(v.value, take);
    if (/^\s*</.test(v.value)) for (const el of secretXmlElements(v.value)) take(el.inner);
  }
  // each name is followed once: `take` queues a name the first time it is seen
  while (queue.length) for (const v of values.get(queue.pop()!) ?? []) take(v);
  return names;
}

/**
 * The environment HAR export fills variables from on "Blank": secret-looking values and the variables a request
 * uses as a credential are emptied, user-info passwords are stripped; addresses stay, since a URL needs them.
 */
export function blankHarEnv(c: Collection, vars: KV[], ...more: KV[][]): KV[] {
  const used = secretVarNames(c, vars, ...more);
  return blankSecretKv(vars).map((v) => (used.has(v.key) ? { ...v, value: "" } : { ...v, value: scrubVarValue(v.value) }));
}

/** "Blank": environment values emptied, plus secret-looking collection values and literal credentials in requests. */
export function blankValues(c: Collection, envs: Environment[], followThrough: KV[][] = []): { collection: Collection; environments: Environment[] } {
  // `followThrough`: variables that link a credential to collection values without being exported (the active environment)
  const used = secretVarNames(c, ...envs.map((e) => e.variables), ...followThrough);
  const secrets = credentialValues(used, c.variables, ...envs.map((e) => e.variables), ...followThrough);
  return {
    collection: {
      ...scrubTree(c, secrets),
      variables: blankSecretKv(c.variables).map((v) => (used.has(v.key) ? { ...v, value: "" } : { ...v, value: scrubVarValue(v.value) })),
    },
    environments: envs.map((e) => ({ ...e, variables: blankKv(e.variables) })),
  };
}
