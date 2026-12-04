import "./CodeArea.css";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { highlightLines } from "../lib/highlight";
import { closerEdit, newlineEdit, pairEdit, tabEdit, unpairEdit, type IndentEdit, type IndentLang } from "../lib/indent";
import { toggleLineComments } from "../lib/jsonc";
import { completionsAt, type CompleteContext, type Completion, type CompletionItem } from "../lib/pmComplete";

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
  /** flag this line (1-based), e.g. where a script failed */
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
}

/** The open list: what it offers, the highlighted row, and where it sits in the editor. */
interface Popup {
  c: Completion;
  i: number;
  left: number;
  /** below the caret's line, or (near the bottom) above it */
  top?: number;
  bottom?: number;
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

const LIST_MAX = 260;

/** Above this the highlight layer is skipped: plain text, still line-numbered. */
const HIGHLIGHT_LIMIT = 200 * 1024;

/**
 * Editable code without an editor dependency (~0 KB vs Monaco's ~3 MB):
 * a highlighted, line-numbered <pre> sits under a transparent <textarea> in one grid cell,
 * so both share one scroll and the caret, selection and typing stay native.
 */
export function CodeArea({ value, onChange, placeholder, json, js, graphql, xml, env, mark, empty, tools, label = "Request body", wrap = false, complete }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [pop, setPop] = useState<Popup | null>(null);
  const listId = useId();
  useEffect(() => activeRef.current?.scrollIntoView({ block: "nearest" }), [pop?.i]);
  // the script moved to another phase or request kind: the open list is for the old one
  useEffect(() => setPop(null), [complete?.phase, complete?.kind]);

  /** Opens (or refreshes, or closes) the list for the caret in `el`; `force` is ⌃Space. */
  const suggest = (el: HTMLTextAreaElement, force = false) => {
    const ed = editorRef.current;
    const c = complete && ed && el.selectionStart === el.selectionEnd ? completionsAt(el.value, el.selectionStart, complete, force) : null;
    if (!c || !ed) return setPop(null);
    // the caret's place: monospace, so its line and column times the line height and character width
    const before = el.value.slice(0, c.from);
    const line = before.split("\n").length - 1;
    const col = c.from - before.lastIndexOf("\n") - 1;
    const st = getComputedStyle(el);
    const lh = parseFloat(st.lineHeight) || 20;
    const ta = el.getBoundingClientRect();
    const box = ed.getBoundingClientRect();
    const left = Math.max(4, Math.min(ta.left - box.left + parseFloat(st.paddingLeft) + col * charWidth(st.font) - 8, box.width - 340));
    const y = ta.top - box.top + parseFloat(st.paddingTop) + line * lh;
    const room = box.height - (y + lh);
    setPop((p) => ({
      c,
      // keep the highlighted name while typing narrows the list
      i: Math.max(0, p ? c.items.findIndex((it) => it.label === p.c.items[p.i]?.label) : 0),
      left,
      ...(room < Math.min(LIST_MAX, 140) && y > room ? { bottom: box.height - y } : { top: y + lh }),
    }));
  };

  /** Puts the picked name in place of the partial one; a function lands with the caret between its brackets. */
  const accept = (el: HTMLTextAreaElement, item: CompletionItem) => {
    if (!pop) return;
    const at = item.insert.indexOf("$");
    const text = item.insert.replace("$", "");
    setPop(null);
    apply(el, { from: pop.c.from, to: el.selectionStart, text, caret: pop.c.from + (at < 0 ? text.length : at) });
  };
  const html = useMemo(
    () => highlightLines(value, value.length > HIGHLIGHT_LIMIT ? false : js ? "js" : graphql ? "graphql" : xml ? "xml" : env ? "env" : !!json, mark),
    [value, json, js, graphql, xml, env, mark],
  );

  const lang: IndentLang = js ? "js" : graphql ? "graphql" : xml ? "xml" : json ? "json" : "plain";

  /** Replace through insertText so the edit stays on the native undo stack (⌘Z). */
  const apply = (el: HTMLTextAreaElement, edit: IndentEdit) => {
    el.setSelectionRange(edit.from, edit.to);
    if (!document.execCommand("insertText", false, edit.text)) {
      onChange(value.slice(0, edit.from) + edit.text + value.slice(edit.to));
      requestAnimationFrame(() => el.setSelectionRange(edit.anchor ?? edit.caret, edit.caret));
      return;
    }
    el.setSelectionRange(edit.anchor ?? edit.caret, edit.caret);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (complete && e.ctrlKey && !e.metaKey && (e.key === " " || e.code === "Space")) {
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
      apply(el, newlineEdit(value, el.selectionStart, el.selectionEnd, lang));
      return;
    }
    if (plainKey && e.key === "Backspace") {
      const el = e.currentTarget;
      const edit = unpairEdit(value, el.selectionStart, el.selectionEnd, lang);
      if (edit) {
        e.preventDefault();
        apply(el, edit);
        if (pop) setPop(null);
        return;
      }
    }
    if (plainKey && e.key.length === 1) {
      const el = e.currentTarget;
      const edit = pairEdit(value, el.selectionStart, el.selectionEnd, e.key, lang) ?? closerEdit(value, el.selectionStart, el.selectionEnd, e.key, lang);
      if (edit) {
        e.preventDefault();
        apply(el, edit);
        return;
      }
    }
    if ((json || js || graphql || env) && (e.metaKey || e.ctrlKey) && !e.altKey && (e.key === "/" || e.code === "Slash")) {
      e.preventDefault();
      const el = e.currentTarget;
      const edit = toggleLineComments(value, el.selectionStart, el.selectionEnd, graphql || env ? "#" : "//");
      // insertText keeps the change on the native undo stack (⌘Z)
      el.setSelectionRange(edit.from, edit.to);
      if (!document.execCommand("insertText", false, edit.text)) onChange(edit.value);
      requestAnimationFrame(() => el.setSelectionRange(edit.selStart, edit.selEnd));
      return;
    }
    if (e.key !== "Tab" || e.metaKey || e.ctrlKey || e.altKey) return;
    // Tab never leaves the editor; Shift+Tab outdents (both stay on the ⌘Z stack via insertText)
    e.preventDefault();
    const el = e.currentTarget;
    const edit = tabEdit(value, el.selectionStart, el.selectionEnd, e.shiftKey);
    if (edit) apply(el, edit);
  };

  return (
    <div className="editor" ref={editorRef}>
      {tools && <div className="editor-bar">{tools}</div>}
      {empty && !value && <div className="editor-empty">{empty}</div>}
      <div className={`code-edit${wrap ? " wrap" : ""}`}>
        <div className="code-edit-grid">
          <pre className="code" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
          <textarea
            className="code-input"
            aria-label={label}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            wrap={wrap ? "soft" : "off"}
            value={value}
            placeholder={placeholder}
            onChange={(e) => {
              onChange(e.target.value);
              // typing a name or a dot opens the list; deleting refreshes one already open, or opens it back at a dot
              const el = e.target;
              const typed = (e.nativeEvent as InputEvent).inputType?.startsWith("insert");
              if (complete && (typed || pop || el.value[el.selectionStart - 1] === ".")) suggest(el);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => setPop(null)}
            onMouseDown={() => setPop(null)}
            {...(complete && {
              role: "combobox",
              "aria-autocomplete": "list" as const,
              "aria-expanded": !!pop,
              "aria-controls": listId,
              "aria-activedescendant": pop ? `${listId}-${pop.i}` : undefined,
            })}
          />
        </div>
      </div>
      {pop && (
        <div className="menu ca-complete" id={listId} role="listbox" aria-label="Suggestions" style={{ left: pop.left, top: pop.top ?? "auto", bottom: pop.bottom ?? "auto" }}>
          <div className="ca-complete-list">
            {pop.c.items.map((it, k) => (
              <button
                key={it.label}
                ref={k === pop.i ? activeRef : undefined}
                id={`${listId}-${k}`}
                type="button"
                role="option"
                aria-selected={k === pop.i}
                tabIndex={-1}
                // keep the focus (and the caret) in the editor
                onMouseDown={(e) => {
                  e.preventDefault();
                  const el = editorRef.current?.querySelector("textarea");
                  if (el) accept(el, it);
                }}
                onMouseMove={() => k !== pop.i && setPop({ ...pop, i: k })}
              >
                <span className={`ca-complete-type ${it.type}`} aria-hidden="true">
                  {it.type === "fn" ? "ƒ" : it.type === "obj" ? "{}" : it.type === "word" ? "ab" : "·"}
                </span>
                <span className="ca-complete-name">{it.label}</span>
                <span className="ca-complete-detail">{it.detail}</span>
              </button>
            ))}
          </div>
          {pop.c.items[pop.i]?.doc && <div className="ca-complete-doc">{pop.c.items[pop.i].doc}</div>}
        </div>
      )}
    </div>
  );
}
