/**
 * Autocomplete for the Scripts tab: the `pm` and `console` names the sandbox has (src-tauri/src/script/prelude.js),
 * filtered by where the script runs (pre-request / post-response) and what kind of request it sits on (HTTP / gRPC);
 * after any other dot, names the script already uses after a dot.
 * Pure: it reads the text before the caret and hands back what to offer; CodeArea draws the list.
 */

import type { TagColor } from "./tags";

export type ScriptKind = "http" | "grpc";

/** Where a script runs: `kind` undefined means a collection's or folder's script, which runs around both. */
export interface CompleteContext {
  phase: "pre" | "post";
  kind?: ScriptKind;
}

export interface CompletionItem {
  label: string;
  /** what goes in; `$` marks where the caret lands, the end when there is none */
  insert: string;
  /** the signature or type beside the name, e.g. `get(key): string` */
  detail: string;
  doc: string;
  /**
   * `word`: a name used after a dot elsewhere in the script, for a receiver the API does not know;
   * `var` / `dyn`: a {{variable}} or a dynamic `$` name (varComplete.ts)
   */
  type: "fn" | "prop" | "obj" | "word" | "var" | "dyn";
  /** `insert` goes in as written: no `$` caret mark (a {{$guid}} name has a real `$`) */
  literal?: boolean;
  /** [start, end) of the typed text in `label`, drawn bold */
  match?: [number, number];
  /** a variable's environment tag colour: its dot */
  color?: TagColor;
  /** `doc` is a hidden secret's placeholder, drawn muted */
  secret?: boolean;
}

export interface Completion {
  /** the partial name the pick replaces: [from, to) */
  from: number;
  to: number;
  items: CompletionItem[];
}

interface Node {
  type: "fn" | "prop" | "obj";
  detail: string;
  doc: string;
  /** what it holds (an object) or hands back (a function) */
  of?: Tree;
  only?: "pre" | "post";
  kind?: ScriptKind;
  /** the call takes arguments: the caret lands between the brackets */
  args?: boolean;
}
type Tree = Record<string, Node>;

const fn = (detail: string, doc: string, extra?: Partial<Node>): Node => ({ type: "fn", detail, doc, args: !detail.includes("()"), ...extra });
const prop = (detail: string, doc: string, extra?: Partial<Node>): Node => ({ type: "prop", detail, doc, ...extra });
const obj = (detail: string, doc: string, of: Tree, extra?: Partial<Node>): Node => ({ type: "obj", detail, doc, of, ...extra });

/** A variable scope that saves: environment, collection variables, globals. */
const kept = (where: string): Tree => ({
  get: fn("get(key): string", `The value of a variable in ${where}`),
  has: fn("has(key): boolean", `Whether ${where} has the variable`),
  set: fn("set(key, value)", `Set a variable in ${where}; it is saved`),
  unset: fn("unset(key)", `Remove a variable from ${where}`),
  clear: fn("clear()", `Remove every variable from ${where}`),
  toObject: fn("toObject(): object", `Every variable in ${where} as { name: value }`),
  replaceIn: fn("replaceIn(text): string", "Resolve {{variables}} in a string"),
});

/** A header-style list: request headers, gRPC metadata, response headers and trailers. */
const pairs = (what: string, readOnly: boolean): Tree => ({
  get: fn("get(key): string", `The value of a ${what} (case-insensitive)`),
  has: fn("has(key, value?): boolean", `Whether the ${what} is there, with that value when given`),
  one: fn("one(key): { key, value }", `The ${what} as { key, value }`),
  all: fn("all(): { key, value }[]", `Every ${what}`),
  toObject: fn("toObject(): object", `Every ${what} as { key: value }`),
  each: fn("each(fn)", `Call fn with every ${what}`),
  map: fn("map(fn): any[]", `Map every ${what}`),
  filter: fn("filter(fn): { key, value }[]", `The ${what}s fn keeps`),
  count: fn("count(): number", `How many ${what}s`),
  ...(!readOnly && {
    add: fn("add({ key, value })", `Add a ${what}`),
    upsert: fn("upsert({ key, value })", `Add a ${what}, or change it when it is there`),
    remove: fn("remove(key)", `Remove a ${what}`),
    clear: fn("clear()", `Remove every ${what}`),
  }),
});

/** One gRPC message: what pm.request.messages and pm.response.messages hold. */
const message = (sent: boolean): Tree => ({
  data: prop("data: object", sent ? "The message, parsed; change it and the call sends the change" : "The message, parsed"),
  timestamp: prop("timestamp: Date", sent ? "When the call started" : "When the message arrived"),
  ...(!sent && {
    json: fn("json(): object", "The message, parsed (same as data)"),
    text: fn("text(): string", "The message as JSON text"),
  }),
});

const messages = (sent: boolean): Tree => ({
  idx: fn("idx(i): message", sent ? "The message at i; 0 is the one the call sends" : "The received message at i, oldest first", { of: message(sent) }),
  all: fn("all(): message[]", "Every message"),
  count: fn("count(): number", "How many messages"),
  each: fn("each(fn)", "Call fn with every message"),
  map: fn("map(fn): any[]", "Map every message"),
  find: fn("find(fn): message", "The first message fn accepts"),
  filter: fn("filter(fn | { …fields }): message[]", "The messages fn accepts, or whose data holds every field given"),
  length: prop("length: number", "How many messages"),
  ...(!sent && {
    to: obj("assertions", "Checks over every received message", {
      include: fn("include({ …fields })", "A received message holds these fields (deep)"),
      have: obj("assertions", "", { property: fn("property(path, value?)", "A received message has this path (nested), equal to value when given") }),
    }),
  }),
});

const responseTime = { below: fn("below(ms)", "The call took less than ms"), above: fn("above(ms)", "The call took more than ms") };

const TREE: Tree = {
  pm: obj("pm", "Postman's scripting API", {
    environment: obj("environment", "The environment picked at Send; changes are saved", kept("the environment")),
    collectionVariables: obj("collectionVariables", "The request's collection variables; changes are saved", kept("the collection")),
    globals: obj("globals", "The project's globals; changes are saved", kept("the project's globals")),
    variables: obj("variables", "Every scope by precedence; set lasts for this send only", {
      get: fn("get(key): string", "A variable from the nearest scope that has it"),
      has: fn("has(key): boolean", "Whether any scope has the variable"),
      set: fn("set(key, value)", "Set a value for this send only (pre-request to post-response)"),
      unset: fn("unset(key)", "Remove a value set for this send"),
      toObject: fn("toObject(): object", "Every variable as { name: value }"),
      replaceIn: fn("replaceIn(text): string", "Resolve {{variables}} and {{$dynamic}} names in a string"),
    }),
    iterationData: obj("iterationData", "The runner's data file row for this iteration; read-only, empty outside a run", {
      get: fn("get(key): string", "The value of a column in this iteration's row"),
      has: fn("has(key): boolean", "Whether the row has the column"),
      toObject: fn("toObject(): object", "The row as { column: value }"),
      toJSON: fn("toJSON(): object", "The row as { column: value }"),
    }),
    request: obj("request", "The request; changes go on the wire in a pre-request script", {
      url: obj("url", "The URL (gRPC: the server); assign a string to change it", {
        toString: fn("toString(): string", "The URL as text"),
        getHost: fn("getHost(): string", "The host"),
        getPath: fn("getPath(): string", "The path", { kind: "http" }),
        getQueryString: fn("getQueryString(): string", "The query string", { kind: "http" }),
        query: obj("query", "Query parameters", {
          all: fn("all(): { key, value }[]", "Every parameter"),
          get: fn("get(key): string", "A parameter's value"),
          has: fn("has(key): boolean", "Whether the parameter is there"),
          toObject: fn("toObject(): object", "Every parameter as { key: value }"),
          add: fn("add({ key, value })", "Add a parameter", { only: "pre" }),
          upsert: fn("upsert({ key, value })", "Add a parameter, or change it", { only: "pre" }),
          remove: fn("remove(key)", "Remove a parameter", { only: "pre" }),
        }, { kind: "http" }),
      }),
      method: prop("method: string", "The HTTP method; assign to change it", { kind: "http" }),
      headers: obj("headers", "The request headers (gRPC: the metadata)", pairs("header", false)),
      body: obj("body", "The body, for JSON, text and XML bodies", {
        raw: prop("raw: string", "The body text; assign to change it"),
        update: fn("update(body)", "Replace the body with a string or an object (sent as JSON)", { only: "pre" }),
      }, { kind: "http" }),
      metadata: obj("metadata", "The call's metadata; changes go out in a pre-request script", pairs("metadata key", false), { kind: "grpc" }),
      messages: obj("messages", "The message the call sends (one; a stream's first)", messages(true), { kind: "grpc" }),
      methodPath: prop("methodPath: string", "package.Service.Method", { kind: "grpc" }),
    }),
    response: obj("response", "The response", {
      code: prop("code: number", "The status code (gRPC: 0 is OK)"),
      status: prop("status: string", "The status text (gRPC: e.g. NOT_FOUND)"),
      responseTime: prop("responseTime: number", "How long it took, in ms"),
      responseSize: prop("responseSize: number", "The body size in bytes", { kind: "http" }),
      headers: obj("headers", "The response headers (gRPC: the metadata)", pairs("header", true)),
      text: fn("text(): string", "The body as text", { kind: "http" }),
      json: fn("json(): any", "The body parsed as JSON (gRPC: the first message)"),
      reason: fn("reason(): string", "The status text", { kind: "http" }),
      statusCode: prop("statusCode: number", "The gRPC status code; 0 is OK", { kind: "grpc" }),
      statusMessage: prop("statusMessage: string", "What the server said with a failing status", { kind: "grpc" }),
      metadata: obj("metadata", "The metadata the server sent", pairs("metadata key", true), { kind: "grpc" }),
      trailers: obj("trailers", "The trailers the server sent", pairs("trailer", true), { kind: "grpc" }),
      messages: obj("messages", "Every received message still kept, oldest first", messages(false), { kind: "grpc" }),
      to: obj("assertions", "Checks on the response", {
        have: obj("assertions", "", {
          status: fn("status(code | text)", "The status is this code or text", { kind: "http" }),
          header: fn("header(key, value?)", "The header is there, with this value when given", { kind: "http" }),
          body: fn("body(text?)", "The body is this text (or a RegExp), or is not empty", { kind: "http" }),
          jsonBody: fn("jsonBody(path?, value?)", "The JSON body has this path, equal to value when given", { kind: "http" }),
          statusCode: fn("statusCode(code)", "The gRPC status code is this; 0 is OK", { kind: "grpc" }),
          metadata: fn("metadata(key, value?)", "The metadata key is there, with this value when given", { kind: "grpc" }),
          trailer: fn("trailer(key, value?)", "The trailer is there, with this value when given", { kind: "grpc" }),
          message: fn("message({ … })", "A received message equals this exactly", { kind: "grpc" }),
          responseTime: obj("responseTime", "How long the call took", responseTime, { kind: "grpc" }),
        }),
        be: obj("assertions", "", {
          ok: prop("ok", "HTTP: 2xx · gRPC: status 0"),
          success: prop("success", "HTTP: 2xx · gRPC: status 0"),
          error: prop("error", "HTTP: 4xx or 5xx · gRPC: any status but 0"),
          clientError: prop("clientError", "4xx", { kind: "http" }),
          serverError: prop("serverError", "5xx", { kind: "http" }),
          json: prop("json", "The body is JSON", { kind: "http" }),
        }),
      }),
    }, { only: "post" }),
    test: fn("test(name, fn)", "A named test; it fails when fn throws"),
    expect: fn("expect(value)", "A chai-style check: .to.equal, .to.eql, .to.include, .to.have.property…"),
    info: obj("info", "About this run", {
      eventName: prop("eventName: string", '"prerequest" or "test"'),
      iteration: prop("iteration: number", "The runner's iteration, from 0; 0 outside a run"),
      iterationCount: prop("iterationCount: number", "How many iterations the run has; 1 outside a run"),
      requestName: prop("requestName: string", "The request's name"),
      requestId: prop("requestId: string", "The request's id"),
    }),
  }),
  console: obj("console", "Lines for the Console tab", {
    log: fn("log(…values)", "A line in the Console tab"),
    info: fn("info(…values)", "A line in the Console tab"),
    debug: fn("debug(…values)", "A line in the Console tab"),
    warn: fn("warn(…values)", "A warning line in the Console tab"),
    error: fn("error(…values)", "An error line in the Console tab"),
  }),
};

// what a value the API hands back can do, read off its signature (`get(key): string` → string)
const STRING: Tree = {
  length: prop("length: number", "How many characters"),
  includes: fn("includes(text): boolean", "Whether it contains text"),
  startsWith: fn("startsWith(text): boolean", "Whether it starts with text"),
  endsWith: fn("endsWith(text): boolean", "Whether it ends with text"),
  indexOf: fn("indexOf(text): number", "Where text first appears, or -1"),
  slice: fn("slice(start, end?): string", "Part of it"),
  split: fn("split(separator): string[]", "Split it into a list"),
  replace: fn("replace(find, with): string", "Replace the first match"),
  replaceAll: fn("replaceAll(find, with): string", "Replace every match"),
  match: fn("match(regexp): string[]", "What a RegExp matched"),
  trim: fn("trim(): string", "Without surrounding whitespace"),
  toLowerCase: fn("toLowerCase(): string", "In lowercase"),
  toUpperCase: fn("toUpperCase(): string", "In uppercase"),
};
const NUMBER: Tree = {
  toFixed: fn("toFixed(digits): string", "As text with this many decimals"),
  toString: fn("toString(): string", "As text"),
};
const ARRAY: Tree = {
  length: prop("length: number", "How many items"),
  map: fn("map(fn): any[]", "A new list of fn's results"),
  filter: fn("filter(fn): any[]", "The items fn keeps"),
  find: fn("find(fn): any", "The first item fn accepts"),
  forEach: fn("forEach(fn)", "Call fn with every item"),
  some: fn("some(fn): boolean", "Whether fn accepts any item"),
  every: fn("every(fn): boolean", "Whether fn accepts every item"),
  includes: fn("includes(value): boolean", "Whether the list has value"),
  indexOf: fn("indexOf(value): number", "Where value is, or -1"),
  join: fn("join(separator): string", "The items as one string"),
  slice: fn("slice(start, end?): any[]", "Part of the list"),
};
const DATE: Tree = {
  getTime: fn("getTime(): number", "Milliseconds since 1970"),
  toISOString: fn("toISOString(): string", "As 2026-12-02T08:15:00.000Z"),
};
function valueTree(n: Node): Tree | undefined {
  const t = /:\s*(string|number|Date|[\w{}, ]+\[\])\s*$/.exec(n.detail)?.[1];
  return !t ? undefined : t.endsWith("[]") ? ARRAY : t === "string" ? STRING : t === "number" ? NUMBER : t === "Date" ? DATE : undefined;
}

const fits = (n: Node, ctx: CompleteContext) => (!n.only || n.only === ctx.phase) && (!n.kind || !ctx.kind || n.kind === ctx.kind);

const itemOf = (name: string, n: Node): CompletionItem => ({
  label: name,
  insert: n.type === "fn" ? (n.args ? `${name}($)` : `${name}()`) : name,
  detail: n.detail,
  doc: n.doc,
  type: n.type,
});

/** Names in `tree` starting with `prefix`: prefix matches first, then the rest in their order. */
function offer(tree: Tree, prefix: string, ctx: CompleteContext): CompletionItem[] {
  const p = prefix.toLowerCase();
  return Object.entries(tree)
    .filter(([name, n]) => fits(n, ctx) && name.toLowerCase().startsWith(p) && name !== prefix)
    .map(([name, n]) => itemOf(name, n));
}

const IDENT = "[A-Za-z_$][\\w$]*";
// one link of a chain: `.name` or `.name(args)`
const LINK = `\\s*\\.\\s*${IDENT}(?:\\([^()\\n]*\\))?`;
// `status.st|`, `pm.response.messages.idx(0).da|`: the receiver, its chain, and the partial name after the last dot
const CHAIN = new RegExp(`(?:^|[^\\w$.])(${IDENT})((?:${LINK})*)\\s*\\.\\s*(${IDENT})?$`);
// `const res = pm.response;`: a name that stands for a pm or console chain
const ALIAS = new RegExp(`\\b(?:const|let|var)\\s+(${IDENT})\\s*=\\s*((?:pm|console)(?:${LINK})*)\\s*(?:;|\\n|$)`, "g");
const WORD = /[A-Za-z_$][\w$]*$/;

/** The tree under a receiver and its chain: pm and console from the API, a name through the `const x = pm.…` it was given. */
function resolve(root: string, chain: string, ctx: CompleteContext, aliases: Map<string, string>, depth = 0): Tree | undefined {
  let tree: Tree | undefined;
  if (root === "pm" || root === "console") tree = TREE[root].of;
  else {
    const to = aliases.get(root);
    if (!to || depth > 3) return undefined;
    const m = /^(pm|console)(.*)$/s.exec(to)!;
    tree = resolve(m[1], m[2], ctx, aliases, depth + 1);
  }
  for (const seg of chain.split(".").map((x) => x.trim()).filter(Boolean)) {
    const n: Node | undefined = tree?.[seg.replace(/\(.*$/, "")];
    if (!n || !fits(n, ctx) || (n.type === "fn") !== seg.includes("(")) return undefined;
    tree = n.of ?? valueTree(n);
  }
  return tree;
}

/** Names already used after a dot elsewhere in the script, for a receiver the API does not know (`body.`, `json().`). */
function usedNames(text: string, skipAt: number, partial: string, known: (root: string) => boolean): CompletionItem[] {
  const seen = new Set<string>();
  const p = partial.toLowerCase();
  for (const m of text.matchAll(new RegExp(`\\.\\s*(${IDENT})`, "g"))) {
    const name = m[1];
    const at = m.index! + m[0].length - name.length;
    // the name being typed is not a suggestion for itself
    if (at === skipAt || name === partial || !name.toLowerCase().startsWith(p)) continue;
    // pm.expect, console.log, res.to (res = pm.response)…: the API's own names, not the script's
    const root = new RegExp(`(?:^|[^\\w$.])(${IDENT})(?:${LINK})*\\s*$`).exec(text.slice(0, m.index!))?.[1];
    if (root && known(root)) continue;
    seen.add(name);
    if (seen.size >= 50) break;
  }
  return [...seen].sort().map((name) => ({ label: name, insert: name, detail: "used in this script", doc: "", type: "word" as const }));
}

/** True when the end of `src` sits inside a string literal, template literal text, or `//` / `/*` comment. */
function inStringOrComment(src: string): boolean {
  let i = 0;
  const tplBraces: number[] = [];
  const scanTemplate = (): boolean => {
    while (i < src.length) {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === "`") { i++; return true; }
      if (src[i] === "$" && src[i + 1] === "{") { i += 2; tplBraces.push(1); return true; }
      i++;
    }
    return false;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      if (nl === -1) return true;
      i = nl + 1;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end === -1) return true;
      i = end + 2;
      continue;
    }
    if (c === "'" || c === '"') {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1;
      if (i >= src.length) return true;
      i++;
      continue;
    }
    if (c === "`") {
      i++;
      if (!scanTemplate()) return true;
      continue;
    }
    if (tplBraces.length) {
      if (c === "{") tplBraces[tplBraces.length - 1]++;
      else if (c === "}") {
        tplBraces[tplBraces.length - 1]--;
        if (tplBraces[tplBraces.length - 1] === 0) {
          tplBraces.pop();
          i++;
          if (!scanTemplate()) return true;
          continue;
        }
      }
    }
    i++;
  }
  return false;
}

/**
 * What to offer at `caret`. After a dot: the API's names under a pm or console chain (directly, or through a
 * `const x = pm.…`), otherwise names used after a dot elsewhere in the script. When `force` (⌃Space) on a bare word:
 * the two roots. Null inside strings and comments, or when there is nothing to offer.
 */
export function completionsAt(text: string, caret: number, ctx: CompleteContext, force = false): Completion | null {
  const before = text.slice(0, caret);
  if (inStringOrComment(before)) return null;

  const m = CHAIN.exec(before);
  if (m) {
    const partial = m[3] ?? "";
    const from = caret - partial.length;
    const aliases = new Map([...text.matchAll(ALIAS)].map((a) => [a[1], a[2].replace(/\s+/g, "")]));
    const tree = resolve(m[1], m[2], ctx, aliases);
    const known = (r: string) => r === "pm" || r === "console" || (aliases.has(r) && !!resolve(r, "", ctx, aliases));
    const items = tree ? offer(tree, partial, ctx) : usedNames(text, from, partial, known);
    return items.length ? { from, to: caret, items } : null;
  }
  if (!force) return null;
  const word = WORD.exec(before)?.[0] ?? "";
  // not a property of something else: `foo.pm`
  if (/\.\s*$/.test(before.slice(0, caret - word.length))) return null;
  const items = offer(TREE, word, ctx);
  return items.length ? { from: caret - word.length, to: caret, items } : null;
}
