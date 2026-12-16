import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { realRange } from "../../lib/codeMeasure";
import { foldRanges, foldView, mapEdit, paintFolds, shiftFolds, shownFolds, toView } from "../../lib/fold";
import type { MultiRefs } from "./useMultiCursor";

interface Args {
  value: string;
  onChange: (v: string) => void;
  doc: string | undefined;
  /** blocks can be closed: JSON, a script, GraphQL, not too big to highlight */
  foldable: boolean;
  /** the text is JSON (its blocks are found as JSON's) */
  json: boolean;
  /** the layer under's markup: the closed blocks are painted on it again whenever it changes */
  html: string;
  taRef: RefObject<HTMLTextAreaElement | null>;
  preRef: RefObject<HTMLPreElement | null>;
  multi: MultiRefs["multi"];
}

/*
 * Folding. The layer under shows the real text with closed blocks painted shut (paintFolds); the textarea shows
 * `text`, the real text with each closed block's inside swapped for its label, so the two still line up character
 * for character. An edit to `text` is mapped back onto `value` (mapEdit); one that cuts into a label opens that block
 * instead. `folded` holds the opening lines of the closed blocks, in the real text.
 */
export function useFolds({ value, onChange, doc, foldable, json, html, taRef, preRef, multi }: Args) {
  const [folded, setFolded] = useState<number[]>([]);
  const ranges = useMemo(() => (foldable ? foldRanges(value.split("\n"), json) : new Map()), [value, foldable, json]);
  const view = useMemo(() => foldView(value, shownFolds(ranges, folded)), [value, ranges, folded]);
  const text = view.text;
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
  }, [value, multi]);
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
  }, [preRef, html, ranges, folded]);
  useLayoutEffect(() => {
    const sel = keepSel.current;
    const el = taRef.current;
    if (!sel || !el) return;
    keepSel.current = null;
    el.setSelectionRange(toView(view.segs, sel[0]), toView(view.segs, sel[1]));
  }, [taRef, view]);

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

  /** Opens or closes the block that starts on line `i`, keeping the selection where it was in the real text. */
  const toggleFold = (i: number) => {
    multi.current = null;
    const el = taRef.current;
    if (el) keepSel.current = realRange(view.segs, el.selectionStart, el.selectionEnd);
    setFolded(folded.includes(i) ? folded.filter((h) => h !== i) : [...folded, i]);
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

  return { folded, setFolded, ranges, view, text, keepSel, initialText, syncing, commit, toggleFold, copyReal };
}

export type Folds = ReturnType<typeof useFolds>;
