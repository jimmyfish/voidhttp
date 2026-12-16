import { toReal, type FoldSeg } from "./fold";

// The editor's (CodeArea) measures of its monospace font, and the wavy line it paints under a syntax mistake.

/** One monospace character's width in a font, measured once per font. */
const charWidths = new Map<string, number>();
export function charWidth(font: string): number {
  let w = charWidths.get(font);
  if (w === undefined) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx) ctx.font = font;
    w = ctx?.measureText("0".repeat(100)).width ?? 0;
    w = w ? w / 100 : 7.8;
    charWidths.set(font, w);
  }
  return w;
}

/** A selection in the shown text as one in the real text; an end inside a closed block's label takes in the whole block. */
export function realRange(segs: FoldSeg[], a: number, b: number): [number, number] {
  const at = (p: number, end: boolean) => toReal(segs, p) ?? (end ? segs.find((s) => p > s.vFrom && p < s.vTo)!.rTo : segs.find((s) => p > s.vFrom && p < s.vTo)!.rFrom);
  return [at(a, false), at(b, true)];
}

/**
 * Where a font's glyphs sit around the baseline, measured once per font: the tallest and deepest marks code uses
 * (brackets, a bar), and the font box WebKit draws a native caret through. Its box rides high on most monospace faces.
 */
const glyphBoxes = new Map<string, { asc: number; desc: number; fontAsc: number; fontDesc: number }>();
export function glyphBox(font: string) {
  let g = glyphBoxes.get(font);
  if (!g) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx) ctx.font = font;
    const m = ctx?.measureText("{}[]()|");
    g = m
      ? { asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent, fontAsc: m.fontBoundingBoxAscent, fontDesc: m.fontBoundingBoxDescent }
      : { asc: 0, desc: 0, fontAsc: 0, fontDesc: 0 };
    glyphBoxes.set(font, g);
  }
  return g;
}

/**
 * Underlines columns `from` to `to` of row `line` (0-based) in the layer under: a wavy line under a syntax mistake.
 * Markup only, never characters, so the layer keeps its character grid; the last one is taken off first.
 */
export function paintSquiggle(pre: HTMLElement, mark: { line: number; from: number; to: number } | null) {
  for (const old of pre.querySelectorAll(".ca-squiggle")) old.replaceWith(...old.childNodes);
  const row = mark && (pre.children[mark.line] as HTMLElement | undefined);
  if (!mark || !row) return;
  const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(".fold-tg, .fold-tail, .fold-pill") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const parts: [Text, number, number][] = [];
  let pos = 0;
  for (let n = walk.nextNode() as Text | null; n && pos < mark.to; n = walk.nextNode() as Text | null) {
    const a = Math.max(mark.from, pos) - pos;
    const b = Math.min(mark.to, pos + n.length) - pos;
    if (a < b) parts.push([n, a, b]);
    pos += n.length;
  }
  for (const [n, a, b] of parts) {
    const mid = n.splitText(a);
    mid.splitText(b - a);
    const s = document.createElement("span");
    s.className = "ca-squiggle";
    mid.replaceWith(s);
    s.append(mid);
  }
}
