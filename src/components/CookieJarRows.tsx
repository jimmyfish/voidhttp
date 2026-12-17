import { useRef, useState, type ReactNode } from "react";
import { relExpiry, type CookieRow } from "../lib/cookies";
import { DAY } from "../lib/cookieJar";
import { plural } from "../lib/text";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { ChevronDown, ChevronRight, Copy, Ellipsis, Globe, Pencil, Plus, Trash2, ico } from "./Icon";

/** A domain's sticky row: fold it, how many cookies, and its "…" menu. A leading dot means its subdomains get them too. */
export function DomainHead({
  dom,
  count,
  total,
  shut,
  onFold,
  onAddHere,
  onDelete,
  onMenu,
}: {
  dom: string;
  /** shown under the filter */
  count: number;
  /** in the jar, what Delete removes */
  total: number;
  shut: boolean;
  onFold: () => void;
  onAddHere: () => void;
  onDelete: () => void;
  onMenu: (open: boolean) => void;
}) {
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenuState] = useState<MenuState>(false);
  const setMenu = (m: MenuState) => {
    setMenuState(m);
    onMenu(!!m);
  };
  const items: MenuItem[] = [
    { label: "Add cookie here", icon: <Plus {...ico} />, run: onAddHere },
    "sep",
    { label: `Delete ${plural(total, "cookie")}`, icon: <Trash2 {...ico} />, run: onDelete, danger: true },
  ];
  return (
    <div className="cj-dom" role="row" onContextMenu={openAtPointer(setMenu)}>
      <button type="button" className="cj-dom-btn" aria-expanded={!shut} onClick={onFold}>
        {shut ? <ChevronRight {...ico} className="ico caret" /> : <ChevronDown {...ico} className="ico caret" />}
        <Globe {...ico} />
        <b>{dom}</b>
        {dom.startsWith(".") && <span className="cj-sub">and its subdomains</span>}
        <span className="cj-count">{count}</span>
      </button>
      <button
        ref={moreRef}
        type="button"
        className="icon-btn"
        aria-label={`More for ${dom}`}
        title="More actions"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis {...ico} />
      </button>
      {menu && <RowMenu anchor={moreRef} label={`${dom} actions`} items={items} onClose={() => setMenu(false)} at={menu} />}
    </div>
  );
}

/** One cookie: click or Enter opens its Set-Cookie line under it; the rest is in its "…" menu. */
export function CookieLine({
  rowId,
  c,
  show,
  open,
  fresh,
  onMouseDown,
  onToggle,
  onEdit,
  onCopyValue,
  onCopyHeader,
  onDelete,
  onMenu,
  editor,
}: {
  rowId: string;
  c: CookieRow;
  show: boolean;
  open: boolean;
  /** just written: lit up for a moment */
  fresh: boolean;
  onMouseDown: () => void;
  /** a click (not Enter) that only closed a "…" menu is skipped */
  onToggle: (viaKey: boolean) => void;
  onEdit: () => void;
  onCopyValue: () => void;
  onCopyHeader: () => void;
  onDelete: () => void;
  onMenu: (open: boolean) => void;
  editor: ReactNode;
}) {
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenuState] = useState<MenuState>(false);
  const setMenu = (m: MenuState) => {
    setMenuState(m);
    onMenu(!!m);
  };
  const items: MenuItem[] = [
    { label: "Edit", icon: <Pencil {...ico} />, run: onEdit },
    { label: "Copy value", icon: <Copy {...ico} />, run: onCopyValue },
    { label: "Copy as Cookie header", icon: <Copy {...ico} />, run: onCopyHeader },
    "sep",
    { label: "Delete", icon: <Trash2 {...ico} />, run: onDelete, danger: true },
  ];
  const now = Date.now();
  const soon = c.expires != null && c.expires - now < DAY;
  const flags = [c.secure ? "Secure" : "", c.httpOnly ? "HttpOnly" : "", c.sameSite ?? ""].filter(Boolean);
  return (
    <>
      <div
        tabIndex={0}
        className={`cj-row cj-grid${open ? " is-open" : ""}${fresh ? " is-new" : ""}`}
        role="row"
        data-id={rowId}
        aria-expanded={open}
        onMouseDown={onMouseDown}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest(".cj-acts")) return;
          onToggle(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target === e.currentTarget) {
            e.preventDefault();
            onToggle(true);
          }
        }}
        onContextMenu={openAtPointer(setMenu)}
      >
        <span className="cj-name" role="cell" title={c.name}>
          {c.name}
        </span>
        {show ? (
          <span className="cj-val" role="cell" title={c.value}>
            {c.value || <i className="cj-blank">empty</i>}
          </span>
        ) : (
          <span className="cj-val is-masked" role="cell" aria-label="hidden value">
            ••••••••
          </span>
        )}
        <span className="cj-path" role="cell" title={c.path}>
          {c.path}
        </span>
        <span className={`cj-exp${soon ? " is-soon" : ""}`} role="cell" title={c.expires != null ? new Date(c.expires).toUTCString() : undefined}>
          {c.expires != null ? relExpiry(c.expires, now) : "Session"}
        </span>
        <span className="cj-flags" role="cell">
          {flags.map((f) => (
            <span className="cj-flag" key={f}>
              {f}
            </span>
          ))}
        </span>
        <span className="cj-acts" role="cell">
          <button
            ref={moreRef}
            type="button"
            className="icon-btn"
            aria-label={`More for ${c.name}`}
            title="More actions"
            aria-haspopup="menu"
            aria-expanded={!!menu}
            onClick={() => setMenu(!menu)}
          >
            <Ellipsis {...ico} />
          </button>
        </span>
      </div>
      {editor}
      {menu && <RowMenu anchor={moreRef} label={`${c.name} actions`} items={items} onClose={() => setMenu(false)} at={menu} />}
    </>
  );
}
