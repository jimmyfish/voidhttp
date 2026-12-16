import "./StreamKit.css";
import { useState, type ReactNode } from "react";
import type { RequestTab, ScriptRun, WsMessage, WsResult } from "../types";
import { useStore } from "../store";
import { plural } from "../lib/text";
import { highlightLines } from "../lib/highlight";
import { duration, seconds } from "../lib/time";
import { parseMaybe } from "../lib/ws";
import { b64ToHex } from "../lib/kafka";
import { refusedHint } from "../lib/sio";
import { settingsRefOfScript } from "../lib/inherit";
import { copyText } from "../lib/clipboard";
import type { GqlError } from "../lib/graphql";
import { RunBanner, RunsButton } from "./Runs";
import { useDismiss } from "./useDismiss";
import { FoldingCode } from "./useCodeFold";
import { Check, ChevronDown, CircleCheck, CircleX, Copy, CornerDownLeft, ListFilter, Pause, Play, Plug, Trash2, TriangleAlert, ico } from "./Icon";

// The pieces every response pane shares: the pane itself, its waiting, failed and idle states, a stream's subtabs and
// status, a script's failure and console, GraphQL errors, a socket's handshake, and the message list's toolbar, rows
// and lines. Kept here so the panes don't import each other's internals.

/** The response pane: grows against the request pane by `grow`. */
export function ResponseShell({ grow, children }: { grow: number; children: ReactNode }) {
  return (
    <section className="response" style={{ flexGrow: grow }} aria-label="Response">
      {children}
    </section>
  );
}

/** One subtab of a stream's response; `count` shows beside its name when above 0. */
export type SubTab<S extends string> = { id: S; label: string; count?: number; disabled?: boolean };

/**
 * A stream's response once it has started (WebSocket, MQTT, Kafka, Pub/Sub, a GraphQL subscription): the run banner
 * when it came from history, the subtabs, the status line and the runs menu, then `children`, the view for `sub`.
 * Render the pane that holds `sub` under `key={connId}`, so a new connection starts on its first tab.
 */
export function StreamResponse<S extends string>({
  tab,
  grow,
  hint,
  tabs,
  sub,
  onSub,
  status,
  live,
  children,
}: {
  tab: RequestTab;
  grow: number;
  /** the run banner's hint: how to run it again */
  hint: string;
  tabs: SubTab<S>[];
  sub: S;
  onSub: (s: S) => void;
  status: ReactNode;
  live: boolean;
  children: ReactNode;
}) {
  return (
    <ResponseShell grow={grow}>
      {tab.fromHistory && <RunBanner tab={tab} hint={hint} />}
      <nav className="subtabs" aria-label="Response">
        {tabs.map((t) => (
          <button key={t.id} type="button" className="subtab" aria-pressed={sub === t.id} disabled={t.disabled} onClick={() => onSub(t.id)}>
            {t.label} {!!t.count && <span className="n">{t.count}</span>}
          </button>
        ))}
        {status}
        {!live && <RunsButton tab={tab} />}
      </nav>
      {children}
    </ResponseShell>
  );
}

/** The status line's state while connected: the live dot and what it is doing ("Connected", "Reading"). */
export function LiveTag({ children }: { children: ReactNode }) {
  return (
    <span className="live">
      <span className="live-dot" aria-hidden="true" />
      {children}
    </span>
  );
}

/** The status line of a connect that failed: how it failed, and after how long. */
export function FailedStatus({ label, ms }: { label: string; ms: number }) {
  return (
    <span className="meta">
      <span className="fail">{label}</span>
      <span className="dim">{duration(ms)}</span>
    </span>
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

// ---------- message lists ----------

/** 12345 → "12 345": counts in the list and the topic tables. */
export const num = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");

/** Copies the listed items as JSON and says how many: "3 messages copied". `one` names one item. */
export const copyJson = (items: unknown[], one: string) => copyText(JSON.stringify(items, null, 2), `${plural(items.length, one)} copied`);

/** The toolbar's Copy (as JSON) and Clear buttons. `noun` names what Copy takes ("messages"); `clearLabel` says what Clear does. */
export function CopyClear({
  noun,
  canCopy,
  onCopy,
  clearLabel,
  canClear,
  onClear,
}: {
  noun: string;
  canCopy: boolean;
  onCopy: () => void;
  clearLabel: string;
  canClear: boolean;
  onClear: () => void;
}) {
  return (
    <>
      <button type="button" className="icon-btn" title={`Copy ${noun} as JSON`} aria-label={`Copy ${noun}`} disabled={!canCopy} onClick={onCopy}>
        <Copy {...ico} />
      </button>
      <button type="button" className="icon-btn" title={clearLabel} aria-label={clearLabel} disabled={!canClear} onClick={onClear}>
        <Trash2 {...ico} />
      </button>
    </>
  );
}

/** A line of the stream's own (connected, joined, subscribed, a pull): an icon, its time (`at` ms in), what happened. */
export function SysLine({
  icon = <Plug {...ico} />,
  at,
  tone,
  title,
  children,
}: {
  icon?: ReactNode;
  at?: number;
  tone?: "ok" | "warn";
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={tone ? `smsg-sys ${tone}` : "smsg-sys"}>
      {icon}
      <span className="t">{at !== undefined && seconds(at)}</span>
      <span className="s" title={title}>
        {children}
      </span>
    </div>
  );
}

/** A line in the list that isn't a message: still listening (a spinner), paused, or waiting for an ack. */
export function WaitLine({ kind, children }: { kind?: "ack" | "paused"; children: ReactNode }) {
  return (
    <div className={kind === "ack" ? "smsg-wait ack-wait" : kind === "paused" ? "smsg-wait paused" : "smsg-wait"} role={kind === "ack" ? "status" : undefined}>
      {kind === "paused" ? <Pause {...ico} /> : <span className="spinner" />}
      {children}
    </div>
  );
}

/** How the stream ended: its tag, what happened (`title` the full reason), and a way to start again. */
export function EndLine({ tag, text, title, again, againLabel = "Reconnect" }: { tag: ReactNode; text: ReactNode; title?: string; again?: () => void; againLabel?: string }) {
  return (
    <div className="smsg-end" role="status">
      {tag}
      <span className="end-text" title={title}>
        {text}
      </span>
      {again && (
        <button type="button" className="link" onClick={again}>
          {againLabel}
        </button>
      )}
    </div>
  );
}

/** Which way the listed messages went. */
export type Dir = "all" | "in" | "out";

/** All / received / sent: the list's direction switch. The labels name the two ways for the protocol. */
export function DirFilter({ show, onChange, inLabel, outLabel }: { show: Dir; onChange: (d: Dir) => void; inLabel: string; outLabel: string }) {
  return (
    <div className="seg" role="group" aria-label="Show">
      {(
        [
          ["all", "All"],
          ["in", inLabel],
          ["out", outLabel],
        ] as [Dir, string][]
      ).map(([v, label]) => (
        <button key={v} type="button" aria-pressed={show === v} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** The toolbar's Pause / Resume button while the list is live. */
export function PauseToggle({
  paused,
  onChange,
  pauseTitle = "Pause reading",
  resumeTitle = "Resume reading",
}: {
  paused: boolean;
  onChange: (paused: boolean) => void;
  pauseTitle?: string;
  resumeTitle?: string;
}) {
  return paused ? (
    <button type="button" className="icon-btn" title={resumeTitle} aria-label="Resume" onClick={() => onChange(false)}>
      <Play {...ico} />
    </button>
  ) : (
    <button type="button" className="icon-btn" title={pauseTitle} aria-label="Pause" onClick={() => onChange(true)}>
      <Pause {...ico} />
    </button>
  );
}

/**
 * A toolbar menu that picks which names the list shows (Socket.IO events, MQTT topics, Kafka partitions).
 * `only` null shows them all. With `exact`, a set that still holds names no longer listed stays a set
 * when every listed one is ticked again, instead of going back to all.
 */
export function FilterMenu<K extends string | number>({
  label,
  items,
  only,
  onChange,
  allLabel,
  note,
  disabled,
  exact,
}: {
  label: string;
  items: { key: K; name: ReactNode; count?: ReactNode }[];
  only: Set<K> | null;
  onChange: (s: Set<K> | null) => void;
  allLabel: string;
  note: string;
  disabled?: boolean;
  exact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const keys = items.map((x) => x.key);
  const toggle = (k: K) => {
    const next = new Set(only ?? keys);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    onChange((!exact || next.size === keys.length) && keys.every((x) => next.has(x)) ? null : next);
  };
  const shown = only ? keys.filter((k) => only.has(k)).length : keys.length;
  return (
    <div className="ev-filter-wrap" ref={ref}>
      <button type="button" className="ev-filter" aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}>
        <ListFilter {...ico} />
        {only ? (
          <span className="on">
            {label}: {shown} of {keys.length}
          </span>
        ) : (
          `${label}: all`
        )}
        <ChevronDown {...ico} />
      </button>
      {open && (
        <div className="menu ev-menu" role="menu" aria-label={`${label} to show`}>
          {items.map(({ key, name, count }) => {
            const on = !only || only.has(key);
            return (
              <button key={key} type="button" role="menuitemcheckbox" aria-checked={on} onClick={() => toggle(key)}>
                {on ? <Check {...ico} /> : <span className="tick-gap" />}
                <code>{name}</code>
                <span className="cnt">{count}</span>
              </button>
            );
          })}
          {items.length > 0 && <hr />}
          <button type="button" role="menuitem" disabled={!only} onClick={() => onChange(null)}>
            <span className="tick-gap" />
            {allLabel}
          </button>
          <p className="menu-note">{note}</p>
        </div>
      )}
    </div>
  );
}

/** What an opened message shows: highlighted JSON (html), a hex dump, or plain text. */
export type MsgBodyContent = { html: string } | { hex: string } | { text: string };

/** A payload opened: pretty, highlighted JSON when it is an object or array, else its text. */
export function jsonBody(data: string): MsgBodyContent {
  const p = parseMaybe(data);
  return typeof p === "string" ? { text: data } : { html: highlightLines(JSON.stringify(p, null, 2), true) };
}

/** An opened message's body. `empty` stands in for text that is empty. */
export function MsgBody({ body, empty }: { body: MsgBodyContent; empty?: ReactNode }) {
  if ("html" in body) return <FoldingCode html={body.html} />;
  if ("hex" in body) return <pre className="hex">{body.hex}</pre>;
  return <pre className="code ws-text">{body.text || empty}</pre>;
}

/** A record's headers (Kafka) or attributes (Pub/Sub), one per line, a binary value as hex. */
export function HeaderRows({ headers }: { headers: NonNullable<WsMessage["headers"]> }) {
  return (
    <>
      {headers.map((h, i) => (
        <span key={i} className="hrow">
          <span className="hk">{h.key}:</span> {h.bin ? `${b64ToHex(h.value)} (hex)` : h.value}
        </span>
      ))}
    </>
  );
}

/** The answer to a publish or produce, under the message it answers. A failed one shows its error instead of `children`. */
export function AckRow({ n, m, children }: { n: number; m: WsMessage; children: ReactNode }) {
  return (
    <div className={`smsg ack${m.error ? " ack-fail" : ""}`} role="status">
      <CornerDownLeft {...ico} />
      <span className="n">{n}</span>
      <span className="t">{seconds(m.atMs)}</span>
      <span className="p">
        {m.error ? (
          <>
            <span className="ack-tag">failed</span>
            {m.error}
          </>
        ) : (
          children
        )}
      </span>
    </div>
  );
}
