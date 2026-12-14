import "./CloseUnsavedModal.css";
import { useEffect, useState } from "react";
import { Shell } from "./Shell";
import { useStore } from "../store";
import { FilePenLine, Folder, Info, Layers, Play, Save, Server, X, ico } from "./Icon";
import { methodLabel, pathTo } from "../lib/model";
import { tabName, unsaved } from "../lib/tabs";
import { changesOf, type Change } from "../lib/changes";
import type { Collection, Tab } from "../types";

/** The small line under a row's name: where the request is saved, or which settings the tab edits. */
function whereOf(t: Tab, collections: Collection[]): string {
  if (t.kind === "settings") {
    const col = collections.find((c) => c.id === t.settings.collectionId);
    return t.settings.folderId ? `folder settings${col ? ` · ${col.name}` : ""}` : "collection settings";
  }
  // never asked about (a runner or mock tab is never unsaved), but the union has them
  if (t.kind === "runner") return t.runner.folderId ? "folder runner" : "collection runner";
  if (t.kind === "mock") return "mock server";
  const ref = t.savedRef;
  const col = ref && collections.find((c) => c.id === ref.collectionId);
  if (!col || !ref) return "";
  return [col.name, ...(pathTo(col.children, ref.nodeId) ?? [])].join(" / ");
}

/** What a row leads with: the method a request sends, or the folder's or collection's icon. */
function Lead({ t }: { t: Tab }) {
  if (t.kind === "settings") return t.settings.folderId ? <Folder {...ico} /> : <Layers {...ico} />;
  if (t.kind === "runner") return <Play {...ico} className="ico tab-kind run-kind" />;
  if (t.kind === "mock") return <Server {...ico} className="ico tab-kind mk-kind" />;
  return <span className={`m m-${t.request.method}`}>{methodLabel(t.request.method)}</span>;
}

/**
 * Closing tabs that hold unsaved changes: a card per tab with what changed in it.
 * One tab asks about that tab; several get a tick each, and Save and Close saves only the ticked ones.
 */
export function CloseUnsavedModal({ ids, focus, onClose }: { ids: string[]; focus?: string; onClose: () => void }) {
  const tabs = useStore((s) => s.tabs);
  const collections = useStore((s) => s.collections);
  const closeTabsNow = useStore((s) => s.closeTabsNow);
  const saveAndCloseTabs = useStore((s) => s.saveAndCloseTabs);
  // the rows the user unticked; a row is ticked unless it is here
  const [off, setOff] = useState<Set<string>>(() => new Set());

  const rows = ids.map((id) => tabs.find((t) => t.id === id)).filter((t): t is Tab => !!t && unsaved(t));
  const many = rows.length > 1;
  const ticked = rows.filter((t) => !off.has(t.id)).map((t) => t.id);
  const others = ids.length > rows.length;

  // saved or closed meanwhile: nothing left to ask
  useEffect(() => {
    if (!rows.length) onClose();
  }, [rows.length, onClose]);
  if (!rows.length) return null;

  const toggle = (id: string) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const title = many ? `${rows.length} tabs have unsaved changes` : `Save changes to “${tabName(rows[0]) || "Untitled"}”?`;
  const sub = many ? (others ? `Closing ${ids.length} tabs. Pick the ones to save.` : "Pick the ones to save.") : "Your changes are lost if you close without saving.";
  const tile = (
    <span className="sh-tile cu-tile">
      <FilePenLine {...ico} />
      <span className="cu-dot" />
    </span>
  );

  const row = (t: Tab) => {
    const name = tabName(t) || "Untitled";
    const where = whereOf(t, collections);
    const changes = changesOf(t, collections);
    const chips: Change[] = changes.length ? changes : [{ label: "Changed" }];
    const inner = (
      <>
        <Lead t={t} />
        <span className="cu-name">
          <b>{name}</b>
          {where && <small>{where}</small>}
        </span>
        <span className="cu-changes">
          {chips.map((c) => (
            <span key={c.label} className="cu-chip">
              <span className="cu-dot" />
              {c.label}
              {c.count ? <span className="n">{c.count}</span> : null}
            </span>
          ))}
        </span>
      </>
    );
    if (!many)
      return (
        <div key={t.id} className="cu-row">
          {inner}
        </div>
      );
    const on = !off.has(t.id);
    return (
      <label key={t.id} className={`cu-row has-check${on ? "" : " is-off"}`}>
        <input type="checkbox" className="xf-check" checked={on} onChange={() => toggle(t.id)} aria-label={`Save ${name}`} />
        {inner}
      </label>
    );
  };

  return (
    <Shell title={title} sub={sub} tile={tile} onClose={onClose}>
      <div className="sh-body">
        <div className="cu-card">{rows.map(row)}</div>
        {many && others && (
          <p className="cu-note">
            <Info {...ico} />
            Tabs without changes close either way.
          </p>
        )}
      </div>
      <footer className="sh-foot">
        <button type="button" className="btn btn--quiet cu-cancel" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn cu-btn"
          disabled={!ticked.length}
          onClick={() => {
            // close first: saving an unsaved request opens the Save dialog
            onClose();
            saveAndCloseTabs(ids, ticked, focus);
          }}
        >
          <Save {...ico} />
          {many ? `Save ${ticked.length} and Close` : "Save and Close"}
        </button>
        <button
          type="button"
          className="btn btn--danger sh-danger cu-btn cu-danger"
          autoFocus
          onClick={() => {
            onClose();
            closeTabsNow(ids, focus);
          }}
        >
          <X {...ico} />
          Close without Saving
        </button>
      </footer>
    </Shell>
  );
}
