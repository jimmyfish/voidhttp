import "./BinaryBody.css";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import type { BinaryFile } from "../types";
import { useStore } from "../store";
import { addDropTarget } from "../lib/dropTarget";
import { baseName } from "../lib/files";
import { formatBytes } from "../lib/model";
import { ago } from "../lib/time";
import { FileUp, FileX, X, ico } from "./Icon";

/** What the file is now. See src-tauri/src/bodyfile.rs. */
interface FileInfo {
  exists: boolean;
  dirExists: boolean;
  size: number;
  modified?: number | null;
  mime: string;
}

interface Neighbour {
  path: string;
  name: string;
  size: number;
  modified?: number | null;
}

const fileInfo = (path: string) => invoke<FileInfo>("body_file_info", { path });

/** A few extensions and the Content-Type each goes out with, shown while the body has no file. */
const TYPES: [string, string][] = [
  ["json", "application/json"],
  ["pdf", "application/pdf"],
  ["jpg", "image/jpeg"],
  ["zip", "application/zip"],
  ["unknown", "application/octet-stream"],
];

const extOf = (path: string) => {
  const name = baseName(path);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};
const dirOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")));
/** The home folder as ~, as Finder and the terminal show it. */
const tilde = (path: string) => path.replace(/^\/Users\/[^/]+(?=\/|$)/, "~");

/**
 * A binary body: one file on this Mac, sent byte for byte. Choose it, or drop it on the body (src/lib/dropTarget.ts).
 * A file that has gone missing says so, and offers the files of the same type in its folder now.
 */
export function BinaryBody({
  file,
  onChange,
  headerType,
  readOnly,
}: {
  file?: BinaryFile;
  onChange: (file: BinaryFile | undefined) => void;
  /** a Content-Type the request's Headers set, which wins over the file's */
  headerType?: string;
  readOnly?: boolean;
}) {
  const notify = useStore((s) => s.notify);
  const [info, setInfo] = useState<FileInfo | null>(null);
  const [near, setNear] = useState<Neighbour[]>([]);
  /** a file held over the body: its name, and what it is once known */
  const [held, setHeld] = useState<{ path: string; info?: FileInfo } | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const path = file?.path ?? "";

  // what the file is now: on open, when the path changes, and when the window comes back (it may have moved meanwhile)
  useEffect(() => {
    setInfo(null);
    setNear([]);
    if (!path) return;
    let live = true;
    const check = () =>
      fileInfo(path)
        .then((i) => {
          if (!live) return;
          setInfo(i);
          if (i.exists || !i.dirExists) return setNear([]);
          invoke<Neighbour[]>("body_file_neighbours", { path }).then((n) => live && setNear(n), () => live && setNear([]));
        })
        .catch(() => {});
    check();
    window.addEventListener("focus", check);
    return () => {
      live = false;
      window.removeEventListener("focus", check);
    };
  }, [path]);

  const use = async (p: string) => {
    const i = await fileInfo(p).catch(() => null);
    if (!i?.exists) return notify(`${baseName(p)} can't be sent as the body: choose a file, not a folder`);
    onChange({ path: p, size: i.size, type: i.mime });
  };
  const pick = async () => {
    const p = await open({ multiple: false, directory: false });
    if (typeof p === "string") await use(p);
  };

  // a file dropped on the body becomes it, instead of opening Import
  const latest = useRef(use);
  latest.current = use;
  useEffect(() => {
    const el = zone.current;
    if (readOnly || !el) return;
    return addDropTarget({
      el,
      over: (paths) => {
        const p = paths?.[0];
        setHeld(p ? { path: p } : null);
        if (p) fileInfo(p).then((i) => setHeld((h) => (h?.path === p ? { path: p, info: i } : h)), () => {});
      },
      drop: (paths) => {
        setHeld(null);
        if (paths[0]) void latest.current(paths[0]);
      },
    });
  }, [readOnly]);

  const missing = !!path && info !== null && !info.exists;
  const type = headerType || file?.type || info?.mime;

  return (
    <div className="bin" ref={zone}>
      {held || !path ? (
        <Drop held={held} onPick={pick} />
      ) : missing ? (
        <>
          <div className="bin-file is-missing" role="alert">
            <span className="bin-ext">
              <FileX {...ico} />
            </span>
            <div className="bin-file-text">
              <span className="bin-file-name">{baseName(path)}</span>
              <span className="bin-file-meta">
                {info.dirExists ? `Not found in ${tilde(dirOf(path))}.` : `Not found, and the folder ${tilde(dirOf(path))} is gone too.`}
                {file?.size !== undefined && ` It was ${formatBytes(file.size)}${file.type ? `, ${file.type}` : ""}.`}
              </span>
            </div>
            <button type="button" className="btn" onClick={pick}>
              Choose file…
            </button>
            <button type="button" className="icon-btn" title="Remove file" aria-label="Remove file" onClick={() => onChange(undefined)}>
              <X {...ico} />
            </button>
          </div>
          {near.length > 0 && (
            <div className="bin-near">
              <div className="bin-near-head">
                Renamed? In <code>{baseName(dirOf(path))}</code> now
                <button type="button" className="link" onClick={() => revealItemInDir(dirOf(path)).catch((e) => notify(`Couldn't open Finder: ${e}`))}>
                  Show in Finder
                </button>
              </div>
              {near.map((n) => (
                <button key={n.path} type="button" className="bin-near-row" onClick={() => use(n.path)}>
                  <span className="bin-ext bin-ext--sm">{extOf(n.name) || "file"}</span>
                  <code>{n.name}</code>
                  <span className="dim">
                    {formatBytes(n.size)}
                    {n.modified ? ` · ${ago(n.modified)}` : ""}
                  </span>
                  <span className="use">Use</span>
                </button>
              ))}
            </div>
          )}
          <p className="kv-note">Send stops until the body has a file again.</p>
        </>
      ) : (
        <>
          <div className="bin-file">
            <span className="bin-ext">{extOf(path) || "file"}</span>
            <div className="bin-file-text">
              <span className="bin-file-name" title={path}>
                {tilde(path)}
              </span>
              <span className="bin-file-meta">
                {formatBytes(info?.size ?? file?.size ?? 0)}
                {type && (
                  <>
                    {" "}
                    · sent as <code>{type}</code>
                    {headerType && " (from Headers)"}
                  </>
                )}
              </span>
            </div>
            <button type="button" className="btn" onClick={pick}>
              Choose file…
            </button>
            <button type="button" className="icon-btn" title="Remove file" aria-label="Remove file" onClick={() => onChange(undefined)}>
              <X {...ico} />
            </button>
          </div>
          <p className="kv-note">
            Sent as the body, byte for byte, read from disk on every Send. Content-Type comes from the file name unless Headers sets one. Kept by path: an import
            never brings a path in.
          </p>
        </>
      )}
    </div>
  );
}

/** No file yet, or one held over the body: the panel that takes it. */
function Drop({ held, onPick }: { held: { path: string; info?: FileInfo } | null; onPick: () => void }) {
  const ext = held ? extOf(held.path) : "";
  const match = held ? (TYPES.some(([e]) => e === ext) ? ext : ext === "jpeg" ? "jpg" : "") : "";
  return (
    <div className={`bin-drop${held ? " is-over" : ""}`}>
      <div className="bin-types" aria-hidden="true">
        {TYPES.map(([e, mime]) => (
          <span key={e} className={e === match ? "is-match" : undefined}>
            <b>{e === "unknown" ? e : `.${e}`}</b>
            <i>{mime}</i>
          </span>
        ))}
      </div>
      <strong>{held ? `Drop to send ${baseName(held.path)}` : "Send a file as the body"}</strong>
      <p>
        {held
          ? held.info?.exists
            ? `${formatBytes(held.info.size)}, sent as ${held.info.mime}. Headers can set another Content-Type.`
            : held.info
              ? "A folder can't be the body. Drop a file."
              : " "
          : "Drop a file here or choose one. It goes out byte for byte, read from disk on every Send, with the Content-Type its extension says unless Headers sets one."}
      </p>
      {!held && (
        <div className="bin-drop-actions">
          <button type="button" className="btn btn--primary" onClick={onPick}>
            <FileUp {...ico} />
            Choose file…
          </button>
          <span className="note">Kept by path. An import never brings a path in.</span>
        </div>
      )}
    </div>
  );
}
