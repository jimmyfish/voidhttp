/** Auto-indent for CodeArea: pure text edits, applied by the editor through insertText so ⌘Z undoes them. */

export type IndentLang = "json" | "js" | "graphql" | "xml" | "plain";

export interface IndentEdit {
  /** replace value[from, to) with text */
  from: number;
  to: number;
  text: string;
  /** caret position after the edit */
  caret: number;
}

/** One level; matches what Tab inserts. */
export const INDENT = "  ";

const OPEN_TAG = /<[A-Za-z_][\w.:-]*(?:\s[^<>]*)?>$/;

/**
 * Enter at [start, end): the new line keeps the current line's indent, one level deeper after
 * `{` `[` `(` (or an XML open tag). Between a pair (`{|}`, `<a>|</a>`) the closer moves to its own line.
 */
export function newlineEdit(value: string, start: number, end: number, lang: IndentLang): IndentEdit {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const head = value.slice(lineStart, start);
  const indent = /^[ \t]*/.exec(head)![0];
  const before = head.trimEnd();
  // spaces right before the caret would otherwise dangle at the end of the old line
  const from = lineStart + before.length;
  // spaces right after the caret would otherwise sit in front of the next line's text
  const to = end + /^[ \t]*/.exec(value.slice(end))![0].length;
  const after = value.slice(to);

  let open = false;
  let close = false;
  if (lang === "xml") {
    open = OPEN_TAG.test(before) && !before.endsWith("/>");
    close = after.startsWith("</");
  } else if (lang !== "plain") {
    open = /[{[(]$/.test(before);
    close = /^[}\])]/.test(after);
  }

  if (open && close) {
    const text = `\n${indent}${INDENT}\n${indent}`;
    return { from, to, text, caret: from + 1 + indent.length + INDENT.length };
  }
  const text = `\n${indent}${open ? INDENT : ""}`;
  return { from, to, text, caret: from + text.length };
}

/**
 * Typing a closer (`}` `]` `)`, or the `/` of `</` in XML) on a line that is blank before the caret
 * drops it one level. Returns null when the key should type normally.
 */
export function closerEdit(value: string, start: number, end: number, key: string, lang: IndentLang): IndentEdit | null {
  if (start !== end) return null;
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const head = value.slice(lineStart, start);
  let indent: string;
  let tail: string;
  if (lang === "xml") {
    const m = key === "/" && /^([ \t]*)<$/.exec(head);
    if (!m) return null;
    indent = m[1];
    tail = "</";
  } else if (lang === "json" || lang === "js" || lang === "graphql") {
    if (!"}])".includes(key) || !/^[ \t]*$/.test(head)) return null;
    indent = head;
    tail = key;
  } else {
    return null;
  }
  const cut = indent.endsWith(INDENT) ? INDENT.length : indent.endsWith("\t") ? 1 : 0;
  if (!cut) return null;
  const text = indent.slice(0, indent.length - cut) + tail;
  return { from: lineStart, to: start, text, caret: lineStart + text.length };
}

const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
const CLOSERS = new Set([")", "]", "}"]);

/** The quotes a language pairs: JSON and GraphQL only use double quotes. */
const quotesOf = (lang: IndentLang) => (lang === "js" ? "\"'`" : lang === "json" || lang === "graphql" ? '"' : "");

/**
 * Auto brackets and quotes (JSON, JavaScript, GraphQL). Typing an opener puts its closer after the caret, or around the
 * selection; typing a closer or quote that is already next steps over it. An opener only pairs where nothing would
 * stick to the closer (before whitespace, the end, a closer, or `,;:`), and a quote not right after a letter (`don't`).
 * Returns null when the key should type normally.
 */
export function pairEdit(value: string, start: number, end: number, key: string, lang: IndentLang): IndentEdit | null {
  if (lang !== "json" && lang !== "js" && lang !== "graphql") return null;
  const quote = quotesOf(lang).includes(key);
  if (!quote && !"([{".includes(key) && !CLOSERS.has(key)) return null;
  const next = value[end] ?? "";
  if (start !== end) {
    // wrap the selection: (sel) "sel"
    if (CLOSERS.has(key)) return null;
    const text = key + value.slice(start, end) + PAIRS[key];
    return { from: start, to: end, text, caret: start + text.length - 1 };
  }
  // the closer or quote is already there: step over it
  if ((CLOSERS.has(key) || quote) && next === key) return { from: start, to: start, text: "", caret: start + 1 };
  if (CLOSERS.has(key)) return null;
  if (next && !/[\s)\]},;:]/.test(next)) return null;
  if (quote) {
    const prev = value[start - 1] ?? "";
    if (/[\w$\\]/.test(prev) || prev === key) return null;
  }
  return { from: start, to: start, text: key + PAIRS[key], caret: start + 1 };
}

/** Backspace between an empty pair, `(|)` or `"|"`, takes both out. Null otherwise. */
export function unpairEdit(value: string, start: number, end: number, lang: IndentLang): IndentEdit | null {
  if (start !== end || start === 0 || (lang !== "json" && lang !== "js" && lang !== "graphql")) return null;
  const open = value[start - 1];
  const close = PAIRS[open];
  if (!close || value[start] !== close || (open !== close && !"([{".includes(open)) || (open === close && !quotesOf(lang).includes(open))) return null;
  return { from: start - 1, to: start + 1, text: "", caret: start - 1 };
}
