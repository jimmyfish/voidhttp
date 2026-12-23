import "./ResponseKit.css";
import { useState, type ReactNode } from "react";
import type { GrpcResult, HttpResponse, RequestTab, ScriptRun, WsResult } from "../types";
import { useStore } from "../store";
import { plural } from "../lib/text";
import { refusedHint } from "../lib/sio";
import { settingsRefOfScript } from "../lib/inherit";
import { copyText } from "../lib/clipboard";
import type { GqlError } from "../lib/graphql";
import { RunsButton } from "./Runs";
import { BookmarkPlus, CircleCheck, CircleX, Copy, Trash2, TriangleAlert, ico } from "./Icon";

// Static response and script chrome shared across HTTP, GraphQL, gRPC and socket response panes.

/** The response pane: grows against the request pane by `grow`. */
export function ResponseShell({ grow, children }: { grow: number; children: ReactNode }) {
  return (
    <section className="response" style={{ flexGrow: grow }} aria-label="Response">
      {children}
    </section>
  );
}

/** A spinner while sending, connecting, calling… */
export function Pending({ label }: { label: string }) {
  return (
    <div className="empty" role="status">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

/** Nothing came back: what failed, and why. `children` adds more under the message. */
export function FailBox({ title, msg, children }: { title: string; msg: string; children?: ReactNode }) {
  return (
    <div className="error-box" role="alert">
      <strong>{title}</strong>
      <span className="msg">{msg}</span>
      {children}
    </div>
  );
}

/** Under a failed send or call: what the scripts that did run logged (a pre-request script's lines), when they logged any. */
export function FailConsole({ run }: { run?: ScriptRun }) {
  if (!run?.logs.length) return null;
  return (
    <div className="sk-fail-console">
      <div className="sk-fail-console-head">Console</div>
      <ConsoleList run={run} />
    </div>
  );
}

/** Before the first send or connect: the runs menu, and what the pane will show. */
export function Idle({ tab, children }: { tab: RequestTab; children: ReactNode }) {
  return (
    <>
      <div className="res-head">
        <RunsButton tab={tab} />
      </div>
      <div className="empty">{children}</div>
    </>
  );
}

/** "Save as example" button for HTTP and gRPC responses; hidden on example tabs, while inflight, or for unfinished gRPC calls. */
export function SaveExampleButton({ tab, response }: { tab: RequestTab; response: HttpResponse | GrpcResult }) {
  const openModal = useStore((s) => s.openModal);
  if (tab.example || tab.inflightId) return null;
  if ("callId" in response && !response.end) return null;
  return (
    <button
      type="button"
      className="icon-btn"
      title="Save as example"
      aria-label="Save as example"
      onClick={() => openModal({ kind: "example", request: useStore.getState().effectiveRequest(tab.id), response, target: tab.savedRef })}
    >
      <BookmarkPlus {...ico} />
    </button>
  );
}

/** The pre-request script failed, so nothing went out: its error and console. `status` says what didn't happen. */
export function ScriptBlocked({ run, tabId, status }: { run: ScriptRun; tabId: string; status: string }) {
  return (
    <>
      <nav className="subtabs" aria-label="Response">
        <span className="meta">
          <span className="fail">{status}</span>
          <span className="dim">pre-request script failed</span>
        </span>
      </nav>
      <div className="res-body">
        <ScriptFail run={run} tabId={tabId} />
        <ConsoleList run={run} />
      </div>
    </>
  );
}

export const openScript = ({ tabId, src }: { tabId: string; src: "pre" | "post" }) => useStore.getState().openSection(tabId, "scripts", { phase: src });

/** The error that stopped a script, with a way back to it. */
export function ScriptFail({ run, tabId }: { run: ScriptRun; tabId: string }) {
  const sendTab = useStore((s) => s.sendTab);
  const openSettings = useStore((s) => s.openSettings);
  // a gRPC method is invoked, not sent
  const grpc = useStore((s) => s.tabs.some((t) => t.id === tabId && "request" in t && t.request.method === "GRPC"));
  const f = run.failed;
  if (!f) return null;
  // a collection's or folder's script: its settings tab has the editor
  const where = f.from ? ` in ${f.from.name}` : "";
  return (
    <div className="script-fail" role="alert">
      <strong>
        <TriangleAlert {...ico} />
        {f.src === "pre"
          ? `Pre-request script${where} failed. ${grpc ? "The method was not called." : "The request was not sent."}`
          : `Post-response script${where} failed.`}
      </strong>
      <span className="msg">
        {f.name}: {f.message}
        {f.line ? ` · line ${f.line}` : ""}
      </span>
      <div className="acts">
        {f.from ? (
          <button type="button" className="link" onClick={() => openSettings(settingsRefOfScript(f.from!))}>
            Open {f.from.name} settings
          </button>
        ) : (
          <button type="button" className="link" onClick={() => openScript({ tabId, src: f.src })}>
            {f.line ? `Go to line ${f.line}` : "Open script"}
          </button>
        )}
        {f.src === "pre" && (
          <button type="button" className="link" onClick={() => sendTab(tabId, { skipScripts: true })}>
            {grpc ? "Invoke without scripts" : "Send without scripts"}
          </button>
        )}
      </div>
    </div>
  );
}

export function ConsoleList({ run }: { run?: ScriptRun }) {
  const logs = run?.logs ?? [];
  if (!logs.length) return <p className="tests-none">Nothing logged. <code>console.log</code> output and variable changes show here.</p>;
  return (
    <div className="console" role="log">
      {logs.map((l, i) => (
        <div key={i} className={`crow ${l.level}`}>
          <span className="src" title={l.from ? `Written by ${l.from}’s script` : undefined}>
            {l.src === "pre" ? "Pre" : "Post"}
            {l.from ? ` · ${l.from}` : ""}
          </span>
          <span className="msg">{l.text}</span>
        </div>
      ))}
    </div>
  );
}

/** "3 errors": GraphQL errors ride on 200 OK, so the count sits beside the status (or on an event's row). */
export function GqlErrCount({ n }: { n: number }) {
  return <span className="gql-err">{plural(n, "error")}</span>;
}

/** At most this many GraphQL errors listed above the body; the body has them all. */
const MAX_GQL_ERRORS = 5;

export function GqlErrorList({ errors, tabId, canJump }: { errors: GqlError[]; tabId: string; canJump: boolean }) {
  const jump = (line: number) => useStore.getState().openSection(tabId, "query", { line });
  return (
    <div className="gql-errors" role="list" aria-label="GraphQL errors">
      {errors.slice(0, MAX_GQL_ERRORS).map((e, i) => (
        <div key={i} className="gql-erow" role="listitem">
          <CircleX {...ico} />
          <span>
            <span className="msg">{e.message}</span>
            {e.path && <span className="path">{e.path}</span>}
            {e.code && <span className="code-tag">{e.code}</span>}
          </span>
          {e.line && canJump ? (
            <button type="button" className="link" onClick={() => jump(e.line!)}>
              Line {e.line}
            </button>
          ) : (
            <span />
          )}
        </div>
      ))}
      {errors.length > MAX_GQL_ERRORS && <span className="gql-more">and {errors.length - MAX_GQL_ERRORS} more in the body</span>}
    </div>
  );
}

/** The upgrade request and the server's answer, header by header. */
export function Handshake({ w }: { w: WsResult }) {
  const hs = w.handshake!;
  const ok = hs.status === 101;
  const target = (() => {
    try {
      const u = new URL(w.url);
      return `${u.pathname}${u.search}`;
    } catch {
      return w.url;
    }
  })();
  const sio = w.sio;
  return (
    <div className="res-body">
      <div className="hs">
        {sio?.engine && (
          <div>
            <h4>Engine.IO open</h4>
            <dl>
              <Pair k="sid" v={sio.engine.sid} />
              <Pair k="upgrades" v={JSON.stringify(sio.engine.upgrades)} />
              <Pair k="pingInterval" v={String(sio.engine.pingInterval)} />
              <Pair k="pingTimeout" v={String(sio.engine.pingTimeout)} />
              {sio.engine.maxPayload !== undefined && <Pair k="maxPayload" v={String(sio.engine.maxPayload)} />}
            </dl>
          </div>
        )}
        {sio && !w.refused && (
          <div>
            <h4>
              Namespace {sio.namespace}{" "}
              {sio.error ? <span className="fail">refused</span> : sio.joinedMs !== undefined ? <span className="ok">joined</span> : null}
            </h4>
            <dl>
              {sio.sid && <Pair k="sid" v={sio.sid} />}
              <Pair k="auth sent" v={sio.eio === 3 ? "none (Socket.IO 2)" : (sio.auth ?? "none")} />
              {sio.error && <Pair k="error" v={sio.error.message} />}
            </dl>
          </div>
        )}
        <div>
          <h4>{sio ? "Upgrade request" : "Request"}</h4>
          <dl>
            <dt>GET</dt>
            <dd>{target} HTTP/1.1</dd>
            {hs.requestHeaders.map((h, i) => (
              <Pair key={i} k={h.key} v={h.value} />
            ))}
          </dl>
        </div>
        <div>
          <h4>
            Response{" "}
            <span className={ok ? "ok" : "fail"}>
              {hs.status} {hs.statusText}
            </span>
          </h4>
          {hs.responseHeaders.length === 0 ? (
            <p className="muted">No headers</p>
          ) : (
            <dl>
              {hs.responseHeaders.map((h, i) => (
                <Pair key={i} k={h.key} v={h.value} />
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}

function Pair({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

/** The server answered the upgrade with plain HTTP: its status and body stand in for the stream. */
export function Refused({ tab, w, onHandshake }: { tab: RequestTab; w: WsResult; onHandshake: () => void }) {
  const hs = w.handshake!;
  const auth = hs.status === 401 || hs.status === 403;
  return (
    <div className="res-body">
      <div className="ws-fail" role="alert">
        <strong>
          <TriangleAlert {...ico} />
          {w.sio ? "The server refused the WebSocket upgrade" : "The server refused the upgrade"}
        </strong>
        <span className="msg">
          HTTP {hs.status} {hs.statusText} · expected 101 Switching Protocols
        </span>
        {hs.body && <span className="msg ws-fail-body">{hs.body}</span>}
        <div className="acts">
          {auth && !tab.example ? <span className="muted">Check the Auth tab.</span> : w.sio && <span className="muted">{refusedHint(hs.body)}</span>}
          <button type="button" className="link" onClick={onHandshake}>
            See handshake
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The Tests tab: one row per pm.test and Assert row. `grpc` drops what a gRPC request has not got (the Assert tab).
 */
export function TestsView({ run, tab, grpc }: { run?: ScriptRun; tab: RequestTab; grpc?: boolean }) {
  const tabId = tab.id;
  const [show, setShow] = useState<"all" | "passed" | "failed">("all");
  const tests = run?.tests ?? [];
  const passed = tests.filter((t) => t.passed).length;
  const rows = tests.filter((t) => show === "all" || (show === "passed") === t.passed);
  // both kinds in one list: a chip says which each row is
  const mixed = tests.some((t) => t.assert) && tests.some((t) => !t.assert);
  const fail = run?.failed?.src === "post" ? <ScriptFail run={run} tabId={tabId} /> : null;
  const off = useStore((s) => s.settings.runScripts === false);
  const openModal = useStore((s) => s.openModal);
  if (!tests.length && off && !tab.request.assertions?.some((x) => x.enabled))
    return (
      <div className="empty">
        <strong>Scripts are off</strong>
        <span>This request has scripts, but Settings › Requests keeps them from running.</span>
        <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "requests" })}>
          Open Settings
        </button>
      </div>
    );
  if (!tests.length)
    return (
      <>
        {fail}
        <div className="empty">
          <strong>No tests ran</strong>
          {grpc ? (
            <span>
              Add <code>pm.test</code> to the post-response script to check the call every time it ends.
            </span>
          ) : (
            <>
              <span>
                Add a check in the Assert tab, or <code>pm.test</code> to the post-response script, to check the response on every send.
              </span>
              <button type="button" className="link" onClick={() => useStore.getState().openSection(tabId, "assert")}>
                Open the Assert tab
              </button>
            </>
          )}
          <button type="button" className="link" onClick={() => openScript({ tabId, src: "post" })}>
            Open the post-response script
          </button>
        </div>
      </>
    );
  return (
    <>
      <div className="res-tools">
        <div className="seg" role="group" aria-label="Show">
          {(
            [
              ["all", "All", tests.length],
              ["passed", "Passed", passed],
              ["failed", "Failed", tests.length - passed],
            ] as const
          ).map(([k, label, n]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>
              {label}
              <span className="c">{n}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="res-body">
        {fail}
        <div className="tests">
          {rows.map((t, i) => {
            const row = t.assert ? (tab.request.assertions?.findIndex((a) => a.id === t.assert) ?? -1) + 1 : 0;
            return (
              <div key={i} className={`trow ${t.passed ? "pass" : "fail"}`}>
                {t.passed ? <CircleCheck {...ico} /> : <CircleX {...ico} />}
                <span className="name">
                  {mixed && <span className="src">{t.assert ? "Assert" : "Script"}</span>}
                  {t.assert ? withCode(t.name) : t.name}
                </span>
                <span className="where">
                  {row > 0 ? (
                    <button type="button" className="link" onClick={() => useStore.getState().openSection(tabId, "assert")}>
                      row {row}
                    </button>
                  ) : (
                    [t.from, t.skipped ? "skipped" : !t.passed && t.line ? `line ${t.line}` : ""].filter(Boolean).join(" · ")
                  )}
                </span>
                {!t.passed && t.error && <span className="why">{t.error}</span>}
              </div>
            );
          })}
          {!rows.length && <p className="tests-none">No {show} tests.</p>}
        </div>
      </div>
    </>
  );
}

/** An assertion's name, its `backticked` parts as code. */
function withCode(name: string) {
  return name.split("`").map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));
}

/** The Console tab: what the scripts logged, with Copy and Clear. */
export function ConsoleView({ run, tabId }: { run?: ScriptRun; tabId: string }) {
  const clear = useStore((s) => s.clearScriptLogs);
  const logs = run?.logs ?? [];
  const copy = () => copyText(logs.map((l) => `[${l.src}${l.from ? ` ${l.from}` : ""}] ${l.text}`).join("\n"), "Console copied");
  return (
    <>
      <div className="res-tools">
        <span className="push" />
        <button type="button" className="icon-btn" title="Copy console" aria-label="Copy console" disabled={!logs.length} onClick={copy}>
          <Copy {...ico} />
        </button>
        <button type="button" className="icon-btn" title="Clear console" aria-label="Clear console" disabled={!logs.length} onClick={() => clear(tabId)}>
          <Trash2 {...ico} />
        </button>
      </div>
      <div className="res-body">
        <ConsoleList run={run} />
      </div>
    </>
  );
}
