import "./ScriptsEditor.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { envOf, useStore } from "../store";
import type { RequestScripts } from "../types";
import { GRPC_SNIPPETS, SNIPPETS, hasScript } from "../lib/script";
import type { ScriptKind } from "../lib/pmComplete";
import type { VarLayer } from "../lib/vars";
import { CodeArea } from "./CodeArea";
import { ChevronDown, FileCode, ico, icoLg } from "./Icon";

const SCRIPT_TEXT = {
  pre: {
    label: "Pre-request script",
    empty: "No pre-request script",
    what: (
      <>
        Runs before Send. Change the request with <code>pm.request</code>, or set values with <code>pm.environment.set</code>.
      </>
    ),
  },
  post: {
    label: "Post-response script",
    empty: "No post-response script",
    what: (
      <>
        Runs after the response arrives. Check it with <code>pm.test</code>, or save values with <code>pm.environment.set</code>.
      </>
    ),
  },
};

/** What changes on a gRPC request: it is invoked, not sent, and its response is a call that ends. */
const GRPC_TEXT = {
  pre: (
    <>
      Runs once before Invoke. Change the call with <code>pm.request.metadata</code> and <code>pm.request.messages</code>, or set values with{" "}
      <code>pm.environment.set</code>.
    </>
  ),
  post: (
    <>
      Runs once when the call ends. Check it with <code>pm.test</code>, or save values with <code>pm.environment.set</code>.
    </>
  ),
};

/** Pre-request and post-response scripts of a request, or of a collection or folder (run around each request in it). */
export function ScriptsEditor({
  scripts,
  onChange,
  phase,
  setPhase,
  mark,
  order,
  hint,
  grpc,
  kind,
  vars,
}: {
  scripts: RequestScripts;
  onChange: (s: RequestScripts) => void;
  phase: "pre" | "post";
  setPhase: (p: "pre" | "post") => void;
  /** a line to mark as the one the last run failed on */
  mark?: number;
  /** above the editor: the order the levels' scripts run in */
  order?: ReactNode;
  /** in place of the line under the editor */
  hint?: ReactNode;
  /** a gRPC request's: gRPC snippets and wording */
  grpc?: boolean;
  /** the request kind autocomplete offers names for; unset (a collection's or folder's scripts) offers both */
  kind?: ScriptKind;
  /** the variables the script can reach: `{{` in a string and `pm.environment.get("` (and kin) offer them */
  vars?: VarLayer[];
}) {
  const runScripts = useStore((s) => s.settings.runScripts !== false);
  const envName = useStore((s) => envOf(s, s.activeEnvironmentId)?.name);
  const openModal = useStore((s) => s.openModal);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const code = scripts[phase] ?? "";
  const set = (v: string) => onChange({ ...scripts, [phase]: v });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  const insert = (snippet: string) => {
    set(code.trim() ? `${code.replace(/\s*$/, "")}\n\n${snippet}\n` : `${snippet}\n`);
    setOpen(false);
  };
  const groups = (grpc ? GRPC_SNIPPETS : SNIPPETS).map((g) => ({ ...g, items: g.items.filter((i) => !i.only || i.only === phase) })).filter((g) => g.items.length);
  const t = SCRIPT_TEXT[phase];

  return (
    <>
      <div className="script-head">
        <div className="seg" role="group" aria-label="When it runs">
          {(["pre", "post"] as const).map((p) => (
            <button key={p} type="button" aria-pressed={phase === p} onClick={() => setPhase(p)}>
              {p === "pre" ? "Pre-request" : "Post-response"}
              {hasScript(scripts[p]) && <span className="has" role="img" aria-label="has a script" />}
            </button>
          ))}
        </div>
        <div className="snip-wrap push" ref={ref}>
          <button type="button" className="btn btn--quiet" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            Snippets
            <ChevronDown {...ico} />
          </button>
          {open && (
            <div className="menu snip-menu" role="menu" aria-label="Snippets">
              {groups.map((g, i) => (
                <div key={g.group} role="group" aria-label={g.group}>
                  {i > 0 && <hr />}
                  <div className="grp">{g.group}</div>
                  {g.items.map((s) => (
                    <button key={s.label} type="button" role="menuitem" onClick={() => insert(s.code)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {order}
      <CodeArea
        value={code}
        js
        mark={mark}
        complete={{ phase, kind: grpc ? "grpc" : kind }}
        vars={vars}
        label={t.label}
        onChange={set}
        empty={
          <>
            <FileCode {...icoLg} />
            <strong>{t.empty}</strong>
            <span>{grpc ? GRPC_TEXT[phase] : t.what}</span>
            <span>Start from Snippets, or type here.</span>
          </>
        }
      />
      {runScripts ? (
        hint ?? <span className="script-hint">
          {grpc ? (
            phase === "pre" ? (
              <>
                Runs once before Invoke. Changes to <code>pm.request.metadata</code> and the message go on the wire; on a client or bidi stream, only
                the first message.
              </>
            ) : (
              "Runs once when the call ends, cancelled too, with every message received. Results show in the Tests and Console tabs."
            )
          ) : phase === "pre" ? (
            <>
              Runs before Send. Changes to <code>pm.request</code> go on the wire; <code>pm.environment.set</code>{" "}
              {envName ? <>writes to {envName}.</> : <>needs an environment.</>}
            </>
          ) : (
            "Runs after the response arrives. Results show in the Tests and Console tabs."
          )}
        </span>
      ) : (
        <span className="script-hint">
          Scripts are off.{" "}
          <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "requests" })}>
            Turn them on in Settings
          </button>
        </span>
      )}
    </>
  );
}
