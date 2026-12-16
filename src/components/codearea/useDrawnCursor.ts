import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { charWidth, glyphBox } from "../../lib/codeMeasure";
import { toReal, type FoldSeg } from "../../lib/fold";
import { matchesOf, wordAt, type Sel } from "../../lib/multiSel";
import { codeRows, paintBoxes, paintSelection, rowsInSight, selectionBoxes, type SelBox } from "../codeSelection";
import type { MultiRefs } from "./useMultiCursor";

interface Args {
  value: string;
  /** the closed blocks: how the textarea's text maps onto the real text the layer under shows */
  segs: FoldSeg[];
  /** too big to highlight: no match boxes either */
  big: boolean;
  taRef: RefObject<HTMLTextAreaElement | null>;
  preRef: RefObject<HTMLPreElement | null>;
  sel: MultiRefs;
}

/*
 * Our own caret and selection, laid on the layer under. WebKit draws the native caret through the font's whole box,
 * which rides above the glyphs (owner: "the caret is higher than the text"), and fills a selected line out to the
 * right edge; neither can be changed with CSS. The textarea's are made transparent and these are drawn instead: the
 * caret as tall as the brackets and bars beside it, the selection one rounded box per line, ending where its text ends.
 */
export function useDrawnCursor({ value, segs, big, taRef, preRef, sel }: Args) {
  const { multi, dWord, whole, ownEdit } = sel;
  const caretRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<HTMLDivElement>(null);

  /** where each line of the real text starts, for a place's line and column without splitting the text each time */
  const lineStarts = useMemo(() => {
    const out = [0];
    for (let i = value.indexOf("\n"); i >= 0; i = value.indexOf("\n", i + 1)) out.push(i + 1);
    return out;
  }, [value]);
  /** The line of the real text a real offset is on. */
  const lineOf = (real: number) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= real) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  /** A place in the textarea's text as a place in the layer: its row, the text node and offset there, and its row index. */
  const layerPoint = (pre: HTMLElement, at: number) => {
    // the real text's line and column, or a place in a closed block's label
    const real = toReal(segs, at);
    let line: number;
    let col: number;
    let inPill = false;
    if (real === null) {
      const s = segs.find((g) => at > g.vFrom && at < g.vTo)!;
      line = s.start;
      col = at - s.vFrom - 1;
      inPill = true;
    } else {
      line = lineOf(real);
      col = real - lineStarts[line];
    }
    const row = pre.children[line] as HTMLElement | undefined;
    const root = inPill ? row?.querySelector(".fold-pill") : row;
    if (!row || !root) return null;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (!inPill && n.parentElement?.closest(".fold-tg, .fold-tail") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let node: Text | null = null;
    let off = 0;
    let last: Text | null = null;
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      last = n;
      if (col <= n.length) {
        node = n;
        off = col;
        break;
      }
      col -= n.length;
    }
    if (!node && last) {
      node = last;
      off = last.length;
    }
    return { row, line, node, off };
  };

  /** Where a layer point sits on screen: its x, and the baseline of its line. */
  const pointBox = (p: NonNullable<ReturnType<typeof layerPoint>>, st: CSSStyleDeclaration) => {
    const lh = parseFloat(st.lineHeight) || 20;
    const g = glyphBox(st.font);
    if (p.node?.length) {
      // a one-character range, not a collapsed one: WebKit measures those reliably
      const r = document.createRange();
      const after = p.off < p.node.length;
      r.setStart(p.node, after ? p.off : p.off - 1);
      r.setEnd(p.node, after ? p.off + 1 : p.off);
      const rect = [...r.getClientRects()].pop() ?? r.getBoundingClientRect();
      // the text's baseline: the character's font box, less the font's descent
      return { x: after ? rect.left : rect.right, base: rect.bottom - g.fontDesc, top: rect.top + rect.height / 2 };
    }
    // an empty line: the row's text start, the font box centred in the line as the browser lays it
    const rr = p.row.getBoundingClientRect();
    return { x: rr.left + parseFloat(st.paddingLeft), base: rr.top + (lh - g.fontAsc - g.fontDesc) / 2 + g.fontAsc, top: rr.top + lh / 2 };
  };

  /** Draws a caret at `at`; returns its line in the layer under, for the active-line tint. */
  const placeCaret = (at: number, pre: HTMLElement, c: HTMLDivElement, st: CSSStyleDeclaration) => {
    const p = layerPoint(pre, at);
    if (!p) {
      c.hidden = true;
      return null;
    }
    const g = glyphBox(st.font);
    const { x, base } = pointBox(p, st);
    const box = c.parentElement!.getBoundingClientRect();
    // 1px past the glyphs at each end: flush with them it read short (owner, 2026-12-08)
    const top = base - g.asc - 1;
    const bottom = base + g.desc + 1;
    const move = `translate(${Math.round((x - box.left) * 2) / 2}px, ${Math.round(top - box.top)}px)`;
    const wasHidden = c.hidden;
    c.hidden = false;
    c.style.height = `${Math.round(bottom - top)}px`;
    if (!wasHidden && c.style.transform === move) return p.row;
    c.style.transform = move;
    // a moved caret shows at once, then blinks
    c.classList.remove("blink");
    void c.offsetWidth;
    c.classList.add("blink");
    return p.row;
  };

  /** The selection: one box per line on screen, as in the response (codeSelection). */
  const placeSelection = (el: HTMLTextAreaElement, pre: HTMLElement, layer: HTMLDivElement) => {
    const pa = layerPoint(pre, el.selectionStart);
    const pb = layerPoint(pre, el.selectionEnd);
    if (!pa || !pb) return void (layer.hidden = true);
    // only the rows in sight are drawn: the editor's scroller
    paintSelection(layer, codeRows(pre), pa, pb, layer.parentElement!.parentElement!.getBoundingClientRect());
  };

  /** The textarea offset nearest a point on screen, measured on the layer, which lays the text out as the textarea does. */
  const offsetAt = (x: number, y: number) => {
    const el = taRef.current;
    const pre = preRef.current;
    if (!el || !pre) return null;
    const st = getComputedStyle(el);
    const half = (parseFloat(st.lineHeight) || 20) / 2;
    const pos = (i: number) => {
      const p = layerPoint(pre, i);
      return p && pointBox(p, st);
    };
    // offsets run down the rows and along each one: find the last offset at or before the point
    const before = (i: number) => {
      const b = pos(i);
      return !b || b.top + half <= y || (b.top - half <= y && b.x <= x);
    };
    let lo = 0;
    let hi = el.value.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (before(mid)) lo = mid;
      else hi = mid - 1;
    }
    // the next offset, on the same row, may be nearer
    const a = pos(lo);
    const b = lo < el.value.length ? pos(lo + 1) : null;
    return a && b && Math.abs(b.top - a.top) < half && x - a.x > b.x - x ? lo + 1 : lo;
  };

  /**
   * Holding a double-click's second press and moving takes whole words, as WebKit's own double-click drag does. The
   * press was taken over for the word rule (onMouseDown), which also stops WebKit's drag, so the drag is done here:
   * the double-clicked word stays selected and the far end snaps to the edge of the word under the pointer.
   */
  const dragWords = (el: HTMLTextAreaElement, w: Sel) => {
    const scroller = el.parentElement?.parentElement;
    const move = (e: MouseEvent) => {
      if (!(e.buttons & 1)) return up();
      // past the editor's edge: scroll toward the pointer, as a native drag does
      if (scroller) {
        const r = scroller.getBoundingClientRect();
        if (e.clientY < r.top) scroller.scrollTop -= r.top - e.clientY;
        else if (e.clientY > r.bottom) scroller.scrollTop += e.clientY - r.bottom;
        if (e.clientX < r.left) scroller.scrollLeft -= r.left - e.clientX;
        else if (e.clientX > r.right) scroller.scrollLeft += e.clientX - r.right;
      }
      const at = offsetAt(e.clientX, e.clientY);
      if (at === null) return;
      // the word the pointer is in: wordAt also takes one that only ends or starts at `at`
      const r = wordAt(el.value, at);
      if (at < w[0]) el.setSelectionRange(r && r[1] > at ? r[0] : at, w[1], "backward");
      else if (at > w[1]) el.setSelectionRange(w[0], r && r[0] < at ? r[1] : at, "forward");
      else el.setSelectionRange(w[0], w[1]);
      placeRef.current();
    };
    const up = () => {
      removeEventListener("mousemove", move, true);
      removeEventListener("mouseup", up, true);
    };
    addEventListener("mousemove", move, true);
    addEventListener("mouseup", up, true);
  };

  /** the line the caret is on, tinted (.is-active) while the editor has focus and nothing is selected */
  const activeRow = useRef<HTMLElement | null>(null);
  const setActiveRow = (row: HTMLElement | null) => {
    // a new highlight drops every row: a stale one may have been rebuilt, and its class with it
    if (activeRow.current === row && row?.classList.contains("is-active")) return;
    activeRow.current?.classList.remove("is-active");
    row?.classList.add("is-active");
    activeRow.current = row;
  };

  const multiRef = useRef<HTMLDivElement>(null);

  /** The selections other than the textarea's own. */
  const paintExtras = (pre: HTMLElement, st: CSSStyleDeclaration, show: boolean) => {
    const box = multiRef.current;
    const m = multi.current;
    if (!box) return;
    if (!show || !m) return void (box.hidden = true);
    box.hidden = false;
    const extras = m.sels.filter((_, i) => i !== m.prim);
    const rows = codeRows(pre);
    const sight = box.parentElement!.parentElement!.getBoundingClientRect();
    while (box.children.length > extras.length) box.lastElementChild!.remove();
    extras.forEach(([a, b], i) => {
      const kind = a === b ? "ca-caret" : "ca-sel";
      let d = box.children[i] as HTMLDivElement | undefined;
      if (!d || d.dataset.kind !== kind) {
        const n = document.createElement("div");
        n.className = kind;
        n.dataset.kind = kind;
        if (d) d.replaceWith(n);
        else box.appendChild(n);
        d = n;
      }
      if (a === b) return void placeCaret(a, pre, d, st);
      const pa = layerPoint(pre, a);
      const pb = layerPoint(pre, b);
      if (pa && pb) paintSelection(d, rows, pa, pb, sight);
      else d.hidden = true;
    });
  };

  /*
   * The other places the selected text stands, case ignored, each in a dim box (VS Code's selection highlight): while
   * one line's worth, not only spaces, is selected. Whole words only when ⌘D would match whole words. Only the rows in
   * sight are looked at, so a scroll repaints it.
   */
  const matchRef = useRef<HTMLDivElement>(null);
  const paintMatches = (el: HTMLTextAreaElement, pre: HTMLElement, show: boolean) => {
    const layer = matchRef.current;
    if (!layer) return;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const needle = el.value.slice(s, e);
    const rows = codeRows(pre);
    const sight = layer.parentElement!.parentElement!.getBoundingClientRect();
    const seen = show && !big && needle.trim() && !needle.includes("\n") ? rowsInSight(rows, sight) : null;
    if (!seen) return void (layer.hidden = true);
    const m = multi.current;
    const sels: Sel[] = m ? m.sels : [[s, e]];
    const isWhole = m ? whole.current : !!dWord.current && dWord.current[0] === s && dWord.current[1] === e;
    const box = layer.getBoundingClientRect();
    const boxes: SelBox[] = [];
    for (const [i, j] of matchesOf(el.value, needle, isWhole)) {
      const ri = toReal(segs, i);
      if (ri === null || toReal(segs, j) === null) continue;
      const line = lineOf(ri);
      if (line > seen[1] || boxes.length > 500) break;
      if (line < seen[0] || sels.some(([a, b]) => i < b && j > a)) continue;
      const pa = layerPoint(pre, i);
      const pb = layerPoint(pre, j);
      if (pa && pb) boxes.push(...selectionBoxes(box, rows, pa, pb, sight));
    }
    if (!boxes.length) return void (layer.hidden = true);
    paintBoxes(layer, boxes, parseFloat(getComputedStyle(el).lineHeight) || 20);
  };

  const paintCursor = () => {
    const el = taRef.current;
    const pre = preRef.current;
    const c = caretRef.current;
    const layer = selRef.current;
    if (!el || !pre || !c || !layer) return;
    const st = getComputedStyle(el);
    // the textarea's selection moved on its own (⌘A, a drag): back to one selection. Not while our own edit is going
    // in: a render inside it sees the inserted stretch selected, before the newest selection is put back
    const m = multi.current;
    if (m && !ownEdit.current && (el.selectionStart !== m.sels[m.prim][0] || el.selectionEnd !== m.sels[m.prim][1])) multi.current = null;
    if (document.activeElement !== el) {
      c.hidden = true;
      layer.hidden = true;
      setActiveRow(null);
      paintExtras(pre, st, false);
      paintMatches(el, pre, false);
      return;
    }
    if (el.selectionStart === el.selectionEnd) {
      layer.hidden = true;
      setActiveRow(placeCaret(el.selectionStart, pre, c, st));
    } else {
      c.hidden = true;
      setActiveRow(null);
      placeSelection(el, pre, layer);
    }
    paintExtras(pre, st, true);
    paintMatches(el, pre, true);
  };
  const placeRef = useRef(paintCursor);
  placeRef.current = paintCursor;
  useLayoutEffect(() => placeRef.current());
  useEffect(() => {
    const ta = taRef.current;
    const grid = ta?.parentElement;
    const scroller = grid?.parentElement;
    if (!ta || !grid || !scroller) return;
    const again = () => placeRef.current();
    // WebKit does not tell the document when a textarea's selection changes (a double-click selecting a word, a drag),
    // so the textarea's own events repaint too; a drag repaints as it goes
    const drag = (e: PointerEvent) => e.buttons && again();
    const ro = new ResizeObserver(again);
    ro.observe(grid);
    document.fonts?.ready.then(again);
    document.addEventListener("selectionchange", again);
    // a click's selection may land after its mouseup: paint once more on the next frame
    const soon = () => (again(), requestAnimationFrame(again));
    // focus and blur: the caret and the active-line tint show only while the editor has focus
    const own = ["selectionchange", "select", "mouseup", "keyup", "dblclick", "focus", "blur"] as const;
    for (const t of own) ta.addEventListener(t, soon);
    ta.addEventListener("pointermove", drag);
    scroller.addEventListener("scroll", again, { passive: true });
    return () => {
      ro.disconnect();
      document.removeEventListener("selectionchange", again);
      for (const t of own) ta.removeEventListener(t, soon);
      ta.removeEventListener("pointermove", drag);
      scroller.removeEventListener("scroll", again);
    };
  }, []);

  /** Scrolls the editor so the place `at` (in the textarea's text) is in sight, both ways. */
  const reveal = (at: number) => {
    const el = taRef.current;
    const pre = preRef.current;
    const scroller = el?.parentElement?.parentElement;
    const p = pre && layerPoint(pre, at);
    if (!el || !scroller || !p) return;
    const st = getComputedStyle(el);
    const lh = parseFloat(st.lineHeight) || 20;
    const { x, top } = pointBox(p, st);
    const box = scroller.getBoundingClientRect();
    const y = top - box.top;
    if (y < lh || y > scroller.clientHeight - lh) scroller.scrollTop += y - scroller.clientHeight / 3;
    const dx = x - box.left;
    // the gutter (line numbers) sits over the first 52px
    if (dx < 52 + charWidth(st.font) || dx > scroller.clientWidth - 2 * charWidth(st.font)) scroller.scrollLeft += dx - scroller.clientWidth / 2;
  };

  return { caretRef, selRef, matchRef, multiRef, placeRef, dragWords, reveal };
}
