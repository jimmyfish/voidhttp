import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "../store";
import type { Source } from "../lib/formats/common";
import { Select } from "./Select";
import { FileJson, FolderOpen } from "./Icon";

// the import dialog's frame and the parts both reviews share; their rules stay in ImportModal.css

/** Note text with `code` spans and **bold** names. */
export function NoteText({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2 ? (
          <code key={i}>{part}</code>
        ) : (
          part.split("**").map((bit, j) => (j % 2 ? <b key={`${i}-${j}`}>{bit}</b> : bit))
        ),
      )}
    </>
  );
}

/** A checkbox that can show "some" (indeterminate), which React has no attribute for. */
export function Check3({ state, onChange, label }: { state: "on" | "off" | "some"; onChange: () => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "some";
  }, [state]);
  return <input ref={ref} type="checkbox" className="xf-check" checked={state === "on"} onChange={onChange} aria-label={label} />;
}

// ---------- where it goes: project and name ----------

export function useTarget() {
  const s = useStore.getState();
  const byRecent = useMemo(() => [...s.projects].sort((a, b) => b.openedAt - a.openedAt), [s.projects]);
  const here = s.view === "project" ? s.currentProjectId : null;
  const [target, setTarget] = useState(here ?? byRecent[0]?.id ?? "");
  const [newName, setNewName] = useState("Imported");
  const projectName = target ? (s.projects.find((p) => p.id === target)?.name ?? "") : newName || "a new project";
  const resolveTarget = () => target || s.createProject({ name: newName.trim() || "Imported", icon: "package", color: 1 });
  const rows = (
    <>
      <div className="set-item stack">
        <label className="set-label" htmlFor="xf-into">
          Import into
        </label>
        <Select id="xf-into" className="field" value={target} onChange={(e) => setTarget(e.target.value)}>
          {byRecent.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === here ? " (this project)" : ""}
            </option>
          ))}
          <option value="">New project…</option>
        </Select>
        {target === "" && <input className="field" aria-label="New project name" value={newName} onChange={(e) => setNewName(e.target.value)} />}
      </div>
    </>
  );
  return { rows, projectName, resolveTarget };
}

export function Frame({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const close = () => useStore.getState().openModal(null);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`dialog xf${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="xf-title">
        {children}
      </div>
    </div>
  );
}

export function FileCard({ src, label, detail, onBack }: { src: Source; label: string; detail: string; onBack: () => void }) {
  return (
    <div className="xf-file">
      {src.files ? <FolderOpen size={20} strokeWidth={1.75} className="ico" aria-hidden /> : <FileJson size={20} strokeWidth={1.75} className="ico" aria-hidden />}
      <div>
        <strong>{src.name}</strong>
        <span>
          <b>{label}</b>
          {detail && (
            <>
              {" · "}
              <NoteText text={detail} />
            </>
          )}
        </span>
      </div>
      <button type="button" className="link" onClick={onBack}>
        Choose another
      </button>
    </div>
  );
}
