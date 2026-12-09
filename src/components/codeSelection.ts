import { useLayoutEffect } from "react";

/**
 * A selection drawn as VS Code draws it: one rounded box per line on screen, from its first selected character to its
 * last, a little past it where the line break is selected too. WebKit's own fills each selected line out to the right
 * edge. Used by the request editor (over its layer) and the read-only code views (response, messages).
 */

/** A place in a `<pre class="code">`'s rows: the row, its index, and the text node and offset there (null: an empty row). */
export interface SelPoint {
  row: HTMLElement;
  line: number;
  node: Text | null;
  off: number;
}

/** The rows of a `<pre class="code">`: its `.l` lines, not anything laid over them. */
export const codeRows = (pre: HTMLElement) => ([...pre.children] as HTMLElement[]).filter((r) => r.classList.contains("l"));

/** A point's x, and the middle of its line on screen. */
function pointAt(p: SelPoint, lh: number): { x: number; mid: number } {
  if (p.node && p.node.length) {
    // a one-character range, not a collapsed one: WebKit measures those reliably
    const r = document.createRange();
    const after = p.off < p.node.length;
    r.setStart(p.node, after ? p.off : p.off - 1);
    r.setEnd(p.node, after ? p.off + 1 : p.off);
    const q = [...r.getClientRects()].pop() ?? r.getBoundingClientRect();
    return { x: after ? q.left : q.right, mid: q.top + q.height / 2 };
  }
  const rr = p.row.getBoundingClientRect();
  return { x: rr.left + parseFloat(getComputedStyle(p.row).paddingLeft), mid: rr.top + lh / 2 };
}

/** A box to draw, from its layer's corner. */
export interface SelBox {
  l: number;
  t: number;
  w: number;
}

/**
 * Draws the selection from `a` to `b` into `layer` (absolutely placed; its boxes are placed from its own corner). Only
 * the rows inside `sight` are drawn, so a select-all in a long body stays cheap: call it again on scroll.
 */
export function paintSelection(layer: HTMLElement, rows: HTMLElement[], a: SelPoint, b: SelPoint, sight: DOMRect) {
  paintBoxes(layer, selectionBoxes(layer.getBoundingClientRect(), rows, a, b, sight), lineHeight(a.row));
}

const lineHeight = (row: HTMLElement) => parseFloat(getComputedStyle(row).lineHeight) || 20;

/** The boxes of the selection from `a` to `b`, placed from `box`'s corner, in the rows inside `sight`. */
export function selectionBoxes(box: DOMRect, rows: HTMLElement[], a: SelPoint, b: SelPoint, sight: DOMRect): SelBox[] {
  const st = getComputedStyle(a.row);
  const lh = parseFloat(st.lineHeight) || 20;
  // a selected line break: a little over half a character
  const nl = Math.round(parseFloat(st.fontSize) * 0.36);
  const boxes: SelBox[] = [];
  for (let i = a.line; i <= b.line; i++) {
    const row = rows[i];
    if (!row || row.classList.contains("fold-hidden")) continue;
    const rr = row.getBoundingClientRect();
    if (rr.bottom < sight.top || rr.top > sight.bottom) continue;
    const r = document.createRange();
    if (i === a.line && a.node) r.setStart(a.node, a.off);
    else r.setStart(row, row.firstElementChild?.classList.contains("fold-tg") ? 1 : 0);
    if (i === b.line && b.node) r.setEnd(b.node, b.off);
    else r.setEnd(row, row.childNodes.length);
    // the text's boxes, merged per line on screen (a wrapped line is several)
    const lines = new Map<number, [number, number]>();
    for (const q of r.getClientRects()) {
      if (!q.width) continue;
      const k = Math.max(0, Math.floor((q.top + q.height / 2 - rr.top) / lh));
      const had = lines.get(k);
      lines.set(k, had ? [Math.min(had[0], q.left), Math.max(had[1], q.right)] : [q.left, q.right]);
    }
    if (!lines.size) {
      // nothing selected on this line but its break (an empty line, or the selection starts at its end)
      const at = pointAt(i === a.line ? a : { row, line: i, node: null, off: 0 }, lh);
      lines.set(Math.max(0, Math.floor((at.mid - rr.top) / lh)), [at.x, at.x]);
    }
    const lastK = Math.max(...lines.keys());
    for (const [k, [l, rgt]] of lines) {
      const w = rgt - l + (i < b.line && k === lastK ? nl : 0);
      if (w > 0) boxes.push({ l: l - box.left, t: rr.top + k * lh - box.top, w });
    }
  }
  return boxes;
}

/** Puts `boxes` in `layer`, one child each, reusing the ones it has, and shows it. */
export function paintBoxes(layer: HTMLElement, boxes: SelBox[], lh: number) {
  while (layer.children.length > boxes.length) layer.lastElementChild!.remove();
  while (layer.children.length < boxes.length) layer.appendChild(document.createElement("div"));
  boxes.forEach((bx, j) => {
    const d = layer.children[j] as HTMLElement;
    d.style.transform = `translate(${Math.round(bx.l)}px, ${Math.round(bx.t)}px)`;
    d.style.width = `${Math.round(bx.w)}px`;
    d.style.height = `${Math.round(lh)}px`;
  });
  layer.hidden = false;
}

/** The first and last of `rows` (in order down the page) that reach into `sight`; null when none does. */
export function rowsInSight(rows: HTMLElement[], sight: DOMRect): [number, number] | null {
  // a row inside a closed block has no box (display: none): it stands where the next shown row does
  const at = (i: number) => {
    while (i < rows.length && rows[i].classList.contains("fold-hidden")) i++;
    return i < rows.length ? rows[i].getBoundingClientRect() : { top: Infinity, bottom: Infinity };
  };
  // the first row whose bottom is past the top of sight, then the last whose top is above its bottom
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (at(mid).bottom < sight.top) lo = mid + 1;
    else hi = mid;
  }
  const first = lo;
  hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (at(mid).top <= sight.bottom) lo = mid + 1;
    else hi = mid;
  }
  return first < lo ? [first, lo - 1] : null;
}

/** The last (or first) text node of a row, leaving out the fold chevron. */
function edgeText(row: HTMLElement, last: boolean): Text | null {
  const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(".fold-tg") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  let first: Text | null = null;
  let end: Text | null = null;
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    first ??= n;
    end = n;
  }
  return last ? end : first;
}

/** A row's start or end as a point. */
function rowEdge(rows: HTMLElement[], i: number, end: boolean): SelPoint | null {
  const row = rows[i];
  if (!row) return null;
  const node = edgeText(row, end);
  return { row, line: i, node, off: node && end ? node.length : 0 };
}

/** A DOM boundary of a selection in `pre` as a point; one outside `pre` is clamped to its first or last row. */
function boundary(pre: HTMLElement, rows: HTMLElement[], node: Node, off: number, end: boolean): SelPoint | null {
  if (!pre.contains(node)) return rowEdge(rows, end ? rows.length - 1 : 0, end);
  if (node === pre) return end ? rowEdge(rows, Math.min(off, rows.length) - 1, true) : rowEdge(rows, Math.min(off, rows.length - 1), false);
  const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
  const row = el?.closest<HTMLElement>(".l");
  const line = row ? rows.indexOf(row) : -1;
  if (!row || line < 0) return null;
  if (node.nodeType === Node.TEXT_NODE && !el?.closest(".fold-tg")) return { row, line, node: node as Text, off };
  return rowEdge(rows, line, end);
}

/**
 * The drawn selection for a read-only `<pre class="code">` of `.l` rows. The native highlight is hidden there
 * (`[data-selpaint]`, styles.css) and the boxes are drawn in a layer under the text, kept as the pre's last child.
 * `content` is what was written into the pre: run it after whatever writes the rows.
 */
export function useCodeSelection(ref: React.RefObject<HTMLElement | null>, content?: unknown) {
  useLayoutEffect(() => {
    const pre = ref.current;
    if (!pre) return;
    const paint = () => {
      const rows = codeRows(pre);
      let layer = pre.querySelector<HTMLDivElement>(":scope > .code-sel");
      if (!rows.length) {
        // plain text, no rows: the native highlight stays
        pre.removeAttribute("data-selpaint");
        layer?.remove();
        return;
      }
      pre.setAttribute("data-selpaint", "");
      const sel = getSelection();
      const r = sel && sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0) : null;
      const a = r && r.intersectsNode(pre) ? boundary(pre, rows, r.startContainer, r.startOffset, false) : null;
      const b = a && r ? boundary(pre, rows, r.endContainer, r.endOffset, true) : null;
      if (!a || !b) {
        if (layer) layer.hidden = true;
        return;
      }
      if (!layer) {
        layer = document.createElement("div");
        layer.className = "code-sel";
        layer.setAttribute("aria-hidden", "true");
        pre.appendChild(layer);
      }
      paintSelection(layer, rows, a, b, pre.getBoundingClientRect());
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(pre);
    // selectionchange alone missed a double-click's word (it showed only once a scroll repainted): the pointer's own
    // events paint too, once now and once on the next frame, when the word is surely in the selection; a drag as it goes
    const soon = () => (paint(), requestAnimationFrame(paint));
    const drag = (e: PointerEvent) => e.buttons && paint();
    const own = ["mouseup", "dblclick", "keyup"] as const;
    document.addEventListener("selectionchange", soon);
    for (const t of own) pre.addEventListener(t, soon);
    pre.addEventListener("pointermove", drag);
    pre.addEventListener("scroll", paint, { passive: true });
    return () => {
      ro.disconnect();
      document.removeEventListener("selectionchange", soon);
      for (const t of own) pre.removeEventListener(t, soon);
      pre.removeEventListener("pointermove", drag);
      pre.removeEventListener("scroll", paint);
    };
  }, [ref, content]);
}
