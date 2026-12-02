import "./RequestTitle.css";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { RequestTab } from "../types";
import { useStore } from "../store";
import { TitleName } from "./InlineRename";
import type { VarInfo } from "./UrlInput";

/**
 * A request pane's title row (name, where it lives, unresolved variables) and its description under it.
 * The description is free text saved with the request: "Add description" / "Edit description" after the path,
 * or a click on the text, edits it in place; it folds to one line, and the fold is remembered app-wide.
 */
export function RequestTitle({
  tab,
  path,
  missing,
  lookup,
  children,
}: {
  tab: RequestTab;
  path: string;
  missing: string[];
  /** the address bar's lookup: an unresolved name links to where it can be added */
  lookup: (name: string) => VarInfo;
  children?: ReactNode;
}) {
  const update = useStore((s) => s.updateRequest);
  const [editing, setEditing] = useState(false);
  /** the text when editing began, for Esc */
  const before = useRef("");
  const text = tab.request.description ?? "";
  const readOnly = !!tab.example;

  const start = () => {
    before.current = text;
    setEditing(true);
  };
  const set = (v: string) => update(tab.id, { description: v || undefined });
  const done = () => {
    setEditing(false);
    // trailing blank lines are noise; an empty description is none
    const tidy = (tab.request.description ?? "").replace(/\s+$/, "");
    if (tidy !== (tab.request.description ?? "")) set(tidy);
  };
  const cancel = () => {
    setEditing(false);
    if (before.current !== text) set(before.current);
  };

  return (
    <>
      <div className="req-title">
        <TitleName tab={tab} />
        <span className="path">{path}</span>
        {!readOnly && (
          // while editing, keep focus in the box: its blur would end editing before this click lands and reopen it
          <button type="button" className="link desc-add" onMouseDown={(e) => editing && e.preventDefault()} onClick={editing ? done : start}>
            {editing ? "Done" : text ? "Edit description" : "Add description"}
          </button>
        )}
        {missing.length > 0 && (
          <span className="hint">
            Unresolved:{" "}
            {missing.map((m, i) => {
              const info = lookup(m);
              return (
                <Fragment key={m}>
                  {i > 0 && ", "}
                  {info.kind === "missing" ? (
                    <button type="button" className="link" title={info.addLabel} onClick={info.onAdd}>
                      {m}
                    </button>
                  ) : (
                    m
                  )}
                </Fragment>
              );
            })}
          </span>
        )}
        {children}
      </div>
      {editing ? (
        <DescEditor value={text} onChange={set} onDone={done} onCancel={cancel} />
      ) : (
        text && <DescText text={text} onEdit={readOnly ? undefined : start} />
      )}
    </>
  );
}

/** `code` in backticks shows as code; everything else as typed. */
function inline(line: string): ReactNode {
  const parts = line.split(/(`[^`\n]+`)/);
  return parts.map((p, i) => (p.length > 2 && p.startsWith("`") && p.endsWith("`") ? <code key={i}>{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>));
}

function DescText({ text, onEdit }: { text: string; onEdit?: () => void }) {
  const folded = useStore((s) => s.settings.descFolded ?? true);
  const setSettings = useStore((s) => s.setSettings);
  const lines = text.split("\n");
  const body = useRef<HTMLButtonElement>(null);
  /** the description is longer than one line as shown: on more lines, or one line cut off */
  const [long, setLong] = useState(lines.length > 1);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => {
      if (lines.length > 1) return setLong(true);
      const line = el.firstElementChild as HTMLElement | null;
      if (!line) return setLong(false);
      // folded: cut off sideways; open: wrapped onto a second row
      setLong(folded ? line.scrollWidth > line.clientWidth + 1 : line.getClientRects().length > 1 || line.offsetHeight > parseFloat(getComputedStyle(line).lineHeight) * 1.5);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, folded, lines.length]);

  const shown = folded ? lines.slice(0, 1) : lines;
  const hidden = lines.length - 1;
  return (
    <div className="desc-wrap">
      <div className={`desc${folded ? " is-folded" : ""}`}>
        <button
          ref={body}
          type="button"
          className="desc-text"
          aria-label={onEdit ? "Description. Click to edit" : "Description"}
          disabled={!onEdit}
          onClick={onEdit}
        >
          {shown.map((l, i) => (
            <span key={i} className="desc-l">
              {l ? inline(l) : " "}
            </span>
          ))}
        </button>
        {folded && long && (
          <button type="button" className="desc-more" aria-expanded="false" title="Show the whole description" onClick={() => setSettings({ descFolded: false })}>
            {hidden > 0 ? `+${hidden} ${hidden === 1 ? "line" : "lines"}` : "More"}
          </button>
        )}
      </div>
      {!folded && long && (
        <button type="button" className="link desc-less" aria-expanded="true" onClick={() => setSettings({ descFolded: true })}>
          Show less
        </button>
      )}
    </div>
  );
}

/** The description in a growing text box, in place of the text. Esc puts back what was there; leaving it is Done. */
function DescEditor({ value, onChange, onDone, onCancel }: { value: string; onChange: (v: string) => void; onDone: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const cancelled = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  return (
    <div className="desc-wrap">
      <textarea
        ref={ref}
        className="desc-input"
        aria-label="Description"
        placeholder="What this request does, what it needs, what to watch for"
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancelled.current = true;
            onCancel();
          }
        }}
        onBlur={() => !cancelled.current && onDone()}
      />
    </div>
  );
}
