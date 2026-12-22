import "./Modals.css";
import { Shell } from "./Shell";
import { VariablesModal } from "./VariablesModal";
import { Fragment, useEffect, useId, useState } from "react";
import { Select } from "./Select";
import { useStore, type PromptPlace } from "../store";
import type { Collection, SavedRef } from "../types";
import { findNode, listFolders, methodLabel, rowsSummary } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { ExampleModal } from "./ExampleModal";
import { CodeModal } from "./CodeModal";
import { ImportModal } from "./ImportModal";
import { ExportModal } from "./ExportModal";
import { CookieJarModal } from "./CookieJarModal";
import { SettingsModal } from "./SettingsModal";
import { CloseUnsavedModal } from "./CloseUnsavedModal";
import { BookmarkPlus, Check, ChevronDown, ChevronRight, CircleAlert, Folder, FolderInput, FolderPlus, HistoryIcon, LibraryBig, Pencil, Plus, Trash2, ico } from "./Icon";
import { AboutModal } from "./AboutModal";
import { QuickOpen } from "./QuickOpen";
import { PROJECT_ICONS, randomMark } from "./ProjectIcon";
import { IconPicker } from "./IconPicker";

export function Modals() {
  const modal = useStore((s) => s.modal);
  const close = () => useStore.getState().openModal(null);
  const open = modal !== null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!modal) return null;
  switch (modal.kind) {
    case "prompt":
      return <PromptModal title={modal.title} initial={modal.initial} place={modal.place} onSubmit={(v) => (modal.onSubmit(v), close())} onClose={close} />;
    case "confirm":
      return (
        <Shell title={modal.title} sub={modal.message} tone="danger" icon={modal.icon === "history" ? <HistoryIcon {...ico} /> : <Trash2 {...ico} />} onClose={close}>
          <footer className="sh-foot">
            <button type="button" className="btn btn--quiet" onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger sh-danger" autoFocus onClick={() => (modal.onConfirm(), close())}>
              <Trash2 {...ico} />
              {modal.confirmLabel ?? "Delete"}
            </button>
          </footer>
        </Shell>
      );
    case "closeUnsaved":
      return <CloseUnsavedModal ids={modal.ids} focus={modal.focus} onClose={close} />;
    case "save":
      return <SaveModal tabId={modal.tabId} onClose={close} />;
    case "environments":
      return <VariablesModal onClose={close} select={modal.select} addVar={modal.addVar} />;
    case "settings":
      return <SettingsModal onClose={close} section={modal.section} />;
    case "quickopen":
      return <QuickOpen actions={modal.actions} onClose={close} />;
    case "about":
      return <AboutModal onClose={close} />;
    case "project":
      return <ProjectModal projectId={modal.projectId} onClose={close} />;
    case "import":
      return <ImportModal source={modal.source} onClose={close} />;
    case "export":
      return <ExportModal collectionId={modal.collectionId} onClose={close} />;
    case "cookies":
      return <CookieJarModal collectionId={modal.collectionId} onClose={close} />;
    case "example":
      return <ExampleModal request={modal.request} response={modal.response} target={modal.target} onClose={close} />;
    case "code":
      return <CodeModal tabId={modal.tabId} onClose={close} />;
    case "move":
      return <MoveModal items={modal.items} onClose={close} />;
  }
}

/** "In orders-api / refunds": a lead word, then names joined by slashes. */
function Path({ lead, parts }: { lead: string; parts: string[] }) {
  return (
    <>
      {lead}
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="sep">/</span>}
          <b>{p}</b>
        </Fragment>
      ))}
    </>
  );
}

/** Where a prompt's new item lands, drawn with the sidebar's own rows: the parent, the new row, what is already there. */
function PlaceTree({ place, name, clash }: { place: PromptPlace; name: string; clash?: string }) {
  const folder = place.kind === "folder";
  // the sidebar's rule: a new folder's chevron under its parent's name, 24px a level
  const indent = { "--indent": folder ? "24px" : "0px" } as React.CSSProperties;
  const shown = place.taken.slice(0, 4);
  if (clash && !shown.includes(clash)) shown.splice(Math.max(0, shown.length - 1), 1, clash);
  const more = place.taken.length - shown.length;
  const glyph = folder ? <Folder {...ico} className="ico folder" /> : null;
  const parent = place.path[place.path.length - 1];
  return (
    <div className="sh-tree" aria-hidden="true">
      {folder && (
        <div className={`row${place.path.length === 1 ? " collection" : ""}`}>
          <div className="row-main">
            <ChevronDown {...ico} className="ico caret" />
            {place.path.length > 1 && <Folder {...ico} className="ico folder" />}
            <span className="name">{parent}</span>
          </div>
        </div>
      )}
      <div className={`row sh-ghost${folder ? "" : " collection"}${name ? "" : " is-empty"}${clash ? " is-dupe" : ""}`} style={indent}>
        <div className="row-main">
          <ChevronRight {...ico} className="ico caret" />
          {glyph}
          <span className="name">{name || (folder ? "Refunds" : "payments-service")}</span>
        </div>
      </div>
      {shown.map((t) => (
        <div key={t} className={`row sh-sib${folder ? "" : " collection"}${t === clash ? " sh-dupe" : ""}`} style={indent}>
          <div className="row-main">
            <ChevronRight {...ico} className="ico caret" />
            {glyph}
            <span className="name">{t}</span>
            {t === clash && <span className="sh-tag">Already here</span>}
          </div>
        </div>
      ))}
      {more > 0 && (
        <p className="sh-more" style={indent}>
          {more} more
        </p>
      )}
    </div>
  );
}

function PromptModal({
  title,
  initial,
  place,
  onSubmit,
  onClose,
}: {
  title: string;
  initial: string;
  place?: PromptPlace;
  onSubmit: (v: string) => void;
  onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  const id = useId();
  const name = v.trim();
  const clash = place && name ? place.taken.find((t) => t.toLowerCase() === name.toLowerCase()) : undefined;
  const ok = !!name && !clash;
  const folder = place?.kind === "folder";
  const Glyph = folder ? Folder : LibraryBig;
  const owner = place ? (folder ? place.path[place.path.length - 1] : place.path[0]) : "";
  return (
    <Shell
      title={title}
      tone="create"
      icon={folder ? <FolderPlus {...ico} /> : <LibraryBig {...ico} />}
      sub={place && <Path lead={folder ? "In" : "In project"} parts={place.path} />}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSubmit(name);
        }}
      >
        <div className="sh-body">
          <label className="sh-label" htmlFor={`${id}n`}>
            Name
          </label>
          <div className="sh-field">
            <Glyph {...ico} />
            <input
              id={`${id}n`}
              className="field sh-input"
              autoFocus
              value={v}
              placeholder={folder ? "e.g. Refunds" : "e.g. payments-service"}
              aria-invalid={clash ? true : undefined}
              aria-describedby={clash ? `${id}e` : undefined}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setV(e.target.value)}
            />
          </div>
          {clash && (
            <p className="sh-err" id={`${id}e`}>
              <CircleAlert {...ico} />
              {owner} already has {folder ? "a folder" : "a collection"} named {clash}.
            </p>
          )}
          {place && <PlaceTree place={place} name={name} clash={clash} />}
        </div>
        <footer className="sh-foot">
          <button type="button" className="btn btn--quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={!ok}>
            <Plus {...ico} />
            {folder ? "Create folder" : place ? "Create collection" : "Create"}
          </button>
        </footer>
      </form>
    </Shell>
  );
}

/** Shared collection/folder target picker used by SaveModal and MoveModal. */
function FolderTargetSelect({
  collections,
  value,
  onChange,
  blocked,
  allowNew,
  autoFocus,
  onKeyDown,
}: {
  collections: Collection[];
  value: string;
  onChange: (value: string) => void;
  blocked?: (folderId: string) => boolean;
  allowNew?: boolean;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLSelectElement>) => void;
}) {
  return (
    <Select className="field" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}>
      {collections.map((c) => [
        <option key={c.id} value={`${c.id}|`}>
          {c.name}
        </option>,
        ...listFolders(c.children).map(({ folder, depth }) => (
          <option key={folder.id} value={`${c.id}|${folder.id}`} disabled={blocked?.(folder.id)}>
            {"\u00A0\u00A0".repeat(depth + 1)}
            {folder.name}
          </option>
        )),
      ])}
      {allowNew && <option value="">New collection…</option>}
    </Select>
  );
}

function SaveModal({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const tabs = useStore((s) => s.tabs);
  const collections = useStore((s) => s.collections);
  const tab = requestTab(tabs, tabId);
  const [name, setName] = useState(tab?.request.name ?? "Untitled request");
  const [target, setTarget] = useState(() => {
    const c = collections[0];
    return c ? `${c.id}|` : "";
  });
  const [newCol, setNewCol] = useState("My collection");

  const submit = () => {
    if (!name.trim()) return;
    const st = useStore.getState();
    let [collectionId, parentId] = target.split("|");
    if (!collectionId) collectionId = st.createCollection(newCol.trim() || "My collection");
    st.saveTabAs(tabId, collectionId, parentId || null, name.trim());
    onClose();
  };

  return (
    <Shell
      title="Save request"
      tone="create"
      icon={<BookmarkPlus {...ico} />}
      sub={
        tab && (
          <>
            <span className={`m m-${tab.request.method}`}>{methodLabel(tab.request.method)}</span>
            <b>{tab.request.name || "Untitled request"}</b>
          </>
        )
      }
      onClose={onClose}
    >
      <div className="sh-body">
        <label>
          Name
          <input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        </label>
        <label>
          Save to
          <FolderTargetSelect collections={collections} value={target} onChange={setTarget} allowNew />
        </label>
        {target === "" && (
          <label>
            Collection name
            <input className="field" value={newCol} onChange={(e) => setNewCol(e.target.value)} />
          </label>
        )}
      </div>
      <footer className="sh-foot">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" onClick={submit}>
          <Check {...ico} />
          Save
        </button>
      </footer>
    </Shell>
  );
}

/** Sidebar "Move to…": one or more rows go to the end of a collection or folder picked from a list. */
function MoveModal({ items, onClose }: { items: SavedRef[]; onClose: () => void }) {
  const collections = useStore((s) => s.collections);
  const nodes = items.flatMap((r) => {
    const n = findNode(collections.find((c) => c.id === r.collectionId)?.children ?? [], r.nodeId);
    return n ? [n] : [];
  });
  // a folder cannot go into itself or a folder inside it
  const blocked = (id: string) => nodes.some((n) => n.id === id || (n.type === "folder" && !!findNode(n.children, id)));
  const [target, setTarget] = useState(() => (collections[0] ? `${collections[0].id}|` : ""));
  const one = nodes.length === 1 ? nodes[0] : null;

  const submit = () => {
    const [collectionId, folderId] = target.split("|");
    if (!collectionId) return;
    useStore.getState().moveNodes(items, collectionId, folderId || collectionId, "inside");
    onClose();
  };

  return (
    <Shell
      title={one ? "Move" : `Move ${nodes.length} items`}
      tone="create"
      icon={<FolderInput {...ico} />}
      sub={
        one ? (
          <>
            {one.type === "request" ? <span className={`m m-${one.method}`}>{methodLabel(one.method)}</span> : <Folder {...ico} />}
            <b>{one.name}</b>
          </>
        ) : (
          rowsSummary(nodes)
        )
      }
      onClose={onClose}
    >
      <div className="sh-body">
        <label>
          Move to
          <FolderTargetSelect
            collections={collections}
            value={target}
            onChange={setTarget}
            blocked={blocked}
            autoFocus
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </label>
      </div>
      <footer className="sh-foot">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" onClick={submit}>
          <FolderInput {...ico} />
          Move
        </button>
      </footer>
    </Shell>
  );
}

/** Create a project, or edit one: [mark][name]. The mark opens the icon and colour picker; a new project starts on a random one. */
function ProjectModal({ projectId, onClose }: { projectId?: string; onClose: () => void }) {
  const projects = useStore((s) => s.projects);
  const existing = projectId ? projects.find((p) => p.id === projectId) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [mark, setMark] = useState(() =>
    existing ? { icon: existing.icon && PROJECT_ICONS[existing.icon] ? existing.icon : "landmark", color: existing.color ?? 1 } : randomMark(),
  );
  const title = existing ? "Edit project" : "New project";

  const submit = () => {
    const n = name.trim();
    if (!n) return;
    const st = useStore.getState();
    if (existing) st.updateProject(existing.id, { name: n, ...mark });
    else st.openProject(st.createProject({ name: n, ...mark }));
    onClose();
  };

  return (
    <Shell
      title={title}
      sub={existing ? existing.name : "Collections, environments and history of its own"}
      tone={existing ? "plain" : "create"}
      icon={existing ? <Pencil {...ico} /> : <FolderPlus {...ico} />}
      onClose={onClose}
    >
      <div className="sh-body sh-body--end">
        <label className="sh-label" htmlFor="proj-name">
          Name
        </label>
        <div className="proj-ident">
          <IconPicker value={mark} onChange={setMark} />
          <input
            id="proj-name"
            className="field sh-input"
            autoFocus
            placeholder="e.g. Amarbank"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </div>
      </div>
      <footer className="sh-foot">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" disabled={!name.trim()} onClick={submit}>
          {existing ? <Check {...ico} /> : <Plus {...ico} />}
          {existing ? "Save" : "Create project"}
        </button>
      </footer>
    </Shell>
  );
}

