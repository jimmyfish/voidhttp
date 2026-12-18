import { useEffect, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useStore } from "../store";
import { FileUp } from "./Icon";
import { sourceFromPath } from "../lib/files";
import { dropTargetAt, type DropTarget } from "../lib/dropTarget";
import { READS } from "../lib/formats";

/**
 * A file dragged over the window shows where it will go; dropping it opens Import with that file, unless it is
 * over a place that takes the file itself (a binary body, a gRPC request's .proto files: src/lib/dropTarget.ts).
 * Tauri hands over the dropped paths, so OpenAPI can also read the `$ref` files beside it,
 * and a dropped folder is read as a Bruno collection.
 */
export function DropImport() {
  const [over, setOver] = useState(false);
  const project = useStore((s) => (s.view === "project" ? s.projects.find((p) => p.id === s.currentProjectId)?.name : undefined));

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let gone = false;
    // the dragged paths come with "enter"; "over" and "drop" say where, in physical pixels
    let paths: string[] = [];
    let held: DropTarget | undefined;
    const hold = (t: DropTarget | undefined) => {
      if (t === held) return;
      held?.over(null);
      held = t;
      t?.over(paths);
    };
    getCurrentWebview()
      .onDragDropEvent(({ payload }) => {
        if (payload.type === "leave") {
          hold(undefined);
          setOver(false);
          return;
        }
        if (payload.type === "enter") paths = payload.paths;
        const dropped = payload.type === "drop" && payload.paths.length ? payload.paths : paths;
        const at = dropTargetAt(payload.position.x / devicePixelRatio, payload.position.y / devicePixelRatio, dropped);
        if (payload.type === "enter" || payload.type === "over") {
          hold(at);
          setOver(!at);
          return;
        }
        // drop
        hold(undefined);
        setOver(false);
        if (at) return at.drop(dropped);
        const path = dropped[0];
        if (!path) return;
        const s = useStore.getState();
        sourceFromPath(path)
          .then((source) => s.openModal({ kind: "import", source }))
          .catch((e) => s.notify(`Import failed: ${e}`));
      })
      .then((fn) => (gone ? fn() : (unlisten = fn)));
    return () => {
      gone = true;
      unlisten?.();
    };
  }, []);

  if (!over) return null;
  return (
    <div className="xf-dropover" aria-hidden="true">
      <FileUp size={40} className="ico" />
      <strong>Drop to import{project ? ` into ${project}` : ""}</strong>
      <span>{READS.map((r) => r.name).join(" · ")}</span>
    </div>
  );
}
