import "./Modals.css";
import { Shell } from "./Shell";
import { VariablesModal } from "./VariablesModal";
import { Fragment, useEffect, useId, useState } from "react";
import { Select } from "./Select";
import { useStore, type PromptPlace } from "../store";
import type { SavedRef } from "../types";
import { findNode, listFolders, methodLabel, rowsSummary } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { ExampleModal } from "./ExampleModal";
import { CodeModal } from "./CodeModal";
import { ImportModal } from "./ImportModal";
import { ExportModal } from "./ExportModal";
import { SettingsModal } from "./SettingsModal";
import { BookmarkPlus, Check, ChevronDown, ChevronRight, CircleAlert, Folder, FolderInput, FolderPlus, HistoryIcon, LibraryBig, Plus, Trash2, ico } from "./Icon";
import { AboutModal } from "./AboutModal";
import { QuickOpen } from "./QuickOpen";
import { PROJECT_COLORS, PROJECT_ICONS, ProjectTile, tileStyle } from "./ProjectIcon";

export function Modals() {
  const modal = useStore((s) => s.modal);
  const close = () => useStore.getState().openModal(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
  const indent = { "--indent": folder ? "16px" : "0px" } as React.CSSProperties;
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

function SaveModal({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const s = useStore.getState();
  const tab = requestTab(s.tabs, tabId);
  const [name, setName] = useState(tab?.request.name ?? "Untitled request");
  const [target, setTarget] = useState(() => {
    const c = s.collections[0];
    return c ? `${c.id}|` : "";
  });
  const [newCol, setNewCol] = useState("My collection");

  const submit = () => {
    if (!name.trim()) return;
    let [collectionId, parentId] = target.split("|");
    if (!collectionId) collectionId = s.createCollection(newCol.trim() || "My collection");
    s.saveTabAs(tabId, collectionId, parentId || null, name.trim());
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
          <Select className="field" value={target} onChange={(e) => setTarget(e.target.value)}>
            {s.collections.map((c) => [
              <option key={c.id} value={`${c.id}|`}>
                {c.name}
              </option>,
              ...listFolders(c.children).map(({ folder, depth }) => (
                <option key={folder.id} value={`${c.id}|${folder.id}`}>
                  {"  ".repeat(depth + 1)}
                  {folder.name}
                </option>
              )),
            ])}
            <option value="">New collection…</option>
          </Select>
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
  const s = useStore.getState();
  const nodes = items.flatMap((r) => {
    const n = findNode(s.collections.find((c) => c.id === r.collectionId)?.children ?? [], r.nodeId);
    return n ? [n] : [];
  });
  // a folder cannot go into itself or a folder inside it
  const blocked = (id: string) => nodes.some((n) => n.id === id || (n.type === "folder" && !!findNode(n.children, id)));
  const [target, setTarget] = useState(() => (s.collections[0] ? `${s.collections[0].id}|` : ""));
  const one = nodes.length === 1 ? nodes[0] : null;

  const submit = () => {
    const [collectionId, folderId] = target.split("|");
    if (!collectionId) return;
    s.moveNodes(items, collectionId, folderId || collectionId, "inside");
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
          <Select className="field" autoFocus value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()}>
            {s.collections.map((c) => [
              <option key={c.id} value={`${c.id}|`}>
                {c.name}
              </option>,
              ...listFolders(c.children).map(({ folder, depth }) => (
                <option key={folder.id} value={`${c.id}|${folder.id}`} disabled={blocked(folder.id)}>
                  {"  ".repeat(depth + 1)}
                  {folder.name}
                </option>
              )),
            ])}
          </Select>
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

/** Create a project, or edit one: name, a Lucide icon and a colour, with a live preview. */
function ProjectModal({ projectId, onClose }: { projectId?: string; onClose: () => void }) {
  const s = useStore.getState();
  const existing = projectId ? s.projects.find((p) => p.id === projectId) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [icon, setIcon] = useState(existing?.icon && PROJECT_ICONS[existing.icon] ? existing.icon : "landmark");
  const [color, setColor] = useState(existing?.color ?? 1);
  const title = existing ? "Edit project" : "New project";

  const submit = () => {
    const n = name.trim();
    if (!n) return;
    if (existing) s.updateProject(existing.id, { name: n, icon, color });
    else s.openProject(s.createProject({ name: n, icon, color }));
    onClose();
  };

  return (
    <Shell title={title} sub={existing ? existing.name : "Collections, environments and history of its own"} tile={<ProjectTile icon={icon} color={color} />} onClose={onClose}>
      <div className="sh-body">
        <label>
          Name
          <input
            className="field"
            autoFocus
            placeholder="e.g. Amarbank"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </label>
        <div className="pick">
          <span className="pick-label" id="lbl-icon">
            Icon
          </span>
          <div className="icon-grid" role="radiogroup" aria-labelledby="lbl-icon" style={tileStyle(color)}>
            {Object.entries(PROJECT_ICONS).map(([key, I]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={icon === key}
                aria-label={key.replace(/-/g, " ")}
                title={key.replace(/-/g, " ")}
                onClick={() => setIcon(key)}
              >
                <I {...ico} />
              </button>
            ))}
          </div>
        </div>
        <div className="pick">
          <span className="pick-label" id="lbl-colour">
            Colour
          </span>
          <div className="swatches" role="radiogroup" aria-labelledby="lbl-colour">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={color === c.id}
                aria-label={c.name}
                style={tileStyle(c.id)}
                onClick={() => setColor(c.id)}
              >
                <Check {...ico} />
              </button>
            ))}
          </div>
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

