/**
 * Scripts between voidHTTP's `pm.*` and the other clients' script APIs: Insomnia's `insomnia.*` (the same API under
 * another name), Bruno's `bru` / `req` / `res`, and Hoppscotch's `pw.*`. Common calls are mapped; a line that still
 * calls the other API afterwards has no match, and is commented out so the rest of the script runs.
 */

/** Not part of a longer name and not a member of something else (`x.pm`, `npm.`). */
const AT = "(?<![\\w$.])";

type Rule = [RegExp, string];
const rule = (from: string, to: string): Rule => [new RegExp(AT + from, "g"), to];

export interface Rewrite {
  code: string;
  /** a call was mapped */
  changed: boolean;
  /** lines commented out because nothing matched them */
  unmatched: number;
  /** the calls on those lines, e.g. "bru.runRequest" */
  calls: string[];
  /** mappings that were used, e.g. ["bru.setEnvVar", "pm.environment.set"] */
  used: [string, string][];
}

/**
 * Applies `rules` (each with a readable from → to for the report), then comments out every line that still calls
 * the other API (`left`). Lines that are already comments stay as they are.
 */
function rewrite(code: string, rules: (Rule & { show?: [string, string] })[], left: RegExp, mark: string): Rewrite {
  // string literals are held aside, so a test name or a log line that mentions `res.status` stays as written
  const held: string[] = [];
  let out = code.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, (m) => `\uE000${held.push(m) - 1}\uE001`);
  let changed = false;
  const used: [string, string][] = [];
  for (const r of rules) {
    const [re, to] = r;
    re.lastIndex = 0;
    if (!re.test(out)) continue;
    re.lastIndex = 0;
    out = out.replace(re, to);
    changed = true;
    if (r.show) used.push(r.show);
  }
  const calls = new Set<string>();
  let unmatched = 0;
  out = out
    .split("\n")
    .map((line) => {
      if (/^\s*\/\//.test(line)) return line;
      const hits = [...line.matchAll(left)].map((m) => m[0].replace(/\($/, ""));
      if (!hits.length) return line;
      unmatched++;
      for (const h of hits) calls.add(h);
      const indent = /^\s*/.exec(line)![0];
      return `${indent}// ${mark}: ${line.slice(indent.length)}`;
    })
    .join("\n")
    .replace(/\uE000(\d+)\uE001/g, (_, i: string) => held[Number(i)]);
  return { code: out, changed, unmatched, calls: [...calls], used };
}

/** One call argument: no top-level comma, parentheses nested one level deep (`bru.getVar("k")`). */
const ARG = "(?:[^,(){}]|\\([^()]*\\))+?";

const shown = (from: string, to: string, show: [string, string]): Rule & { show: [string, string] } => Object.assign(rule(from, to), { show });

// ---------- Bruno ----------

const BRU_TO_PM: (Rule & { show?: [string, string] })[] = [
  shown("bru\\.setEnvVar\\(", "pm.environment.set(", ["bru.setEnvVar", "pm.environment.set"]),
  shown("bru\\.getEnvVar\\(", "pm.environment.get(", ["bru.getEnvVar", "pm.environment.get"]),
  shown("bru\\.deleteEnvVar\\(", "pm.environment.unset(", ["bru.deleteEnvVar", "pm.environment.unset"]),
  shown("bru\\.setVar\\(", "pm.variables.set(", ["bru.setVar", "pm.variables.set"]),
  shown("bru\\.getVar\\(", "pm.variables.get(", ["bru.getVar", "pm.variables.get"]),
  shown("bru\\.deleteVar\\(", "pm.variables.unset(", ["bru.deleteVar", "pm.variables.unset"]),
  shown("bru\\.getCollectionVar\\(", "pm.collectionVariables.get(", ["bru.getCollectionVar", "pm.collectionVariables.get"]),
  shown("bru\\.getGlobalEnvVar\\(", "pm.globals.get(", ["bru.getGlobalEnvVar", "pm.globals.get"]),
  shown("bru\\.setGlobalEnvVar\\(", "pm.globals.set(", ["bru.setGlobalEnvVar", "pm.globals.set"]),
  shown("bru\\.interpolate\\(", "pm.variables.replaceIn(", ["bru.interpolate", "pm.variables.replaceIn"]),
  shown("bru\\.setNextRequest\\(", "pm.execution.setNextRequest(", ["bru.setNextRequest", "pm.execution.setNextRequest"]),
  shown("req\\.getUrl\\(\\)", "pm.request.url.toString()", ["req.getUrl()", "pm.request.url"]),
  shown("req\\.getMethod\\(\\)", "pm.request.method", ["req.getMethod()", "pm.request.method"]),
  shown("req\\.getHeaders\\(\\)", "pm.request.headers.toObject()", ["req.getHeaders()", "pm.request.headers"]),
  shown("req\\.getHeader\\(", "pm.request.headers.get(", ["req.getHeader", "pm.request.headers.get"]),
  shown(`req\\.setHeader\\(\\s*(${ARG})\\s*,\\s*(${ARG})\\s*\\)`, "pm.request.headers.upsert({ key: $1, value: $2 })", ["req.setHeader", "pm.request.headers.upsert"]),
  shown("res\\.getStatus\\(\\)", "pm.response.code", ["res.getStatus()", "pm.response.code"]),
  shown("res\\.status\\b", "pm.response.code", ["res.status", "pm.response.code"]),
  shown("res\\.getBody\\(\\)", "pm.response.json()", ["res.getBody()", "pm.response.json()"]),
  shown("res\\.body\\b", "pm.response.json()", ["res.body", "pm.response.json()"]),
  shown("res\\.getHeaders\\(\\)", "pm.response.headers.toObject()", ["res.getHeaders()", "pm.response.headers"]),
  shown("res\\.headers\\b", "pm.response.headers.toObject()", ["res.headers", "pm.response.headers"]),
  shown("res\\.getHeader\\(", "pm.response.headers.get(", ["res.getHeader", "pm.response.headers.get"]),
  shown("res\\.getResponseTime\\(\\)", "pm.response.responseTime", ["res.getResponseTime()", "pm.response.responseTime"]),
  shown("res\\.responseTime\\b", "pm.response.responseTime", ["res.responseTime", "pm.response.responseTime"]),
  // Bruno's test() and chai's expect() are globals there
  shown("test\\s*\\(", "pm.test(", ["test", "pm.test"]),
  shown("expect\\s*\\(", "pm.expect(", ["expect", "pm.expect"]),
];

const PM_TO_BRU: Rule[] = [
  rule("pm\\.environment\\.set\\(", "bru.setEnvVar("),
  rule("pm\\.environment\\.get\\(", "bru.getEnvVar("),
  rule("pm\\.environment\\.unset\\(", "bru.deleteEnvVar("),
  rule("pm\\.variables\\.set\\(", "bru.setVar("),
  rule("pm\\.variables\\.get\\(", "bru.getVar("),
  rule("pm\\.variables\\.unset\\(", "bru.deleteVar("),
  rule("pm\\.variables\\.replaceIn\\(", "bru.interpolate("),
  rule("pm\\.collectionVariables\\.get\\(", "bru.getCollectionVar("),
  rule("pm\\.collectionVariables\\.set\\(", "bru.setVar("),
  rule("pm\\.globals\\.get\\(", "bru.getGlobalEnvVar("),
  rule("pm\\.globals\\.set\\(", "bru.setGlobalEnvVar("),
  rule("pm\\.execution\\.setNextRequest\\(", "bru.setNextRequest("),
  rule("pm\\.request\\.url\\.toString\\(\\)", "req.getUrl()"),
  rule("pm\\.request\\.url\\b", "req.getUrl()"),
  rule("pm\\.request\\.method\\b", "req.getMethod()"),
  rule(`pm\\.request\\.headers\\.(?:upsert|add)\\(\\s*\\{\\s*key:\\s*(${ARG})\\s*,\\s*value:\\s*(${ARG})\\s*\\}\\s*\\)`, "req.setHeader($1, $2)"),
  rule("pm\\.request\\.headers\\.toObject\\(\\)", "req.getHeaders()"),
  rule("pm\\.request\\.headers\\.get\\(", "req.getHeader("),
  rule("pm\\.response\\.to\\.have\\.status\\(", "expect(res.getStatus()).to.equal("),
  rule("pm\\.response\\.code\\b", "res.getStatus()"),
  rule("pm\\.response\\.json\\(\\)", "res.getBody()"),
  rule("pm\\.response\\.text\\(\\)", '(typeof res.getBody() === "string" ? res.getBody() : JSON.stringify(res.getBody()))'),
  rule("pm\\.response\\.headers\\.toObject\\(\\)", "res.getHeaders()"),
  rule("pm\\.response\\.headers\\.get\\(", "res.getHeader("),
  rule("pm\\.response\\.responseTime\\b", "res.getResponseTime()"),
  rule("pm\\.test\\(", "test("),
  rule("pm\\.expect\\(", "expect("),
];

/** A Bruno script (`bru`, `req`, `res`, `test`, `expect`) as a voidHTTP one. */
export const bruToPm = (code: string) => rewrite(code, BRU_TO_PM, new RegExp(AT + "(bru|req|res)\\.\\w+", "g"), "no pm match");

/** A voidHTTP script as a Bruno one. */
export const pmToBru = (code: string) => rewrite(code, PM_TO_BRU, new RegExp(AT + "pm\\.\\w+(\\.\\w+)?", "g"), "no bru match");

// ---------- Insomnia: the same API, another name ----------

export const insomniaToPm = (code: string) => code.replace(new RegExp(AT + "insomnia\\.", "g"), "pm.");
export const pmToInsomnia = (code: string) => code.replace(new RegExp(AT + "pm\\.", "g"), "insomnia.");
export const usesInsomnia = (code: string) => new RegExp(AT + "insomnia\\.").test(code);

// ---------- Hoppscotch ----------

const PW_TO_PM: (Rule & { show?: [string, string] })[] = [
  shown("pw\\.env\\.set\\(", "pm.environment.set(", ["pw.env.set", "pm.environment.set"]),
  shown("pw\\.env\\.get(?:Resolve)?\\(", "pm.environment.get(", ["pw.env.get", "pm.environment.get"]),
  shown("pw\\.env\\.unset\\(", "pm.environment.unset(", ["pw.env.unset", "pm.environment.unset"]),
  shown("pw\\.env\\.resolve\\(", "pm.variables.replaceIn(", ["pw.env.resolve", "pm.variables.replaceIn"]),
  shown("pw\\.test\\(", "pm.test(", ["pw.test", "pm.test"]),
  shown("pw\\.expect\\(", "pm.expect(", ["pw.expect", "pm.expect"]),
  shown("pw\\.response\\.body\\b", "pm.response.json()", ["pw.response.body", "pm.response.json()"]),
  shown("pw\\.response\\.status\\b", "pm.response.code", ["pw.response.status", "pm.response.code"]),
  shown("pw\\.response\\.headers\\b", "pm.response.headers.all()", ["pw.response.headers", "pm.response.headers"]),
  // its jest-style matchers, as chai
  [/\.toBeLevel2xx\(\)/g, ".to.be.within(200, 299)"],
  [/\.toBeLevel3xx\(\)/g, ".to.be.within(300, 399)"],
  [/\.toBeLevel4xx\(\)/g, ".to.be.within(400, 499)"],
  [/\.toBeLevel5xx\(\)/g, ".to.be.within(500, 599)"],
  [/\.toBeType\(/g, ".to.be.a("],
  [/\.toHaveLength\(/g, ".to.have.lengthOf("],
  [/\.toInclude\(/g, ".to.include("],
  [/\.toBe\(/g, ".to.equal("],
];

/** A Hoppscotch script (`pw.*`, jest-style matchers) as a voidHTTP one. */
export const pwToPm = (code: string) => rewrite(code, PW_TO_PM, new RegExp(AT + "pw\\.\\w+(\\.\\w+)?", "g"), "no pm match");

// ---------- the report ----------

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Sums rewrites of many scripts for one note. */
export class RewriteTally {
  scripts = 0;
  unmatched = 0;
  calls = new Set<string>();
  used = new Map<string, string>();
  add(r: Rewrite) {
    if (r.changed || r.unmatched) this.scripts++;
    this.unmatched += r.unmatched;
    for (const c of r.calls) this.calls.add(c);
    for (const [a, b] of r.used) if (!this.used.has(a)) this.used.set(a, b);
  }
  /** "2 scripts are rewritten from `bru` to `pm` (`bru.setEnvVar` → `pm.environment.set`, …). 1 line has no match (`bru.runRequest`) and is commented out." */
  note(from: string): string | null {
    if (!this.scripts) return null;
    // the first two mappings that are about the API, not the test helpers
    const examples = [...this.used].filter(([a]) => a.includes(".")).slice(0, 2);
    const eg = examples.length ? ` (${examples.map(([a, b]) => `\`${a}\` → \`${b}\``).join(", ")})` : "";
    const head = `${plural(this.scripts, "script")} ${this.scripts === 1 ? "is" : "are"} rewritten from \`${from}\` to \`pm\`${eg}.`;
    if (!this.unmatched) return head;
    const calls = [...this.calls].slice(0, 3).map((c) => `\`${c}\``).join(", ");
    return `${head} ${plural(this.unmatched, "line")} ${this.unmatched === 1 ? "has" : "have"} no match (${calls}) and ${this.unmatched === 1 ? "is" : "are"} commented out.`;
  }
}

// ---------- Bruno assert lines as pm.test checks ----------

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
  const m = /^\s*(\w+)\s*(.*)$/s.exec(value);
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
