import "./CodeArea.css";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { highlightLines } from "../lib/highlight";
import { closerEdit, newlineEdit, pairEdit, tabEdit, unpairEdit, type IndentEdit, type IndentLang } from "../lib/indent";
import { toggleLineComments } from "../lib/jsonc";
import { completionsAt, type CompleteContext, type Completion, type CompletionItem } from "../lib/pmComplete";
import { envStyle } from "../lib/tags";
import { varCompletionsAt } from "../lib/varComplete";
import { isSecretKey } from "../lib/mask";
import { DYNAMIC, GLOBALS_ID, buildScope, resolve, sourceOf, type VarLayer } from "../lib/vars";
import { useStore } from "../store";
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
  /**
   * the tab's variable layers: typing `{{` offers them and the dynamic `$` names. With `complete` (a script) only
   * inside a string, plus the name argument of `pm.environment.get("` and its kin
   */
  vars?: VarLayer[];
}

/** The open list: what it offers, the highlighted row, and where it sits in the window (it is position: fixed). */
interface Popup {
  c: Completion;
  i: number;
  left: number;
  /** below the caret's line, or (when there is more room) above it */
  top?: number;
  bottom?: number;
  /** the room on that side, at most LIST_MAX */
  maxHeight: number;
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
/** between the caret's line and the list, and the least the list keeps from the window's edges */
const GAP = 4;
const EDGE = 8;

/** Above this the highlight layer is skipped: plain text, still line-numbered. */
const HIGHLIGHT_LIMIT = 200 * 1024;

/**
 * Editable code without an editor dependency (~0 KB vs Monaco's ~3 MB):
 * a highlighted, line-numbered <pre> sits under a transparent <textarea> in one grid cell,
 * so both share one scroll and the caret, selection and typing stay native.
 */
export function CodeArea({ value, onChange, placeholder, json, js, graphql, xml, env, mark, empty, tools, label = "Request body", wrap = false, complete, vars }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [pop, setPop] = useState<Popup | null>(null);
  const listId = useId();
  /** the hover card over a {{variable}}: its name and where it sits in the window (fixed, like the list) */
  const [tip, setTip] = useState<{ name: string; left: number; top: number } | null>(null);
  const openModal = useStore((s) => s.openModal);
  useEffect(() => activeRef.current?.scrollIntoView({ block: "nearest" }), [pop?.i]);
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
    if (hit) return { kind: "value", value: resolve(hit.v.value, scope, 0, 1 << 12), source: hit.layer.source, secret: isSecretKey(name) };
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
    setTip({ name, left, top });
  };
  const tipInfo = tip && lookupVar(tip.name);

  const big = value.length > HIGHLIGHT_LIMIT;
  const html = useMemo(
    () => highlightLines(value, big ? false : js ? "js" : graphql ? "graphql" : xml ? "xml" : env ? "env" : !!json, mark, big ? undefined : known),
    [value, big, json, js, graphql, xml, env, mark, known],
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
    if (tip) setTip(null);
    if (e.nativeEvent.isComposing) return;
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
              if (completing && (typed || pop || el.value[el.selectionStart - 1] === ".")) suggest(el);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => setPop(null)}
            onInput={() => tip && setTip(null)}
            onMouseDown={() => setPop(null)}
            {...(completing && {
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
        <div
          className="menu ca-complete"
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          style={{ left: pop.left, top: pop.top ?? "auto", bottom: pop.bottom ?? "auto", maxHeight: pop.maxHeight }}
        >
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
                <span
                  className={`ca-complete-type ${it.type}${it.color && envStyle(it.color) ? " env" : ""}`}
                  style={it.type === "var" ? envStyle(it.color) : undefined}
                  aria-hidden="true"
                >
                  {it.type === "fn" ? "ƒ" : it.type === "obj" ? "{}" : it.type === "word" ? "ab" : it.type === "dyn" ? "$" : it.type === "var" ? null : "·"}
                </span>
                <span className="ca-complete-name">
                  {it.match && it.match[1] > it.match[0] ? (
                    <>
                      {it.label.slice(0, it.match[0])}
                      <b>{it.label.slice(it.match[0], it.match[1])}</b>
                      {it.label.slice(it.match[1])}
                    </>
                  ) : (
                    it.label
                  )}
                </span>
                <span className="ca-complete-detail">{it.detail}</span>
              </button>
            ))}
          </div>
          {pop.c.items[pop.i]?.doc && (
            <div className="ca-complete-doc">
              {pop.c.items[pop.i].type === "var" ? (
                <code className={pop.c.items[pop.i].secret ? "muted" : undefined}>{pop.c.items[pop.i].doc}</code>
              ) : (
                pop.c.items[pop.i].doc
              )}
            </div>
          )}
        </div>
      )}
      {tip && tipInfo && (
        <div className="url-tip ca-tip" role="tooltip" style={{ left: tip.left, top: tip.top }}>
          <VarTip name={tip.name} info={tipInfo} />
        </div>
      )}
    </div>
  );
}
