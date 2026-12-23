/**
 * Shared shapes for import and export. Every importer turns a file into an ImportPlan:
 * the collections and environments it would add, plus what changed on the way in.
 * Secret scrubbing for export lives in scrub.ts; the request builders importers share in build.ts.
 */
import { parse as parseYaml } from "yaml";
import type { Auth, Collection, Environment, Example, GrpcResult, Inherited, JwtAlg, KV, OAuth2Grant, RequestDef, RequestNode, RequestScripts, TreeNode } from "../../types";
import { DEFAULT_CALLBACK, grantUses, JWT_ALGS, jwtUsesSecret } from "../auth";
import { plural } from "../text";
import { RewriteTally } from "./scripts";
import type { HarFile } from "./har";
import type { LoadedSpec, RefLoader } from "./openapi";

/** A request's or level's scripts, each kept only when it has code; none when neither has. */
export const scriptsOf = (pre: string, post: string): RequestScripts | undefined => (pre || post ? { ...(pre && { pre }), ...(post && { post }) } : undefined);

/** The word beside a request with scripts in the review. */
export const scriptTag = (pre: string, post: string) => (pre && post ? "scripts" : pre ? "pre-request script" : post ? "post-response script" : "");

/** Picks `base`, or `fmt(base, 2)`, `fmt(base, 3)`, … until one is not in `used`, then adds it. `key` normalizes for lookup. */
export function uniqueName(
  base: string,
  used: Set<string>,
  fmt: (base: string, n: number) => string = (b, n) => `${b}${n}`,
  key: (name: string) => string = (s) => s,
): string {
  let name = base;
  for (let i = 2; used.has(key(name)); i++) name = fmt(base, i);
  used.add(key(name));
  return name;
}

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
export const asObj = (v: unknown): Obj => (isObj(v) ? v : {});

export type FormatId =
  | "postman"
  | "postman-env"
  | "openapi"
  | "swagger"
  | "har"
  | "voidhttp"
  | "commands"
  | "insomnia"
  | "bruno"
  | "hoppscotch"
  | "hoppscotch-env";

/** One line of "Changed on the way in". `code` spans are written between backticks, **bold** names between double stars. */
export interface Note {
  level: "warn" | "info";
  text: string;
}

/** Where the text came from: a file path lets OpenAPI read `$ref` files beside it, a URL lets it fetch them. */
export interface Source {
  name: string;
  text: string;
  path?: string;
  url?: string;
  /** A folder (a Bruno collection): its `.bru` and `.json` files, by path inside it. `text` is empty then. */
  files?: { path: string; text: string }[];
}

export interface ImportPlan {
  format: FormatId;
  /** e.g. "OpenAPI 3.0.3" */
  label: string;
  /** e.g. "trx-service API v1.4.0 · 3 files joined by $ref" */
  detail: string;
  collections: Collection[];
  environments: Environment[];
  notes: Note[];
  /** A short word shown beside a request in the review, by request id (e.g. "2 asserts", "script") */
  tags?: Record<string, string>;
}

/** What a source is, and how far it gets before the review step. */
export type Analysis =
  /** a finished plan: Postman, Insomnia, Bruno, Hoppscotch, voidHTTP, pasted commands */
  | { kind: "plan"; plan: ImportPlan }
  /** a spec to build with options (folders from tags or paths) */
  | { kind: "openapi"; spec: LoadedSpec }
  /** captured calls to pick from */
  | { kind: "har"; har: HarFile };

/** One format Import reads. index.ts asks each in turn whether a file is theirs, so the order there matters. */
export interface ImportFormat {
  id: FormatId;
  /** pasted commands are told by their text; every other format by the text read as JSON or YAML */
  byText?: true;
  /** whether `doc` (the parsed object, or the text itself when `byText`) is this format */
  sniff(doc: unknown): boolean;
  read(doc: unknown, src: Source, load?: RefLoader): Analysis | Promise<Analysis>;
  /** a folder of files instead of one (a Bruno collection) */
  readFolder?(name: string, files: { path: string; text: string }[]): Analysis;
}

/** JSON, or YAML when it is not JSON. A byte-order mark is dropped first. */
export function parseDoc(text: string): unknown {
  const t = text.replace(/^\uFEFF/, "");
  try {
    return JSON.parse(t);
  } catch {
    // fall through to YAML
  }
  try {
    return parseYaml(t, { maxAliasCount: 1000 });
  } catch {
    return undefined;
  }
}

/** The objects in a list from imported data; anything else (a missing list, a stray string) is none. */
export const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);

/** A string from imported data that may be anything: numbers and booleans are written out, anything else becomes `fallback`. */
export const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : fallback);

/** Requests below a set of nodes, depth first. */
export function requestsOf(nodes: TreeNode[]): RequestNode[] {
  return nodes.flatMap((n) => (n.type === "folder" ? requestsOf(n.children) : [n]));
}

/** A collection with its levels (itself and each folder), requests and their saved examples passed through `f`; the tree keeps its shape. */
export function mapCollection<C extends Collection>(c: C, f: { level?: <T extends Inherited>(l: T) => T; request?: (r: RequestNode) => RequestNode; example?: (e: Example) => Example }): C {
  const walk = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => {
      if (n.type === "folder") return { ...(f.level ? f.level(n) : n), children: walk(n.children) };
      const r = f.request ? f.request(n) : n;
      return f.example && r.examples ? { ...r, examples: r.examples.map((e) => f.example!(e)) } : r;
    });
  return { ...(f.level ? f.level(c) : c), children: walk(c.children) };
}

// ---------- file fields on import ----------

/** An auth with a JWT key file path emptied; the path, when there was one, goes to `dropped`. */
function clearKeyFile(a: Auth | undefined, dropped: Set<string>): Auth | undefined {
  if (a?.type !== "jwt" || !a.keyFile) return a;
  dropped.add(String(a.keyFile));
  return { ...a, keyFile: "" };
}

/**
 * A multipart file row, or a binary body, holds a path on this Mac, and Send uploads the file it names. A path that came
 * in with an imported file would let that file choose what leaves the machine (an SSH key, a token file),
 * so it is dropped and the person picks the file again. A JWT key file is dropped the same way: it would let the
 * file have tokens signed with a key of this Mac. Requests that skip TLS verification are kept and named.
 * Returns the collections and notes.
 */
export function dropFilePaths(collections: Collection[]): { collections: Collection[]; notes: Note[] } {
  const dropped = new Set<string>();
  const keys = new Set<string>();
  const pubsubFiles = new Set<string>();
  const grpcPaths = new Set<string>();
  const insecure = new Set<string>();
  const clear = <T extends RequestDef>(r: T): T => {
    // kept, but named in the review: a shared collection should not turn off certificate checks unnoticed
    if (r.options?.insecure === true) insecure.add(r.name);
    const auth = clearKeyFile(r.auth, keys) ?? r.auth;
    // a binary body's file: the same risk as a multipart file row
    let body = r.body;
    if (body?.file) {
      if (body.file.path) dropped.add(String(body.file.path));
      const { file: _gone, ...rest } = body;
      body = rest;
    }
    const rows = body?.multipart;
    if (Array.isArray(rows) && rows.some((f) => f?.kind === "file" && f.value)) {
      const multipart = rows.map((f) => {
        if (f?.kind !== "file" || !f.value) return f;
        dropped.add(String(f.value));
        return { ...f, value: "" };
      });
      body = { ...body, multipart };
    }
    // Pub/Sub key and ADC files: local paths that would be read on Connect
    let pubsub = r.pubsub;
    if (pubsub && (pubsub.keyFile || pubsub.adcFile)) {
      if (pubsub.keyFile) pubsubFiles.add(String(pubsub.keyFile));
      if (pubsub.adcFile) pubsubFiles.add(String(pubsub.adcFile));
      pubsub = { ...pubsub, keyFile: "", adcFile: "" };
    }
    // gRPC .proto files and import paths: local paths that would be read from disk
    let grpc = r.grpc;
    if (grpc && (grpc.protoFiles.length || grpc.importPaths.length)) {
      for (const p of grpc.protoFiles) if (p) grpcPaths.add(String(p));
      for (const p of grpc.importPaths) if (p) grpcPaths.add(String(p));
      grpc = { ...grpc, protoFiles: [], importPaths: [] };
    }
    if (auth === r.auth && body === r.body && pubsub === r.pubsub && grpc === r.grpc) return r;
    return { ...r, auth, body, ...(pubsub && { pubsub }), ...(grpc && { grpc }) };
  };
  const level = <T extends Inherited>(l: T): T => {
    const auth = clearKeyFile(l.auth, keys);
    return auth === l.auth ? l : { ...l, auth };
  };
  const out = collections.map((c) => mapCollection(c, { level, request: clear, example: (e) => (e?.request ? { ...e, request: clear(e.request) } : e) }));
  const paths = [...dropped];
  const notes: Note[] = paths.length
    ? [{ level: "warn", text: `File${paths.length === 1 ? "" : "s"} left out: ${paths.map((p) => `\`${p}\``).join(", ")}. Choose the file${paths.length === 1 ? "" : "s"} again before sending.` }]
    : [];
  if (insecure.size) {
    const names = [...insecure];
    const list = names.slice(0, 5).map((n) => `“${n}”`).join(", ") + (names.length > 5 ? ` and ${names.length - 5} more` : "");
    notes.push({ level: "warn", text: `${names.length === 1 ? "1 request skips" : `${names.length} requests skip`} TLS verification by its own setting: ${list}. Turn it off in the request's Settings tab if you don't need it.` });
  }
  const keyPaths = [...keys];
  if (keyPaths.length)
    notes.push({ level: "warn", text: `JWT key file${keyPaths.length === 1 ? "" : "s"} left empty: ${keyPaths.map((p) => `\`${p}\``).join(", ")}. Choose the key again before sending.` });
  const psPaths = [...pubsubFiles];
  if (psPaths.length)
    notes.push({ level: "warn", text: `Pub/Sub credential file${psPaths.length === 1 ? "" : "s"} left empty: ${psPaths.map((p) => `\`${p}\``).join(", ")}. Choose the file${psPaths.length === 1 ? "" : "s"} again before connecting.` });
  const gp = [...grpcPaths];
  if (gp.length)
    notes.push({ level: "warn", text: `gRPC proto path${gp.length === 1 ? "" : "s"} left out: ${gp.map((p) => `\`${p}\``).join(", ")}. Choose the proto file${gp.length === 1 ? "" : "s"} again before sending.` });
  return { collections: out, notes };
}

// ---------- auth on import ----------

/**
 * A callback URL voidHTTP can listen on (http, 127.0.0.1 / localhost / [::1], a port) stays, and so does one built
 * from `{{variables}}`. Anything else (Postman's `https://oauth.pstmn.io/v1/callback`) becomes DEFAULT_CALLBACK, and
 * `replaced` gets it for a note: the provider must allow the new one.
 */
function loopbackCallback(url: string, replaced: Set<string>): string {
  const u = url.trim();
  if (!u) return DEFAULT_CALLBACK;
  if (u.includes("{{") || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+(\/|$)/i.test(u)) return u;
  replaced.add(u);
  return DEFAULT_CALLBACK;
}

/** Grant names that are voidHTTP's own (Insomnia and Bruno write them the same way). */
export const SAME_GRANTS: Record<string, OAuth2Grant> = {
  authorization_code: "authorization_code",
  client_credentials: "client_credentials",
  password: "password",
  implicit: "implicit",
};

/** An OAuth 2.0 grant by its name in `table`; a missing one is Authorization code, and so is one voidHTTP lacks (noted). */
export function grantOf(raw: string, table: Record<string, OAuth2Grant>, tally: ImportTally): OAuth2Grant {
  if (!raw) return "authorization_code";
  // own keys only: a grant called "constructor" is no grant
  if (Object.prototype.hasOwnProperty.call(table, raw)) return table[raw];
  tally.lose(`OAuth 2.0 grant \`${raw}\` becomes Authorization code.`);
  return "authorization_code";
}

/** A JWT algorithm voidHTTP signs with (HS256 for one it lacks), noted; a private key in the file stays behind, since voidHTTP reads a PEM file. */
export function jwtAlgOf(alg: string, privateKey: string, tally: ImportTally): JwtAlg {
  const known = (JWT_ALGS as readonly string[]).includes(alg);
  if (!known) tally.lose(`JWT algorithm \`${alg}\` is not supported and becomes HS256.`);
  if (!jwtUsesSecret(alg) && privateKey.trim())
    tally.lose("A JWT private key is left out: voidHTTP reads the key from a PEM file. Choose the file in the auth before sending.");
  return known ? (alg as JwtAlg) : "HS256";
}

/**
 * What an import counted on the way in, for the report: scripts, variables, auth it left out or changed, and the
 * word beside each request in the review. An importer extends it with what only its format has, and puts the
 * sentences in the order its report reads.
 */
export class ImportTally {
  /** request scripts brought in, pre-request and post-response counted apart */
  scripts = 0;
  /** folders (and the collection) whose scripts were brought in */
  folderScripts = 0;
  /** request variables that became `pm.variables.set` lines */
  reqVars = 0;
  /** folders whose variables joined the collection's */
  folderVars = 0;
  /** secret variables that came in empty */
  secrets = 0;
  /** scripts rewritten to `pm` from another client's API */
  rewrites = new RewriteTally();
  /** a short word beside a request in the review, by request id */
  tags: Record<string, string> = {};
  /** auth types left out, by type */
  private skipped = new Map<string, number>();
  /** parts of a mapped auth that could not come along, each counted once per item */
  private lost = new Map<string, number>();
  /** OAuth 2.0 callback URLs voidHTTP cannot listen on */
  private callbacks = new Set<string>();

  /** An auth type voidHTTP has no form of. */
  skipAuth(type: string) {
    this.skipped.set(type, (this.skipped.get(type) ?? 0) + 1);
  }

  /** `text` is a sentence; for more than one item the count goes in front of its full stop. */
  lose(text: string) {
    this.lost.set(text, (this.lost.get(text) ?? 0) + 1);
  }

  /** The callback of a grant that signs in through a browser (`url` read only then); other grants keep the default. */
  callbackFor(grant: OAuth2Grant, url: () => string): string {
    return grantUses(grant).browser ? loopbackCallback(url(), this.callbacks) : DEFAULT_CALLBACK;
  }

  /** A request's scripts, counted. */
  countScripts(s: RequestScripts | undefined): RequestScripts | undefined {
    if (s) this.scripts += Number(!!s.pre) + Number(!!s.post);
    return s;
  }

  /** The word beside a request in the review; none when `text` is empty. */
  tag(id: string, text: string) {
    if (text) this.tags[id] = text;
  }

  /** A request's scripts, counted and set on it, then its word in the review: `tag`, else what its scripts or a multipart body make it. */
  finishRequest(req: RequestDef, pre: string, post: string, tag?: string): RequestScripts | undefined {
    const scripts = this.countScripts(scriptsOf(pre, post));
    if (scripts) req.scripts = scripts;
    this.tag(req.id, tag ?? (scriptTag(pre, post) || (req.body.mode === "multipart" ? "multipart" : "")));
    return scripts;
  }

  /** A collection's or folder's auth, named headers and scripts, kept on it for the requests below to inherit; its scripts counted. */
  level(auth: Auth | undefined, rows: KV[], pre = "", post = ""): Inherited {
    const headers = rows.filter((h) => h.key);
    const scripts = scriptsOf(pre, post);
    if (scripts) this.folderScripts++;
    return { ...(auth && { auth }), ...(headers.length && { headers }), ...(scripts && { scripts }) };
  }

  /** Request scripts, then folder scripts; `level` names what holds those ("folder", "folder or the collection") and its plural. */
  scriptNotes(level: [string, string]): Note[] {
    const notes: Note[] = [];
    if (this.scripts) notes.push({ level: "warn", text: `${plural(this.scripts, "request script")} kept. They run on every send: read them first, or turn scripts off in Settings › Requests.` });
    if (this.folderScripts) notes.push({ level: "warn", text: `Scripts on ${plural(this.folderScripts, ...level)} kept. They run around every request inside: read them first.` });
    return notes;
  }

  /** Auth types left out, parts of auth left out, then callback URLs replaced. */
  authNotes(): Note[] {
    const notes: Note[] = [...this.skipped].map(([type, n]) => ({ level: "warn", text: `\`${type}\` auth on ${plural(n, "item")} is left out.` }));
    for (const [text, n] of this.lost) notes.push({ level: "warn", text: n === 1 ? text : text.replace(/\.(\s|$)/, ` (${n} items).$1`) });
    if (this.callbacks.size) {
      const list = [...this.callbacks].map((u) => `\`${u}\``).join(", ");
      const one = this.callbacks.size === 1;
      notes.push({
        level: "warn",
        text: `OAuth 2.0 callback URL${one ? "" : "s"} ${list} become${one ? "s" : ""} \`${DEFAULT_CALLBACK}\`: voidHTTP catches the sign-in on this computer. Allow it at the provider.`,
      });
    }
    return notes;
  }

  /** Request variables (set in `setIn`), secret variables (empty because of `secretWhy`), then folder variables. */
  varNotes(setIn = "the scripts", secretWhy = ""): Note[] {
    const notes: Note[] = [];
    const { reqVars, secrets } = this;
    if (reqVars) notes.push({ level: "info", text: `${plural(reqVars, "request variable")} ${reqVars === 1 ? "becomes a `pm.variables.set` line" : "become `pm.variables.set` lines"} in ${setIn}.` });
    if (secrets) notes.push({ level: "info", text: `${plural(secrets, "secret variable")} come${secrets === 1 ? "s" : ""} in empty. ${secretWhy}` });
    if (this.folderVars) notes.push({ level: "info", text: `Variables on ${plural(this.folderVars, "folder")} become collection variables.` });
    return notes;
  }
}

/** At most this many rows in one table of an imported request; more is no real request, and the editor would hang. */
const MAX_ROWS = 1000;

/** Imported requests with each table cut to MAX_ROWS rows. The URL keeps its whole query, so what is sent does not change. */
/** One request with each table cut to MAX_ROWS rows (a pasted cURL command goes through this too). */
export function capRequest<T extends RequestDef>(r: T): T {
  const over = [r.params, r.headers, r.body.form, r.body.multipart].some((rows) => rows.length > MAX_ROWS);
  if (!over) return r;
  return {
    ...r,
    params: r.params.slice(0, MAX_ROWS),
    headers: r.headers.slice(0, MAX_ROWS),
    body: { ...r.body, form: r.body.form.slice(0, MAX_ROWS), multipart: r.body.multipart.slice(0, MAX_ROWS) },
  };
}

/** A gRPC example's call with metadata and trailers cut to MAX_ROWS rows, and only the last MAX_ROWS messages (the rest counted as dropped). */
function capGrpcResult(g: GrpcResult): GrpcResult {
  const cut = Math.max(0, g.messages.length - MAX_ROWS);
  return {
    ...g,
    headers: g.headers.slice(0, MAX_ROWS),
    messages: cut ? g.messages.slice(cut) : g.messages,
    dropped: (g.dropped ?? 0) + cut || undefined,
    end: g.end && { ...g.end, trailers: g.end.trailers.slice(0, MAX_ROWS) },
  };
}

/** Imported collections with every table cut to MAX_ROWS rows: request tables, example response headers and gRPC messages, variables. */
export function capRows(collections: Collection[]): Collection[] {
  // at most MAX_NODES requests and folders in one import: the sidebar lists every one, on every launch
  let left = MAX_NODES;
  const walk = (nodes: TreeNode[]): TreeNode[] =>
    nodes.flatMap((n): TreeNode[] => {
      if (left <= 0) return [];
      left--;
      if (n.type === "folder") return [{ ...n, children: walk(n.children) }];
      return [
        {
          ...capRequest(n),
          examples: n.examples?.slice(0, MAX_ROWS).map((e) => ({
            ...e,
            request: capRequest(e.request),
            response: e.response && { ...e.response, headers: e.response.headers.slice(0, MAX_ROWS) },
            grpc: e.grpc && capGrpcResult(e.grpc),
          })),
        },
      ];
    });
  // each collection counts too: the sidebar lists every one
  return collections.flatMap((c) => (left-- > 0 ? [{ ...c, variables: c.variables.slice(0, MAX_ROWS), children: walk(c.children) }] : []));
}

/** More requests and folders than any real import holds. */
const MAX_NODES = 10000;

/** Imported environments: at most MAX_ROWS of them, with at most MAX_ROWS variables each. */
export const capEnvironments = (envs: Environment[]): Environment[] => envs.slice(0, MAX_ROWS).map((e) => ({ ...e, variables: e.variables.slice(0, MAX_ROWS) }));

/** A file name from a collection name: lower-case, no characters macOS or other systems choke on. */
export const fileStem = (name: string) =>
  name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .toLowerCase() || "collection";

/** A description as formats keep it: a string, or Postman's `{ content }`. Blank is none; long ones are cut. */
export function descriptionOf(v: unknown): string | undefined {
  const t = typeof v === "string" ? v : v && typeof v === "object" && typeof (v as { content?: unknown }).content === "string" ? (v as { content: string }).content : "";
  const tidy = t.replace(/\r\n?/g, "\n").trim();
  return tidy ? tidy.slice(0, 20_000) : undefined;
}
