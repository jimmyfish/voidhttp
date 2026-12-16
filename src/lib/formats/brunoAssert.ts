/**
 * Bruno's `assert` lines (`res.status: eq 200`), both ways: into Assert tab rows, or `pm.test` checks where the tab
 * has no row for one, and Assert tab rows back into assert lines.
 */
import type { Assertion, AssertRule } from "../../types";
import { newAssertion, normalPath, pathAsJs } from "../assert";
import type { BruEntry } from "./bruLang";
import { bruToPm } from "./scripts";

/** The value side of an assert line: its check word, then the argument (`eq 200`, `isDefined`). */
const OP = /^\s*(\w+)\s*(.*)$/s;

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

/** Bruno's type checks, by the type the Assert tab's "type" rule names. */
const TYPE_CHECK: Record<string, string> = { string: "isString", number: "isNumber", boolean: "isBoolean", array: "isArray", object: "isJson" };
/** The same, by check word. */
const CHECK_TYPE: Record<string, string> = Object.fromEntries(Object.entries(TYPE_CHECK).map(([type, check]) => [check, type]));
/** A table's own entry for a key: a word like `constructor` must not find Object.prototype's. */
const own = (table: Record<string, string>, k: string): string | undefined => (Object.prototype.hasOwnProperty.call(table, k) ? table[k] : undefined);

/** One assert line (`res.body.id: isDefined`) as an Assert tab row; null when the tab has no row for it. */
export function assertFromBruno(subject: string, value: string, enabled: boolean): Assertion | null {
  const subj = subject.trim();
  const m = OP.exec(value);
  if (!m) return null;
  const [, op, arg] = m;
  let rule: AssertRule;
  let val = arg.trim();
  if (own(BRU_RULE, op)) rule = BRU_RULE[op];
  else if (op === "isDefined" || op === "isUndefined") [rule, val] = [op === "isDefined" ? "exists" : "notExists", ""];
  else if (op === "isNull") [rule, val] = ["eq", "null"];
  else if (own(CHECK_TYPE, op)) [rule, val] = ["type", CHECK_TYPE[op]];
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
export function assertToBruno(a: Assertion): BruEntry | null {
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
  const type = t.toLowerCase();
  const value =
    a.rule === "exists"
      ? "isDefined"
      : a.rule === "notExists"
        ? "isUndefined"
        : a.rule === "type"
          ? type === "null"
            ? "isNull"
            : own(TYPE_CHECK, type)
          : `${a.rule} ${t}`;
  return value ? { key, value, enabled: a.enabled } : null;
}

// ---------- assert lines as pm.test checks ----------

/** The value side of an assert (`eq 200`, `contains "ok"`, `isDefined`) as JavaScript. */
function assertValue(v: string): string {
  const t = v.trim();
  if (!t) return '""';
  if (/^(-?\d+(\.\d+)?|true|false|null|undefined)$/.test(t) || /^["'`[{]/.test(t)) return t;
  const ref = /^\{\{([^{}]+)\}\}$/.exec(t);
  if (ref) return `pm.variables.get(${JSON.stringify(ref[1].trim())})`;
  return JSON.stringify(t);
}

/** The left side (`res.status`, `res.body.items.length`, `res.headers.content-type`) as voidHTTP script. */
function assertSubject(s: string): string {
  const t = s.trim();
  const header = /^res\.headers\.(.+)$/.exec(t);
  if (header && !/^\w+\(/.test(header[1])) return `pm.response.headers.get(${JSON.stringify(header[1].replace(/^\[["']|["']\]$/g, ""))})`;
  return bruToPm(t).code;
}

const CHECK: Record<string, (v: string) => string> = {
  eq: (v) => `.to.eql(${v})`,
  neq: (v) => `.to.not.eql(${v})`,
  gt: (v) => `.to.be.above(${v})`,
  gte: (v) => `.to.be.at.least(${v})`,
  lt: (v) => `.to.be.below(${v})`,
  lte: (v) => `.to.be.at.most(${v})`,
  in: (v) => `.to.be.oneOf(${v})`,
  notIn: (v) => `.to.not.be.oneOf(${v})`,
  contains: (v) => `.to.include(${v})`,
  notContains: (v) => `.to.not.include(${v})`,
  length: (v) => `.to.have.lengthOf(${v})`,
  matches: (v) => `.to.match(new RegExp(${v}))`,
  notMatches: (v) => `.to.not.match(new RegExp(${v}))`,
  isEmpty: () => ".to.be.empty",
  isNotEmpty: () => ".to.not.be.empty",
  isNull: () => ".to.be.null",
  isUndefined: () => ".to.be.undefined",
  isDefined: () => ".to.not.be.undefined",
  isTruthy: () => ".to.be.ok",
  isFalsy: () => ".to.not.be.ok",
  isJson: () => '.to.be.an("object")',
  isNumber: () => '.to.be.a("number")',
  isString: () => '.to.be.a("string")',
  isBoolean: () => '.to.be.a("boolean")',
  isArray: () => '.to.be.an("array")',
};

/** One Bruno assert line (`res.status: eq 200`) as a `pm.test` check; a disabled one comes in commented out. */
export function assertToPmTest(subject: string, value: string, enabled: boolean): string {
  const m = OP.exec(value);
  const op = m?.[1] ?? "eq";
  let arg = m?.[2] ?? "";
  let check = CHECK[op];
  // `between 1, 10`, `startsWith x`, `endsWith x`; anything unknown is read as `eq <value>`
  const subj = assertSubject(subject);
  let body: string;
  if (op === "between") {
    const [lo, hi] = arg.split(",").map((x) => assertValue(x));
    body = `pm.expect(${subj}).to.be.within(${lo}, ${hi ?? lo})`;
  } else if (op === "startsWith" || op === "endsWith") {
    body = `pm.expect(String(${subj}).${op}(${assertValue(arg)})).to.be.true`;
  } else {
    if (!check) {
      check = CHECK.eq;
      arg = value;
    }
    body = `pm.expect(${subj})${check(assertValue(arg))}`;
  }
  const line = `pm.test(${JSON.stringify(`${subject.trim()}: ${value.trim()}`)}, () => ${body});`;
  return enabled ? line : `// ${line}`;
}
