/**
 * Folding objects and arrays in the code views: which lines open a block, and, for the editor, the text the
 * textarea shows while some blocks are closed and how an edit to that text maps back onto the real one.
 */

/** A block that can be closed: the line that opens it, the line that closes it, and what its pill says. */
export interface FoldRange {
  start: number;
  end: number;
  label: string;
}

const lead = (l: string) => /^[ \t]*/.exec(l)![0].length;
const isComment = (t: string) => t.startsWith("//") || t.startsWith("#");

/**
 * The blocks in `lines`: a line ending in `{` or `[` (not a comment) up to the first later line at its own indent that
 * starts with `}` or `]`, when there is at least one line between. `json` labels a block by what it holds (3 keys,
 * 1 item); otherwise by its hidden lines.
 */
export function foldRanges(lines: string[], json: boolean): Map<number, FoldRange> {
  const out = new Map<number, FoldRange>();
  lines.forEach((line, i) => {
    const t = line.trim();
    if (!/[[{]$/.test(t) || isComment(t)) return;
    const ind = lead(line);
    let e = i + 1;
    while (e < lines.length && !(lead(lines[e]) === ind && /^[\]}]/.test(lines[e].trim()))) e++;
    if (e >= lines.length || e - i < 2) return;
    let label: string;
    if (json) {
      // the block's own entries: lines at the first inner line's indent, not a closer or a comment
      const inner = lines.slice(i + 1, e).find((l) => l.trim());
      const at = inner ? lead(inner) : -1;
      const n = lines.slice(i + 1, e).filter((l) => lead(l) === at && l.trim() && !/^[\]}]/.test(l.trim()) && !isComment(l.trim())).length;
      label = t.endsWith("[") ? `${n} ${n === 1 ? "item" : "items"}` : `${n} ${n === 1 ? "key" : "keys"}`;
    } else {
      const n = e - i - 1;
      label = `${n} ${n === 1 ? "line" : "lines"}`;
    }
    out.set(i, { start: i, end: e, label });
  });
  return out;
}

/** The closed blocks that show: in line order, a block inside another closed one left out. */
export function shownFolds(ranges: Map<number, FoldRange>, folded: Iterable<number>): FoldRange[] {
  const list = [...folded].map((s) => ranges.get(s)).filter((r): r is FoldRange => !!r).sort((a, b) => a.start - b.start);
  const out: FoldRange[] = [];
  for (const r of list) if (!out.length || r.start > out[out.length - 1].end) out.push(r);
  return out;
}

/** One closed block in the editor's text: `[vFrom, vTo)` of the shown text stands for `[rFrom, rTo)` of the real one. */
export interface FoldSeg {
  start: number;
  vFrom: number;
  vTo: number;
  rFrom: number;
  rTo: number;
}

/** What a closed block shows between its brackets: the label, a space either side. */
export const foldFill = (label: string) => ` ${label} `;

/**
 * The text the editor's textarea shows: each closed block's inside (from just after its opening bracket to its closing
 * bracket) replaced by its label, so the opening line, the label and the closing bracket read as one line.
 */
export function foldView(text: string, folds: FoldRange[]): { text: string; segs: FoldSeg[] } {
  if (!folds.length) return { text, segs: [] };
  const lines = text.split("\n");
  const starts: number[] = [];
  let at = 0;
  for (const l of lines) {
    starts.push(at);
    at += l.length + 1;
  }
  const segs: FoldSeg[] = [];
  let out = "";
  let from = 0;
  for (const f of folds) {
    const rFrom = starts[f.start] + lines[f.start].length;
    const rTo = starts[f.end] + lead(lines[f.end]);
    out += text.slice(from, rFrom);
    const fill = foldFill(f.label);
    segs.push({ start: f.start, vFrom: out.length, vTo: out.length + fill.length, rFrom, rTo });
    out += fill;
    from = rTo;
  }
  return { text: out + text.slice(from), segs };
}

/** A place in the shown text as a place in the real one; null inside a closed block's label. */
export function toReal(segs: FoldSeg[], p: number): number | null {
  let d = 0;
  for (const s of segs) {
    if (p <= s.vFrom) break;
    if (p < s.vTo) return null;
    d += s.rTo - s.rFrom - (s.vTo - s.vFrom);
  }
  return p + d;
}

/** A place in the real text as a place in the shown one; inside a closed block, the start of its label. */
export function toView(segs: FoldSeg[], p: number): number {
  let d = 0;
  for (const s of segs) {
    if (p <= s.rFrom) break;
    if (p < s.rTo) return s.vFrom;
    d += s.vTo - s.vFrom - (s.rTo - s.rFrom);
  }
  return p + d;
}

/**
 * The textarea's text changed from `before` to `after` (both shown text). Either the edit as a change to the real
 * text, or the closed blocks it cuts into (not a whole block: those go with the edit), which open instead.
 */
export function mapEdit(segs: FoldSeg[], before: string, after: string): { from: number; to: number; text: string } | { open: number[] } {
  let p = 0;
  const max = Math.min(before.length, after.length);
  while (p < max && before[p] === after[p]) p++;
  let s = 0;
  while (s < max - p && before[before.length - 1 - s] === after[after.length - 1 - s]) s++;
  const a = p;
  const b = before.length - s;
  const cut = segs.filter((g) => (a === b ? a > g.vFrom && a < g.vTo : a < g.vTo && b > g.vFrom && !(a <= g.vFrom && b >= g.vTo)));
  if (cut.length) return { open: cut.map((g) => g.start) };
  return { from: toReal(segs, a)!, to: toReal(segs, b)!, text: after.slice(p, after.length - s) };
}

/**
 * The closed blocks after a real edit: each kept block's opening line, moved by the lines the edit added or removed
 * before it; a block whose opening bracket the edit removed is dropped.
 */
export function shiftFolds(text: string, folded: number[], from: number, to: number, ins: string): number[] {
  const lines = text.split("\n");
  const starts: number[] = [];
  let at = 0;
  for (const l of lines) {
    starts.push(at);
    at += l.length + 1;
  }
  const next = text.slice(0, from) + ins + text.slice(to);
  const out: number[] = [];
  for (const h of folded) {
    if (h >= lines.length) continue;
    const bracket = starts[h] + lines[h].trimEnd().length - 1;
    let nb: number;
    if (bracket < from) nb = bracket;
    else if (bracket >= to) nb = bracket + ins.length - (to - from);
    else continue;
    out.push(next.slice(0, nb).split("\n").length - 1);
  }
  return out;
}

/** The `.l` rows of a rendered `<pre class="code">`, not what is laid over them (the drawn selection). */
export const lineRows = (pre: HTMLElement) => ([...pre.children] as HTMLElement[]).filter((r) => r.classList.contains("l"));

/**
 * Lays the closed blocks into a rendered `<pre class="code">` (one `.l` per line): a chevron in the gutter of every
 * line that opens a block, the lines of a closed one hidden, its label and closing bracket on its opening line, and
 * the line numbers after it carried on from the real ones. Safe to run again on the same rows.
 */
export function paintFolds(pre: HTMLElement, ranges: Map<number, FoldRange>, folded: Set<number>) {
  const rows = lineRows(pre);
  for (const r of rows) {
    r.classList.remove("fold-hidden", "is-folded", "fold-head");
    r.style.counterSet = "";
    r.querySelector(":scope > .fold-tail")?.remove();
    r.querySelector(":scope > .fold-tg")?.remove();
  }
  let skipTo = -1;
  rows.forEach((r, i) => {
    if (i <= skipTo) return r.classList.add("fold-hidden");
    // after a closed block the counter has missed its lines: start this line at its real number
    if (skipTo >= 0 && i === skipTo + 1) r.style.counterSet = `ln ${i}`;
    const f = ranges.get(i);
    if (!f) return;
    const closed = folded.has(i);
    r.classList.add("fold-head");
    r.insertAdjacentHTML(
      "afterbegin",
      `<button type="button" class="fold-tg" data-fold="${i}" tabindex="-1" aria-expanded="${!closed}" aria-label="${closed ? "Unfold" : "Fold"} lines ${i + 1} to ${f.end + 1}"><svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>`,
    );
    if (!closed) return;
    r.classList.add("is-folded");
    const close = (rows[f.end]?.textContent ?? "").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const fill = foldFill(f.label);
    r.insertAdjacentHTML(
      "beforeend",
      `<span class="fold-tail">${fill.slice(0, 1)}<span class="fold-pill" data-fold="${i}">${f.label}</span>${fill.slice(-1)}<span class="j-p">${close}</span></span>`,
    );
    skipTo = f.end;
  });
}

/** Each row's text, for foldRanges: what the line reads, without a chevron or a closed block's tail. */
export function rowLines(pre: HTMLElement): string[] {
  return lineRows(pre).map((r) => {
    let t = "";
    for (const n of r.childNodes) if (!(n instanceof HTMLElement && (n.classList.contains("fold-tg") || n.classList.contains("fold-tail")))) t += n.textContent ?? "";
    return t;
  });
}
