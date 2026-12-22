import "./StreamKit.css";
import { Fragment, useState, type ReactNode } from "react";
import type { RequestTab, WsMessage } from "../types";
import { plural } from "../lib/text";
import { highlightLines } from "../lib/highlight";
import { duration, seconds } from "../lib/time";
import { parseMaybe } from "../lib/ws";
import { b64ToHex } from "../lib/kafka";
import { copyText } from "../lib/clipboard";
import { RunBanner, RunsButton } from "./Runs";
import { useDismiss } from "./useDismiss";
import { FoldingCode } from "./useCodeFold";
import type { useStickToBottom } from "./useStream";
import { FailBox, Idle, Pending, ResponseShell } from "./ResponseKit";
import { Check, ChevronDown, Copy, CornerDownLeft, ListFilter, Pause, Play, Plug, Trash2, ico } from "./Icon";

export {
  ConsoleList,
  ConsoleView,
  FailBox,
  FailConsole,
  GqlErrCount,
  GqlErrorList,
  Handshake,
  Idle,
  Pending,
  Refused,
  ResponseShell,
  SaveExampleButton,
  ScriptBlocked,
  ScriptFail,
  TestsView,
  openScript,
} from "./ResponseKit";

// Live-stream response primitives: outer guard, subtab shell, status tags, filter menus, list shell and expandable rows.

/**
 * The 4-state outer guard shared by live-stream response panes:
 * error -> idle (no session) -> pending (connecting / not ready) -> active connection keyed by `connId`.
 */
export function StreamGuard({
  tab,
  grow,
  hasSession,
  ready,
  connId,
  idle,
  pendingLabel,
  inflightLabel,
  errorTitle = "Could not connect",
  children,
}: {
  tab: RequestTab;
  grow: number;
  hasSession: boolean;
  ready: boolean;
  connId?: string;
  idle: ReactNode;
  pendingLabel: string;
  /** When `!hasSession` but `tab.inflightId` is set, show Pending instead of Idle. */
  inflightLabel?: string;
  errorTitle?: string;
  children: ReactNode;
}) {
  if (tab.error)
    return (
      <ResponseShell grow={grow}>
        <FailBox title={errorTitle} msg={tab.error} />
      </ResponseShell>
    );
  if (!hasSession) {
    if (inflightLabel && tab.inflightId)
      return (
        <ResponseShell grow={grow}>
          <Pending label={inflightLabel} />
        </ResponseShell>
      );
    return (
      <ResponseShell grow={grow}>
        <Idle tab={tab}>{idle}</Idle>
      </ResponseShell>
    );
  }
  if (!ready)
    return (
      <ResponseShell grow={grow}>
        <Pending label={pendingLabel} />
      </ResponseShell>
    );
  return <Fragment key={connId}>{children}</Fragment>;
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

// ---------- message lists ----------

/** 12345 → "12 345": counts in the list and the topic tables. */
export const num = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");

/** Copies the listed items as JSON and says how many: "3 messages copied". `one` names one item. */
export const copyJson = (items: unknown[], one: string) => copyText(JSON.stringify(items, null, 2), `${plural(items.length, one)} copied`);

/** Shared `.res-tools` + `.res-body > .stream` shell with optional dropped-count banner. */
export function StreamList({
  tools,
  stick,
  head,
  dropped,
  droppedNoun = "messages",
  formatDropped,
  children,
  tail,
}: {
  tools: ReactNode;
  stick: ReturnType<typeof useStickToBottom>;
  head?: ReactNode;
  dropped?: number;
  droppedNoun?: string;
  formatDropped?: boolean;
  children: ReactNode;
  tail?: ReactNode;
}) {
  return (
    <>
      <div className="res-tools">{tools}</div>
      <div className="res-body">
        <div className="stream" {...stick}>
          {head}
          {(dropped ?? 0) > 0 && (
            <div className="smsg-wait">
              {formatDropped ? num(dropped!) : dropped} earlier {droppedNoun} not kept
            </div>
          )}
          {children}
          {tail}
        </div>
      </div>
    </>
  );
}

/** Shared expandable stream message row (`.smsg` button + `.smsg-open` panel). */
export function StreamRow({
  rowClass,
  icon,
  n,
  atMs,
  ariaLabel,
  title,
  open,
  onToggle,
  preview,
  detail,
}: {
  rowClass: string;
  icon: ReactNode;
  n?: number;
  atMs: number;
  ariaLabel: string;
  title?: string;
  open: boolean;
  onToggle: () => void;
  preview: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <>
      <button type="button" className={`smsg ${rowClass}`} aria-expanded={open} aria-label={ariaLabel} title={title} onClick={onToggle}>
        {icon}
        <span className="n">{n ?? ""}</span>
        <span className="t">{seconds(atMs)}</span>
        <span className="p">{preview}</span>
      </button>
      {open && detail && <div className="smsg-open">{detail}</div>}
    </>
  );
}

/** The toolbar's Copy (as JSON) and Clear buttons. `noun` names what Copy takes ("messages"); `clearLabel` says what Clear does. */
export function CopyClear({
  noun,
  canCopy,
  onCopy,
  clearLabel,
  canClear,
  onClear,
  hideClear,
}: {
  noun: string;
  canCopy: boolean;
  onCopy: () => void;
  clearLabel: string;
  canClear: boolean;
  onClear: () => void;
  hideClear?: boolean;
}) {
  return (
    <>
      <button type="button" className="icon-btn" title={`Copy ${noun} as JSON`} aria-label={`Copy ${noun}`} disabled={!canCopy} onClick={onCopy}>
        <Copy {...ico} />
      </button>
      {!hideClear && (
        <button type="button" className="icon-btn" title={clearLabel} aria-label={clearLabel} disabled={!canClear} onClick={onClear}>
          <Trash2 {...ico} />
        </button>
      )}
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
