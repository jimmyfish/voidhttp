import "./CookieJarModal.css";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Shell } from "./Shell";
import { useStore } from "../store";
import type { CookieSettings, TreeNode } from "../types";
import {
  clearCookies,
  cookieSettings,
  deleteCookies,
  keyOf,
  listCookies,
  persistCookies,
  relExpiry,
  setCookie,
  toLine,
  type CookieKey,
  type CookieRow,
} from "../lib/cookies";
import { plural } from "../lib/text";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { Check, ChevronDown, ChevronRight, CircleAlert, Cookie, Copy, Ellipsis, Eye, EyeOff, Globe, Info, Pencil, Plus, Search, Trash2, ico } from "./Icon";

const DAY = 24 * 60 * 60e3;
/** how often the open dialog reads the jar again, so cookies that sends set show up */
const POLL_MS = 2000;
/** ".shopfront.test" -> "shopfront.test": what the add form's Domain field takes */
const bare = (dom: string) => dom.replace(/^\./, "");
/** one cookie's id in the dialog: what tells it from the others in its jar */
const idOf = (k: CookieKey) => `${k.domain}\n${k.path}\n${k.name}`;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const notify = (msg: string) => useStore.getState().notify(msg);

/** the host of the collection's first request, when its URL has a plain one (no {{variables}}) */
function firstHost(nodes: TreeNode[]): string {
  for (const n of nodes) {
    if (n.type === "folder") {
      const h = firstHost(n.children);
      if (h) return h;
      continue;
    }
    const url = n.url.trim();
    if (!url) continue;
    try {
      const host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `http://${url}`).hostname.toLowerCase();
      return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(host) ? host : "";
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * A collection's cookie jar: its three switches (Send, Store, Keep after quit), then every cookie in it by domain.
 * A cookie is edited as its Set-Cookie line, the same text a server sends, so every attribute has one place.
 * Values stay masked until the eye is on. The jar is read again every 2 s while the dialog is open.
 */
export function CookieJarModal({ collectionId, onClose }: { collectionId: string; onClose: () => void }) {
  const collection = useStore((s) => s.collections.find((c) => c.id === collectionId));
  const settings = cookieSettings(collection);
  const { persist } = settings;
  const id = useId();

  const [rows, setRows] = useState<CookieRow[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [show, setShow] = useState(false);
  const [q, setQ] = useState("");
  // the cookie whose editor is open (idOf), its Set-Cookie line and what the jar said about it
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editErr, setEditErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [addDomain, setAddDomain] = useState("");
  const [addLine, setAddLine] = useState("");
  const [addErr, setAddErr] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const addLineRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  // a row's "…" menu is open: the click that closes it doesn't also open that row's editor
  const menuOpen = useRef(false);
  const skipClick = useRef(false);

  // the collection was deleted meanwhile: nothing left to show
  useEffect(() => {
    if (!collection) onClose();
  }, [collection, onClose]);

  // the newest read wins, so a slow poll never paints over what an edit just did
  const seq = useRef(0);
  const refresh = useCallback(() => {
    const n = ++seq.current;
    return listCookies(collectionId, persist).then(
      (r) => {
        if (n !== seq.current) return;
        setRows(r);
        setLoadErr("");
      },
      (e) => {
        if (n === seq.current) setLoadErr(message(e));
      },
    );
  }, [collectionId, persist]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // polled while open; an open editor holds the list still until it is saved or cancelled
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const t = setInterval(() => {
      if (!openRef.current) void refresh();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  // the cookie being edited went away (deleted, cleared, expired): close its editor
  useEffect(() => {
    if (open && rows && !rows.some((r) => idOf(r) === open)) {
      setOpen(null);
      setEditErr("");
    }
  }, [rows, open]);

  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const noteTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(flashTimer.current);
      clearTimeout(noteTimer.current);
    },
    [],
  );

  if (!collection) return null;

  const all = rows ?? [];
  const n = all.length;
  const doms = [...new Set(all.map((c) => c.domain))];
  const needle = q.trim().toLowerCase();
  const hits = all.filter((c) => !needle || `${c.name} ${c.domain} ${c.path}`.toLowerCase().includes(needle));
  const byDomain = (x: string, y: string) => bare(x).localeCompare(bare(y)) || x.localeCompare(y);
  const groups = [...new Set(hits.map((c) => c.domain))].sort(byDomain);
  const domOptions = [...new Set(doms.map(bare))].sort();

  const after = (p: Promise<unknown>) =>
    p.catch((e) => notify(message(e))).finally(() => {
      void refresh();
    });

  const focusRow = (rowId: string) =>
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`.cj-row[data-id="${CSS.escape(rowId)}"]`)?.focus());

  /** a cookie just written: its domain unfolds and its row lights up for a moment */
  const reveal = (c: CookieRow) => {
    const rowId = idOf(c);
    setCollapsed((prev) => {
      if (!prev.has(c.domain)) return prev;
      const next = new Set(prev);
      next.delete(c.domain);
      return next;
    });
    setFlash(rowId);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1600);
  };

  const say = (text: string) => {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote((cur) => (cur === text ? "" : cur)), 1400);
  };

  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(
      () => say(`Copied ${what}.`),
      (e) => notify(`Copy failed: ${message(e)}`),
    );

  const setSwitch = (k: keyof CookieSettings, on: boolean) => {
    useStore.getState().updateCollection(collectionId, { cookies: { ...settings, [k]: on } });
    if (k === "persist") persistCookies(collectionId, on).catch((e) => notify(message(e)));
  };

  const edit = (c: CookieRow) => {
    setOpen(idOf(c));
    setDraft(toLine(c));
    setEditErr("");
  };
  const toggle = (c: CookieRow) => {
    if (open === idOf(c)) cancelEdit();
    else edit(c);
  };
  const cancelEdit = (refocus = false) => {
    const was = open;
    setOpen(null);
    setEditErr("");
    if (refocus && was) focusRow(was);
  };
  const saveEdit = async (c: CookieRow) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const saved = await setCookie(collectionId, persist, c.domain, draft, keyOf(c));
      setOpen(null);
      setEditErr("");
      reveal(saved);
      await refresh();
      focusRow(idOf(saved));
    } catch (e) {
      setEditErr(message(e));
    } finally {
      busy.current = false;
    }
  };

  /** opens the add form; `dom` from a domain's menu, else the field keeps what it had or starts from a likely host */
  const startAdd = (dom?: string) => {
    setAdding(true);
    setAddErr("");
    if (dom !== undefined) setAddDomain(bare(dom));
    else if (!addDomain) setAddDomain(doms.length ? bare([...doms].sort(byDomain)[0]) : firstHost(collection.children));
    requestAnimationFrame(() => addLineRef.current?.focus());
  };
  const cancelAdd = () => {
    setAdding(false);
    setAddErr("");
  };
  const saveAdd = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const saved = await setCookie(collectionId, persist, addDomain.trim().toLowerCase(), addLine);
      setAdding(false);
      setAddLine("");
      setAddErr("");
      reveal(saved);
      await refresh();
    } catch (e) {
      setAddErr(message(e));
    } finally {
      busy.current = false;
    }
  };

  const remove = (c: CookieRow) => {
    if (open === idOf(c)) cancelEdit();
    void after(deleteCookies(collectionId, persist, [keyOf(c)]));
  };
  const removeDomain = (dom: string) => after(deleteCookies(collectionId, persist, all.filter((c) => c.domain === dom).map(keyOf)));
  const clearAll = () => {
    setConfirmClear(false);
    setOpen(null);
    setEditErr("");
    setCollapsed(new Set());
    void after(clearCookies(collectionId, persist));
  };

  const fold = (dom: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(dom)) next.delete(dom);
      else next.add(dom);
      return next;
    });

  const onMenu = (on: boolean) => {
    menuOpen.current = on;
  };
  // any click but Clear jar's own buttons drops its question
  const dropConfirm = (e: React.MouseEvent) => {
    if (confirmClear && !(e.target as HTMLElement).closest("[data-clear]")) setConfirmClear(false);
  };

  const notes: ReactNode[] = [
    !settings.send && (
      <>
        Requests in <b>{collection.name}</b> go out without these cookies.
      </>
    ),
    !settings.store && "Set-Cookie in responses is ignored. Only edits here change the jar.",
    loadErr,
    note,
  ].filter(Boolean);

  const sw = (k: keyof CookieSettings, label: string, desc: string) => (
    <label className="set-item">
      <span className="set-text">
        <span className="set-label">{label}</span>
        <span className="desc">{desc}</span>
      </span>
      <input type="checkbox" className="switch" checked={settings[k]} onChange={(e) => setSwitch(k, e.target.checked)} />
    </label>
  );

  const editor = (c: CookieRow) => (
    <div className="cj-edit" role="row">
      <label className="cj-edit-label" htmlFor={`${id}draft`}>
        Set-Cookie
      </label>
      <input
        id={`${id}draft`}
        className="field cj-line"
        value={draft}
        autoFocus
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        aria-invalid={editErr ? true : undefined}
        aria-describedby={editErr ? `${id}draft-err` : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          if (editErr) setEditErr("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void saveEdit(c);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancelEdit(true);
          }
        }}
      />
      <div className="cj-edit-foot">
        {editErr ? (
          <p className="sh-err" id={`${id}draft-err`}>
            <CircleAlert {...ico} />
            <span>{editErr}</span>
          </p>
        ) : (
          <p className="cj-hint">
            On <b>{c.domain}</b>. A <code>Domain</code> attribute moves it.
          </p>
        )}
        <button type="button" className="btn btn--quiet" onClick={() => cancelEdit(true)}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void saveEdit(c)}>
          <Check {...ico} />
          Save
        </button>
      </div>
    </div>
  );

  const addKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void saveAdd();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancelAdd();
    }
  };

  const domainBad = addErr.startsWith("Give a domain");
  const addForm = adding && (
    <div className="cj-add">
      <div className="cj-add-grid">
        <label className="cj-edit-label" htmlFor={`${id}add-dom`}>
          Domain
        </label>
        <label className="cj-edit-label" htmlFor={`${id}add-line`}>
          Set-Cookie
        </label>
        <span />
        <input
          id={`${id}add-dom`}
          className="field cj-line"
          value={addDomain}
          list={`${id}doms`}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={domainBad ? true : undefined}
          aria-describedby={domainBad ? `${id}add-err` : undefined}
          onChange={(e) => {
            setAddDomain(e.target.value);
            if (addErr) setAddErr("");
          }}
          onKeyDown={addKeys}
        />
        <input
          id={`${id}add-line`}
          ref={addLineRef}
          className="field cj-line"
          value={addLine}
          placeholder="name=value; Path=/; Secure; HttpOnly"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={addErr && !domainBad ? true : undefined}
          aria-describedby={addErr && !domainBad ? `${id}add-err` : undefined}
          onChange={(e) => {
            setAddLine(e.target.value);
            if (addErr) setAddErr("");
          }}
          onKeyDown={addKeys}
        />
        <span className="cj-add-btns">
          <button type="button" className="btn btn--quiet" onClick={cancelAdd}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void saveAdd()}>
            <Plus {...ico} />
            Add
          </button>
        </span>
      </div>
      <datalist id={`${id}doms`}>
        {domOptions.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      {addErr && (
        <p className="sh-err" id={`${id}add-err`}>
          <CircleAlert {...ico} />
          <span>{addErr}</span>
        </p>
      )}
    </div>
  );
  let body: ReactNode = null;
  if (rows && !n)
    body = (
      <div className="cj-empty">
        <Cookie {...ico} />
        <b>No cookies yet</b>
        <span>{settings.store ? `Cookies that responses in ${collection.name} set land here.` : "Store is off, so responses can't add any. Add one by hand."}</span>
      </div>
    );
  else if (n && !hits.length)
    body = (
      <div className="cj-empty">
        <Search {...ico} />
        <b>No cookie matches “{q.trim()}”</b>
        <span>The filter looks at names, domains and paths.</span>
      </div>
    );
  else if (n)
    body = (
      <>
        <div className="cj-cols cj-grid" role="row">
          <span role="columnheader">Name</span>
          <span role="columnheader">Value</span>
          <span role="columnheader">Path</span>
          <span role="columnheader">Expires</span>
          <span role="columnheader">Flags</span>
          <span role="columnheader" aria-label="Actions" />
        </div>
        {groups.map((dom) => {
          const inDom = hits.filter((c) => c.domain === dom).sort((x, y) => x.name.localeCompare(y.name) || x.path.localeCompare(y.path));
          const shut = collapsed.has(dom) && !needle;
          return (
            <div className="cj-group" role="rowgroup" key={dom}>
              <DomainHead
                dom={dom}
                count={inDom.length}
                total={all.filter((c) => c.domain === dom).length}
                shut={shut}
                onFold={() => fold(dom)}
                onAddHere={() => startAdd(dom)}
                onDelete={() => removeDomain(dom)}
                onMenu={onMenu}
              />
              {!shut &&
                inDom.map((c) => {
                  const rowId = idOf(c);
                  const isOpen = open === rowId;
                  return (
                    <CookieLine
                      key={rowId}
                      rowId={rowId}
                      c={c}
                      show={show}
                      open={isOpen}
                      fresh={flash === rowId}
                      onMouseDown={() => {
                        skipClick.current = menuOpen.current;
                      }}
                      onToggle={(viaKey) => {
                        if (skipClick.current && !viaKey) {
                          skipClick.current = false;
                          return;
                        }
                        toggle(c);
                      }}
                      onEdit={() => edit(c)}
                      onCopyValue={() => void copy(c.value, `the value of ${c.name}`)}
                      onCopyHeader={() => void copy(`Cookie: ${c.name}=${c.value}`, `Cookie: ${c.name}=…`)}
                      onDelete={() => remove(c)}
                      onMenu={onMenu}
                      editor={isOpen ? editor(c) : null}
                    />
                  );
                })}
            </div>
          );
        })}
      </>
    );

  return (
    <Shell
      wide
      title="Cookies"
      tone="plain"
      icon={<Cookie {...ico} />}
      sub={
        <>
          <b>{collection.name}</b>
          {rows && (
            <>
              <span className="sep">·</span>
              {n ? `${plural(n, "cookie")} on ${plural(doms.length, "domain")}` : "Empty"}
            </>
          )}
        </>
      }
      onClose={onClose}
    >
      <div className="sh-body cj-body" onClickCapture={dropConfirm}>
        <div className="set-list cj-opts">
          {sw("send", "Send", "Add matching ones to requests")}
          {sw("store", "Store", "Keep what responses set")}
          {sw("persist", "Keep after quit", persist ? "Saved on this Mac only" : "Cleared when voidHTTP quits")}
        </div>
        {notes.length > 0 && (
          <div className="cj-note">
            {notes.map((x, i) => (
              <p key={i}>
                <Info {...ico} />
                <span>{x}</span>
              </p>
            ))}
          </div>
        )}
        <div className="cj-bar">
          <label className="search">
            <Search {...ico} />
            <input
              className="field"
              value={q}
              placeholder="Filter by name, domain or path"
              aria-label="Filter cookies"
              disabled={!n}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && q) {
                  e.preventDefault();
                  e.stopPropagation();
                  setQ("");
                }
              }}
            />
          </label>
          <button
            type="button"
            className="icon-btn icon-btn--outline"
            aria-pressed={show}
            aria-label={show ? "Hide values" : "Show values"}
            title={show ? "Hide values" : "Show values"}
            disabled={!n}
            onClick={() => setShow(!show)}
          >
            {show ? <Eye {...ico} /> : <EyeOff {...ico} />}
          </button>
          <button type="button" className="btn" disabled={adding} onClick={() => startAdd()}>
            <Plus {...ico} />
            Add cookie
          </button>
        </div>
        {addForm}
        <div className="cj-list" role="table" aria-label={`Cookies in ${collection.name}`} ref={listRef}>
          {body}
        </div>
      </div>
      <footer className="sh-foot cj-foot" onClickCapture={dropConfirm}>
        {confirmClear ? (
          <>
            <span className="cj-ask">Delete all {plural(n, "cookie")}?</span>
            <button type="button" className="btn btn--quiet" data-clear autoFocus onClick={() => setConfirmClear(false)}>
              Keep
            </button>
            <button type="button" className="btn btn--danger sh-danger" data-clear onClick={clearAll}>
              <Trash2 {...ico} />
              Delete all
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--quiet cj-clear" data-clear disabled={!n} onClick={() => setConfirmClear(true)}>
            <Trash2 {...ico} />
            Clear jar
          </button>
        )}
        <span className="cj-spacer" />
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Done
        </button>
      </footer>
    </Shell>
  );
}

/** A domain's sticky row: fold it, how many cookies, and its "…" menu. A leading dot means its subdomains get them too. */
function DomainHead({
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
function CookieLine({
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
