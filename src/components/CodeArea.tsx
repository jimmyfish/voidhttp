import "./CodeArea.css";
import { useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { highlightLines } from "../lib/highlight";
import { closerEdit, newlineEdit, pairEdit, tabEdit, unpairEdit, type IndentEdit, type IndentLang } from "../lib/indent";
import { toggleLineComments } from "../lib/jsonc";
import type { CompleteContext } from "../lib/pmComplete";
import { wordAt, wordDeleteEdit, wordEdge } from "../lib/multiSel";
import { isMod } from "../lib/platform";
import type { VarLayer } from "../lib/vars";
import { CompleteMenu } from "./CompleteMenu";
import { CircleAlert, ico } from "./Icon";
import { VarTip } from "./UrlInput";
import { useCompletion } from "./codearea/useCompletion";
import { useDrawnCursor } from "./codearea/useDrawnCursor";
import { useFolds } from "./codearea/useFolds";
import { useMultiCursor, useMultiRefs } from "./codearea/useMultiCursor";
import { goToProblem, useSquiggle, useSyntaxProblem } from "./codearea/useSyntaxProblem";
import { useVarHover } from "./codearea/useVarHover";

/** The languages the editor colours; unset is plain text. */
export type CodeLang = "json" | "js" | "graphql" | "xml" | "env";

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /**
   * colour its tokens in the layer under the text: JSON, JavaScript (scripts), GraphQL, XML / HTML, or .env lines
   * (name, =, value, # comments). ⌘/ toggles `//` line comments in JSON and scripts, `#` ones in GraphQL and .env
   */
  lang?: CodeLang;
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

/** Above this the highlight layer is skipped: plain text, still line-numbered. */
const HIGHLIGHT_LIMIT = 200 * 1024;

/**
 * Editable code without an editor dependency (~0 KB vs Monaco's ~3 MB):
 * a highlighted, line-numbered <pre> sits under a transparent <textarea> in one grid cell,
 * so both share one scroll and the caret, selection and typing stay native. Its parts live in ./codearea.
 */
export function CodeArea({ value, onChange, placeholder, lang, mark, empty, tools, label = "Request body", wrap = false, complete, vars, doc }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const sel = useMultiRefs();
  const { multi, ownEdit } = sel;
  const { known, tip, setTip, tipRef, tipInfo, hoverVar } = useVarHover(editorRef, vars);

  const big = value.length > HIGHLIGHT_LIMIT;
  const problem = useSyntaxProblem(value, lang, big);
  const markLine = problem?.line ?? mark;

  const html = useMemo(
    () => highlightLines(value, big || !lang ? false : lang === "json" ? true : lang, markLine, big ? undefined : known),
    [value, big, lang, markLine, known],
  );

  const indentLang: IndentLang = lang && lang !== "env" ? lang : "plain";

  const foldable = !big && (lang === "json" || lang === "js" || lang === "graphql");
  const folds = useFolds({ value, onChange, doc, foldable, json: lang === "json", html, taRef, preRef, multi });
  const { text, commit, toggleFold, copyReal, syncing, initialText } = folds;
  useSquiggle(preRef, problem, value, html, folds.ranges, folds.folded);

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

  const { pop, setPop, listId, completing, suggest, accept, listKey } = useCompletion(vars, complete, lang, apply);
  const { caretRef, selRef, matchRef, multiRef, placeRef, dragWords, reveal } = useDrawnCursor({ value, segs: folds.view.segs, big, taRef, preRef, sel });
  const { selectNext, copyMulti, pasteMulti, multiKey } = useMultiCursor({ value, lang: indentLang, sel, folds, placeRef, reveal, closeList: () => setPop(null) });

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (tip) setTip(null);
    if (e.nativeEvent.isComposing) return;
    if (isMod(e) && !e.altKey && !e.shiftKey && (e.key.toLowerCase() === "d" || e.code === "KeyD")) {
      e.preventDefault();
      selectNext(e.currentTarget);
      return;
    }
    if (multi.current && multiKey(e)) return;
    if (listKey(e)) return;
    const plainKey = !e.metaKey && !e.ctrlKey && !e.altKey;
    if (plainKey && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      apply(el, newlineEdit(text, el.selectionStart, el.selectionEnd, indentLang));
      return;
    }
    if (plainKey && e.key === "Backspace") {
      const el = e.currentTarget;
      const edit = unpairEdit(text, el.selectionStart, el.selectionEnd, indentLang);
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
      const edit = pairEdit(text, el.selectionStart, el.selectionEnd, e.key, indentLang) ?? closerEdit(text, el.selectionStart, el.selectionEnd, e.key, indentLang);
      if (edit) {
        e.preventDefault();
        apply(el, edit);
        return;
      }
    }
    if (lang && lang !== "xml" && isMod(e) && !e.altKey && (e.key === "/" || e.code === "Slash")) {
      e.preventDefault();
      const el = e.currentTarget;
      const edit = toggleLineComments(text, el.selectionStart, el.selectionEnd, lang === "graphql" || lang === "env" ? "#" : "//");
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
    <div className="editor" ref={editorRef} onMouseMove={vars ? (e) => hoverVar(e, !!pop) : undefined} onMouseLeave={() => tip && setTip(null)}>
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
        <button type="button" className="ca-problem" role="status" title="Go to the mistake" onClick={() => goToProblem(taRef.current, problem, value, folds)}>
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
