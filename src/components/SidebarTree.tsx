import { useContext, useEffect, useRef, useState } from "react";
import { RenameField } from "./InlineRename";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { promptNewFolder, useStore } from "../store";
import type { Collection, Example, TreeNode } from "../types";
import { countRequests, entryStatus, findNode, methodLabel, rowsSummary } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { Bookmark, Braces, ChevronDown, ChevronRight, Cookie, CopyPlus, Ellipsis, FileOutput, FilePlus, Folder, FolderInput, FolderPlus, Pencil, Play, Server, SlidersHorizontal, Trash2, ico } from "./Icon";
import { DragCtx, OpenCtx, SelCtx, focusRow, nodeOf, type DragItem } from "./sidebarCtx";
import { isMod } from "../lib/platform";
import { KEYS } from "../shortcuts";

function matches(n: TreeNode, f: string): boolean {
  if (!f) return true;
  if (n.name.toLowerCase().includes(f)) return true;
  if (n.type === "request") return n.url.toLowerCase().includes(f);
  return n.children.some((c) => matches(c, f));
}

export function CollectionView({ collection, filter }: { collection: Collection; filter: string }) {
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
          // first: the way into the runner, opened in a tab like the settings
          {
            label: isCollection ? "Run collection" : "Run folder",
            icon: <Play {...ico} />,
            kbd: KEYS.runCollection,
            run: () => s.openRunner(isCollection ? { collectionId } : { collectionId, folderId: nodeId }),
          },
          // a collection serves its saved examples from a local mock server, opened in a tab like the runner
          ...(isCollection ? ([{ label: "Mock server", icon: <Server {...ico} />, run: () => s.openMock(collectionId) }] as MenuItem[]) : []),
          "sep",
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
      ? ([
          { label: "Edit variables", icon: <Braces {...ico} />, run: () => s.openModal({ kind: "environments", select: collectionId }) },
          { label: "Cookies…", icon: <Cookie {...ico} />, run: () => s.openModal({ kind: "cookies", collectionId }) },
        ] as MenuItem[])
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
      // 24px a level: a folder's chevron sits under its parent's name, so a folder reads as nested in its collection; a
      // request's method sits there too, and a request with examples hangs its chevron in the slot to the left (owner pick, 2026-12-08)
      style={{ "--indent": `${Math.max(0, depth * 24 - (expandable ? 24 : 0))}px` } as React.CSSProperties}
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
          const mod = isMod(e);
          if ((container || expandable) && !e.altKey && !e.metaKey && !e.ctrlKey && (e.key === "ArrowRight" ? !open : e.key === "ArrowLeft" && open)) {
            e.preventDefault();
            onToggle!();
          } else if (e.key === "F2" && !e.metaKey && !e.ctrlKey) {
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
      {isCollection && <MockSide collectionId={collectionId} />}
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

/** A collection's mock server while it is on: a green pill with its port that opens the mock tab. */
function MockSide({ collectionId }: { collectionId: string }) {
  const url = useStore((s) => (s.mocks[collectionId]?.status === "on" ? s.mocks[collectionId].url : undefined));
  const port = useStore((s) => s.mocks[collectionId]?.port);
  if (!url) return null;
  return (
    <button
      type="button"
      className="mk-side"
      title={`Mock server on ${url}`}
      aria-label={`Mock server running on port ${port}`}
      // a click opens the tab, it doesn't drag the collection
      onMouseDown={(e) => e.stopPropagation()}
      onClick={() => useStore.getState().openMock(collectionId)}
    >
      <Server {...ico} />
      <span>{port}</span>
    </button>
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
      style={{ "--indent": `${depth * 24 + 24}px` } as React.CSSProperties}
    >
      <RowMain
        editing={editing}
        onClick={() => s.openExample(ref)}
        onDoubleClick={() => setEditing(true)}
        onKeyDown={(e) => {
          if (e.key === "F2" && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            setEditing(true);
          } else if (isMod(e) && (e.key === "Backspace" || e.key === "Delete")) {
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
