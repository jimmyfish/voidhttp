import { useRef, type KeyboardEvent, type RefObject } from "react";
import { realRange } from "../../lib/codeMeasure";
import { toReal } from "../../lib/fold";
import { closerEdit, newlineEdit, pairEdit, tabEdit, unpairEdit, type IndentLang } from "../../lib/indent";
import { deleteEdit, editAll, mergeSels, nextMatch, wordAt, wordDeleteEdit, type Sel, type SelEdit } from "../../lib/multiSel";
import type { Folds } from "./useFolds";

/*
 * ⌘D's selections (VS Code's "add next match"): while there are two or more, `multi` holds them all in the
 * textarea's text and `prim`, the newest, is the textarea's own selection. The others are drawn in `multiRef` as the
 * native one is (a caret, or selection boxes); typing, deleting, Tab and paste are made at every one as a single
 * native edit, so one ⌘Z takes it back. A click, another key or another selection in the textarea leaves one.
 * Entering it opens every closed block, so the textarea's text is the real text throughout.
 */
export function useMultiRefs() {
  const multi = useRef<{ sels: Sel[]; prim: number } | null>(null);
  /** the word the first ⌘D took from a bare caret: further presses then match whole words only */
  const dWord = useRef<Sel | null>(null);
  const whole = useRef(false);
  /** our own edit at every selection is going through insertText: its onChange keeps them */
  const ownEdit = useRef(false);
  return { multi, dWord, whole, ownEdit };
}

export type MultiRefs = ReturnType<typeof useMultiRefs>;

interface Args {
  value: string;
  lang: IndentLang;
  sel: MultiRefs;
  folds: Folds;
  /** repaints the drawn carets and selections */
  placeRef: RefObject<() => void>;
  reveal: (at: number) => void;
  /** closes the completion list */
  closeList: () => void;
}

/** ⌘D and what is then made at every selection: typing, deleting, Tab, copy, cut and paste. */
export function useMultiCursor({ value, lang, sel, folds, placeRef, reveal, closeList }: Args) {
  const { multi, dWord, whole, ownEdit } = sel;
  const { view, text, folded, setFolded, keepSel, commit } = folds;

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
    closeList();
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
    closeList();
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

  return { selectNext, copyMulti, pasteMulti, multiKey };
}
