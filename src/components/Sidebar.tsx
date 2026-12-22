import "./Sidebar.css";
import { useMemo, useRef, useState } from "react";
import { promptNewCollection, useStore } from "../store";
import type { Collection, SavedRef, TreeNode } from "../types";
import { methodLabel, nodeIds } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { ChevronsDownUp, ChevronsUpDown, Folder, Import, Plus, ico } from "./Icon";
import { SearchField } from "./SearchField";
import { ActiveCtx, DragCtx, NO_SEL, OpenCtx, SelCtx, focusRow, nodeOf, type DragItem, type Drop, type Sel } from "./sidebarCtx";
import { CollectionView } from "./SidebarTree";
import { HistoryList } from "./SidebarHistory";
import { isMod } from "../lib/platform";

export type SideView = "collections" | "history";

/** Selected ids as refs in tree order; a selected folder's own rows go with it, so they are left out. Stale ids drop away. */
function selectedRefs(collections: Collection[], ids: Set<string>): SavedRef[] {
  const out: SavedRef[] = [];
  const walk = (collectionId: string, nodes: TreeNode[]) => {
    for (const n of nodes) {
      if (ids.has(n.id)) out.push({ collectionId, nodeId: n.id });
      else if (n.type === "folder") walk(collectionId, n.children);
    }
  };
  for (const c of collections) walk(c.id, c.children);
  return out;
}

/** The landing spot under the pointer for `item`, or null where it cannot go. `blocked`: the dragged rows and everything inside them. */
function dropTarget(ev: MouseEvent, item: DragItem, blocked: Set<string>): Drop | null {
  const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>(".tree .row[data-id]");
  if (!el) return null;
  const { id, col, kind } = el.dataset as { id: string; col: string; kind: string };
  const r = el.getBoundingClientRect();
  const f = (ev.clientY - r.top) / r.height;
  if (item.kind === "collection") {
    if (kind !== "collection" || id === item.collectionId) return null;
    return { collectionId: col, targetId: id, where: f < 0.5 ? "before" : "after" };
  }
  // a row cannot land on itself, and a folder not into itself or anything inside it
  if (blocked.has(id)) return null;
  if (kind === "collection") return { collectionId: col, targetId: id, where: "inside" };
  if (kind === "folder") return { collectionId: col, targetId: id, where: f < 0.25 ? "before" : f > 0.75 ? "after" : "inside" };
  return { collectionId: col, targetId: id, where: f < 0.5 ? "before" : "after" };
}

/** Every collection and folder id, for expand and collapse all. */
function containerIds(collections: Collection[]): string[] {
  const walk = (nodes: TreeNode[]): string[] => nodes.flatMap((n) => (n.type === "folder" ? [n.id, ...walk(n.children)] : []));
  return collections.flatMap((c) => [c.id, ...walk(c.children)]);
}

/**
 * Sidebar keys on a focused row: ↑/↓ move between rows (↓ from the search box enters the list),
 * ⌥→ / ⌥← expand or collapse everything. Enter opens (the row is a button); → / ←, F2, ⌘D and ⌘⌫ live on the row.
 */
function navKeys(e: React.KeyboardEvent<HTMLElement>, setAll: (open: boolean) => void, sel?: SelKeys) {
  const t = e.target as HTMLElement;
  const fromSearch = t.matches(".search input");
  if (!fromSearch && !t.matches("button.row-main")) return;
  const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>(".tree button.row-main")];
  const mod = isMod(e);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (fromSearch && e.key === "ArrowUp") return;
    e.preventDefault();
    const i = rows.indexOf(t as HTMLButtonElement);
    const next = fromSearch ? rows[0] : rows[i + (e.key === "ArrowDown" ? 1 : -1)];
    // ⇧↑ / ⇧↓ grow the selection from where it started
    const id = (b?: HTMLElement) => b?.closest<HTMLElement>(".row")?.dataset.id;
    if (sel && e.shiftKey && !fromSearch && next) sel.extend(id(t)!, id(next)!);
    next?.focus();
    next?.scrollIntoView({ block: "nearest" });
  } else if (sel && !fromSearch && mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "a") {
    e.preventDefault();
    sel.all();
  } else if (sel && !fromSearch && e.key === "Escape" && sel.active()) {
    e.preventDefault();
    sel.clear();
  } else if (!fromSearch && e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    e.preventDefault();
    const open = e.key === "ArrowRight";
    setAll(open);
    // collapsing can hide the focused row: keep focus on its collection
    const row = t.closest<HTMLElement>(".row");
    if (!open && row?.dataset.col) focusRow(row.dataset.col);
  }
}

type SelKeys = { extend: (from: string, to: string) => void; all: () => void; clear: () => void; active: () => boolean };

const sameDrop = (a: Drop | null, b: Drop | null) =>
  a === b || (!!a && !!b && a.targetId === b.targetId && a.where === b.where && a.collectionId === b.collectionId);

export function Sidebar({ view, onResizeStart }: { view: SideView; onResizeStart: (e: React.MouseEvent) => void }) {
  const [filter, setFilter] = useState("");
  const treeRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const ghostPos = useRef({ x: 0, y: 0 });
  const [dragIds, setDragIds] = useState<string[]>([]);
  const [ghost, setGhost] = useState<DragItem | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<Sel>(NO_SEL);
  // the drag handlers outlive a render: they read the selection through this
  const selRef = useRef(sel);
  selRef.current = sel;
  const collections = useStore((st) => st.collections);
  const activeNodeId = useStore((st) => requestTab(st.tabs, st.activeTabId)?.savedRef?.nodeId);
  const activeEx = useStore((st) => requestTab(st.tabs, st.activeTabId)?.example);
  const activeCtx = useMemo(() => {
    const activeAncestors = new Set<string>();
    const targets = new Set([activeNodeId, activeEx?.nodeId].filter((x): x is string => !!x));
    if (targets.size) {
      const walk = (nodes: TreeNode[]): boolean => {
        let hit = false;
        for (const n of nodes) {
          if (targets.has(n.id)) hit = true;
          else if (n.type === "folder" && walk(n.children)) {
            activeAncestors.add(n.id);
            hit = true;
          }
        }
        return hit;
      };
      for (const c of collections) walk(c.children);
    }
    return { activeNodeId, activeEx, activeAncestors };
  }, [collections, activeNodeId, activeEx]);
  const openCtx = {
    isOpen: (id: string, byDefault: boolean) => openIds[id] ?? byDefault,
    setOpen: (id: string, open: boolean) => setOpenIds((o) => (o[id] === open ? o : { ...o, [id]: open })),
  };
  const setAll = (open: boolean) => setOpenIds(Object.fromEntries(containerIds(useStore.getState().collections).map((id) => [id, open])));
  // the header button offers Expand all only once every collection is closed
  const anyOpen = collections.some((c) => openCtx.isOpen(c.id, true));
  const s = useStore.getState(); // actions only

  /** Selectable rows (requests and folders) in screen order. */
  const rowIds = () =>
    [...(treeRef.current?.querySelectorAll<HTMLElement>('.row[data-kind="request"], .row[data-kind="folder"]') ?? [])].map((el) => el.dataset.id!);
  const range = (from: string, to: string) => {
    const ids = rowIds();
    const [a, b] = [ids.indexOf(from), ids.indexOf(to)].sort((x, y) => x - y);
    return a < 0 ? [to] : ids.slice(a, b + 1);
  };
  const only = (id: string) => setSel({ ids: new Set([id]), multi: false, anchor: id });
  const clear = () => setSel(NO_SEL);
  const selCtx = {
    sel,
    click(e: React.MouseEvent, id: string, isCollection: boolean) {
      const mod = isMod(e);
      if (isCollection) {
        if (!mod && !e.shiftKey) clear();
        return false;
      }
      const cur = selRef.current;
      if (mod) {
        // ⌘-click adds or removes one row; a row picked by a plain click before stays in while it is on screen
        const ids = new Set(cur.multi ? cur.ids : [...cur.ids].filter((x) => rowIds().includes(x)));
        if (ids.has(id)) ids.delete(id);
        else ids.add(id);
        setSel({ ids, multi: ids.size > 0, anchor: id });
        return true;
      }
      if (e.shiftKey && cur.anchor) {
        setSel({ ids: new Set(range(cur.anchor, id)), multi: true, anchor: cur.anchor });
        return true;
      }
      only(id);
      return false;
    },
    only,
    clear,
    refs: () => selectedRefs(useStore.getState().collections, selRef.current.ids),
  };
  const selKeys: SelKeys = {
    extend(from, to) {
      const kinds = (id: string) => treeRef.current?.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(id)}"]`)?.dataset.kind;
      // a fresh range starts at the focused row; a growing one keeps its start
      const cur = selRef.current;
      const anchor = cur.multi && cur.anchor ? cur.anchor : kinds(from) === "collection" ? null : from;
      if (!anchor) return only(to);
      setSel({ ids: new Set(range(anchor, to)), multi: true, anchor });
    },
    all: () => setSel({ ids: new Set(rowIds()), multi: true, anchor: selRef.current.anchor }),
    clear,
    active: () => selRef.current.multi,
  };

  const openImport = () => s.openModal({ kind: "import" });
  const newCollection = promptNewCollection;
  const clearHistory = () =>
    s.openModal({
      kind: "confirm",
      title: "Clear history?",
      message: "Every request in history is removed. Saved collections are not touched.",
      onConfirm: () => s.clearHistory(),
      confirmLabel: "Clear",
      icon: "history",
    });

  /** Pointer-driven drag (HTML5 drag and drop is unreliable inside the Tauri webview). */
  const startDrag = (e: React.MouseEvent, item: DragItem) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".row-more, .row-rename")) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let active = false;
    let cur: Drop | null = null;
    // a drag that starts on a row of a multi-selection moves the whole selection
    let group: SavedRef[] | null = null;
    let blocked = new Set<string>();
    let spring: ReturnType<typeof setTimeout> | undefined;
    const move = (ev: MouseEvent) => {
      if (!active) {
        if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) return;
        active = true;
        const st = useStore.getState().collections;
        if (item.kind === "node") {
          const cs = selRef.current;
          if (cs.multi && cs.ids.has(item.nodeId) && cs.ids.size > 1) group = selectedRefs(st, cs.ids);
          // a row outside the selection moves on its own and becomes the selection, like Finder
          else only(item.nodeId);
          const refs = group ?? [{ collectionId: item.collectionId, nodeId: item.nodeId }];
          blocked = new Set(refs.flatMap((r) => { const n = nodeOf(st, r); return n ? nodeIds(n) : []; }));
          setDragIds(refs.map((r) => r.nodeId));
          // the ghost shows the first row in tree order with the count
          const first = group ? nodeOf(st, group[0]) : null;
          setGhost(first ? { kind: "node", collectionId: group![0].collectionId, nodeId: first.id, name: first.name, method: first.type === "request" ? first.method : undefined, count: group!.length > 1 ? group!.length : undefined } : item);
        } else {
          setDragIds([item.collectionId]);
          setGhost(item);
        }
        document.body.classList.add("tree-dragging");
      }
      ghostPos.current = { x: ev.clientX + 14, y: ev.clientY + 10 };
      if (ghostRef.current) ghostRef.current.style.transform = `translate(${ghostPos.current.x}px, ${ghostPos.current.y}px) rotate(-1.5deg)`;
      const tree = treeRef.current;
      if (tree) {
        const r = tree.getBoundingClientRect();
        if (ev.clientY < r.top + 28) tree.scrollTop -= 10;
        else if (ev.clientY > r.bottom - 28) tree.scrollTop += 10;
      }
      const next = dropTarget(ev, item, blocked);
      if (!sameDrop(cur, next)) {
        setDrop((cur = next));
        clearTimeout(spring);
        // hold over a closed folder (or collection) and it opens, so the drag can reach inside it
        if (next?.where === "inside") spring = setTimeout(() => openCtx.setOpen(next.targetId, true), 600);
      }
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      clearTimeout(spring);
      if (!active) return;
      // the click that ends a drag must not also open or toggle the row
      const swallow = (ev: MouseEvent) => (ev.stopPropagation(), ev.preventDefault());
      window.addEventListener("click", swallow, true);
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      document.body.classList.remove("tree-dragging");
      if (cur) {
        if (item.kind === "collection") s.moveCollection(item.collectionId, cur.targetId, cur.where === "before" ? "before" : "after");
        else if (group) s.moveNodes(group, cur.collectionId, cur.targetId, cur.where);
        else s.moveNode(item.collectionId, item.nodeId, cur.collectionId, cur.targetId, cur.where);
      }
      setDragIds([]);
      setGhost(null);
      setDrop(null);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const f = filter.toLowerCase();
  const search = (
    <SearchField placeholder="Search" aria-label={`Search ${view}`} value={filter} onChange={setFilter} />
  );
  const resize = (
    <div
      className="side-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      title="Drag to resize. Drag past the edge to hide."
      onMouseDown={onResizeStart}
    />
  );

  if (view === "history") {
    return (
      <aside className="sidebar" onKeyDown={(e) => navKeys(e, () => undefined)}>
        {resize}
        <div className="side-head">
          <h2>History</h2>
          <button type="button" className="btn" onClick={clearHistory}>
            Clear
          </button>
        </div>
        <div className="side-tools">{search}</div>
        <HistoryList filter={f} />
      </aside>
    );
  }

  return (
    <aside className="sidebar" onKeyDown={(e) => navKeys(e, setAll, selKeys)}>
      {resize}
      <div className="side-head">
        <h2>Collections</h2>
        {collections.length > 0 && (
          <button
            type="button"
            className="icon-btn"
            title={anyOpen ? "Collapse all" : "Expand all"}
            aria-label={anyOpen ? "Collapse all" : "Expand all"}
            onClick={() => setAll(!anyOpen)}
          >
            {anyOpen ? <ChevronsDownUp {...ico} /> : <ChevronsUpDown {...ico} />}
          </button>
        )}
      </div>
      <div className="side-tools">
        {search}
        <button
          type="button"
          className="icon-btn icon-btn--outline"
          title="Import: Postman, OpenAPI / Swagger, HAR, voidHTTP, cURL"
          aria-label="Import"
          onClick={openImport}
        >
          <Import {...ico} />
        </button>
        <button type="button" className="icon-btn icon-btn--filled" title="New collection" aria-label="New collection" onClick={newCollection}>
          <Plus {...ico} />
        </button>
      </div>
      <div className={`tree${sel.multi ? " multi" : ""}`} ref={treeRef} onClick={(e) => e.target === e.currentTarget && clear()}>
        {collections.length === 0 ? (
          <div className="empty">
            <strong>No collections yet</strong>
            <span className="empty-actions">
              <button type="button" className="link" onClick={newCollection}>
                Create one
              </button>
              <span>or</span>
              <button type="button" className="link link--postman" onClick={openImport}>
                Import a collection
              </button>
            </span>
          </div>
        ) : (
          <ActiveCtx.Provider value={activeCtx}>
            <DragCtx.Provider value={{ dragIds, drop, start: startDrag }}>
              <SelCtx.Provider value={selCtx}>
                <OpenCtx.Provider value={openCtx}>
                  {collections.map((c) => (
                    <CollectionView key={c.id} collection={c} filter={f} />
                  ))}
                </OpenCtx.Provider>
              </SelCtx.Provider>
            </DragCtx.Provider>
          </ActiveCtx.Provider>
        )}
      </div>
      {ghost && (
        <div
          ref={ghostRef}
          className={`drag-ghost${ghost.kind === "node" && ghost.count ? " ms-stack" : ""}`}
          aria-hidden="true"
          style={{ transform: `translate(${ghostPos.current.x}px, ${ghostPos.current.y}px) rotate(-1.5deg)` }}
        >
          {ghost.kind === "node" && ghost.method && <span className={`m m-${ghost.method}`}>{methodLabel(ghost.method)}</span>}
          {ghost.kind === "node" && !ghost.method && <Folder {...ico} />}
          <span className="ms-name">{ghost.name}</span>
          {ghost.kind === "node" && ghost.count && <span className="ms-count">{ghost.count}</span>}
        </div>
      )}
    </aside>
  );
}
