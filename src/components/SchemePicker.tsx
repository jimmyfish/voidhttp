import "./SchemePicker.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useStore } from "../store";
import { Check, ChevronDown, Search, ico } from "./Icon";
import { BUILTIN, SCHEMES, isDark, schemeInk, schemeSwatch, type BuiltinId } from "../lib/themes";

/** Every scheme the picker can offer, built-in first, with the lightness that decides its slot. */
const PICKS = [
  ...(Object.keys(BUILTIN) as BuiltinId[]).map((id) => ({ id, name: BUILTIN[id].name, family: "voidHTTP", dark: BUILTIN[id].dark as boolean })),
  ...SCHEMES.map((s) => ({ id: s.id, name: s.name, family: s.family, dark: isDark(s) })),
];

/** A scheme's chip: three lines of code in its own colours on its own background, as the editor would colour them. */
function SchemeChip({ id }: { id: string }) {
  const [bg, green, yellow, blue, red] = schemeSwatch(id);
  const style = { "--sw-bg": bg, "--sw-fg": schemeInk(id), "--sw-1": green, "--sw-2": yellow, "--sw-3": blue, "--sw-4": red } as CSSProperties;
  return (
    <span className="scheme-chip" aria-hidden="true" style={style}>
      <span>
        <b className="k" />
        <b className="t" />
      </span>
      <span>
        <b className="t2" />
        <b className="s" />
      </span>
      <span>
        <b className="n" />
        <b className="e" />
      </span>
    </span>
  );
}

/** `name` with the first search word underlined where it occurs. Also used by SetPicker. */
export function Hit({ name, q }: { name: string; q: string }) {
  const w = q.trim().toLowerCase().split(/\s+/)[0];
  const i = w ? name.toLowerCase().indexOf(w) : -1;
  if (i < 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, i)}
      <mark>{name.slice(i, i + w.length)}</mark>
      {name.slice(i + w.length)}
    </>
  );
}

/**
 * One colour scheme slot: the scheme's chip and a searchable menu of the schemes of that slot's tone
 * (light schemes for the light slot, dark for the dark), grouped by family. A saved pick of the other tone,
 * from before the menu filtered, stays listed. The highlighted scheme shows on the whole app until Enter,
 * a click, or Escape (which puts the saved one back). Preview: .hallmark/preview/themepicker.html.
 */
export function SchemeRow(p: { id: string; label: string; desc: string; tone: "light" | "dark"; value: string; onChange: (id: string) => void }) {
  const setPeek = useStore((s) => s.setThemePeek);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // fixed to the window, so the Settings scroll box neither clips the menu nor grows to hold it (as RowMenu)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });

  // every word must hit the name or the family: "mono", "gruv", "pro spec"
  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return PICKS.filter((x) => (x.dark === (p.tone === "dark") || x.id === p.value) && words.every((w) => `${x.name} ${x.family}`.toLowerCase().includes(w)));
  }, [q, p.tone, p.value]);

  const close = (pick?: string, refocus = true) => {
    setOpen(false);
    setQ("");
    setPeek(null);
    if (pick) p.onChange(pick);
    if (refocus) trigger.current?.focus();
  };
  const move = (i: number) => {
    setActive(i);
    setPeek(list[i]?.id ?? null);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && close(undefined, false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close the menu, not Settings
      close();
    };
    // the menu stays where it opened, so the page moving under it (scroll, resize) closes it; its own list may scroll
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
  // Settings closing with the menu open must not leave a scheme on show
  useEffect(() => () => setPeek(null), [setPeek]);
  // below the trigger, right edges lined up; above it when only that side has room. Pinned by its bottom edge
  // when above, so the menu shrinking as the search narrows keeps it against the trigger.
  useLayoutEffect(() => {
    if (!open) return;
    const a = trigger.current!.getBoundingClientRect();
    const m = menuRef.current!.getBoundingClientRect();
    const left = Math.max(8, a.right - m.width);
    const room = window.innerHeight - a.bottom - 12;
    setPos(m.height > room && a.top - 12 > room ? { left, bottom: window.innerHeight - a.top + 4 } : { left, top: a.bottom + 4 });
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

  const groups: { family: string; items: { x: (typeof PICKS)[number]; i: number }[] }[] = [];
  list.forEach((x, i) => {
    const last = groups[groups.length - 1];
    if (last?.family === x.family) last.items.push({ x, i });
    else groups.push({ family: x.family, items: [{ x, i }] });
  });
  const labelId = `${p.id}-label`;
  const listId = `${p.id}-list`;

  return (
    <div className="set-item">
      <div className="set-text">
        <span className="set-label" id={labelId}>
          {p.label}
        </span>
        <span className="desc">{p.desc}</span>
      </div>
      <div className="set-ctl">
        <SchemeChip id={p.value} />
        <div className="ths" ref={wrap}>
          <button
            ref={trigger}
            id={p.id}
            type="button"
            className="field ths-trigger"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-labelledby={labelId}
            onClick={() => {
              if (open) return close();
              setQ("");
              setActive(Math.max(0, list.findIndex((x) => x.id === p.value)));
              setOpen(true);
            }}
          >
            <span className="name">{PICKS.find((x) => x.id === p.value)?.name ?? BUILTIN["void-light"].name}</span>
            <ChevronDown {...ico} />
          </button>
          {open && (
            <div ref={menuRef} className="menu ths-menu" role="dialog" aria-label={`Pick a ${p.tone} scheme`} style={pos}>
              <div className="search">
                <Search {...ico} />
                <input
                  className="field"
                  placeholder="Search themes"
                  aria-label="Search themes"
                  aria-controls={listId}
                  aria-activedescendant={list[active] ? `${p.id}-o${active}` : undefined}
                  autoFocus
                  spellCheck={false}
                  autoComplete="off"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setActive(0);
                    setPeek(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      if (list.length) move((active + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      if (list[active]) close(list[active].id);
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      close();
                    }
                  }}
                />
              </div>
              {list.length === 0 ? (
                <div className="ths-empty">No scheme matches</div>
              ) : (
                // mousedown keeps focus in the search field, so the arrow keys still work after a click
                <div className="ths-list" id={listId} role="listbox" aria-label={`${p.tone === "dark" ? "Dark" : "Light"} schemes`} ref={listRef} onMouseDown={(e) => e.preventDefault()}>
                  {groups.map((g) => (
                    <div key={g.family} role="group" aria-label={g.family}>
                      <div className="ths-group">{g.family}</div>
                      {g.items.map(({ x, i }) => {
                        const cur = x.id === p.value;
                        return (
                          <button
                            key={x.id}
                            id={`${p.id}-o${i}`}
                            type="button"
                            role="option"
                            aria-selected={cur}
                            className={i === active ? "active" : undefined}
                            onMouseMove={() => i !== active && move(i)}
                            onClick={() => close(x.id)}
                          >
                            {cur ? <Check {...ico} /> : <span className="tick-gap" />}
                            <SchemeChip id={x.id} />
                            <span className="name">
                              <Hit name={x.name} q={q} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
