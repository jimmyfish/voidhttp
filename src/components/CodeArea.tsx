import "./CodeArea.css";
import { useMemo, type KeyboardEvent, type ReactNode } from "react";
import { highlightLines } from "../lib/highlight";
import { closerEdit, newlineEdit, type IndentEdit, type IndentLang } from "../lib/indent";
import { toggleLineComments } from "../lib/jsonc";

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
}

/** Above this the highlight layer is skipped: plain text, still line-numbered. */
const HIGHLIGHT_LIMIT = 200 * 1024;

/**
 * Editable code without an editor dependency (~0 KB vs Monaco's ~3 MB):
 * a highlighted, line-numbered <pre> sits under a transparent <textarea> in one grid cell,
 * so both share one scroll and the caret, selection and typing stay native.
 */
export function CodeArea({ value, onChange, placeholder, json, js, graphql, xml, env, mark, empty, tools, label = "Request body", wrap = false }: Props) {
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
      requestAnimationFrame(() => el.setSelectionRange(edit.caret, edit.caret));
      return;
    }
    el.setSelectionRange(edit.caret, edit.caret);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    const plainKey = !e.metaKey && !e.ctrlKey && !e.altKey;
    if (plainKey && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      apply(el, newlineEdit(value, el.selectionStart, el.selectionEnd, lang));
      return;
    }
    if (plainKey && e.key.length === 1) {
      const el = e.currentTarget;
      const edit = closerEdit(value, el.selectionStart, el.selectionEnd, e.key, lang);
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
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: s, selectionEnd: end } = el;
    onChange(value.slice(0, s) + "  " + value.slice(end));
    requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
  };

  return (
    <div className="editor">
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
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      </div>
    </div>
  );
}
