/**
 * JSON with comments (JSONC) for request bodies: `//` and `/* *\/` comments plus trailing commas
 * are allowed while editing, and stripped before the body is sent.
 */

type Tok =
  | { t: "str" | "lit" | "punct"; v: string }
  | { t: "line" | "block"; v: string; ownLine: boolean };

/** Advances past a double-quoted JSON string starting at `i` (returns the index after the closing `"` or newline). */
export function scanString(src: string, i: number, stopAtNewline = true): number {
  let j = i + 1;
  while (j < src.length && src[j] !== '"' && (!stopAtNewline || src[j] !== "\n")) j += src[j] === "\\" ? 2 : 1;
  return Math.min(j + 1, src.length);
}

/** Advances past a `//` or `/* *\/` comment starting at `i`. Returns `i` if no comment starts there. */
export function scanComment(src: string, i: number): number {
  if (src[i] !== "/") return i;
  if (src[i + 1] === "/") {
    const end = src.indexOf("\n", i + 2);
    return end === -1 ? src.length : end;
  }
  if (src[i + 1] === "*") {
    const end = src.indexOf("*/", i + 2);
    return end === -1 ? src.length : end + 2;
  }
  return i;
}

/** Advances past a `{{variable}}` reference starting at `i` (no nested braces or newlines). Returns `i` if none starts there. */
export function scanVar(src: string, i: number): number {
  if (src[i] !== "{" || src[i + 1] !== "{") return i;
  const end = src.indexOf("}}", i + 2);
  if (end === -1) return i;
  const inner = src.slice(i + 2, end);
  if (inner.includes("{") || inner.includes("}") || inner.includes("\n")) return i;
  return end + 2;
}

/** True when `s` starts like a JSON object or array (not an unquoted `{{variable}}`). */
export const looksJson = (s: string): boolean => /^\s*(?:\[|\{(?!\{))/.test(s);

/** Parses JSONC, also accepting unquoted `{{variable}}` placeholders outside strings. */
export function parseJsoncLoose(raw: string): { ok: true; value: unknown } | { ok: false } {
  const src = stripJsonComments(raw);
  try {
    return { ok: true, value: JSON.parse(src) };
  } catch {
    // fall through: quote unquoted {{variable}} placeholders outside strings
  }
  let quoted = "";
  let i = 0;
  while (i < src.length) {
    if (src[i] === '"') {
      const end = scanString(src, i);
      quoted += src.slice(i, end);
      i = end;
      continue;
    }
    const vEnd = scanVar(src, i);
    if (vEnd > i) {
      quoted += JSON.stringify(src.slice(i, vEnd));
      i = vEnd;
      continue;
    }
    quoted += src[i++];
  }
  if (quoted === src) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(quoted) };
  } catch {
    return { ok: false };
  }
}

/** Splits JSONC into tokens. Anything that isn't a string, comment or punctuation becomes a literal run. */
function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let sawNewline = true; // a comment at the very start sits on its own line
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { sawNewline = true; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"') {
      const j = scanString(src, i);
      out.push({ t: "str", v: src.slice(i, j) });
      i = j;
    } else if (c === "/" && src[i + 1] === "/") {
      const j = scanComment(src, i);
      out.push({ t: "line", v: src.slice(i, j).trimEnd(), ownLine: sawNewline });
      i = j;
    } else if (c === "/" && src[i + 1] === "*") {
      const j = scanComment(src, i);
      out.push({ t: "block", v: src.slice(i, j), ownLine: sawNewline });
      i = j;
    } else if (c === "{" && src[i + 1] === "{") {
      // unquoted {{variable}} stays one literal
      const vEnd = scanVar(src, i);
      const j = vEnd > i ? vEnd : src.indexOf("}}", i + 2) === -1 ? src.length : src.indexOf("}}", i + 2) + 2;
      out.push({ t: "lit", v: src.slice(i, j) });
      i = j;
    } else if ("{}[],:".includes(c)) {
      out.push({ t: "punct", v: c });
      i++;
    } else {
      let j = i;
      while (j < src.length && !/[\s{}[\],:"]/.test(src[j]) && !(src[j] === "/" && /[/*]/.test(src[j + 1] ?? ""))) j++;
      out.push({ t: "lit", v: src.slice(i, j) });
      i = j;
    }
    sawNewline = false;
  }
  return out;
}

/**
 * Removes comments and trailing commas, leaving everything else byte-for-byte.
 * A line that held only a `//` comment is dropped entirely.
 */
export function stripJsonComments(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"') {
      const j = scanString(src, i);
      out += src.slice(i, j);
      i = j;
    } else if (c === "/" && src[i + 1] === "/") {
      const end = src.indexOf("\n", i);
      const lineStart = out.lastIndexOf("\n") + 1;
      if (/^[ \t]*$/.test(out.slice(lineStart))) {
        // whole-line comment: drop the line and its newline
        out = out.slice(0, lineStart);
        i = end === -1 ? src.length : end + 1;
      } else {
        out = out.replace(/[ \t]+$/, "");
        i = end === -1 ? src.length : end;
      }
    } else if (c === "/" && src[i + 1] === "*") {
      i = scanComment(src, i);
    } else {
      out += c;
      i++;
    }
  }
  return dropTrailingCommas(out);
}

/** `,` followed only by whitespace and then `}` or `]` (outside strings) is removed. */
function dropTrailingCommas(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"') {
      const j = scanString(src, i);
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (c === ",") {
      let j = i + 1;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] === "}" || src[j] === "]") { i++; continue; }
    }
    out += c;
    i++;
  }
  return out;
}

/** Pretty-prints JSONC with 2-space indents, keeping comments where they were (own line or trailing). */
export function formatJsonc(src: string): string {
  const toks = tokenize(src);
  const IND = "  ";
  let out = "";
  let depth = 0;
  let newline = false;
  const emit = (s: string) => {
    if (newline && out) out += "\n" + IND.repeat(depth);
    newline = false;
    out += s;
  };

  for (let k = 0; k < toks.length; k++) {
    const tok = toks[k];
    if (tok.t === "line" || tok.t === "block") {
      if (tok.ownLine || !out) {
        newline = true;
        emit(tok.v);
        newline = true;
      } else {
        // trailing comment stays on its line; a pending line break still follows it
        out += " " + tok.v;
        if (tok.t === "line") newline = true;
      }
      continue;
    }
    if (tok.t !== "punct") {
      emit(tok.v);
      continue;
    }
    const p = tok.v;
    if (p === "{" || p === "[") {
      const next = toks[k + 1];
      if (next?.t === "punct" && next.v === (p === "{" ? "}" : "]")) {
        emit(p + next.v);
        k++;
        continue;
      }
      emit(p);
      depth++;
      newline = true;
    } else if (p === "}" || p === "]") {
      depth = Math.max(0, depth - 1);
      newline = true;
      emit(p);
    } else if (p === ",") {
      out += ",";
      newline = true;
    } else {
      out += ": ";
      newline = false;
    }
  }
  return out;
}

export interface LineEdit {
  value: string;
  /** replace [from, to) of the old value with `text` */
  from: number;
  to: number;
  text: string;
  selStart: number;
  selEnd: number;
}

/**
 * VS Code-style ⌘/ on the lines a selection touches: comments them all with `// ` at their shared indent,
 * or uncomments them when every non-blank line is already commented. `marker` is the comment start: `//`, or `#` for GraphQL.
 */
export function toggleLineComments(value: string, selStart: number, selEnd: number, marker = "//"): LineEdit {
  const from = value.lastIndexOf("\n", selStart - 1) + 1;
  // a selection ending at column 0 doesn't include that line
  let endAt = selEnd > selStart && value[selEnd - 1] === "\n" ? selEnd - 1 : selEnd;
  if (endAt < from) endAt = from;
  const nl = value.indexOf("\n", endAt);
  const to = nl === -1 ? value.length : nl;

  const lines = value.slice(from, to).split("\n");
  const filled = lines.filter((l) => l.trim());
  const uncomment = filled.length > 0 && filled.every((l) => l.trimStart().startsWith(marker));
  const indent = Math.min(...filled.map((l) => l.length - l.trimStart().length), Infinity);

  const deltas: { at: number; d: number }[] = []; // offset within the old block, change in length
  let pos = 0;
  const next = lines.map((l) => {
    const start = pos;
    pos += l.length + 1;
    if (!l.trim()) return l;
    if (uncomment) {
      const lead = l.length - l.trimStart().length;
      const n = l.startsWith(`${marker} `, lead) ? marker.length + 1 : marker.length;
      deltas.push({ at: start + lead, d: -n });
      return l.slice(0, lead) + l.slice(lead + n);
    }
    deltas.push({ at: start + indent, d: marker.length + 1 });
    return l.slice(0, indent) + `${marker} ` + l.slice(indent);
  });
  const text = next.join("\n");

  // move a selection end by every edit before it; a removal it falls inside pulls it to the edit start
  const shift = (abs: number) => {
    const rel = abs - from;
    let out = abs;
    for (const { at, d } of deltas) {
      if (rel < at || (d > 0 && rel === at && filled.length > 1)) continue;
      out += d < 0 ? -Math.min(-d, rel - at) : d;
    }
    return out;
  };

  return {
    value: value.slice(0, from) + text + value.slice(to),
    from,
    to,
    text,
    selStart: shift(selStart),
    selEnd: shift(selEnd),
  };
}

/** A mistake in a JSONC text: what is wrong, and where (1-based line and column; `at` is the offset, `len` the bad token's). */
export interface JsonProblem {
  message: string;
  line: number;
  col: number;
  at: number;
  len: number;
}

/**
 * The first mistake in a JSONC body, or null when it parses (empty counts as fine). Allowed as the send allows them:
 * comments, trailing commas, and `{{variables}}` standing in for a value or a key. Positions are in `src` itself.
 */
export function jsoncProblem(src: string): JsonProblem | null {
  let i = 0;
  /** `len` unset: the word at `at`, or its one character; at the end of the text, the last character before it */
  const fail = (message: string, at = i, len?: number): never => {
    if (at >= src.length || src[at] === "\n") {
      const back = src.slice(0, at).trimEnd().length;
      if (back && at >= src.length) at = back - 1;
    }
    len ??= Math.max(1, /^[^\s{}[\],:"'/]+/.exec(src.slice(at))?.[0].length ?? 1);
    const before = src.slice(0, at);
    throw { message, line: before.split("\n").length, col: at - before.lastIndexOf("\n"), at, len } satisfies JsonProblem;
  };
  /** from `at` to the end of its line: an unclosed string or comment */
  const toEol = (at: number) => Math.max(1, (src.indexOf("\n", at) + 1 || src.length + 1) - 1 - at);
  /** what sits at `i`, for a message: the word or the one character */
  const shown = () => {
    const w = /^[^\s{}[\],:"'/]+/.exec(src.slice(i))?.[0];
    return w ? (w.length > 24 ? `${w.slice(0, 24)}…` : w) : src[i];
  };
  const skip = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith("//", i)) {
        const end = src.indexOf("\n", i);
        i = end === -1 ? src.length : end;
      } else if (src.startsWith("/*", i)) {
        const end = src.indexOf("*/", i + 2);
        if (end === -1) fail("This comment is not closed: add */", i, toEol(i));
        i = end + 2;
      } else return;
    }
  };
  /** an unquoted {{variable}}, if one starts here */
  const variable = () => {
    if (!src.startsWith("{{", i)) return false;
    const end = src.indexOf("}}", i + 2);
    if (end === -1 || src.slice(i + 2, end).includes("\n")) fail("This variable is not closed: add }}");
    i = end + 2;
    return true;
  };
  const string = () => {
    const start = i++;
    while (i < src.length && src[i] !== '"') {
      const c = src[i];
      if (c === "\n") fail("This string is not closed: add \"", start, toEol(start));
      if (c === "\\") {
        const e = src[i + 1];
        if (e === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(src.slice(i + 2, i + 6))) fail("\\u needs four hex digits");
          i += 6;
          continue;
        }
        if (!e || !'"\\/bfnrt'.includes(e)) fail(`\\${e ?? ""} is not an escape JSON knows`);
        i += 2;
        continue;
      }
      if (c < " ") fail("Control characters must be escaped in a string");
      i++;
    }
    if (i >= src.length) fail("This string is not closed: add \"", start, toEol(start));
    i++;
  };
  const value = (): void => {
    skip();
    const c = src[i];
    if (c === undefined) fail("Expected a value here");
    if (c === "{" && src[i + 1] === "{") return void variable();
    if (c === "{") return void object();
    if (c === "[") return void array();
    if (c === '"') return void string();
    if (c === "'") fail("Strings need double quotes");
    const num = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(src.slice(i))?.[0];
    const word = /^[A-Za-z_$][\w$]*/.exec(src.slice(i))?.[0];
    if (word === "true" || word === "false" || word === "null") return void (i += word.length);
    if (num && !/[\w.]/.test(src[i + num.length] ?? "")) return void (i += num.length);
    if (word) fail(`${shown()} is not a value: quote it if it is text`);
    fail(c === "}" || c === "]" || c === "," || c === ":" ? `Expected a value before ${c}` : `${shown()} is not a value`);
  };
  /** after an item: a comma or the closer; a trailing comma before the closer is fine */
  const next = (close: "}" | "]") => {
    skip();
    if (src[i] === ",") {
      i++;
      skip();
      if (src[i] === close) return false;
      return true;
    }
    if (src[i] === close) return false;
    if (i >= src.length) fail(`Missing ${close} at the end`);
    fail(`Missing , before ${shown()}`);
  };
  const object = () => {
    i++;
    skip();
    if (src[i] === "}") return void i++;
    for (;;) {
      skip();
      const c = src[i];
      if (c === '"') string();
      else if (c === "{" && src[i + 1] === "{") variable();
      else if (c === "'") fail("Keys need double quotes");
      else if (c === undefined) fail("Missing } at the end");
      else if (/[A-Za-z_$\d]/.test(c)) fail(`Keys need double quotes: "${shown()}"`);
      else fail(`Expected a key in double quotes, not ${shown()}`);
      skip();
      if (src[i] !== ":") fail(i >= src.length ? "Missing : and a value after the key" : `Missing : after the key, before ${shown()}`);
      i++;
      value();
      if (!next("}")) return void i++;
    }
  };
  const array = () => {
    i++;
    skip();
    if (src[i] === "]") return void i++;
    for (;;) {
      value();
      if (!next("]")) return void i++;
    }
  };
  try {
    skip();
    if (i >= src.length) return null;
    value();
    skip();
    if (i < src.length) fail(`Unexpected ${shown()} after the end of the JSON`);
    return null;
  } catch (e) {
    if (e && typeof e === "object" && "line" in e) return e as JsonProblem;
    throw e;
  }
}
