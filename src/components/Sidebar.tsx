import "./Sidebar.css";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { RenameField } from "./InlineRename";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { promptNewCollection, promptNewFolder, useStore } from "../store";
import type { Collection, Example, GrpcResult, HistoryEntry, SavedRef, TreeNode } from "../types";
import { countRequests, entryStatus, findNode, methodLabel, nodeIds, rowsSummary, type DropWhere } from "../lib/model";
import { requestTab } from "../lib/tabs";
import {
  Bookmark,
  BookmarkPlus,
  Braces,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CopyPlus,
  Ellipsis,
  FileOutput,
  FilePlus,
  Folder,
  FolderInput,
  FolderPlus,
  Import,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  ico,
} from "./Icon";

export type SideView = "collections" | "history";

type DragItem =
  /** count: how many rows a multi-select drag carries (the ghost shows it) */
  | { kind: "node"; collectionId: string; nodeId: string; name: string; method?: string; count?: number }
  | { kind: "collection"; collectionId: string; name: string };
type Drop = { collectionId: string; targetId: string; where: DropWhere };

/** Drag state shared by every row of the tree: which rows are lifted, where they would land, and how to start a drag. */
const DragCtx = createContext<{ dragIds: string[]; drop: Drop | null; start: (e: React.MouseEvent, item: DragItem) => void }>({
  dragIds: [],
  drop: null,
  start: () => undefined,
});

/**
 * The sidebar selection: requests and folders (never collections). A plain click selects one row without showing it
 * (the open tab's row already reads as current); ⌘-click or ⇧-click make it `multi`, and only then do rows tint.
 */
type Sel = { ids: Set<string>; multi: boolean; anchor: string | null };
const NO_SEL: Sel = { ids: new Set(), multi: false, anchor: null };

const SelCtx = createContext<{
  sel: Sel;
  /** a click on a row: true when it only changed the selection (the row must not open or toggle) */
  click: (e: React.MouseEvent, id: string, isCollection: boolean) => boolean;
  /** select just this row, quietly (a right-click or drag outside the selection) */
  only: (id: string) => void;
  clear: () => void;
  /** the selected rows as they act: tree order, a row inside a selected folder left out */
  refs: () => SavedRef[];
}>({ sel: NO_SEL, click: () => false, only: () => undefined, clear: () => undefined, refs: () => [] });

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

const nodeOf = (collections: Collection[], r: SavedRef) => findNode(collections.find((c) => c.id === r.collectionId)?.children ?? [], r.nodeId);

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

/**
 * Which collections and folders are open, kept here (not per row) so ⌥→ / ⌥← can open or close them all.
 * A collection starts open, a folder closed.
 */
const OpenCtx = createContext<{ isOpen: (id: string, byDefault: boolean) => boolean; setOpen: (id: string, open: boolean) => void }>({
  isOpen: (_, d) => d,
  setOpen: () => undefined,
});

/** Every collection and folder id, for expand and collapse all. */
function containerIds(collections: Collection[]): string[] {
  const walk = (nodes: TreeNode[]): string[] => nodes.flatMap((n) => (n.type === "folder" ? [n.id, ...walk(n.children)] : []));
  return collections.flatMap((c) => [c.id, ...walk(c.children)]);
}

/** Focus a row's clickable body once it has rendered (after a rename, or a collapse that hid the focused row). */
const focusRow = (id: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.tree .row[data-id="${CSS.escape(id)}"] > button.row-main`)?.focus());

/**
 * Sidebar keys on a focused row: ↑/↓ move between rows (↓ from the search box enters the list),
 * ⌥→ / ⌥← expand or collapse everything. Enter opens (the row is a button); → / ←, F2, ⌘D and ⌘⌫ live on the row.
 */
function navKeys(e: React.KeyboardEvent<HTMLElement>, setAll: (open: boolean) => void, sel?: SelKeys) {
  const t = e.target as HTMLElement;
  const fromSearch = t.matches(".search input");
  if (!fromSearch && !t.matches("button.row-main")) return;
  const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>(".tree button.row-main")];
  const mod = e.metaKey || e.ctrlKey;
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
      const mod = e.metaKey || e.ctrlKey;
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
    <div className="search">
      <Search {...ico} />
      <input className="field" placeholder="Search" aria-label={`Search ${view}`} value={filter} onChange={(e) => setFilter(e.target.value)} />
    </div>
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
          <DragCtx.Provider value={{ dragIds, drop, start: startDrag }}>
            <SelCtx.Provider value={selCtx}>
              <OpenCtx.Provider value={openCtx}>
                {collections.map((c) => (
                  <CollectionView key={c.id} collection={c} filter={f} />
                ))}
              </OpenCtx.Provider>
            </SelCtx.Provider>
          </DragCtx.Provider>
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

function matches(n: TreeNode, f: string): boolean {
  if (!f) return true;
  if (n.name.toLowerCase().includes(f)) return true;
  if (n.type === "request") return n.url.toLowerCase().includes(f);
  return n.children.some((c) => matches(c, f));
}

function CollectionView({ collection, filter }: { collection: Collection; filter: string }) {
  const { isOpen, setOpen: setOpenId } = useContext(OpenCtx);
  const open = isOpen(collection.id, true);
  const setOpen = (v: boolean) => setOpenId(collection.id, v);
  const shown = open || !!filter;
  return (
    <>
      <Row
        collectionId={collection.id}
        nodeId={collection.id}
        name={collection.name}
        count={countRequests(collection.children)}
        open={shown}
        onToggle={() => setOpen(!open)}
        isCollection
        depth={0}
      />
      {shown &&
        collection.children
          .filter((n) => matches(n, filter))
          .map((n) => <Node key={n.id} node={n} collectionId={collection.id} depth={1} filter={filter} />)}
    </>
  );
}

function Node({ node, collectionId, depth, filter }: { node: TreeNode; collectionId: string; depth: number; filter: string }) {
  // a folder's open state is shared (expand / collapse all); a request's examples list is its own
  const { isOpen, setOpen: setOpenId } = useContext(OpenCtx);
  const [exOpen, setExOpen] = useState(false);
  const open = node.type === "folder" ? isOpen(node.id, false) : exOpen;
  const setOpen = (v: boolean) => (node.type === "folder" ? setOpenId(node.id, v) : setExOpen(v));
  const openSaved = useStore((s) => s.openSaved);
  const activeNodeId = useStore((s) => requestTab(s.tabs, s.activeTabId)?.savedRef?.nodeId);
  const activeEx = useStore((s) => requestTab(s.tabs, s.activeTabId)?.example);
  // a folder opens by itself when it holds the request (or example) in the active tab; a request, when it holds the example
  const holdsActive =
    node.type === "folder"
      ? [activeNodeId, activeEx?.nodeId].some((id) => !!id && !!findNode(node.children, id))
      : activeEx?.collectionId === collectionId && activeEx.nodeId === node.id;
  useEffect(() => {
    if (holdsActive) setOpen(true);
    // setOpen is rebuilt each render; only a change of holdsActive should open the row
  }, [holdsActive]);

  if (node.type === "request") {
    const examples = node.examples ?? [];
    const shownEx = examples.length > 0 && (open || !!filter);
    return (
      <>
        <Row
          collectionId={collectionId}
          nodeId={node.id}
          name={node.name}
          method={node.method}
          depth={depth}
          active={activeNodeId === node.id}
          onClick={() => openSaved(collectionId, node.id)}
          open={examples.length ? shownEx : undefined}
          onToggle={examples.length ? () => setOpen(!open) : undefined}
        />
        {shownEx &&
          examples.map((ex) => (
            <ExampleRow
              key={ex.id}
              example={ex}
              collectionId={collectionId}
              nodeId={node.id}
              depth={depth}
              active={activeEx?.exampleId === ex.id && activeEx.nodeId === node.id && activeEx.collectionId === collectionId}
            />
          ))}
      </>
    );
  }
  const shown = open || !!filter;
  return (
    <>
      <Row
        collectionId={collectionId}
        nodeId={node.id}
        name={node.name}
        count={countRequests(node.children)}
        open={shown}
        onToggle={() => setOpen(!open)}
        depth={depth}
        folder
      />
      {shown &&
        node.children
          .filter((n) => matches(n, filter))
          .map((c) => <Node key={c.id} node={c} collectionId={collectionId} depth={depth + 1} filter={filter} />)}
    </>
  );
}

interface RowProps {
  collectionId: string;
  nodeId: string;
  name: string;
  depth: number;
  method?: string;
  count?: number;
  open?: boolean;
  active?: boolean;
  folder?: boolean;
  isCollection?: boolean;
  onToggle?: () => void;
  onClick?: () => void;
}

function Row({ collectionId, nodeId, name, depth, method, count, open, active, folder, isCollection, onToggle, onClick }: RowProps) {
  const s = useStore.getState(); // actions only; no subscription
  const { dragIds, drop, start } = useContext(DragCtx);
  const selection = useContext(SelCtx);
  const selected = selection.sel.multi && selection.sel.ids.has(nodeId);
  // the "…" menu and ⌘D / ⌘⌫ act on the whole selection when this row is part of one
  const group = selected && selection.sel.ids.size > 1;
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuState>(false);
  const [editing, setEditing] = useState(false);
  const container = folder || isCollection;
  // a request with examples: the caret toggles them, the row still opens the request
  const expandable = !container && !!onToggle;
  const parentId = isCollection ? null : nodeId;
  const kind = isCollection ? "collection" : folder ? "folder" : "request";

  const rename = () => setEditing(true);
  const remove = () =>
    s.openModal({
      kind: "confirm",
      title: `Delete “${name}”?`,
      message: container ? "Everything inside it will be deleted too." : "This cannot be undone.",
      onConfirm: () => s.deleteNode(collectionId, nodeId),
    });
  const addFolder = () => promptNewFolder(collectionId, parentId);
  const moveTo = () => s.openModal({ kind: "move", items: [{ collectionId, nodeId }] });

  const groupRefs = () => selection.refs();
  const groupDuplicate = () => groupRefs().forEach((r) => s.duplicateNode(r.collectionId, r.nodeId));
  const groupRemove = () => {
    const refs = groupRefs();
    const st = useStore.getState().collections;
    const nodes = refs.flatMap((r) => nodeOf(st, r) ?? []);
    s.openModal({
      kind: "confirm",
      title: `Delete ${refs.length} items?`,
      message: `${rowsSummary(nodes)}. ${nodes.some((n) => n.type === "folder") ? "Everything inside the folders is deleted too. " : ""}This cannot be undone.`,
      onConfirm: () => {
        refs.forEach((r) => s.deleteNode(r.collectionId, r.nodeId));
        selection.clear();
      },
    });
  };
  const groupItems = (n: number): MenuItem[] => [
    { label: "Move to…", icon: <FolderInput {...ico} />, run: () => s.openModal({ kind: "move", items: groupRefs() }) },
    { label: `Duplicate ${n} items`, icon: <CopyPlus {...ico} />, run: groupDuplicate },
    "sep",
    { label: `Delete ${n} items`, icon: <Trash2 {...ico} />, run: groupRemove, danger: true },
  ];

  const items: MenuItem[] = [
    ...(container
      ? ([
          { label: "Add request", icon: <FilePlus {...ico} />, run: () => s.addRequest(collectionId, parentId) },
          { label: "Add folder", icon: <FolderPlus {...ico} />, run: addFolder },
          "sep",
          // auth, headers and scripts every request inside inherits, opened in a tab
          {
            label: isCollection ? "Collection settings" : "Folder settings",
            icon: <SlidersHorizontal {...ico} />,
            run: () => s.openSettings(isCollection ? { collectionId } : { collectionId, folderId: nodeId }),
          },
        ] as MenuItem[])
      : []),
    ...(isCollection
      ? ([{ label: "Edit variables", icon: <Braces {...ico} />, run: () => s.openModal({ kind: "environments", select: collectionId }) }] as MenuItem[])
      : []),
    ...(container ? (["sep"] as MenuItem[]) : []),
    { label: "Rename", icon: <Pencil {...ico} />, run: rename },
    { label: "Duplicate", icon: <CopyPlus {...ico} />, run: () => s.duplicateNode(collectionId, nodeId) },
    ...(isCollection ? [] : ([{ label: "Move to…", icon: <FolderInput {...ico} />, run: moveTo }] as MenuItem[])),
    ...(isCollection ? ([{ label: "Export…", icon: <FileOutput {...ico} />, run: () => s.openModal({ kind: "export", collectionId }) }] as MenuItem[]) : []),
    "sep",
    { label: "Delete", icon: <Trash2 {...ico} />, run: remove, danger: true },
  ];

  const dropHere = drop?.targetId === nodeId ? ` drop-${drop.where}` : "";
  const item: DragItem = isCollection
    ? { kind: "collection", collectionId, name }
    : { kind: "node", collectionId, nodeId, name, method };

  return (
    <div
      className={`row${isCollection ? " collection" : ""}${selected ? " selected" : ""}${dragIds.includes(nodeId) ? " dragging" : ""}${menu ? " menu-open" : ""}${dropHere}`}
      onContextMenu={(e) => {
        // a right-click outside the selection is about that row alone
        if (!group && !isCollection) selection.only(nodeId);
        openAtPointer(setMenu)(e);
      }}
      aria-current={active ? "page" : undefined}
      data-id={nodeId}
      data-col={collectionId}
      data-kind={kind}
      style={{ "--indent": `${depth * 16 + (container || expandable ? 0 : 24)}px` } as React.CSSProperties}
      onMouseDown={(e) => start(e, item)}
    >
      <RowMain
        editing={editing}
        aria-expanded={container || expandable ? !!open : undefined}
        onClick={(e) => {
          // WebKit does not focus a clicked button: focus it so Esc, ⌘A and ⇧↑/⇧↓ reach the tree
          if (selection.click(e, nodeId, !!isCollection)) return e.currentTarget.focus({ preventScroll: true });
          (container ? onToggle : onClick)?.();
        }}
        onDoubleClick={rename}
        onKeyDown={(e) => {
          const mod = e.metaKey || e.ctrlKey;
          if ((container || expandable) && !e.altKey && !mod && (e.key === "ArrowRight" ? !open : e.key === "ArrowLeft" && open)) {
            e.preventDefault();
            onToggle!();
          } else if (e.key === "F2" && !mod) {
            e.preventDefault();
            rename();
          } else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "d") {
            e.preventDefault();
            if (group) groupDuplicate();
            else s.duplicateNode(collectionId, nodeId);
          } else if (mod && (e.key === "Backspace" || e.key === "Delete")) {
            e.preventDefault();
            if (group) groupRemove();
            else remove();
          }
        }}
      >
        {container && <span className="caret">{open ? <ChevronDown {...ico} /> : <ChevronRight {...ico} />}</span>}
        {expandable && (
          <span
            className="caret"
            title={open ? "Hide examples" : "Show examples"}
            onClick={(e) => {
              e.stopPropagation();
              onToggle!();
            }}
          >
            {open ? <ChevronDown {...ico} /> : <ChevronRight {...ico} />}
          </span>
        )}
        {folder && (
          <span className="folder">
            <Folder {...ico} />
          </span>
        )}
        {method && <span className={`m m-${method}`}>{methodLabel(method)}</span>}
        {editing ? (
          <RenameField initial={name} onDone={(v) => (setEditing(false), v !== null && s.renameNode(collectionId, nodeId, v), focusRow(nodeId))} />
        ) : (
          <span className="name" title={name}>
            {name}
          </span>
        )}
        {container && <span className="count">({count})</span>}
      </RowMain>
      <button
        ref={moreRef}
        type="button"
        className="icon-btn row-more"
        title="More actions"
        aria-label={`More actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={() => {
          if (!group && !isCollection) selection.only(nodeId);
          setMenu(!menu);
        }}
      >
        <Ellipsis {...ico} />
      </button>
      {menu && (
        <RowMenu
          anchor={moreRef}
          label={group ? `Actions for ${selection.sel.ids.size} selected rows` : `${name} actions`}
          items={group ? groupItems(selection.refs().length) : items}
          onClose={() => setMenu(false)}
          at={menu}
        />
      )}
    </div>
  );
}

/** A saved example under its request: opens read-only; renamed or deleted from its "…" menu. Not draggable. */
function ExampleRow({ example, collectionId, nodeId, depth, active }: { example: Example; collectionId: string; nodeId: string; depth: number; active: boolean }) {
  const s = useStore.getState(); // actions only
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuState>(false);
  const [editing, setEditing] = useState(false);
  const ref = { collectionId, nodeId, exampleId: example.id };
  const remove = () =>
    s.openModal({ kind: "confirm", title: `Delete example “${example.name}”?`, message: "This cannot be undone.", onConfirm: () => s.deleteExample(ref) });
  const items: MenuItem[] = [
    {
      label: "Rename",
      icon: <Pencil {...ico} />,
      run: () => setEditing(true),
    },
    "sep",
    {
      label: "Delete",
      icon: <Trash2 {...ico} />,
      danger: true,
      run: remove,
    },
  ];
  // a gRPC example shows its status code the way history does: OK for 0
  const st = entryStatus({ request: example.request, status: example.grpc ? example.grpc.end?.code : example.response?.status });
  return (
    <div
      className={`row example${menu ? " menu-open" : ""}`}
      onContextMenu={openAtPointer(setMenu)}
      aria-current={active ? "page" : undefined}
      style={{ "--indent": `${depth * 16 + 40}px` } as React.CSSProperties}
    >
      <RowMain
        editing={editing}
        onClick={() => s.openExample(ref)}
        onDoubleClick={() => setEditing(true)}
        onKeyDown={(e) => {
          if (e.key === "F2" && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            setEditing(true);
          } else if ((e.metaKey || e.ctrlKey) && (e.key === "Backspace" || e.key === "Delete")) {
            e.preventDefault();
            remove();
          }
        }}
      >
        <Bookmark {...ico} className="ico ex-ico" />
        {editing ? (
          <RenameField initial={example.name} onDone={(v) => (setEditing(false), v !== null && s.renameExample(ref, v))} />
        ) : (
          <span className="name" title={example.name}>
            {example.name}
          </span>
        )}
        <span className={`hstatus ${st.ok ? "ok" : "fail"}`}>{st.text}</span>
      </RowMain>
      <button
        ref={moreRef}
        type="button"
        className="icon-btn row-more"
        title="More actions"
        aria-label={`More actions for ${example.name}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis {...ico} />
      </button>
      {menu && <RowMenu anchor={moreRef} label={`${example.name} actions`} items={items} onClose={() => setMenu(false)} at={menu} />}
    </div>
  );
}

/** A row's clickable body; while renaming it becomes a plain div, since a text input cannot live inside a button. */
function RowMain({ editing, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { editing: boolean }) {
  if (editing) return <div className="row-main">{children}</div>;
  return (
    <button type="button" className="row-main" {...props}>
      {children}
    </button>
  );
}

function HistoryRow({ entry: h }: { entry: HistoryEntry }) {
  const s = useStore.getState(); // actions only
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuState>(false);
  const label = `${h.request.method} ${h.request.url}`;
  const asExample = async () => {
    const response = await s.historyResponse(h.id);
    if (!response) return s.notify("The saved response is missing");
    // a gRPC entry keeps its call (messages, status, metadata) in the same file
    s.openModal({ kind: "example", request: h.request, response: h.request.method === "GRPC" ? (response as unknown as GrpcResult) : response });
  };
  const toCollection = async () => {
    await s.openHistory(h.id);
    const tabId = useStore.getState().activeTabId;
    if (tabId) s.openModal({ kind: "save", tabId });
  };
  const items: MenuItem[] = [
    { label: "Open in new tab", icon: <FilePlus {...ico} />, run: () => s.openHistory(h.id) },
    // a WebSocket session has no example form
    ...(h.kept === "full" && h.request.method !== "WS" && h.request.method !== "SIO" && h.request.method !== "KAFKA" && h.request.method !== "MQTT" && h.request.method !== "PUBSUB" ? ([{ label: "Save response as example…", icon: <BookmarkPlus {...ico} />, run: asExample }] as MenuItem[]) : []),
    { label: "Save request to collection…", icon: <CopyPlus {...ico} />, run: toCollection },
    "sep",
    { label: "Delete from history", icon: <Trash2 {...ico} />, run: () => s.deleteHistory(h.id), danger: true },
  ];
  return (
    <div className={`row${menu ? " menu-open" : ""}`} onContextMenu={openAtPointer(setMenu)}>
      <button type="button" className="row-main" onClick={() => s.openHistory(h.id)}>
        <span className={`m m-${h.request.method}`}>{methodLabel(h.request.method)}</span>
        {h.request.grpc?.method ? (
          <span className="name" title={`${h.request.url} ${h.request.grpc.service}/${h.request.grpc.method}`}>
            {h.request.grpc.service.slice(h.request.grpc.service.lastIndexOf(".") + 1)}/{h.request.grpc.method}
          </span>
        ) : (
          <span className="name" title={h.request.url}>
            {h.request.url.replace(/^(https?:\/\/|\{\{[^}]+\}\})/, "") || "(empty)"}
          </span>
        )}
        <span className="htime">{new Date(h.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        <span className={`hstatus ${entryStatus(h).ok ? "ok" : "fail"}`}>{entryStatus(h).text}</span>
      </button>
      <button
        ref={moreRef}
        type="button"
        className="icon-btn row-more"
        title="More actions"
        aria-label={`More actions for ${label}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis {...ico} />
      </button>
      {menu && <RowMenu anchor={moreRef} label="History entry actions" items={items} onClose={() => setMenu(false)} at={menu} />}
    </div>
  );
}

/** What a history search matches: the URL, the method label and, for gRPC, the full `service/method` the row shows. */
function historyText(h: HistoryEntry): string {
  const g = h.request.grpc;
  return [h.request.url, methodLabel(h.request.method), g?.method ? `${g.service}/${g.method}` : ""].join(" ").toLowerCase();
}

function HistoryList({ filter }: { filter: string }) {
  const history = useStore((s) => s.history);
  const items = history.filter((h) => !filter || historyText(h).includes(filter));
  if (items.length === 0)
    return (
      <div className="tree">
        {history.length > 0 ? (
          <div className="empty">
            <strong>No matches</strong>
          </div>
        ) : (
          <div className="empty">
            <strong>No requests yet</strong>
            <span>Requests you send show up here.</span>
          </div>
        )}
      </div>
    );

  const today = new Date().toLocaleDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString();
  let lastDay = "";
  return (
    <div className="tree">
      {items.map((h) => {
        const d = new Date(h.at).toLocaleDateString();
        const day = d === today ? "Today" : d === yesterday ? "Yesterday" : d;
        const header = day !== lastDay ? <div className="day">{day}</div> : null;
        lastDay = day;
        return (
          <div key={h.id}>
            {header}
            <HistoryRow entry={h} />
          </div>
        );
      })}
    </div>
  );
}
