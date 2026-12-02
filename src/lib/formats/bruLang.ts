/**
 * The `.bru` file format: blocks of `key: value` lines, lists, or text, read into entries and written back. Only the
 * syntax lives here; what the blocks mean is in bruno.ts (import) and brunoExport.ts (export).
 */

/** The method blocks of an HTTP request (`get { url: … }`): the methods Bruno has. */
export const HTTP = ["get", "post", "put", "delete", "patch", "options", "head", "connect", "trace"];

export interface BruEntry {
  key: string;
  value: string;
  enabled: boolean;
}

/** One block: `name { … }` (a dictionary or a text) or `name [ … ]` (a list). */
export interface BruBlock {
  name: string;
  /** the content, the block's two-space indent taken off */
  text: string;
  /** the content read as `key: value` lines (or list items), `~` marking a disabled one */
  entries: BruEntry[];
}

const dedent = (lines: string[], n: number) => lines.map((l) => (l.slice(0, n).trim() ? l.trimStart() : l.slice(n)));

function dictEntries(body: string[]): BruEntry[] {
  const out: BruEntry[] = [];
  for (let i = 0; i < body.length; i++) {
    let line = body[i].trim();
    if (!line) continue;
    const enabled = !line.startsWith("~");
    if (!enabled) line = line.slice(1);
    let key: string;
    let rest: string;
    const q = line.startsWith('"') ? /^"((?:[^"\\]|\\.)*)"\s*:?/.exec(line) : null;
    if (q) {
      try {
        key = JSON.parse(`"${q[1]}"`);
      } catch {
        key = q[1];
      }
      rest = line.slice(q[0].length);
    } else {
      const c = line.indexOf(":");
      key = (c === -1 ? line : line.slice(0, c)).trim();
      rest = c === -1 ? "" : line.slice(c + 1);
    }
    let value = rest.trim();
    // a value over several lines: `key: '''` … `'''`
    if (value === "'''") {
      const lines: string[] = [];
      for (i++; i < body.length && body[i].trim() !== "'''"; i++) lines.push(body[i]);
      const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length), 99);
      value = dedent(lines, indent === 99 ? 0 : indent).join("\n");
    }
    out.push({ key, value, enabled });
  }
  return out;
}

const listEntries = (body: string[]): BruEntry[] =>
  body
    .map((l) => l.trim().replace(/,$/, "").trim())
    .filter(Boolean)
    .map((l) => ({ key: l.replace(/^~/, ""), value: "", enabled: !l.startsWith("~") }));

/** The blocks of a `.bru` file. A block ends at a `}` (or `]`) at the start of a line, so braces inside a body never end it. */
export function parseBru(src: string): BruBlock[] {
  const lines = src.replace(/^﻿/, "").split(/\r?\n/);
  const out: BruBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const empty = /^([A-Za-z][\w:.-]*)\s*(\{\s*\}|\[\s*\])$/.exec(line);
    if (empty) {
      out.push({ name: empty[1], text: "", entries: [] });
      continue;
    }
    const head = /^([A-Za-z][\w:.-]*)\s*([{[])$/.exec(line);
    if (!head) continue;
    const close = head[2] === "{" ? "}" : "]";
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length && lines[j].trimEnd() !== close; j++) body.push(lines[j]);
    i = j;
    out.push({ name: head[1], text: dedent(body, 2).join("\n"), entries: close === "]" ? listEntries(body) : dictEntries(body) });
  }
  return out;
}

const keyOut = (k: string) => (k && k.trim() === k && !/^[~"]/.test(k) && !k.includes(":") ? k : JSON.stringify(k));
export const oneLine = (s: string) => s.replace(/\r?\n/g, " ");

export function dictBlock(name: string, rows: BruEntry[]): string {
  const lines = rows
    .filter((r) => r.key || r.value)
    .map((r) => {
      const v = r.value.includes("\n") ? `'''\n${r.value.split("\n").map((l) => (l ? `    ${l}` : "")).join("\n")}\n  '''` : r.value;
      return `  ${r.enabled ? "" : "~"}${keyOut(r.key)}: ${v}`;
    });
  return `${name} {\n${lines.join("\n")}\n}`;
}

export const textBlock = (name: string, text: string) => `${name} {\n${text.split("\n").map((l) => (l ? `  ${l}` : "")).join("\n")}\n}`;
