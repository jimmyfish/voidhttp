import "./GrpcSchemaEditor.css";
import { useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import type { GrpcDef } from "../types";
import type { SchemaState } from "../lib/grpc";
import { basename, dirname, tildeHome } from "../lib/platform";
import { CircleCheck, FileCode, FileUp, Folder, FolderOpen, RefreshCw, ScanSearch, Server, TriangleAlert, X, ico } from "./Icon";
import { time } from "./GrpcMethodPicker";

// ---------- schema ----------

export function GrpcSchemaEditor({
  def,
  schema,
  onChange,
  onLoad,
}: {
  def: GrpcDef;
  schema: SchemaState | undefined;
  onChange: (patch: Partial<GrpcDef>) => void;
  onLoad: () => void;
}) {
  const counts = schema?.info && {
    services: schema.info.services.length,
    methods: schema.info.services.reduce((n, s) => n + s.methods.length, 0),
  };
  const summary = counts
    ? `${counts.services} ${counts.services === 1 ? "service" : "services"}, ${counts.methods} ${counts.methods === 1 ? "method" : "methods"}`
    : "";

  const addFiles = async () => {
    const picked = await open({ multiple: true, filters: [{ name: "Protocol Buffers", extensions: ["proto"] }] });
    const list = (Array.isArray(picked) ? picked : picked ? [picked] : []).filter((f) => !def.protoFiles.includes(f));
    if (list.length) onChange({ protoFiles: [...def.protoFiles, ...list] });
  };
  const addFolder = async () => {
    const picked = await open({ directory: true });
    if (typeof picked === "string" && !def.importPaths.includes(picked)) onChange({ importPaths: [...def.importPaths, picked] });
  };
  // a changed file list compiles again by itself
  const filesKey = `${def.protoFiles.join(",")}|${def.importPaths.join(",")}`;
  useEffect(() => {
    if (def.source === "protos" && def.protoFiles.length) onLoad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def.source, filesKey]);

  const status = (okLabel: string, idleLabel: string, extra: string) => (
    <div className="set-item compact">
      <div className="svc-row">
        {schema?.loading ? (
          <span className="spinner" />
        ) : schema?.info ? (
          <CircleCheck {...ico} className="ico ok-ico" />
        ) : (
          <ScanSearch {...ico} />
        )}
        <div className="set-text">
          <span className="set-label">{schema?.loading ? "Loading…" : schema?.info ? okLabel : idleLabel}</span>
          <span className="desc">{schema?.info ? `${summary} · ${time(schema.loadedAt!)} · ${extra}` : extra}</span>
        </div>
      </div>
      <div className="set-ctl">
        <button type="button" className="btn" disabled={schema?.loading} onClick={onLoad}>
          <RefreshCw {...ico} />
          {schema?.info ? "Reload" : "Load"}
        </button>
      </div>
    </div>
  );

  const error = schema?.error && (
    <div className="schema-err" role="alert">
      <strong>
        <TriangleAlert {...ico} />
        {def.source === "protos" ? "The .proto files did not compile" : "Could not load the schema from the server"}
      </strong>
      <span className="msg">{schema.error}</span>
      <span className="acts">
        {def.source === "reflection" && (
          <button type="button" className="link" onClick={() => onChange({ source: "protos" })}>
            Use .proto files instead
          </button>
        )}
        <button type="button" className="link" onClick={onLoad}>
          Try again
        </button>
      </span>
    </div>
  );

  return (
    <>
      <div className="modes" role="group" aria-label="Schema source">
        <button type="button" className="mode" aria-pressed={def.source === "reflection"} onClick={() => onChange({ source: "reflection" })}>
          Server reflection
        </button>
        <button type="button" className="mode" aria-pressed={def.source === "protos"} onClick={() => onChange({ source: "protos" })}>
          .proto files
        </button>
      </div>

      {def.source === "reflection" ? (
        <>
          {error}
          <div className="set-list">
            {status("Loaded from the server", "Not loaded yet", "uses the server, TLS and metadata above")}
            {schema?.info?.services.map((s) => (
              <div key={s.name} className="set-item compact">
                <div className="svc-row">
                  <Server {...ico} />
                  <code>{s.name}</code>
                  <span className="count">
                    {s.methods.length} {s.methods.length === 1 ? "method" : "methods"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="set-head">
            <h4>Files</h4>
            <button type="button" className="btn push" onClick={addFiles}>
              <FileUp {...ico} />
              Add files
            </button>
          </div>
          {def.protoFiles.length ? (
            <div className="set-list">
              {def.protoFiles.map((f) => (
                <div key={f} className="set-item compact">
                  <div className="file-row" title={f}>
                    <FileCode {...ico} />
                    <code>{basename(f)}</code>
                    <span className="dim">{tildeHome(dirname(f))}</span>
                  </div>
                  <button
                    type="button"
                    className="icon-btn row-del"
                    aria-label={`Remove ${f}`}
                    onClick={() => onChange({ protoFiles: def.protoFiles.filter((x) => x !== f) })}
                  >
                    <X {...ico} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">No files yet. Add the .proto files that define the service.</p>
          )}
          <div className="set-head">
            <h4>Import paths</h4>
            <span className="desc">
              Where <code>import</code> lines are looked up
            </span>
            <button type="button" className="btn push" onClick={addFolder}>
              <FolderOpen {...ico} />
              Add folder
            </button>
          </div>
          {def.importPaths.length > 0 && (
            <div className="set-list">
              {def.importPaths.map((p) => (
                <div key={p} className="set-item compact">
                  <div className="file-row" title={p}>
                    <Folder {...ico} />
                    <code>{tildeHome(p)}</code>
                  </div>
                  <button
                    type="button"
                    className="icon-btn row-del"
                    aria-label={`Remove ${p}`}
                    onClick={() => onChange({ importPaths: def.importPaths.filter((x) => x !== p) })}
                  >
                    <X {...ico} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {error}
          {def.protoFiles.length > 0 && <div className="set-list">{status("Compiled", "Not compiled yet", "google/protobuf types are built in")}</div>}
        </>
      )}
    </>
  );
}
