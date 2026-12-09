import "./CodeArea.css";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { foldRanges, foldView, mapEdit, paintFolds, shiftFolds, shownFolds, toReal, toView, type FoldSeg } from "../lib/fold";
import { highlightLines } from "../lib/highlight";
import { closerEdit, newlineEdit, pairEdit, tabEdit, unpairEdit, type IndentEdit, type IndentLang } from "../lib/indent";
import { jsoncProblem, toggleLineComments } from "../lib/jsonc";
import { checkScript } from "../lib/script";
import { completionsAt, type CompleteContext, type Completion, type CompletionItem } from "../lib/pmComplete";
import { varCompletionsAt } from "../lib/varComplete";
import { deleteEdit, editAll, matchesOf, mergeSels, nextMatch, wordAt, wordDeleteEdit, wordEdge, type Sel, type SelEdit } from "../lib/multiSel";
import { isSecretKey } from "../lib/mask";
import { isMod } from "../lib/platform";
import { DYNAMIC, GLOBALS_ID, buildScope, resolve, sourceOf, type VarLayer } from "../lib/vars";
import { useStore } from "../store";
import { CompleteMenu, EDGE, GAP, LIST_MAX, type Popup } from "./CompleteMenu";
import { CircleAlert, ico } from "./Icon";
import { codeRows, paintBoxes, paintSelection, rowsInSight, selectionBoxes, type SelBox } from "./codeSelection";
import { VarTip, type VarInfo } from "./UrlInput";

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** colour JSON tokens in the layer under the text; ⌘/ toggles `//` line comments */
  json?: boolean;
  /** colour JavaScript tokens instead (scripts); ⌘/ toggles `//` line comments too */
  js?: boolean;
  /** colour GraphQL tokens instead; ⌘/ toggles `#` line comments */
  graphql?: boolean;
  /** colour XML / HTML tokens instead */
  xml?: boolean;
  /** colour .env lines instead (name, =, value, # comments); ⌘/ toggles `#` comments */
  env?: boolean;
  /** flag this line (1-based), e.g. where a script failed; a syntax mistake found while typing (JSON, a script) wins */
  mark?: number;
  /** shown over an empty editor; clicks go through to the text */
  empty?: ReactNode;
  /** floats in the editor's top-right corner (Beautify) */
  tools?: ReactNode;
  label?: string;
  /** soft-wrap long lines instead of scrolling sideways */
  wrap?: boolean;
  /** scripts: offer `pm.` and `console.` names as you type (⌃Space asks); where the script runs picks which */
  complete?: CompleteContext;
  /**
   * the tab's variable layers: typing `{{` offers them and the dynamic `$` names. With `complete` (a script) only
   * inside a string, plus the name argument of `pm.environment.get("` and its kin
   */
  vars?: VarLayer[];
  /**
   * which document the editor shows, e.g. the tab's id. A new `value` for the same document (Beautify) goes through
   * the native undo stack, so ⌘Z takes it back; a new document, or no `doc`, just swaps the text.
   */
  doc?: string;
}

/** One monospace character's width in a font, measured once per font. */
const charWidths = new Map<string, number>();
function charWidth(font: string): number {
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
function realRange(segs: FoldSeg[], a: number, b: number): [number, number] {
  const at = (p: number, end: boolean) => toReal(segs, p) ?? (end ? segs.find((s) => p > s.vFrom && p < s.vTo)!.rTo : segs.find((s) => p > s.vFrom && p < s.vTo)!.rFrom);
  return [at(a, false), at(b, true)];
}

/**
 * Where a font's glyphs sit around the baseline, measured once per font: the tallest and deepest marks code uses
 * (brackets, a bar), and the font box WebKit draws a native caret through. Its box rides high on most monospace faces.
 */
const glyphBoxes = new Map<string, { asc: number; desc: number; fontAsc: number; fontDesc: number }>();
function glyphBox(font: string) {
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
function paintSquiggle(pre: HTMLElement, mark: { line: number; from: number; to: number } | null) {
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

/** Above this the highlight layer is skipped: plain text, still line-numbered. */
const HIGHLIGHT_LIMIT = 200 * 1024;

/**
 * Editable code without an editor dependency (~0 KB vs Monaco's ~3 MB):
 * a highlighted, line-numbered <pre> sits under a transparent <textarea> in one grid cell,
 * so both share one scroll and the caret, selection and typing stay native.
 */
export function CodeArea({ value, onChange, placeholder, json, js, graphql, xml, env, mark, empty, tools, label = "Request body", wrap = false, complete, vars, doc }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [pop, setPop] = useState<Popup | null>(null);
  const listId = useId();
  /**
   * the hover card over a {{variable}}: its name and where it sits in the window (fixed, like the list). `top` is just
   * under the token, `above` just over it: the card goes above when it would run past the window's bottom edge.
   */
  const [tip, setTip] = useState<{ name: string; left: number; top: number; above: number } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const openModal = useStore((s) => s.openModal);
  // the script moved to another phase or request kind: the open list is for the old one
  useEffect(() => setPop(null), [complete?.phase, complete?.kind]);

  const completing = !!complete || !!vars;

  /** {{variables}} first (in a script, only where varCompletionsAt finds a string), then the script's `pm.` names. */
  const completionAt = (text: string, caret: number, force: boolean): Completion | null =>
    (vars ? varCompletionsAt(text, caret, vars, complete || js ? "js" : json ? "json" : "text") : null) ?? (complete ? completionsAt(text, caret, complete, force) : null);

  /** Opens (or refreshes, or closes) the list for the caret in `el`; `force` is ⌃Space. */
  const suggest = (el: HTMLTextAreaElement, force = false) => {
    const c = completing && el.selectionStart === el.selectionEnd ? completionAt(el.value, el.selectionStart, force) : null;
    if (!c) return setPop(null);
    // the caret's place: monospace, so its line and column times the line height and character width
    const before = el.value.slice(0, c.from);
    const line = before.split("\n").length - 1;
    const col = c.from - before.lastIndexOf("\n") - 1;
    const st = getComputedStyle(el);
    const lh = parseFloat(st.lineHeight) || 20;
    const ta = el.getBoundingClientRect();
    // in the window: the list is fixed, so the editor's overflow does not cut it off and it can float over the pane below
    const x = ta.left + parseFloat(st.paddingLeft) + col * charWidth(st.font);
    const y = ta.top + parseFloat(st.paddingTop) + line * lh;
    const w = Math.min(340, innerWidth - 2 * EDGE);
    const below = innerHeight - (y + lh) - GAP - EDGE;
    const above = y - GAP - EDGE;
    // above the line only when below has less than a full list and above has more
    const up = below < LIST_MAX && above > below;
    setPop((p) => ({
      c,
      // keep the highlighted name while typing narrows the list
      i: Math.max(0, p ? c.items.findIndex((it) => it.label === p.c.items[p.i]?.label) : 0),
      left: Math.max(EDGE, Math.min(x - 8, innerWidth - w - EDGE)),
      maxHeight: Math.max(0, Math.min(LIST_MAX, up ? above : below)),
      ...(up ? { bottom: innerHeight - y + GAP } : { top: y + lh + GAP }),
    }));
  };

  /**
   * Puts the picked name in place of the partial one (and of what the completion says follows it, e.g. a `}}`);
   * a function lands with the caret between its brackets.
   */
  const accept = (el: HTMLTextAreaElement, item: CompletionItem) => {
    if (!pop) return;
    const at = item.literal ? -1 : item.insert.indexOf("$");
    const text = item.literal ? item.insert : item.insert.replace("$", "");
    setPop(null);
    apply(el, { from: pop.c.from, to: Math.max(el.selectionStart, pop.c.to), text, caret: pop.c.from + (at < 0 ? text.length : at) });
  };
  /** whether a {{name}} has a value: a variable some layer has on, or a dynamic name; unset without `vars` */
  const known = useMemo(() => {
    if (!vars) return undefined;
    const names = new Set<string>(DYNAMIC);
    for (const l of vars) for (const v of l.vars ?? []) if (v.enabled && v.key) names.add(v.key);
    return (name: string) => names.has(name);
  }, [vars]);
  const scope = useMemo(() => (vars ? buildScope(...vars.map((l) => l.vars)) : undefined), [vars]);

  /**
   * What the hover card says about `name`, as the address bar's: its value (nested {{vars}} filled in, a secret
   * hidden) and the layer it comes from, or how to add it. Null for a dynamic name: its value is new on every send.
   */
  const lookupVar = (name: string): VarInfo | null => {
    if (!vars || !scope) return null;
    const hit = sourceOf(name, vars);
    // a small budget: a variable that grows on expansion stays cheap to show
    if (hit)
      return {
        kind: "value",
        value: resolve(hit.v.value, scope, 0, 1 << 12),
        source: hit.layer.source,
        secret: isSecretKey(name),
        onEdit: () => {
          setTip(null);
          openModal({ kind: "environments", select: hit.layer.id });
        },
      };
    if (DYNAMIC.includes(name)) return null;
    // where "Add to …" puts it: the environment, else the collection, else the project's globals
    const target = vars.find((l) => l.role === "environment" && l.id) ?? vars.find((l) => l.role === "collection" && l.id);
    return {
      kind: "missing",
      addLabel: `Add to ${target?.name ?? "Globals"}`,
      onAdd: () => {
        setTip(null);
        openModal({ kind: "environments", select: target?.id ?? GLOBALS_ID, addVar: name });
      },
    };
  };

  /** Shows the card for the {{variable}} under the pointer (the text layer takes no pointer events, so by its boxes). */
  const hoverVar = (e: React.MouseEvent) => {
    if (!known || pop || e.buttons) return setTip(null);
    // on the card itself: keep it, so its link can be clicked
    if ((e.target as HTMLElement).closest(".ca-tip")) return;
    let hit: { el: HTMLElement; r: DOMRect } | undefined;
    for (const el of editorRef.current?.querySelectorAll<HTMLElement>("pre.code .ca-var") ?? []) {
      // a token can wrap: each of its line boxes counts
      for (const r of el.getClientRects()) if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) hit = { el, r };
      if (hit) break;
    }
    const name = hit?.el.textContent?.slice(2, -2).trim();
    if (!hit || !name || !lookupVar(name)) return setTip(null);
    const left = Math.max(EDGE, Math.min(hit.r.left, innerWidth - 360 - EDGE));
    const top = hit.r.bottom + 6;
    if (tip?.name === name && tip.left === left && tip.top === top) return;
    setTip({ name, left, top, above: hit.r.top - 6 });
  };
  const tipInfo = tip && lookupVar(tip.name);
  // before paint: under the token, or over it when below runs past the window and above has more room
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    const h = el.offsetHeight;
    const roomBelow = innerHeight - EDGE - tip.top;
    const roomAbove = tip.above - EDGE;
    const up = h > roomBelow && roomAbove > roomBelow;
    el.style.top = `${up ? Math.max(EDGE, tip.above - h) : tip.top}px`;
    el.classList.toggle("is-up", up);
  }, [tip]);

  const big = value.length > HIGHLIGHT_LIMIT;

  /*
   * A syntax mistake, found while typing so it shows before Send: JSON (comments, trailing commas and {{variables}}
   * allowed, as the send allows them) here, a script by compiling it in the sandbox without running it. Shown once the
   * text rests for a moment, so a half-typed line does not flash red; a fixed JSON mistake clears at once.
   */
  const [problem, setProblem] = useState<{ message: string; line?: number; at?: number; len?: number } | null>(null);
  useEffect(() => {
    if (big || !(json || js) || !value.trim()) return setProblem(null);
    const found = json ? jsoncProblem(value) : null;
    if (json && !found) return setProblem(null);
    let live = true;
    const t = setTimeout(() => {
      if (found) setProblem(found);
      else void checkScript(value).then((p) => live && setProblem(p));
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [value, json, js, big]);
  const markLine = problem?.line ?? mark;

  const html = useMemo(
    () => highlightLines(value, big ? false : js ? "js" : graphql ? "graphql" : xml ? "xml" : env ? "env" : !!json, markLine, big ? undefined : known),
    [value, big, json, js, graphql, xml, env, markLine, known],
  );

  const lang: IndentLang = js ? "js" : graphql ? "graphql" : xml ? "xml" : json ? "json" : "plain";

  /*
   * Folding. The layer under shows the real text with closed blocks painted shut (paintFolds); the textarea shows
   * `text`, the real text with each closed block's inside swapped for its label, so the two still line up character
   * for character. An edit to `text` is mapped back onto `value` (mapEdit); one that cuts into a label opens that block
   * instead. `folded` holds the opening lines of the closed blocks, in the real text.
   */
  const [folded, setFolded] = useState<number[]>([]);
  const foldable = !big && !!(json || js || graphql);
  const ranges = useMemo(() => (foldable ? foldRanges(value.split("\n"), !!json) : new Map()), [value, foldable, json]);
  const view = useMemo(() => foldView(value, shownFolds(ranges, folded)), [value, ranges, folded]);
  const text = view.text;
  const preRef = useRef<HTMLPreElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  /** the last text this editor handed up: anything else in `value` came from outside (Beautify, another tab) */
  const ours = useRef(value);
  /** a selection, in the real text, to put back once the textarea shows the new folds */
  const keepSel = useRef<[number, number] | null>(null);
  // before paint, so a new text never shows for a frame with the old text's blocks closed
  /** a `value` from outside not yet put in the textarea: it shows unfolded, as the folds are being cleared */
  const outside = useRef(false);
  useLayoutEffect(() => {
    if (value === ours.current) return;
    ours.current = value;
    outside.current = true;
    multi.current = null;
    setFolded([]);
  }, [value]);
  /** the textarea's text, written here rather than by React: React's write would wipe the native undo stack */
  const [initialText] = useState(text);
  const shownDoc = useRef(doc);
  /** an insertText of ours is running: its input event is not an edit to hand up */
  const syncing = useRef(false);
  useLayoutEffect(() => {
    const el = taRef.current;
    const fromOutside = outside.current;
    outside.current = false;
    const sameDoc = doc !== undefined && shownDoc.current === doc;
    shownDoc.current = doc;
    if (!el) return;
    const next = fromOutside ? value : text;
    if (el.value === next) return;
    if (!fromOutside || !sameDoc) {
      el.value = next;
      return;
    }
    // the same document changed from outside (Beautify): replace it all through insertText so ⌘Z takes it back
    const prev = document.activeElement as HTMLElement | null;
    const caret = Math.min(el.selectionStart, next.length);
    syncing.current = true;
    try {
      el.focus({ preventScroll: true });
      el.select();
      const done = next ? document.execCommand("insertText", false, next) : document.execCommand("delete");
      if (!done || el.value !== next) el.value = next;
    } finally {
      syncing.current = false;
    }
    el.setSelectionRange(caret, caret);
    // a picker or field that made the change keeps focus; a click on a button (WebKit focuses none) leaves it here for ⌘Z
    if (prev && prev !== el && prev !== document.body) prev.focus({ preventScroll: true });
  });
  useLayoutEffect(() => {
    if (preRef.current) paintFolds(preRef.current, ranges, new Set(folded));
  }, [html, ranges, folded]);
  // the wavy line under the mistake: its token (JSON), or its line's text when only the line is known (a script)
  useLayoutEffect(() => {
    const pre = preRef.current;
    if (!pre) return;
    if (!problem?.line) return paintSquiggle(pre, null);
    const line = problem.line - 1;
    const lineStart = problem.at !== undefined ? value.lastIndexOf("\n", problem.at - 1) + 1 : 0;
    const t = value.split("\n")[line] ?? "";
    const from = problem.at !== undefined ? problem.at - lineStart : t.length - t.trimStart().length;
    const to = problem.at !== undefined ? from + (problem.len ?? 1) : t.trimEnd().length;
    paintSquiggle(pre, { line, from, to: Math.max(to, from + 1) });
  }, [html, ranges, folded, problem, value]);
  useLayoutEffect(() => {
    const sel = keepSel.current;
    const el = taRef.current;
    if (!sel || !el) return;
    keepSel.current = null;
    el.setSelectionRange(toView(view.segs, sel[0]), toView(view.segs, sel[1]));
  }, [view]);

  /** The textarea now reads `next`: hand the real text up, the closed blocks moved with the lines around them. */
  const commit = (next: string) => {
    if (!folded.length) {
      ours.current = next;
      return onChange(next);
    }
    const m = mapEdit(view.segs, text, next);
    if ("open" in m) {
      // cut into a closed block: open it and drop the edit, caret at the block's start
      const s = view.segs.find((g) => g.start === m.open[0])!;
      keepSel.current = [s.rFrom, s.rFrom];
      return setFolded(folded.filter((h) => !m.open.includes(h)));
    }
    const real = value.slice(0, m.from) + m.text + value.slice(m.to);
    setFolded(shiftFolds(value, folded, m.from, m.to, m.text));
    ours.current = real;
    onChange(real);
  };

  /*
   * Our own caret and selection, laid on the layer under. WebKit draws the native caret through the font's whole box,
   * which rides above the glyphs (owner: "the caret is higher than the text"), and fills a selected line out to the
   * right edge; neither can be changed with CSS. The textarea's are made transparent and these are drawn instead: the
   * caret as tall as the brackets and bars beside it, the selection one rounded box per line, ending where its text ends.
   */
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
    const real = toReal(view.segs, at);
    let line: number;
    let col: number;
    let inPill = false;
    if (real === null) {
      const s = view.segs.find((g) => at > g.vFrom && at < g.vTo)!;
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
    if (p.node && p.node.length) {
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

  /*
   * ⌘D's selections (VS Code's "add next match"): while there are two or more, `multi` holds them all in the
   * textarea's text and `prim`, the newest, is the textarea's own selection. The others are drawn in `multiRef` as the
   * native one is (a caret, or selection boxes); typing, deleting, Tab and paste are made at every one as a single
   * native edit, so one ⌘Z takes it back. A click, another key or another selection in the textarea leaves one.
   * Entering it opens every closed block, so the textarea's text is the real text throughout.
   */
  const multi = useRef<{ sels: Sel[]; prim: number } | null>(null);
  const multiRef = useRef<HTMLDivElement>(null);
  /** the word the first ⌘D took from a bare caret: further presses then match whole words only */
  const dWord = useRef<Sel | null>(null);
  const whole = useRef(false);
  /** our own edit at every selection is going through insertText: its onChange keeps them */
  const ownEdit = useRef(false);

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
      const ri = toReal(view.segs, i);
      if (ri === null || toReal(view.segs, j) === null) continue;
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

  /** Opens or closes the block that starts on line `i`, keeping the selection where it was in the real text. */
  const toggleFold = (i: number) => {
    multi.current = null;
    const el = taRef.current;
    if (el) keepSel.current = realRange(view.segs, el.selectionStart, el.selectionEnd);
    setFolded(folded.includes(i) ? folded.filter((h) => h !== i) : [...folded, i]);
  };

  /** Puts the caret on the mistake (its line's start when only the line is known), opening the blocks closed over it. */
  const goToProblem = () => {
    const el = taRef.current;
    if (!el || !problem) return;
    const at = problem.at ?? (problem.line ? value.split("\n").slice(0, problem.line - 1).join("\n").length + (problem.line > 1 ? 1 : 0) : 0);
    el.focus();
    if (toReal(view.segs, toView(view.segs, at)) !== at) {
      keepSel.current = [at, at];
      return setFolded([]);
    }
    el.setSelectionRange(toView(view.segs, at), toView(view.segs, at));
    // the caret's line in sight: a monospace grid, so its row times the line height
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
    const row = text.slice(0, toView(view.segs, at)).split("\n").length - 1;
    const scroller = el.parentElement?.parentElement;
    if (scroller && (row * lh < scroller.scrollTop || (row + 1) * lh > scroller.scrollTop + scroller.clientHeight))
      scroller.scrollTop = Math.max(0, row * lh - scroller.clientHeight / 3);
  };

  /** Copy and cut take the real text: a closed block's label is not what it holds. */
  const copyReal = (e: React.ClipboardEvent<HTMLTextAreaElement>, cut: boolean) => {
    if (!view.segs.length) return;
    const el = e.currentTarget;
    const [a, b] = realRange(view.segs, el.selectionStart, el.selectionEnd);
    if (a === b) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", value.slice(a, b));
    if (!cut) return;
    const real = value.slice(0, a) + value.slice(b);
    keepSel.current = [a, a];
    setFolded(shiftFolds(value, folded, a, b, ""));
    ours.current = real;
    onChange(real);
  };

  /** Replace through insertText so the edit stays on the native undo stack (⌘Z). */
  const apply = (el: HTMLTextAreaElement, edit: IndentEdit) => {
    el.setSelectionRange(edit.from, edit.to);
    if (!document.execCommand("insertText", false, edit.text)) {
      commit(text.slice(0, edit.from) + edit.text + text.slice(edit.to));
      requestAnimationFrame(() => el.setSelectionRange(edit.anchor ?? edit.caret, edit.caret));
      return;
    }
    el.setSelectionRange(edit.anchor ?? edit.caret, edit.caret);
  };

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

  /** Several selections, `prim` the textarea's own; one left is a plain selection again. */
  const setSels = (el: HTMLTextAreaElement, sels: Sel[], prim: number) => {
    multi.current = sels.length > 1 ? { sels, prim } : null;
    el.setSelectionRange(sels[prim][0], sels[prim][1]);
    placeRef.current();
  };

  /**
   * ⌘D (Ctrl+D): a bare caret takes the word it touches; a selection adds the next match of it after the newest one,
   * from the top once past the end. After typing at several carets, each takes its word again.
   */
  const selectNext = (el: HTMLTextAreaElement) => {
    setPop(null);
    const m = multi.current;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    if (m?.sels.some(([a, b]) => a === b)) {
      const r = mergeSels(
        m.sels.map((x) => (x[0] === x[1] ? (wordAt(el.value, x[0]) ?? x) : x)),
        m.prim,
      );
      return setSels(el, r.sels, r.keep);
    }
    if (!m && s === e) {
      // not in a closed block's label
      if (toReal(view.segs, s) === null) return;
      const w = wordAt(text, s);
      if (!w) return;
      dWord.current = w;
      el.setSelectionRange(w[0], w[1]);
      return placeRef.current();
    }
    if (!m) whole.current = !!dWord.current && dWord.current[0] === s && dWord.current[1] === e;
    // a second selection: matched in the real text, every block opened for it
    const opening = !m && folded.length > 0;
    const src = opening ? value : el.value;
    const sels: Sel[] = m ? m.sels : [opening ? realRange(view.segs, s, e) : [s, e]];
    const prim = m ? m.prim : 0;
    const [ps, pe] = sels[prim];
    const hit = nextMatch(src, src.slice(ps, pe), pe, sels, whole.current);
    if (!hit) return;
    if (opening) {
      multi.current = { sels: [...sels, hit], prim: sels.length };
      keepSel.current = hit;
      setFolded([]);
      requestAnimationFrame(() => reveal(hit[0]));
      return;
    }
    setSels(el, [...sels, hit], sels.length);
    reveal(hit[0]);
  };

  /** One edit at every selection, as a single native edit (one ⌘Z). */
  const editMulti = (el: HTMLTextAreaElement, fn: (t: string, from: number, to: number, i: number) => SelEdit | null) => {
    const m = multi.current;
    if (!m) return;
    const r = editAll(el.value, m.sels, fn);
    if (!r) return;
    const { sels, keep } = mergeSels(r.sels, m.prim);
    multi.current = sels.length > 1 ? { sels, prim: keep } : null;
    setPop(null);
    el.setSelectionRange(r.from, r.to);
    ownEdit.current = true;
    const done = r.insert ? document.execCommand("insertText", false, r.insert) : document.execCommand("delete");
    ownEdit.current = false;
    if (!done) commit(r.text);
    el.setSelectionRange(sels[keep][0], sels[keep][1]);
    placeRef.current();
  };

  /** Copy and cut with several selections: their text, top to bottom, one per line. */
  const copyMulti = (e: React.ClipboardEvent<HTMLTextAreaElement>, cut: boolean) => {
    const m = multi.current!;
    const el = e.currentTarget;
    e.preventDefault();
    const parts = [...m.sels].sort((a, b) => a[0] - b[0]).map(([a, b]) => el.value.slice(a, b));
    e.clipboardData.setData("text/plain", parts.join("\n"));
    if (cut) editMulti(el, (_t, a, b) => (a < b ? { from: a, to: b, text: "", caret: a } : null));
  };

  /** Paste at several selections: one line each when the lines and the selections are as many, else all of it at each. */
  const pasteMulti = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const m = multi.current!;
    e.preventDefault();
    const data = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    const lines = data.split("\n");
    const rank = m.sels.map((_, i) => i).sort((a, b) => m.sels[a][0] - m.sels[b][0]);
    const each = lines.length === m.sels.length;
    editMulti(e.currentTarget, (_t, a, b, i) => {
      const ins = each ? lines[rank.indexOf(i)] : data;
      return { from: a, to: b, text: ins, caret: a + ins.length };
    });
  };

  /** A key while there are several selections: true when it was made at all of them. */
  const multiKey = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const el = e.currentTarget;
    const m = multi.current!;
    const mod = e.metaKey || e.ctrlKey;
    if (["Shift", "Meta", "Control", "Alt", "CapsLock"].includes(e.key)) return true;
    // copy, cut and paste come as their own events
    if (mod && !e.altKey && ["c", "x", "v"].includes(e.key.toLowerCase())) return true;
    if (e.key === "Escape") {
      // only the extra selections go, not what the editor sits in
      e.preventDefault();
      e.stopPropagation();
      multi.current = null;
      placeRef.current();
      return true;
    }
    const plain = !mod && !e.altKey;
    const wordDel = !mod && e.altKey && (e.key === "Backspace" || e.key === "Delete");
    if (plain && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const right = e.key === "ArrowRight";
      const moved = m.sels.map(([a, b]): Sel => {
        const p = a !== b ? (right ? b : a) : Math.max(0, Math.min(el.value.length, a + (right ? 1 : -1)));
        return [p, p];
      });
      const r = mergeSels(moved, m.prim);
      setSels(el, r.sels, r.keep);
      return true;
    }
    const fn: ((t: string, a: number, b: number) => SelEdit | null) | null =
      wordDel
        ? (t, a, b) => wordDeleteEdit(t, a, b, e.key === "Backspace")
        : plain && e.key === "Enter" && !e.shiftKey
        ? (t, a, b) => newlineEdit(t, a, b, lang)
        : plain && e.key === "Backspace"
          ? (t, a, b) => unpairEdit(t, a, b, lang) ?? deleteEdit(t, a, b, true)
          : plain && e.key === "Delete"
            ? (t, a, b) => deleteEdit(t, a, b, false)
            : !mod && !e.altKey && e.key === "Tab"
              ? (t, a, b) => tabEdit(t, a, b, e.shiftKey)
              : !mod && e.key.length === 1
                ? (t, a, b) => pairEdit(t, a, b, e.key, lang) ?? closerEdit(t, a, b, e.key, lang) ?? { from: a, to: b, text: e.key, caret: a + 1 }
                : null;
    if (!fn) {
      // any other key works on one selection, natively
      multi.current = null;
      placeRef.current();
      return false;
    }
    e.preventDefault();
    editMulti(el, fn);
    return true;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (tip) setTip(null);
    if (e.nativeEvent.isComposing) return;
    if (isMod(e) && !e.altKey && !e.shiftKey && (e.key.toLowerCase() === "d" || e.code === "KeyD")) {
      e.preventDefault();
      selectNext(e.currentTarget);
      return;
    }
    if (multi.current && multiKey(e)) return;
    if (completing && e.ctrlKey && !e.metaKey && (e.key === " " || e.code === "Space")) {
      e.preventDefault();
      suggest(e.currentTarget, true);
      return;
    }
    if (pop) {
      const n = pop.c.items.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setPop({ ...pop, i: (pop.i + (e.key === "ArrowDown" ? 1 : n - 1)) % n });
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        accept(e.currentTarget, pop.c.items[pop.i]);
        return;
      }
      if (e.key === "Escape") {
        // only the list closes, not what the editor sits in
        e.preventDefault();
        e.stopPropagation();
        setPop(null);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End" || e.key === "PageUp" || e.key === "PageDown") setPop(null);
    }
    const plainKey = !e.metaKey && !e.ctrlKey && !e.altKey;
    if (plainKey && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      apply(el, newlineEdit(text, el.selectionStart, el.selectionEnd, lang));
      return;
    }
    if (plainKey && e.key === "Backspace") {
      const el = e.currentTarget;
      const edit = unpairEdit(text, el.selectionStart, el.selectionEnd, lang);
      if (edit) {
        e.preventDefault();
        apply(el, edit);
        if (pop) setPop(null);
        return;
      }
    }
    // ⌥⌫ and ⌥⌦ stop at dots and other marks: WebKit's own take `a.b.c` as one word
    if (!e.metaKey && !e.ctrlKey && e.altKey && (e.key === "Backspace" || e.key === "Delete")) {
      const el = e.currentTarget;
      if (el.selectionStart !== el.selectionEnd) return;
      e.preventDefault();
      const edit = wordDeleteEdit(el.value, el.selectionStart, el.selectionEnd, e.key === "Backspace");
      if (!edit) return;
      el.setSelectionRange(edit.from, edit.to);
      // delete keeps the change on the native undo stack (⌘Z)
      if (!document.execCommand("delete")) {
        commit(el.value.slice(0, edit.from) + el.value.slice(edit.to));
        requestAnimationFrame(() => el.setSelectionRange(edit.caret, edit.caret));
      }
      if (pop) setPop(null);
      return;
    }
    // ⌥← and ⌥→ (⇧ to select) stop at the same places
    if (!e.metaKey && !e.ctrlKey && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const el = e.currentTarget;
      const back = e.key === "ArrowLeft";
      const s = el.selectionStart;
      const t = el.selectionEnd;
      const backward = el.selectionDirection === "backward";
      if (!e.shiftKey) {
        const at = wordEdge(el.value, s === t ? s : back ? s : t, back);
        el.setSelectionRange(at, at);
      } else {
        // the end that moves is the one away from the anchor
        const anchor = backward ? t : s;
        const head = wordEdge(el.value, backward ? s : t, back);
        el.setSelectionRange(Math.min(anchor, head), Math.max(anchor, head), head < anchor ? "backward" : "forward");
      }
      if (pop) setPop(null);
      placeRef.current();
      return;
    }
    if (plainKey && e.key.length === 1) {
      const el = e.currentTarget;
      const edit = pairEdit(text, el.selectionStart, el.selectionEnd, e.key, lang) ?? closerEdit(text, el.selectionStart, el.selectionEnd, e.key, lang);
      if (edit) {
        e.preventDefault();
        apply(el, edit);
        return;
      }
    }
    if ((json || js || graphql || env) && isMod(e) && !e.altKey && (e.key === "/" || e.code === "Slash")) {
      e.preventDefault();
      const el = e.currentTarget;
      const edit = toggleLineComments(text, el.selectionStart, el.selectionEnd, graphql || env ? "#" : "//");
      // insertText keeps the change on the native undo stack (⌘Z)
      el.setSelectionRange(edit.from, edit.to);
      if (!document.execCommand("insertText", false, edit.text)) commit(edit.value);
      requestAnimationFrame(() => el.setSelectionRange(edit.selStart, edit.selEnd));
      return;
    }
    if (e.key !== "Tab" || e.metaKey || e.ctrlKey || e.altKey) return;
    // Tab never leaves the editor; Shift+Tab outdents (both stay on the ⌘Z stack via insertText)
    e.preventDefault();
    const el = e.currentTarget;
    const edit = tabEdit(text, el.selectionStart, el.selectionEnd, e.shiftKey);
    if (edit) apply(el, edit);
  };

  return (
    <div className="editor" ref={editorRef} onMouseMove={vars ? hoverVar : undefined} onMouseLeave={() => tip && setTip(null)}>
      {tools && <div className="editor-bar">{tools}</div>}
      {empty && !value && <div className="editor-empty">{empty}</div>}
      {/* the list is fixed in the window: when the editor scrolls under it, it moves with the caret */}
      <div
        className={`code-edit${wrap ? " wrap" : ""}`}
        onScroll={(e) => {
          if (tip) setTip(null);
          if (pop) suggest(e.currentTarget.querySelector("textarea")!);
        }}
      >
        <div className="code-edit-grid">
          {/* under the layer's text, which is positioned and so paints above it */}
          {/* the other places the selected text stands (paintMatches), under the selection */}
          <div ref={matchRef} className="ca-match" aria-hidden="true" hidden />
          <div ref={selRef} className="ca-sel" aria-hidden="true" hidden />
          {/* ⌘D's other selections and carets (paintExtras) */}
          <div ref={multiRef} className="ca-multi" aria-hidden="true" hidden />
          <pre
            ref={preRef}
            className="code"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: html }}
            // the layer takes no pointer events but its chevrons and labels do: keep the caret in the textarea
            onMouseDown={(e) => (e.target as HTMLElement).closest(".fold-tg, .fold-pill") && e.preventDefault()}
            onClick={(e) => {
              const t = (e.target as HTMLElement).closest<HTMLElement>(".fold-tg, .fold-pill");
              if (t) toggleFold(Number(t.dataset.fold));
            }}
          />
          <textarea
            ref={taRef}
            className="code-input"
            style={{ caretColor: "transparent" }}
            aria-label={label}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            wrap={wrap ? "soft" : "off"}
            defaultValue={initialText}
            placeholder={placeholder}
            onCopy={(e) => (multi.current ? copyMulti(e, false) : copyReal(e, false))}
            onCut={(e) => (multi.current ? copyMulti(e, true) : copyReal(e, true))}
            onPaste={(e) => multi.current && pasteMulti(e)}
            onChange={(e) => {
              if (syncing.current) return;
              // an edit not made at every selection (an IME, a drop) leaves one
              if (!ownEdit.current) multi.current = null;
              commit(e.target.value);
              if (ownEdit.current) return;
              // typing a name or a dot opens the list; deleting refreshes one already open, or opens it back at a dot
              const el = e.target;
              const typed = (e.nativeEvent as InputEvent).inputType?.startsWith("insert");
              if (completing && (typed || pop || el.value[el.selectionStart - 1] === ".")) suggest(el);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => {
              setPop(null);
              if (caretRef.current) caretRef.current.hidden = true;
              if (selRef.current) selRef.current.hidden = true;
            }}
            onFocus={() => placeRef.current()}
            onInput={() => tip && setTip(null)}
            onMouseDown={(e) => {
              setPop(null);
              multi.current = null;
              // a double-click takes the word between dots and other marks: WebKit's own takes `a.b.c` whole.
              // The first click already put the caret where this one is.
              if (e.detail !== 2 || e.button !== 0 || e.shiftKey) return;
              const el = e.currentTarget;
              const w = el.selectionStart === el.selectionEnd ? wordAt(el.value, el.selectionStart) : null;
              if (!w) return;
              e.preventDefault();
              el.setSelectionRange(w[0], w[1]);
              placeRef.current();
              dragWords(el, w);
            }}
            {...(completing && {
              role: "combobox",
              "aria-autocomplete": "list" as const,
              "aria-expanded": !!pop,
              "aria-controls": listId,
              "aria-activedescendant": pop ? `${listId}-${pop.i}` : undefined,
            })}
          />
          <div ref={caretRef} className="ca-caret" aria-hidden="true" hidden />
        </div>
      </div>
      {problem && (
        <button type="button" className="ca-problem" role="status" title="Go to the mistake" onClick={goToProblem}>
          <CircleAlert {...ico} />
          {problem.line && <span className="ca-problem-at">Line {problem.line}</span>}
          <span className="ca-problem-msg">{problem.message}</span>
        </button>
      )}
      {pop && (
        <CompleteMenu
          pop={pop}
          id={listId}
          onPick={(it) => {
            const el = editorRef.current?.querySelector("textarea");
            if (el) accept(el, it);
          }}
          onHover={(i) => setPop({ ...pop, i })}
        />
      )}
      {tip && tipInfo && (
        <div ref={tipRef} className="url-tip ca-tip" role="tooltip" style={{ left: tip.left }}>
          <VarTip name={tip.name} info={tipInfo} />
        </div>
      )}
    </div>
  );
}
