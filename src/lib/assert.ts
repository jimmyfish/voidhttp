/**
 * Assertions: the Assert tab's rows, checks on a response written as data instead of script.
 * They run after the post-response script (so expected values see the variables it set), whether
 * scripts are on or not, and land in the same Tests list as `pm.test`.
 */
import type { Assertion, AssertRule, AssertTarget, HttpResponse, ScriptTest } from "../types";
import { compile, JsonPathError, query } from "./jsonpath";
import { formatBytes, uid } from "./model";
import { resolve, type VarScope } from "./vars";

// AssertTarget and AssertRule (src/types/scripts.ts) are these ids: the menus and the types share one list
export const TARGETS = [
  { id: "status", label: "Status code" },
  { id: "statusText", label: "Status text" },
  { id: "time", label: "Response time" },
  { id: "size", label: "Body size" },
  { id: "header", label: "Header" },
  { id: "body", label: "Body" },
] as const;

export const RULES = [
  { id: "eq", label: "equals" },
  { id: "neq", label: "does not equal" },
  { id: "gt", label: "greater than" },
  { id: "gte", label: "at least" },
  { id: "lt", label: "less than" },
  { id: "lte", label: "at most" },
  { id: "in", label: "is one of" },
  { id: "notIn", label: "is not one of" },
  { id: "contains", label: "contains" },
  { id: "notContains", label: "does not contain" },
  { id: "exists", label: "exists" },
  { id: "notExists", label: "does not exist" },
  { id: "type", label: "is type" },
  { id: "length", label: "has length" },
  { id: "matches", label: "matches" },
] as const;

/** The types `is type` knows, as JSON names them. */
export const TYPES = ["string", "number", "boolean", "null", "array", "object"] as const;

export const targetLabel = (t: AssertTarget) => TARGETS.find((x) => x.id === t)?.label ?? t;
export const ruleLabel = (r: AssertRule) => RULES.find((x) => x.id === r)?.label ?? r;
/** Targets with a header name or JSONPath beside them. */
export const hasPath = (t: AssertTarget) => t === "header" || t === "body";
/** Rules with nothing to compare with. */
export const noValue = (r: AssertRule) => r === "exists" || r === "notExists";
/** The unit an expected number is in, for targets that have one. */
export const unitOf = (t: AssertTarget) => (t === "time" ? "ms" : t === "size" ? "bytes" : "");

export const newAssertion = (target: AssertTarget = "status", rule: AssertRule = "eq", value = "", path = ""): Assertion => ({
  id: uid(),
  enabled: true,
  target,
  path,
  rule,
  value,
});

const isAssertTarget = (v: unknown): v is AssertTarget => TARGETS.some((t) => t.id === v);
const isAssertRule = (v: unknown): v is AssertRule => RULES.some((r) => r.id === v);

/** Rows from a file: only ones of the right shape, with fresh ids. */
export function saneAssertions(v: unknown): Assertion[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v
    .filter((a) => a && typeof a === "object" && isAssertTarget(a.target) && isAssertRule(a.rule))
    .map((a) => ({
      id: uid(),
      enabled: a.enabled !== false,
      target: a.target as AssertTarget,
      path: typeof a.path === "string" ? a.path : "",
      rule: a.rule as AssertRule,
      value: typeof a.value === "string" ? a.value : a.value == null ? "" : JSON.stringify(a.value),
    }));
  return out.length ? out : undefined;
}

/** The test's name in the Tests list; `code` parts are in backticks. */
export function assertName(a: Assertion): string {
  const subject =
    a.target === "body" ? (a.path.trim() ? `\`${a.path.trim()}\`` : "Body") : a.target === "header" ? `Header \`${a.path.trim()}\`` : targetLabel(a.target);
  if (noValue(a.rule)) return `${subject} ${ruleLabel(a.rule)}`;
  const unit = unitOf(a.target);
  return `${subject} ${ruleLabel(a.rule)} \`${a.value.trim()}${unit && a.value.trim() ? ` ${unit}` : ""}\``;
}

/** `$.a.b` as written, `a.b` and `[0].a` with the `$` it leaves out. */
export function normalPath(p: string): string {
  const t = p.trim();
  if (!t || t === "$") return "$";
  if (t.startsWith("$")) return t;
  return t.startsWith("[") ? `$${t}` : `$.${t}`;
}

/** What an expected value means: JSON when it reads as JSON (`200`, `"ok"`, `true`, `[1,2]`), else the text itself. */
function parseExpected(raw: string): unknown {
  const t = raw.trim();
  if (!t) return "";
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
}

/** `is one of`: a JSON array, or a comma-separated list. */
function parseList(raw: string): unknown[] {
  const v = parseExpected(raw);
  if (Array.isArray(v)) return v;
  return raw.split(",").map((x) => parseExpected(x));
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => deepEqual(x, (b as unknown[])[i]));
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Equal as JSON, or as text: a header's `212` equals an expected 212, a body's `"200"` equals an expected `200` written as text. */
function same(actual: unknown, expected: unknown): boolean {
  if (deepEqual(actual, expected)) return true;
  const scalar = (v: unknown) => v === null || ["string", "number", "boolean"].includes(typeof v);
  return scalar(actual) && scalar(expected) && (typeof actual === "string" || typeof expected === "string") && String(actual) === String(expected);
}

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

const MAX_SHOWN = 80;
/** A value as the Tests list and the Last send column show it. */
export function show(v: unknown): string {
  if (v === undefined) return "nothing";
  const s = typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v) ?? String(v);
  return s.length > MAX_SHOWN ? `${s.slice(0, MAX_SHOWN - 1)}…` : s;
}

/** `/^a/i` with its flags, or the whole text as a pattern. */
function toRegExp(raw: string): RegExp {
  const m = /^\/(.*)\/([dgimsuvy]*)$/s.exec(raw.trim());
  return m ? new RegExp(m[1], m[2].replace(/[gy]/g, "")) : new RegExp(raw.trim());
}

/** The response's body as JSON, read once per send. */
type Body = { ok: true; value: unknown } | { ok: false; why: string };
function readBody(res: HttpResponse): Body {
  if (res.bodyEncoding !== "utf8") return { ok: false, why: "the body is binary" };
  try {
    return { ok: true, value: JSON.parse(res.body) };
  } catch {
    return { ok: false, why: "the body is not JSON" };
  }
}

/** What a target reads from the response; `missing` when there is nothing there (no such header, nothing at the path). */
type Read = { value: unknown; shown: string; missing?: boolean } | { error: string };
function read(a: Assertion, res: HttpResponse, body: () => Body): Read {
  switch (a.target) {
    case "status":
      return { value: res.status, shown: String(res.status) };
    case "statusText":
      return { value: res.statusText, shown: res.statusText || "(none)" };
    case "time":
      return { value: res.elapsedMs, shown: `${res.elapsedMs} ms` };
    case "size":
      return { value: res.size, shown: formatBytes(res.size) };
    case "header": {
      const name = a.path.trim().toLowerCase();
      if (!name) return { error: "no header name" };
      const hits = res.headers.filter((h) => h.key.toLowerCase() === name).map((h) => h.value);
      return hits.length ? { value: hits.join(", "), shown: hits.join(", ") } : { value: undefined, shown: `there is no ${a.path.trim()} header`, missing: true };
    }
    case "body": {
      const path = normalPath(a.path);
      if (path === "$") {
        const b = body();
        // the whole body: JSON when it is, otherwise its text (`contains`, `matches` on plain text)
        if (b.ok) return { value: b.value, shown: show(b.value) };
        if (res.bodyEncoding !== "utf8") return { error: "the body is binary" };
        return { value: res.body, shown: show(res.body) };
      }
      let compiled;
      try {
        compiled = compile(path);
      } catch (e) {
        return { error: `bad path: ${e instanceof JsonPathError ? e.message : String(e)}` };
      }
      const b = body();
      if (!b.ok) return { error: b.why };
      const hits = query(b.value, compiled);
      if (!hits.length) return { value: undefined, shown: `there is nothing at ${path}`, missing: true };
      const value = compiled.singular ? hits[0] : hits;
      return { value, shown: show(value) };
    }
  }
}

/** Checks one rule; null when it holds, otherwise why not. */
function judge(rule: AssertRule, r: { value: unknown; shown: string; missing?: boolean }, raw: string, vars: string): string | null {
  const got = r.missing ? `but ${r.shown}` : `got ${r.shown}`;
  const exp = parseExpected(raw);
  const want = `${show(exp)}${vars}`;
  const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
  switch (rule) {
    case "exists":
      return r.missing ? `expected it to exist, ${got}` : null;
    case "notExists":
      return r.missing ? null : `expected nothing, ${got}`;
  }
  if (r.missing) return `expected ${ruleLabel(rule)} ${want}, ${got}`;
  const v = r.value;
  switch (rule) {
    case "eq":
      return same(v, exp) ? null : `expected ${want}, ${got}`;
    case "neq":
      return same(v, exp) ? `expected anything but ${want}, ${got}` : null;
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const a = num(v);
      const b = num(exp);
      if (Number.isNaN(b)) return `${show(exp)}${vars} is not a number`;
      if (Number.isNaN(a)) return `expected a number, ${got}`;
      const ok = rule === "gt" ? a > b : rule === "gte" ? a >= b : rule === "lt" ? a < b : a <= b;
      const words = { gt: "more than", gte: "at least", lt: "less than", lte: "at most" }[rule];
      return ok ? null : `expected ${words} ${want}, ${got}`;
    }
    case "in":
    case "notIn": {
      const list = parseList(raw);
      const hit = list.some((x) => same(v, x));
      const shownList = `${show(list)}${vars}`;
      if (rule === "in") return hit ? null : `expected one of ${shownList}, ${got}`;
      return hit ? `expected none of ${shownList}, ${got}` : null;
    }
    case "contains":
    case "notContains": {
      let hit: boolean;
      if (typeof v === "string") hit = v.includes(typeof exp === "string" ? exp : raw.trim());
      else if (Array.isArray(v)) hit = v.some((x) => same(x, exp));
      else if (v && typeof v === "object") hit = Object.prototype.hasOwnProperty.call(v, String(exp));
      else return `expected text, a list or an object, ${got}`;
      if (rule === "contains") return hit ? null : `expected it to contain ${want}, ${got}`;
      return hit ? `expected it not to contain ${want}, ${got}` : null;
    }
    case "type": {
      const t = raw.trim().toLowerCase();
      if (!(TYPES as readonly string[]).includes(t)) return `unknown type ${show(raw.trim())}: use ${TYPES.join(", ")}`;
      return typeOf(v) === t ? null : `expected ${t === "array" || t === "object" ? "an" : "a"} ${t}, got ${typeOf(v)} ${r.shown}`;
    }
    case "length": {
      const n = num(exp);
      if (Number.isNaN(n)) return `${show(exp)}${vars} is not a number`;
      const len = typeof v === "string" || Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : undefined;
      if (len === undefined) return `expected text, a list or an object, ${got}`;
      return len === n ? null : `expected length ${n}${vars}, got length ${len}`;
    }
    case "matches": {
      let re: RegExp;
      try {
        re = toRegExp(raw);
      } catch (e) {
        return `bad pattern: ${(e as Error).message}`;
      }
      const text = typeof v === "string" ? v : JSON.stringify(v);
      return re.test(text) ? null : `expected it to match ${show(raw.trim())}${vars}, ${got}`;
    }
  }
  return null;
}

/** The enabled rows checked against a response, in order, as Tests list entries. */
export function checkAssertions(rows: Assertion[], res: HttpResponse, scope: VarScope): ScriptTest[] {
  let parsed: Body | undefined;
  const body = () => (parsed ??= readBody(res));
  return rows
    .filter((a) => a.enabled)
    .map((a): ScriptTest => {
      const name = assertName(a);
      const r = read(a, res, body);
      if ("error" in r) return { name, passed: false, error: r.error, assert: a.id };
      const raw = noValue(a.rule) ? "" : resolve(a.value, scope);
      // say where a variable's value came in, so `expected "IDR"` reads against the `{{currency}}` in the row
      const vars = !noValue(a.rule) && raw !== a.value && /\{\{/.test(a.value) ? ` (${a.value.trim()})` : "";
      const why = judge(a.rule, r, raw, vars);
      return { name, passed: !why, ...(why && { error: why }), assert: a.id, actual: r.missing ? "missing" : r.shown };
    });
}

// ---------- assertions as pm.test, for exports to formats that have no assertions of their own ----------

/** `$.a.b[0]` and `$['x-y']` as optional JavaScript property access (`?.a?.b?.[0]`); null for paths with filters, wildcards or `..`. */
export function pathAsJs(path: string): string | null {
  const p = normalPath(path);
  if (p === "$") return "";
  let out = "";
  const re = /\.([A-Za-z_$][\w$]*)|\[(-?\d+)\]|\[(['"])((?:(?!\3).)*)\3\]/gy;
  let i = 1;
  re.lastIndex = 1;
  for (let m = re.exec(p); m; m = re.exec(p)) {
    out += m[1] !== undefined ? `?.${m[1]}` : m[2] !== undefined ? (m[2].startsWith("-") ? `?.at(${m[2]})` : `?.[${m[2]}]`) : `?.[${JSON.stringify(m[4])}]`;
    i = re.lastIndex;
  }
  return i === p.length ? out : null;
}

/** Chai assertion suffixes shared by Assert tab export and Bruno assert conversion. */
export const RULE_TO_CHAI = {
  eq: (v: string) => `.to.eql(${v})`,
  neq: (v: string) => `.to.not.eql(${v})`,
  gt: (v: string) => `.to.be.above(${v})`,
  gte: (v: string) => `.to.be.at.least(${v})`,
  lt: (v: string) => `.to.be.below(${v})`,
  lte: (v: string) => `.to.be.at.most(${v})`,
  in: (v: string) => `.to.be.oneOf(${v})`,
  notIn: (v: string) => `.to.not.be.oneOf(${v})`,
  contains: (v: string) => `.to.include(${v})`,
  notContains: (v: string) => `.to.not.include(${v})`,
  length: (v: string) => `.to.have.lengthOf(${v})`,
} as const;

const jsLiteral = (raw: string): string => {
  const t = raw.trim();
  if (/\{\{[^{}]+\}\}/.test(t)) {
    // the variable resolves at run time: compared as text, or as JSON when it reads as JSON
    return `((v) => { try { return JSON.parse(v); } catch { return v; } })(pm.variables.replaceIn(${JSON.stringify(t)}))`;
  }
  return JSON.stringify(parseExpected(t));
};

/** One row as a `pm.test` line; a row with no pm equivalent comes back as a comment saying so. */
export function assertionAsPmTest(a: Assertion): string {
  const name = JSON.stringify(assertName(a).replace(/`/g, ""));
  let subject: string;
  switch (a.target) {
    case "status":
      subject = "pm.response.code";
      break;
    case "statusText":
      subject = "pm.response.status";
      break;
    case "time":
      subject = "pm.response.responseTime";
      break;
    case "size":
      subject = "pm.response.responseSize";
      break;
    case "header":
      subject = `pm.response.headers.get(${JSON.stringify(a.path.trim())})`;
      break;
    case "body": {
      const js = pathAsJs(a.path);
      if (js === null) return `// Assert row left out: ${assertName(a).replace(/`/g, "")} (this JSONPath has no plain JavaScript form)`;
      subject = js ? `pm.response.json()${js}` : "pm.response.text()";
      break;
    }
  }
  const v = jsLiteral(a.value);
  const check: Record<AssertRule, string> = {
    eq: RULE_TO_CHAI.eq(v),
    neq: RULE_TO_CHAI.neq(v),
    gt: RULE_TO_CHAI.gt(v),
    gte: RULE_TO_CHAI.gte(v),
    lt: RULE_TO_CHAI.lt(v),
    lte: RULE_TO_CHAI.lte(v),
    in: RULE_TO_CHAI.in(JSON.stringify(parseList(a.value))),
    notIn: RULE_TO_CHAI.notIn(JSON.stringify(parseList(a.value))),
    contains: RULE_TO_CHAI.contains(v),
    notContains: RULE_TO_CHAI.notContains(v),
    exists: ".to.not.be.undefined",
    notExists: ".to.be.undefined",
    type: (() => {
      const t = a.value.trim().toLowerCase();
      return t === "null" ? ".to.be.null" : `.to.be.${t === "array" || t === "object" ? "an" : "a"}(${JSON.stringify(t)})`;
    })(),
    length: RULE_TO_CHAI.length(v),
    matches: `.to.match(${(() => {
      try {
        return String(toRegExp(a.value));
      } catch {
        return JSON.stringify(a.value.trim());
      }
    })()})`,
  };
  const line = `pm.test(${name}, () => pm.expect(${subject})${check[a.rule]});`;
  return a.enabled ? line : `// ${line}`;
}

/** The rows as script lines, for the end of a post-response script. */
export function assertionsAsScript(rows: Assertion[] | undefined): string {
  if (!rows?.length) return "";
  return `// from the Assert tab\n${rows.map(assertionAsPmTest).join("\n")}`;
}
