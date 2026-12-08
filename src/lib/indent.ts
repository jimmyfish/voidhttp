/** Auto-indent for CodeArea: pure text edits, applied by the editor through insertText so ⌘Z undoes them. */

export type IndentLang = "json" | "js" | "graphql" | "xml" | "plain";

export interface IndentEdit {
  /** replace value[from, to) with text */
  from: number;
  to: number;
  text: string;
  /** caret position after the edit (the selection's end when `anchor` is set) */
  caret: number;
  /** selection start after the edit; unset means a collapsed caret */
  anchor?: number;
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
 * Auto brackets and quotes (JSON, JavaScript, GraphQL). Typing an opener puts its closer after the caret; a quote typed
 * over a selection wraps it, a bracket replaces it. Typing a closer or quote that is already next steps over it. An opener only pairs where nothing would
 * stick to the closer (before whitespace, the end, a closer, or `,;:`), and a quote not right after a letter (`don't`).
 * Returns null when the key should type normally.
 */
export function pairEdit(value: string, start: number, end: number, key: string, lang: IndentLang): IndentEdit | null {
  if (lang !== "json" && lang !== "js" && lang !== "graphql") return null;
  const quote = quotesOf(lang).includes(key);
  if (!quote && !"([{".includes(key) && !CLOSERS.has(key)) return null;
  const next = value[end] ?? "";
  if (start !== end) {
    // only quotes wrap the selection ("sel"); a bracket types over it like any other key
    if (!quote) return null;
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

/**
 * Tab and Shift+Tab. Tab with no selection, or one inside a single line, types one INDENT in place of it;
 * a selection across lines indents every line it touches. Shift+Tab takes one level (INDENT or a tab)
 * off the front of every touched line, the caret's line included. The selection follows the text.
 * Returns null when nothing would change.
 */
export function tabEdit(value: string, start: number, end: number, outdent: boolean): IndentEdit | null {
  const multi = value.slice(start, end).includes("\n");
  if (!outdent && !multi) return { from: start, to: end, text: INDENT, caret: start + INDENT.length };

  const from = value.lastIndexOf("\n", start - 1) + 1;
  // a selection ending right after a newline leaves that next line alone
  const last = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const nl = value.indexOf("\n", last);
  const to = nl < 0 ? value.length : nl;
  const lines = value.slice(from, to).split("\n");

  // per line: where it starts in the old text, and how many characters it gains (+) or loses (-) at its front
  const shifts: { at: number; d: number }[] = [];
  let at = from;
  const out = lines.map((line) => {
    let d: number;
    let next: string;
    if (outdent) {
      const cut = line.startsWith(INDENT) ? INDENT.length : /^[ \t]/.test(line) ? 1 : 0;
      d = -cut;
      next = line.slice(cut);
    } else {
      // blank lines stay blank
      d = line.trim() ? INDENT.length : 0;
      next = d ? INDENT + line : line;
    }
    shifts.push({ at, d });
    at += line.length + 1;
    return next;
  });
  if (shifts.every((s) => s.d === 0)) return null;

  /** Where an old position lands; `keepLineStart` leaves a position at a line's very start in place. */
  const map = (pos: number, keepLineStart: boolean) => {
    let moved = 0;
    for (const s of shifts) {
      if (s.at > pos) break;
      if (s.at === pos && keepLineStart && s.d > 0) break;
      // outdent: a position inside the removed characters sits at the line start
      moved += s.d < 0 ? -Math.min(-s.d, pos - s.at) : s.d;
    }
    return pos + moved;
  };
  return { from, to, text: out.join("\n"), anchor: map(start, multi), caret: map(end, false) };
}

/** Backspace between an empty pair, `(|)` or `"|"`, takes both out. Null otherwise. */
export function unpairEdit(value: string, start: number, end: number, lang: IndentLang): IndentEdit | null {
  if (start !== end || start === 0 || (lang !== "json" && lang !== "js" && lang !== "graphql")) return null;
  const open = value[start - 1];
  const close = PAIRS[open];
  if (!close || value[start] !== close || (open !== close && !"([{".includes(open)) || (open === close && !quotesOf(lang).includes(open))) return null;
  return { from: start - 1, to: start + 1, text: "", caret: start - 1 };
}
