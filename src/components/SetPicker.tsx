import "./SetPicker.css";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, Plus, ico } from "./Icon";
import { SearchField } from "./SearchField";
import { Highlight, spansOf } from "./Highlight";

/** One row of a SetPicker menu. `use` marks a "Use "…"" row that takes what was typed. */
export interface PickItem {
  value: string;
  label: string;
  /** heading the row sits under; a run of rows with the same group shares one heading */
  group?: string;
  /** muted text on the right, e.g. "default" or a resolver's address */
  meta?: string;
  /** drawn on the label, e.g. a font family in its own face */
  style?: CSSProperties;
  /** the "nothing picked" row, drawn muted */
  unset?: boolean;
  use?: boolean;
  /** drawn between the check and the label, e.g. a colour scheme's chip */
  lead?: ReactNode;
}

/**
 * A Settings dropdown with the theme picker's look and keys (SchemePicker.tsx renders one): a 40px trigger with a glyph inside,
 * a .menu fixed to the window under it, an optional search field, grouped rows with a check on the current one.
 * Arrows move, Enter picks, Escape closes the menu (not Settings). `onPeek` hears the highlighted value while the
 * menu is open and null when it closes. Preview: .hallmark/preview/settings-fields.html.
 */
export function SetPicker(p: {
  id: string;
  label: string;
  /** the open menu's name for assistive tech, when it says more than `label` */
  menuLabel?: string;
  lead?: ReactNode;
  /** what the trigger shows */
  face: ReactNode;
  value: string;
  items: (q: string) => PickItem[];
  /** search field placeholder; leave out for a short list with no search */
  search?: string;
  empty?: string;
  className?: string;
  menuClass?: string;
  onPick: (v: string) => void;
  onPeek?: (v: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });
  const list = open ? p.items(q) : [];
  const peek = useRef(p.onPeek);
  peek.current = p.onPeek;

  const close = (pick?: string, refocus = true) => {
    setOpen(false);
    setQ("");
    peek.current?.(null);
    if (pick !== undefined) p.onPick(pick);
    if (refocus) trigger.current?.focus();
  };
  const move = (i: number) => {
    setActive(i);
    peek.current?.(list[i] && !list[i].use ? list[i].value : null);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && close(undefined, false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close the menu, not Settings
      close();
    };
    // fixed where it opened, so the page moving under it closes it; its own list may scroll
    const drift = (e: Event) => !menuRef.current?.contains(e.target as Node) && close(undefined, false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("scroll", drift, true);
    window.addEventListener("resize", drift);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("scroll", drift, true);
      window.removeEventListener("resize", drift);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Settings closing with the menu open must not leave a peek on show
  useEffect(() => () => peek.current?.(null), []);
  // below the trigger, right edges lined up; above it (pinned by its bottom edge) when only that side has room
  useLayoutEffect(() => {
    if (!open) return;
    const a = trigger.current!.getBoundingClientRect();
    const m = menuRef.current!.getBoundingClientRect();
    const left = Math.max(8, a.right - m.width);
    const room = window.innerHeight - a.bottom - 12;
    setPos(m.height > room && a.top - 12 > room ? { left, bottom: window.innerHeight - a.top + 4 } : { left, top: a.bottom + 4 });
    if (!p.search) listRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // keep the highlighted row in view by scrolling the list only (scrollIntoView could move the page and close the menu)
  useEffect(() => {
    const l = listRef.current;
    const b = l?.querySelector<HTMLElement>(".active");
    if (!l || !b) return;
    const head = b.previousElementSibling as HTMLElement | null;
    const top = head?.classList.contains("ths-group") ? head.offsetTop : b.offsetTop;
    if (top < l.scrollTop) l.scrollTop = top;
    else if (b.offsetTop + b.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = b.offsetTop + b.offsetHeight - l.clientHeight;
  }, [open, active]);

  const keys = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.length) move((active + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (list[active]) close(list[active].value);
    } else if (e.key === "Tab") {
      e.preventDefault();
      close();
    }
  };

  const listId = `${p.id}-list`;
  return (
    <div className="ths" ref={wrap}>
      <button
        ref={trigger}
        id={p.id}
        type="button"
        className={`field ths-trigger${p.className ? ` ${p.className}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={p.label}
        onClick={() => {
          if (open) return close();
          setQ("");
          setActive(Math.max(0, p.items("").findIndex((x) => !x.use && x.value === p.value)));
          setOpen(true);
        }}
      >
        {p.lead && <span className="lead">{p.lead}</span>}
        {p.face}
        <ChevronDown {...ico} />
      </button>
      {open && (
        <div ref={menuRef} className={`menu ths-menu${p.menuClass ? ` ${p.menuClass}` : ""}`} role="dialog" aria-label={p.menuLabel ?? p.label} style={pos} onKeyDown={keys}>
          {p.search && (
            <SearchField
              placeholder={p.search}
              aria-label={p.search}
              aria-controls={listId}
              aria-activedescendant={list[active] ? `${p.id}-o${active}` : undefined}
              autoFocus
              spellCheck={false}
              autoComplete="off"
              value={q}
              onChange={(v) => {
                setQ(v);
                setActive(0);
                peek.current?.(null);
              }}
            />
          )}
          {list.length === 0 ? (
            <div className="ths-empty">{p.empty ?? "No matches"}</div>
          ) : (
            // mousedown keeps focus where it is, so the arrow keys still work after a click
            <div
              className="ths-list"
              id={listId}
              role="listbox"
              aria-label={p.label}
              aria-activedescendant={p.search ? undefined : `${p.id}-o${active}`}
              tabIndex={p.search ? undefined : -1}
              ref={listRef}
              onMouseDown={(e) => e.preventDefault()}
            >
              {list.map((x, i) => {
                const cur = !x.use && x.value === p.value;
                const head = x.group && x.group !== list[i - 1]?.group ? <div className="ths-group">{x.group}</div> : null;
                return (
                  <div key={`${x.use ? "use:" : ""}${x.value}`} role="presentation">
                    {head}
                    <button
                      id={`${p.id}-o${i}`}
                      type="button"
                      role="option"
                      aria-selected={cur}
                      className={i === active ? "active" : undefined}
                      onMouseMove={() => i !== active && move(i)}
                      onClick={() => close(x.value)}
                    >
                      {x.use ? (
                        <>
                          <Plus {...ico} />
                          <span className="name use">
                            Use <q>{x.label}</q>
                          </span>
                        </>
                      ) : (
                        <>
                          {cur ? <Check {...ico} /> : <span className="tick-gap" />}
                          {x.lead}
                          <span className={`name${x.unset ? " unset" : ""}`} style={x.style}>
                            {p.search ? <Highlight text={x.label} spans={spansOf(x.label, q.trim().split(/\s+/)[0], true)} /> : x.label}
                          </span>
                          {x.meta && <span className="meta">{x.meta}</span>}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
