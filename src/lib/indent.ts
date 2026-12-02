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
