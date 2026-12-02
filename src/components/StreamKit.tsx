import "./StreamKit.css";
import type { ReactNode } from "react";
import type { RequestTab, ScriptRun, WsResult } from "../types";
import { useStore } from "../store";
import { plural } from "../lib/text";
import { refusedHint } from "../lib/sio";
import { settingsRefOfScript } from "../lib/inherit";
import type { GqlError } from "../lib/graphql";
import { RunsButton } from "./Runs";
import { CircleX, TriangleAlert, ico } from "./Icon";

// The pieces every response pane shares: the pane itself, its waiting, failed and idle states, a script's failure
// and console, GraphQL errors, and a socket's handshake. Kept here so the panes don't import each other's internals.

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
  const f = run.failed;
  if (!f) return null;
  // a collection's or folder's script: its settings tab has the editor
  const where = f.from ? ` in ${f.from.name}` : "";
  return (
    <div className="script-fail" role="alert">
      <strong>
        <TriangleAlert {...ico} />
        {f.src === "pre" ? `Pre-request script${where} failed. The request was not sent.` : `Post-response script${where} failed.`}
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
            Send without scripts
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
