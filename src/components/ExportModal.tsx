import "./ExportModal.css";
import { useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { envOf, useStore } from "../store";
import type { Environment } from "../types";
import { TriangleAlert, X, ico } from "./Icon";
import { fileStem } from "../lib/formats/common";
import { EXPORTERS, exportView, runExport, type ExportId, type Rich } from "../lib/formats/exporters";
import { baseName, pickFolder, pickSavePath, writeNewFolder, writeTextFile } from "../lib/files";
import { plural } from "../lib/text";

type Envs = "none" | "active" | "all";

/** Words with `code` spans and bold names. */
function RichText({ text }: { text: Rich }) {
  return <>{text.map((p, i) => (typeof p === "string" ? p : "code" in p ? <code key={i}>{p.code}</code> : <b key={i}>{p.b}</b>))}</>;
}

export function ExportModal({ collectionId, onClose }: { collectionId: string; onClose: () => void }) {
  const s = useStore.getState();
  const collection = s.collections.find((c) => c.id === collectionId);
  // the picked environment, one of the project's or one every project shares
  const active = envOf(s, s.activeEnvironmentId);
  const [format, setFormat] = useState<ExportId>("void");
  const [envs, setEnvs] = useState<Envs>(active ? "active" : "none");
  const [keep, setKeep] = useState(false);
  const [examples, setExamples] = useState(true);
  const [as, setAs] = useState<"yaml" | "json">("yaml");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!collection) return null;
  const exporter = EXPORTERS.find((f) => f.id === format)!;
  const view = exportView(collection, active);
  // what this format has no place for
  const leftOut = view.requests.filter((r) => exporter.leavesOut(r.method));
  const { exampleCount } = view;
  const stem = fileStem(collection.name);
  const fileName = stem + exporter.suffix(as);
  const chosenEnvs: Environment[] = envs === "all" ? s.environments : envs === "active" && active ? [active] : [];

  const run = async () => {
    setError("");
    // a folder format: a new folder inside the one picked; the rest: a file
    const path = exporter.target === "folder" ? await pickFolder(exporter.pick ?? "") : await pickSavePath(fileName, exporter.ext(as), exporter.label);
    if (!path) return;
    setBusy(true);
    try {
      const out = await runExport(exporter, {
        collection,
        environments: chosenEnvs,
        allEnvironments: s.environments,
        active,
        keep,
        examples,
        as,
        fileName: baseName(path),
        appVersion: () => getVersion().catch(() => ""),
      });
      let written: string[];
      if (exporter.target === "folder") {
        await writeNewFolder(path, stem, out.files);
        written = [`${stem}/`];
      } else {
        // the picked file first, any others beside it
        const dir = path.slice(0, path.length - baseName(path).length);
        for (const f of out.files) await writeTextFile(dir + f.path, f.text);
        written = out.files.map((f) => f.path);
      }
      s.notify(`Exported “${collection.name}” to ${written.join(", ")}${out.extra ?? ""}`);
      onClose();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog xf" role="dialog" aria-modal="true" aria-labelledby="xf-exp">
        <div className="xf-head">
          <h3 id="xf-exp">Export {collection.name}</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X {...ico} />
          </button>
        </div>
        <div className="xf-body">
          <div className="xf-fmts xf-fmts--2" role="radiogroup" aria-label="Format">
            {EXPORTERS.map((f) => (
              <label key={f.id} className="xf-fmt">
                <input type="radio" name="xf-fmt" value={f.id} checked={format === f.id} onChange={() => setFormat(f.id)} />
                <b>{f.title}</b>
                <span className="desc">
                  <RichText text={f.desc} />
                </span>
                <code>{f.target === "folder" ? "folder" : `.${f.ext(as)}`}</code>
              </label>
            ))}
          </div>
          {exporter.warnings(view, leftOut).map((w, i) => (
            <div key={i} className="xf-warn">
              <TriangleAlert {...ico} />
              <span>
                <RichText text={w} />
              </span>
            </div>
          ))}
          <div className="set-list xf-opts xf-opts-full">
            {exporter.either && (
              <div className="set-item">
                <div className="set-text">
                  <span className="set-label">Written as</span>
                  <span className="desc">Both open in every OpenAPI tool</span>
                </div>
                <div className="seg" role="group" aria-label="Written as">
                  <button type="button" aria-pressed={as === "yaml"} onClick={() => setAs("yaml")}>
                    YAML
                  </button>
                  <button type="button" aria-pressed={as === "json"} onClick={() => setAs("json")}>
                    JSON
                  </button>
                </div>
              </div>
            )}
            {exporter.envs && (
              <div className="set-item">
                <div className="set-text">
                  <span className="set-label">{exporter.envs.label}</span>
                  <span className="desc">
                    <RichText text={exporter.envs.desc} />
                  </span>
                </div>
                <div className="seg" role="group" aria-label="Environments">
                  <button type="button" aria-pressed={envs === "none"} onClick={() => setEnvs("none")}>
                    None
                  </button>
                  {active && (
                    <button type="button" aria-pressed={envs === "active"} onClick={() => setEnvs("active")}>
                      {active.name}
                    </button>
                  )}
                  {s.environments.length > (active ? 1 : 0) && (
                    <button type="button" aria-pressed={envs === "all"} onClick={() => setEnvs("all")}>
                      All {s.environments.length}
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="set-item">
              <div className="set-text">
                <span className="set-label">Variable values</span>
                <span className="desc">{keep ? "Values go along as they are" : exporter.blank}</span>
              </div>
              <div className="seg" role="group" aria-label="Variable values">
                <button type="button" aria-pressed={!keep} onClick={() => setKeep(false)}>
                  Blank
                </button>
                <button type="button" aria-pressed={keep} onClick={() => setKeep(true)}>
                  Keep
                </button>
              </div>
            </div>
            <div className="set-item">
              <div className="set-text">
                <label className="set-label" htmlFor="xf-exx">
                  Saved examples
                </label>
                <span className="desc">
                  {!exampleCount ? "None saved in this collection" : exporter.examples ? `${plural(exampleCount, "example")}, ${exporter.examplesNote}` : exporter.examplesNote}
                </span>
              </div>
              <input id="xf-exx" type="checkbox" className="switch" checked={examples && exporter.examples} disabled={!exampleCount || !exporter.examples} onChange={(e) => setExamples(e.target.checked)} />
            </div>
          </div>
          {exporter.hint && (
            <p className="xf-hint">
              <RichText text={exporter.hint} />
            </p>
          )}
          {keep && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>Values can hold tokens and passwords. Share this file only with people who may see them.</span>
            </div>
          )}
          {error && (
            <p className="xf-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="xf-foot">
          <span className="note">
            <code>{fileName}</code>
          </span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" disabled={busy} aria-busy={busy} onClick={run}>
            {exporter.target === "folder" ? "Choose folder…" : "Export…"}
          </button>
        </div>
      </div>
    </div>
  );
}
