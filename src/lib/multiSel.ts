/**
 * Several selections in one text, as VS Code's ⌘D makes them: the word under the caret, then each next match of it.
 * Pure helpers for the request editor (CodeArea); offsets are into the editor's text.
 */

/** A selection: [start, end), start <= end; equal is a caret. */
export type Sel = [number, number];

/** An edit to one selection, as the editor's typing helpers (indent.ts) make them. */
export interface SelEdit {
  from: number;
  to: number;
  text: string;
  /** where the selection ends after the edit; with `anchor`, where it starts */
  caret: number;
  anchor?: number;
}

const WORD = /[\p{L}\p{N}_$]/u;
const isWord = (c: string | undefined) => !!c && WORD.test(c);

/** The word the caret touches (at either side of it), or null between two non-word characters. */
export function wordAt(text: string, at: number): Sel | null {
  let a = at;
  let b = at;
  while (a > 0 && isWord(text[a - 1])) a--;
  while (b < text.length && isWord(text[b])) b++;
  return a < b ? [a, b] : null;
}

/**
 * Every place `needle` stands in `text`, case ignored, in order from `from`. `whole`: only where it stands as a whole
 * word (⌘D began from a bare caret). Offsets stay the text's own: the match is made by a regex, not on a lowered copy.
 */
export function* matchesOf(text: string, needle: string, whole: boolean, from = 0): Generator<Sel> {
  if (!needle) return;
  const re = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  re.lastIndex = from;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const i = m.index;
    const j = i + m[0].length;
    // never stuck on an empty match
    if (j === i) re.lastIndex++;
    else if (!whole || (!isWord(text[i - 1]) && !isWord(text[j]))) yield [i, j];
  }
}

/**
 * The next place `needle` stands in `text` (case ignored), searching on from `after` and then from the top, skipping
 * places that overlap a selection already made.
 */
export function nextMatch(text: string, needle: string, after: number, sels: Sel[], whole: boolean): Sel | null {
  const free = ([i, j]: Sel) => !sels.some(([a, b]) => i < b && j > a);
  for (const m of matchesOf(text, needle, whole, after)) if (free(m)) return m;
  for (const m of matchesOf(text, needle, whole)) {
    if (m[0] >= after) break;
    if (free(m)) return m;
  }
  return null;
}

/**
 * One edit made at every selection, applied from the last selection to the first so each is worked out on text the
 * earlier ones have not moved yet. Returns the new text, the one stretch of the old text it replaces (so the editor
 * can make it a single native edit: one ⌘Z), and the selections after it. Null when no selection changed.
 */
export function editAll(
  text: string,
  sels: Sel[],
  edit: (text: string, from: number, to: number, i: number) => SelEdit | null,
): { text: string; from: number; to: number; insert: string; sels: Sel[] } | null {
  const order = sels.map((s, i) => ({ s, i })).sort((x, y) => x.s[0] - y.s[0]);
  const edits: (SelEdit | null)[] = new Array(order.length).fill(null);
  let cur = text;
  // a later edit never reaches back below this: keeps two neighbouring selections from eating into each other
  let limit = text.length;
  for (let k = order.length - 1; k >= 0; k--) {
    const e = edit(cur, order[k].s[0], order[k].s[1], order[k].i);
    if (!e || e.to > limit || e.from < 0 || (k > 0 && e.from < order[k - 1].s[1])) continue;
    edits[k] = e;
    cur = cur.slice(0, e.from) + e.text + cur.slice(e.to);
    limit = e.from;
  }
  const made = edits.filter((e): e is SelEdit => !!e);
  if (!made.length) return null;
  const from = made[0].from;
  const to = made[made.length - 1].to;
  const out: Sel[] = new Array(sels.length);
  let shift = 0;
  order.forEach(({ s, i }, k) => {
    const e = edits[k];
    if (!e) {
      out[i] = [s[0] + shift, s[1] + shift];
      return;
    }
    const a = (e.anchor ?? e.caret) + shift;
    const b = e.caret + shift;
    out[i] = [Math.min(a, b), Math.max(a, b)];
    shift += e.text.length - (e.to - e.from);
  });
  return { text: cur, from, to, insert: cur.slice(from, cur.length - (text.length - to)), sels: out };
}

/** Selections after an edit, with any two that now touch or overlap made one; `keep` is followed to its new index. */
export function mergeSels(sels: Sel[], keep: number): { sels: Sel[]; keep: number } {
  const order = sels.map((s, i) => ({ s, i })).sort((x, y) => x.s[0] - y.s[0] || x.s[1] - y.s[1]);
  const out: { s: Sel; has: boolean }[] = [];
  for (const { s, i } of order) {
    const last = out[out.length - 1];
    if (last && (s[0] < last.s[1] || (s[0] === last.s[1] && (s[0] === s[1] || last.s[0] === last.s[1])))) {
      last.s = [last.s[0], Math.max(last.s[1], s[1])];
      last.has ||= i === keep;
    } else out.push({ s: [s[0], s[1]], has: i === keep });
  }
  return { sels: out.map((o) => o.s), keep: Math.max(0, out.findIndex((o) => o.has)) };
}

/**
 * Where ⌥⌫ (`back`) or ⌥⌦ from `at` stops: past the spaces and tabs next to it, then past one run of word characters or
 * one run of other marks, so `a.b.c` goes a piece at a time (WebKit takes it as one word). A line break alone goes alone.
 */
export function wordEdge(text: string, at: number, back: boolean): number {
  const step = back ? -1 : 1;
  const ch = (i: number) => (back ? text[i - 1] : text[i]);
  const inside = (i: number) => (back ? i > 0 : i < text.length);
  let i = at;
  while (inside(i) && (ch(i) === " " || ch(i) === "\t")) i += step;
  if (!inside(i)) return i;
  if (ch(i) === "\n") return i === at ? i + step : i;
  const word = isWord(ch(i));
  while (inside(i) && ch(i) !== "\n" && !/\s/.test(ch(i)!) && isWord(ch(i)) === word) i += step;
  return i;
}

/** ⌥⌫ (`back`) or ⌥⌦ at one selection: the selection itself, else up to the word edge (wordEdge). */
export function wordDeleteEdit(text: string, from: number, to: number, back: boolean): SelEdit | null {
  if (from < to) return { from, to, text: "", caret: from };
  const edge = wordEdge(text, from, back);
  if (edge === from) return null;
  return back ? { from: edge, to: from, text: "", caret: edge } : { from, to: edge, text: "", caret: from };
}

/** Backspace (`back`) or Delete at one selection: the selection itself, else the character before or after the caret. */
export function deleteEdit(text: string, from: number, to: number, back: boolean): SelEdit | null {
  if (from < to) return { from, to, text: "", caret: from };
  if (back) return from > 0 ? { from: from - 1, to: from, text: "", caret: from - 1 } : null;
  return from < text.length ? { from, to: from + 1, text: "", caret: from } : null;
}
