/** Tiny JSON tokenizer → HTML. No editor dependency, linear time. */

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A JSON object or array re-indented for display; null for anything else (plain text, a bare value, bad JSON). */
export const prettyJson = (text: string): string | null => {
  const t = text.trimStart();
  if (!t.startsWith("{") && !t.startsWith("[")) return null;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return null;
  }
};

/** Any JSON re-indented for display, or the text as it was when it does not parse. */
export const prettyOrSelf = (json: string) => {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
};

const TOKEN =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")(\s*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(\/\/.*|\/\*.*?(?:\*\/|$))/g;

export function highlightJson(src: string): string {
  let out = "";
  let last = 0;
  for (const m of src.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    out += esc(src.slice(last, i));
    if (m[1]) {
      out += m[2] ? `<span class="j-key">${esc(m[1])}</span>${m[2]}` : `<span class="j-str">${esc(m[1])}</span>`;
    } else if (m[3]) out += `<span class="j-bool">${m[3]}</span>`;
    else if (m[4]) out += `<span class="j-null">${m[4]}</span>`;
    else if (m[5]) out += `<span class="j-num">${m[5]}</span>`;
    else if (m[6]) out += `<span class="j-com">${esc(m[6])}</span>`;
    last = i + m[0].length;
  }
  return out + esc(src.slice(last));
}

const KEYWORDS = new Set(
  "const let var if else return function new typeof instanceof await async for of in while do break continue switch case default throw try catch finally class extends this true false null undefined delete void yield".split(
    " ",
  ),
);
// comment | string | number | identifier | a "/" that may open a regex literal
const JS_TOKEN =
  /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\[\s\S])*`?)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)|(\/)/g;
const REGEX_AT = /\/(?![*/])(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[dgimsuy]*/y;

/** Tiny JavaScript tokenizer for the Scripts editor: [class, text] runs over the whole source (comments and strings may span lines). */
function jsRuns(src: string): [string, string][] {
  const runs: [string, string][] = [];
  let last = 0;
  let prev = ""; // the last token that is not blank: a regex may follow an operator or a keyword, not a value
  JS_TOKEN.lastIndex = 0;
  for (let m = JS_TOKEN.exec(src); m; m = JS_TOKEN.exec(src)) {
    const i = m.index;
    const gap = src.slice(last, i);
    if (gap) runs.push(["", gap]);
    if (gap.trim()) prev = gap.trim().slice(-1);
    let cls = "";
    let text = m[0];
    if (m[1]) cls = "j-com";
    else if (m[2]) cls = "j-str";
    else if (m[3]) cls = "j-num";
    else if (m[4]) cls = KEYWORDS.has(m[4]) ? "j-kw" : m[4] === "pm" || m[4] === "console" ? "j-pm" : "";
    else if (m[5]) {
      REGEX_AT.lastIndex = i;
      const re = !prev || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || prev === "return" || prev === "typeof" ? REGEX_AT.exec(src) : null;
      if (re) {
        cls = "j-re";
        text = re[0];
        JS_TOKEN.lastIndex = i + text.length;
      }
    }
    runs.push([cls, text]);
    if (!m[1]) prev = m[4] && KEYWORDS.has(m[4]) ? m[4] : text.slice(-1);
    last = i + text.length;
  }
  if (last < src.length) runs.push(["", src.slice(last)]);
  return runs;
}

// comment | CDATA | <?…?> or <!DOCTYPE …> | tag: "<" or "</", name, attributes, ">" or "/>" | entity
// attributes stop at the next "<" (not allowed in a value), so a stray quote cannot swallow the rest of the document
const XML_TOKEN =
  /(<!--[\s\S]*?(?:-->|$))|(<!\[CDATA\[[\s\S]*?(?:\]\]>|$))|(<[?!][^<>]*>?)|(<\/?)([A-Za-z_][\w:.-]*)((?:[^<>"'/]|\/(?!>)|"[^"<]*"?|'[^'<]*'?)*)(\/?>)?|(&(?:#x?[\da-fA-F]+|[A-Za-z]\w*);)/g;
// inside a tag: attribute name | quoted value | "="
const XML_ATTR = /([A-Za-z_][\w:.-]*)|("[^"<]*"?|'[^'<]*'?)|(=)/g;

/** Tiny XML / HTML tokenizer: [class, text] runs over the whole source (comments, CDATA and tags may span lines). */
function xmlRuns(src: string): [string, string][] {
  const runs: [string, string][] = [];
  let last = 0;
  for (const m of src.matchAll(XML_TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) runs.push(["", src.slice(last, i)]);
    if (m[1] || m[3]) runs.push(["j-com", m[0]]);
    else if (m[2]) runs.push(["j-str", m[0]]);
    else if (m[8]) runs.push(["j-num", m[0]]);
    else {
      runs.push(["j-p", m[4]], ["j-kw", m[5]]);
      const attrs = m[6] ?? "";
      let at = 0;
      for (const a of attrs.matchAll(XML_ATTR)) {
        const j = a.index ?? 0;
        if (j > at) runs.push(["", attrs.slice(at, j)]);
        runs.push([a[1] ? "j-key" : a[2] ? "j-str" : "j-p", a[0]]);
        at = j + a[0].length;
      }
      if (at < attrs.length) runs.push(["", attrs.slice(at)]);
      if (m[7]) runs.push(["j-p", m[7]]);
    }
    last = i + m[0].length;
  }
  if (last < src.length) runs.push(["", src.slice(last)]);
  return runs;
}

/** Runs as `.l` lines, each run cut at its line breaks so a span never crosses a line. */
function runLines(runs: [string, string][]): string[] {
  const lines: string[] = [""];
  for (const [cls, text] of runs) {
    text.split("\n").forEach((part, k) => {
      if (k > 0) lines.push("");
      if (part) lines[lines.length - 1] += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
    });
  }
  return lines;
}

const GQL_KEYWORDS = new Set(["query", "mutation", "subscription", "fragment", "on", "true", "false", "null"]);
// comment | string | $variable | number | spread | name followed by ":" (argument, alias) | name
const GQL_TOKEN = /(#.*)|("(?:[^"\\]|\\.)*"?)|(\$[A-Za-z_]\w*)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(\.\.\.)|([A-Za-z_]\w*)(?=\s*:)|([A-Za-z_]\w*)/g;

/** One line of GraphQL: keywords, types (Capitalised), enum values (ALL_CAPS), arguments, variables, strings, comments. */
export function highlightGraphql(src: string): string {
  let out = "";
  let last = 0;
  for (const m of src.matchAll(GQL_TOKEN)) {
    const i = m.index ?? 0;
    out += esc(src.slice(last, i));
    const id = m[7];
    const cls = m[1]
      ? "j-com"
      : m[2]
        ? "j-str"
        : m[3]
          ? "g-var"
          : m[4]
            ? "j-num"
            : m[5]
              ? "j-p"
              : m[6]
                ? GQL_KEYWORDS.has(m[6]) ? "j-kw" : "g-arg"
                : GQL_KEYWORDS.has(id)
                  ? "j-kw"
                  : /^(?!ID$)[A-Z][A-Z0-9_]+$/.test(id)
                    ? "g-enum"
                    : /^[A-Z]/.test(id)
                      ? "g-type"
                      : "";
    out += cls ? `<span class="${cls}">${esc(m[0])}</span>` : esc(m[0]);
    last = i + m[0].length;
  }
  return out + esc(src.slice(last));
}

/** A `{{name}}` in highlighted HTML (escaped text, so no `<` or `>` inside); spans never cross a line. */
const VAR_HTML = /\{\{([^{}<>\n]*)\}\}/g;
const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Wraps each `{{name}}` as one token, braces in `<i>` so they can be dimmed; a name `known` says has no value is
 * flagged missing. Adds markup only, never characters: the layer under CodeArea's textarea keeps its character grid.
 */
function markVars(html: string, known: (name: string) => boolean): string {
  // a comment (`// "token": "{{x}}"` in JSONC, a script's `//`) is left as written: commented out is not sent
  return html
    .split(COMMENT_HTML)
    .map((part) =>
      part.startsWith('<span class="j-com">')
        ? part
        : part.replace(VAR_HTML, (m, raw: string) => {
            const name = unesc(raw).trim();
            if (!name) return m;
            return `<span class="ca-var${known(name) ? "" : " is-missing"}"><i>{{</i>${raw}<i>}}</i></span>`;
          }),
    )
    .join("");
}

/** A comment's span, kept whole by `split` (the capture group) so markVars can pass it over. */
const COMMENT_HTML = /(<span class="j-com">[^<]*<\/span>)/;

/** A JavaScript string's span: a `{{name}}` means something only in a string, not in code or a comment. */
const STR_HTML = /(<span class="j-str">)([^<]*)(<\/span>)/g;

const line = (lead: string, body: string, cls = "l") => `<span class="${cls}">${lead ? `<span class="ind">${lead}</span>` : ""}${body}</span>`;

/**
 * One `.l` block per line, leading indentation wrapped in `.ind` (indent guides),
 * tokens coloured for JSON (`true` or "json"), JavaScript ("js"), GraphQL ("graphql"), XML / HTML ("xml") or .env ("env"). `mark` (1-based) flags one line, e.g. where a script failed.
 * Line numbers come from CSS counters.
 */
/** One .env line: `# …` a comment (a disabled variable), else the name, `=`, and the value; `export ` in front stays a keyword. */
export function highlightEnv(line: string): string {
  if (/^\s*#/.test(line)) return `<span class="j-com">${esc(line)}</span>`;
  const m = /^(\s*)(export\s+)?([^=\s]+)(\s*=\s*)(.*)$/.exec(line);
  if (!m) return esc(line);
  const [, lead, exp, key, eq, value] = m;
  return `${esc(lead)}${exp ? `<span class="j-kw">${esc(exp)}</span>` : ""}<span class="j-key">${esc(key)}</span><span class="j-p">${esc(eq)}</span>${value ? `<span class="j-str">${esc(value)}</span>` : ""}`;
}

export function highlightLines(
  src: string,
  lang: boolean | "json" | "js" | "graphql" | "xml" | "env",
  mark?: number,
  /** marks `{{variables}}` (in JavaScript only inside strings): whether a name has a value; unset leaves them as text */
  known?: (name: string) => boolean,
): string {
  const cls = (i: number) => (i + 1 === mark ? "l err-line" : "l");
  const vars = (html: string) => (known ? markVars(html, known) : html);
  if (lang === "js" || lang === "xml") {
    // indentation is plain text at the start of a line: peel it off the rendered line
    return runLines(lang === "js" ? jsRuns(src) : xmlRuns(src))
      .map((h, i) => {
        const html = !known ? h : lang === "js" ? h.replace(STR_HTML, (_, open: string, text: string, close: string) => open + markVars(text, known) + close) : markVars(h, known);
        const m = /^ +/.exec(html);
        return line(m ? m[0] : "", m ? html.slice(m[0].length) : html, cls(i));
      })
      .join("");
  }
  const json = lang === true || lang === "json";
  return src
    .split("\n")
    .map((text, i) => {
      const m = /^ +/.exec(text);
      const lead = m ? m[0] : "";
      const rest = text.slice(lead.length);
      return line(lead, vars(json ? highlightJson(rest) : lang === "graphql" ? highlightGraphql(rest) : lang === "env" ? highlightEnv(rest) : esc(rest)), cls(i));
    })
    .join("");
}
