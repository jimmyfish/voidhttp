import { useMemo, useState } from "react";
import type { GrpcDef } from "../types";
import { STREAM_LABEL, shortService, type MethodInfo, type SchemaState } from "../lib/grpc";
import { Check, ChevronDown, FileCode, RefreshCw, ScanSearch, Search, ico } from "./Icon";
import { useDismiss } from "./useDismiss";

export const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// ---------- method picker ----------

export function GrpcMethodPicker({
  def,
  schema,
  disabled,
  onLoad,
  onPick,
  onSchema,
}: {
  def: GrpcDef;
  schema: SchemaState | undefined;
  disabled: boolean;
  onLoad: () => void;
  onPick: (service: string, m: MethodInfo) => void;
  onSchema: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useDismiss(open, () => setOpen(false));
  // load once per opening; the schema changing while open must not reload it
  const toggle = () => {
    if (!open && !schema?.info && !schema?.loading && !schema?.error) onLoad();
    setOpen(!open);
  };

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (schema?.info?.services ?? [])
      .map((s) => ({ ...s, methods: s.methods.filter((m) => !needle || `${s.name}/${m.name}`.toLowerCase().includes(needle)) }))
      .filter((s) => s.methods.length);
  }, [schema?.info, q]);

  const stream = def.stream ?? "unary";
  return (
    <div className="rpc-anchor" ref={ref}>
      <button
        type="button"
        className="rpc-picker"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Method"
        disabled={disabled}
        onClick={toggle}
      >
        {def.method ? (
          <>
            <span className="rpc-path" title={`${def.service}/${def.method}`}>
              <span className="rpc-svc">{shortService(def.service)}</span>
              <span className="rpc-slash">/</span>
              <span className="rpc-name">{def.method}</span>
            </span>
            <span className={`rpc-tag${stream !== "unary" ? " rpc-tag--stream" : ""}`}>{STREAM_LABEL[stream]}</span>
          </>
        ) : (
          <span className="rpc-path rpc-none">Pick a method</span>
        )}
        <ChevronDown {...ico} />
      </button>
      {open && (
        <div className="menu rpc-menu" role="dialog" aria-label="Pick a method">
          <div className="search">
            <Search {...ico} />
            <input
              className="field"
              placeholder="Search methods"
              aria-label="Search methods"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                // the picker sits in the request form: Enter picks the first match instead of invoking
                if (e.key !== "Enter") return;
                e.preventDefault();
                const first = groups[0];
                if (first) {
                  onPick(first.name, first.methods[0]);
                  setOpen(false);
                }
              }}
            />
          </div>
          <div className="rpc-list" role="listbox" aria-label="Methods">
            {schema?.error ? (
              <div className="rpc-msg err">
                <span>{schema.error}</span>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setOpen(false);
                    onSchema();
                  }}
                >
                  Open Schema
                </button>
              </div>
            ) : !schema?.info ? (
              <div className="rpc-msg">
                <span className="spinner" />
                Loading methods…
              </div>
            ) : groups.length === 0 ? (
              <div className="rpc-msg">{q ? "No method matches" : "The schema has no services"}</div>
            ) : (
              groups.map((s) => (
                <div key={s.name} role="group" aria-label={s.name}>
                  <div className="rpc-group">{s.name}</div>
                  {s.methods.map((m) => {
                    const cur = s.name === def.service && m.name === def.method;
                    return (
                      <button
                        key={m.name}
                        type="button"
                        role="option"
                        aria-selected={cur}
                        aria-current={cur || undefined}
                        onClick={() => {
                          onPick(s.name, m);
                          setOpen(false);
                        }}
                      >
                        {cur ? <Check {...ico} /> : <span className="tick-gap" />}
                        <span className="name">{m.name}</span>
                        <span className={`rpc-tag${m.stream !== "unary" ? " rpc-tag--stream" : ""}`}>{STREAM_LABEL[m.stream]}</span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <div className="rpc-foot">
            {def.source === "protos" ? <FileCode {...ico} /> : <ScanSearch {...ico} />}
            {schema?.loading
              ? "Loading…"
              : schema?.loadedAt
                ? `From ${def.source === "protos" ? ".proto files" : "server reflection"} · ${time(schema.loadedAt)}`
                : def.source === "protos"
                  ? "From .proto files"
                  : "From server reflection"}
            <button type="button" className="icon-btn" aria-label="Reload methods" title="Reload methods" disabled={schema?.loading} onClick={onLoad}>
              <RefreshCw {...ico} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
