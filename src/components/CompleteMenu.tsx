import "./CompleteMenu.css";
import { useEffect, useRef } from "react";
import type { Completion, CompletionItem } from "../lib/pmComplete";
import { envStyle } from "../lib/tags";

/** The open list: what it offers, the highlighted row, and where it sits in the window (it is position: fixed). */
export interface Popup {
  c: Completion;
  i: number;
  left: number;
  /** below the caret's line, or (when there is more room) above it */
  top?: number;
  bottom?: number;
  /** the room on that side, at most LIST_MAX */
  maxHeight: number;
}

export const LIST_MAX = 260;
/** between the caret's line and the list, and the least the list keeps from the window's edges */
export const GAP = 4;
export const EDGE = 8;

type Props = {
  pop: Popup;
  id: string;
  /** a row was clicked; the press does not take the focus from the editor */
  onPick: (item: CompletionItem) => void;
  /** the pointer moved onto row `i` */
  onHover: (i: number) => void;
};

/**
 * The autocomplete list shared by the code editors (script names, {{variables}}) and the address bar ({{variables}}):
 * names with their signature or source at the right, the highlighted one's description at the foot.
 * The editor owns the keys, the caret and where the list sits; this only draws it.
 */
export function CompleteMenu({ pop, id, onPick, onHover }: Props) {
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => activeRef.current?.scrollIntoView({ block: "nearest" }), [pop.i]);
  const cur = pop.c.items[pop.i];
  return (
    <div
      className="menu ca-complete"
      id={id}
      role="listbox"
      aria-label="Suggestions"
      style={{ left: pop.left, top: pop.top ?? "auto", bottom: pop.bottom ?? "auto", maxHeight: pop.maxHeight }}
    >
      <div className="ca-complete-list">
        {pop.c.items.map((it, k) => (
          <button
            key={it.label}
            ref={k === pop.i ? activeRef : undefined}
            id={`${id}-${k}`}
            type="button"
            role="option"
            aria-selected={k === pop.i}
            tabIndex={-1}
            // keep the focus (and the caret) in the editor
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(it);
            }}
            onMouseMove={() => k !== pop.i && onHover(k)}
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
      {cur?.doc && (
        <div className="ca-complete-doc">{cur.type === "var" ? <code className={cur.secret ? "muted" : undefined}>{cur.doc}</code> : cur.doc}</div>
      )}
    </div>
  );
}
