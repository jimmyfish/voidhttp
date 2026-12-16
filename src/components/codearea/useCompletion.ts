import { useId, useState, type KeyboardEvent } from "react";
import { charWidth } from "../../lib/codeMeasure";
import type { IndentEdit } from "../../lib/indent";
import { completionsAt, type CompleteContext, type Completion, type CompletionItem } from "../../lib/pmComplete";
import { varCompletionsAt } from "../../lib/varComplete";
import type { VarLayer } from "../../lib/vars";
import type { CodeLang } from "../CodeArea";
import { EDGE, GAP, LIST_MAX, type Popup } from "../CompleteMenu";

/**
 * The editor's completion list: {{variables}} from `vars`, a script's `pm.` names from `complete`. `apply` puts the
 * picked name in, through the native undo stack.
 */
export function useCompletion(
  vars: VarLayer[] | undefined,
  complete: CompleteContext | undefined,
  lang: CodeLang | undefined,
  apply: (el: HTMLTextAreaElement, edit: IndentEdit) => void,
) {
  const [pop, setPop] = useState<Popup | null>(null);
  const listId = useId();
  // the script moved to another phase or request kind: the open list is for the old one
  const forScript = `${complete?.phase}/${complete?.kind}`;
  const [popFor, setPopFor] = useState(forScript);
  if (popFor !== forScript) {
    setPopFor(forScript);
    setPop(null);
  }

  const completing = !!complete || !!vars;

  /** {{variables}} first (in a script, only where varCompletionsAt finds a string), then the script's `pm.` names. */
  const completionAt = (text: string, caret: number, force: boolean): Completion | null =>
    (vars ? varCompletionsAt(text, caret, vars, complete || lang === "js" ? "js" : lang === "json" ? "json" : "text") : null) ??
    (complete ? completionsAt(text, caret, complete, force) : null);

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

  /** ⌃Space, and the keys the open list takes: true when the key was the list's. */
  const listKey = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (completing && e.ctrlKey && !e.metaKey && (e.key === " " || e.code === "Space")) {
      e.preventDefault();
      suggest(e.currentTarget, true);
      return true;
    }
    if (!pop) return false;
    const n = pop.c.items.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setPop({ ...pop, i: (pop.i + (e.key === "ArrowDown" ? 1 : n - 1)) % n });
      return true;
    }
    if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      accept(e.currentTarget, pop.c.items[pop.i]);
      return true;
    }
    if (e.key === "Escape") {
      // only the list closes, not what the editor sits in
      e.preventDefault();
      e.stopPropagation();
      setPop(null);
      return true;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End" || e.key === "PageUp" || e.key === "PageDown") setPop(null);
    return false;
  };

  return { pop, setPop, listId, completing, suggest, accept, listKey };
}
