import "./IconPicker.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search, SearchX, Shuffle, X, ico } from "./Icon";
import { PROJECT_COLORS, PROJECT_ICONS, PROJECT_ICON_GROUPS, PROJECT_ICON_WORDS, ProjectGlyph, ProjectTile, randomMark, tileStyle } from "./ProjectIcon";

type Mark = { icon: string; color: number };

const GROUP_OF = Object.fromEntries(PROJECT_ICON_GROUPS.flatMap((g) => g.icons.map((k) => [k, g.label])));
const TOTAL = Object.keys(PROJECT_ICONS).length;
/** "building-2" → "Building", "credit-card" → "Credit card" */
const nice = (k: string) => k.replace(/-\d+$/, "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

function matches(k: string, q: string) {
  if (!q) return true;
  const hay = `${k.replace(/-/g, " ")} ${PROJECT_ICON_WORDS[k] ?? ""} ${GROUP_OF[k].toLowerCase()}`;
  return q.split(/\s+/).every((w) => hay.includes(w));
}

/**
 * The project's mark beside its name: a tile button that opens a popover with search, the 6 colours,
 * every icon in sections, and shuffle (a new random icon and colour).
 */
export function IconPicker({ value, onChange }: { value: Mark; onChange: (m: Mark) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [reveal, setReveal] = useState(0);
  const mark = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const close = (focusMark = true) => {
    setOpen(false);
    setQ("");
    setHover(null);
    if (focusMark) mark.current?.focus();
  };

  // Escape clears the search, then closes; it never reaches the dialog. A click outside closes.
  const qRef = useRef(q);
  qRef.current = q;
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (qRef.current) setQ("");
      else close();
    };
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !mark.current?.contains(t)) close(false);
    };
    document.addEventListener("keydown", esc, true);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", esc, true);
      document.removeEventListener("mousedown", away);
    };
  }, [open]);

  // fixed under the mark, left edges aligned; above it when there is no room below
  useLayoutEffect(() => {
    if (!open) return setPos(null);
    const place = () => {
      const m = mark.current?.getBoundingClientRect();
      const h = pop.current?.offsetHeight ?? 0;
      if (!m) return;
      const below = m.bottom + 6;
      const top = below + h + 8 > window.innerHeight ? Math.max(8, m.top - 6 - h) : below;
      setPos({ top, left: Math.min(m.left, window.innerWidth - (pop.current?.offsetWidth ?? 0) - 8) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (open) {
      search.current?.focus();
      setReveal((n) => n + 1);
    }
  }, [open]);

  // the picked icon in view, a little below the sticky heading
  useLayoutEffect(() => {
    const sc = scroll.current;
    const b = sc?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!sc || !b) return;
    const sec = b.closest<HTMLElement>(".pi-sec");
    sc.scrollTop = Math.max(sec?.offsetTop ?? 0, b.offsetTop - 40 - sc.clientHeight / 3);
  }, [reveal]);

  const needle = q.trim().toLowerCase();
  const groups = useMemo(
    () => PROJECT_ICON_GROUPS.map((g) => ({ ...g, icons: g.icons.filter((k) => matches(k, needle)) })).filter((g) => g.icons.length),
    [needle],
  );
  const found = groups.reduce((n, g) => n + g.icons.length, 0);
  const shown = hover && PROJECT_ICONS[hover] ? hover : value.icon;

  // arrow keys walk the whole grid as one list, a row being the grid's column count
  const onGridKey = (e: ReactKeyboardEvent) => {
    const all = [...(scroll.current?.querySelectorAll<HTMLButtonElement>("[data-k]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const cols = getComputedStyle(all[i].parentElement!).gridTemplateColumns.split(" ").length;
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -i, End: all.length - 1 - i } as Record<string, number>)[e.key];
    if (step === undefined) return;
    e.preventDefault();
    if (i + step < 0) return search.current?.focus();
    all[Math.max(0, Math.min(all.length - 1, i + step))].focus();
  };

  return (
    <>
      <button
        ref={mark}
        type="button"
        className="pi-mark"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Icon and colour: ${nice(value.icon)}`}
        title="Change icon and colour"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <ProjectTile icon={value.icon} color={value.color} />
        <span className="pi-mark-chev" aria-hidden="true">
          <ChevronDown {...ico} />
        </span>
      </button>
      {open && (
        <div
          ref={pop}
          className="pi-pop"
          role="dialog"
          aria-label="Project icon and colour"
          style={{ ...tileStyle(value.color), top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? undefined : "hidden" }}
        >
          <div className="pi-head">
            <div className="pi-search">
              <Search {...ico} />
              <input
                ref={search}
                className="field"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder={`Search ${TOTAL} icons`}
                aria-label="Search icons"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowDown") return;
                  e.preventDefault();
                  (scroll.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? scroll.current?.querySelector<HTMLElement>("[data-k]"))?.focus();
                }}
              />
              {q && (
                <button type="button" className="icon-btn" aria-label="Clear search" title="Clear search" onClick={() => (setQ(""), search.current?.focus())}>
                  <X {...ico} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Random icon and colour"
              title="Random icon and colour"
              onClick={() => {
                setQ("");
                onChange(randomMark(value));
                setReveal((n) => n + 1);
              }}
            >
              <Shuffle {...ico} />
            </button>
          </div>
          <div className="pi-colour-row">
            <span id="pi-colour-label">Colour</span>
            <div className="pi-swatches" role="radiogroup" aria-labelledby="pi-colour-label">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={value.color === c.id}
                  aria-label={c.name}
                  title={c.name}
                  style={tileStyle(c.id)}
                  onClick={() => onChange({ ...value, color: c.id })}
                >
                  <Check {...ico} />
                </button>
              ))}
            </div>
          </div>
          <div ref={scroll} className="pi-scroll" onKeyDown={onGridKey} onMouseLeave={() => setHover(null)}>
            {groups.length ? (
              groups.map((g) => (
                <section key={g.id} className="pi-sec">
                  <h4>
                    {g.label}
                    <span>{g.icons.length}</span>
                  </h4>
                  <div className="pi-grid" role="radiogroup" aria-label={g.label}>
                    {g.icons.map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        data-k={k}
                        aria-checked={value.icon === k}
                        tabIndex={value.icon === k ? 0 : -1}
                        aria-label={nice(k)}
                        title={nice(k)}
                        onMouseEnter={() => setHover(k)}
                        onFocus={() => setHover(k)}
                        onClick={() => {
                          onChange({ ...value, icon: k });
                          close();
                        }}
                      >
                        <ProjectGlyph name={k} {...ico} />
                      </button>
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <div className="pi-empty">
                <SearchX {...ico} />
                <span>
                  No icon matches <b>“{q.trim()}”</b>
                </span>
                <span>
                  Try a thing, not a brand: <i>bank</i>, <i>delivery</i>, <i>chat</i>.
                </span>
              </div>
            )}
          </div>
          <div className="pi-foot">
            {PROJECT_ICONS[shown] && <ProjectGlyph name={PROJECT_ICONS[shown]} {...ico} />}
            <b>{nice(shown)}</b>
            <span>{GROUP_OF[shown]}</span>
            <span className="pi-count">{needle ? `${found} of ${TOTAL}` : `${TOTAL} icons`}</span>
          </div>
        </div>
      )}
    </>
  );
}
