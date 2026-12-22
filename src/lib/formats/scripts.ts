/**
 * Scripts between voidHTTP's `pm.*` and the other clients' script APIs: Insomnia's `insomnia.*` (the same API under
 * another name), Bruno's `bru` / `req` / `res`, and Hoppscotch's `pw.*`. Common calls are mapped; a line that still
 * calls the other API afterwards has no match, and is commented out so the rest of the script runs.
 */
import { plural } from "../text";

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
 * Holds string literals, template literal text (leaving `${...}` expressions exposed for rewriting), and `//` / `/*`
 * comments aside as placeholders so rewrites and unmatched-call checks only touch real code.
 */
function shield(code: string): { text: string; restore: (s: string) => string } {
  const held: string[] = [];
  const hold = (s: string) => `\uE000${held.push(s) - 1}\uE001`;
  let out = "";
  let i = 0;
  const tplBraces: number[] = [];
  const scanTemplate = (start: number) => {
    while (i < code.length) {
      if (code[i] === "\\") { i += 2; continue; }
      if (code[i] === "`") {
        i++;
        out += hold(code.slice(start, i));
        return;
      }
      if (code[i] === "$" && code[i + 1] === "{") {
        i += 2;
        out += hold(code.slice(start, i));
        tplBraces.push(1);
        return;
      }
      i++;
    }
    out += hold(code.slice(start, i));
  };
  while (i < code.length) {
    const c = code[i];
    if (c === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i + 2);
      const end = nl === -1 ? code.length : nl;
      out += hold(code.slice(i, end));
      i = end;
      continue;
    }
    if (c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      const to = end === -1 ? code.length : end + 2;
      out += hold(code.slice(i, to));
      i = to;
      continue;
    }
    if (c === "'" || c === '"') {
      const start = i++;
      while (i < code.length && code[i] !== c && code[i] !== "\n") i += code[i] === "\\" ? 2 : 1;
      if (i < code.length && code[i] === c) i++;
      out += hold(code.slice(start, i));
      continue;
    }
    if (c === "`") {
      const start = i++;
      scanTemplate(start);
      continue;
    }
    if (tplBraces.length) {
      if (c === "{") tplBraces[tplBraces.length - 1]++;
      else if (c === "}") {
        tplBraces[tplBraces.length - 1]--;
        if (tplBraces[tplBraces.length - 1] === 0) {
          tplBraces.pop();
          const start = i++;
          scanTemplate(start);
          continue;
        }
      }
    }
    out += c;
    i++;
  }
  return {
    text: out,
    restore: (s: string) => s.replace(/\uE000(\d+)\uE001/g, (_, idx: string) => held[Number(idx)]),
  };
}

/**
 * Applies `rules` (each with a readable from → to for the report), then comments out every line that still calls
 * the other API (`left`). Lines that are already comments stay as they are.
 */
function rewrite(code: string, rules: (Rule & { show?: [string, string] })[], left: RegExp, mark: string): Rewrite {
  const { text, restore } = shield(code);
  let out = text;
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
  out = restore(
    out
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
      .join("\n"),
  );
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

const replaceShielded = (code: string, re: RegExp, to: string): string => {
  const { text, restore } = shield(code);
  return restore(text.replace(re, to));
};

export const insomniaToPm = (code: string) => replaceShielded(code, new RegExp(AT + "insomnia\\.", "g"), "pm.");
export const pmToInsomnia = (code: string) => replaceShielded(code, new RegExp(AT + "pm\\.", "g"), "insomnia.");
export const usesInsomnia = (code: string) => new RegExp(AT + "insomnia\\.").test(shield(code).text);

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
