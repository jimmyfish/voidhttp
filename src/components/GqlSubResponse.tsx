import "./GqlSubResponse.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Tab, WsClose, WsMessage, WsResult } from "../types";
import { formatBytes } from "../lib/model";
import { highlightLines } from "../lib/highlight";
import { CLOSE_NAMES, closeOk } from "../lib/ws";
import { GQL_CLOSE_NAMES, eventPayload, framePayload, frameType, isEventType, subProtocol, wsAddress } from "../lib/gqlSub";
import { resolve } from "../lib/vars";
import { isSecretKey } from "../lib/mask";
import { subscribing, useStore } from "../store";
import { LayoutSwitch } from "./LayoutSwitch";
import { RunBanner, RunsButton } from "./Runs";
import { Handshake, Refused, duration, pretty, seconds } from "./WsResponse";
import { ConsoleList, GqlErrorList, ScriptFail } from "./ResponsePane";
import { OPEN_GQL_SECTION, type OpenGqlSection } from "./GqlPane";
import { ArrowDown, ArrowUp, Copy, Plug, Radio, Trash2, TriangleAlert, ico, icoLg } from "./Icon";

type Sub = "events" | "handshake" | "console";
type Show = "events" | "all";

const closeLabel = (c: Pick<WsClose, "code">) => `${c.code} ${GQL_CLOSE_NAMES[c.code] ?? CLOSE_NAMES[c.code] ?? ""}`.trim();
const plural = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
/** connection_init's payload for the error box: secret-looking values hidden, a scheme like "Bearer" kept. */
function maskedPayload(text: string): string {
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return text;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const scheme = typeof x === "string" ? /^(bearer|basic|token)\s+/i.exec(x)?.[0] : undefined;
      out[k] = typeof x === "string" && (isSecretKey(k) || scheme) ? `${scheme ?? ""}••••••••` : x;
    }
    return JSON.stringify(out);
  } catch {
    return text;
  }
}
const openSection = (detail: OpenGqlSection) => window.dispatchEvent(new CustomEvent(OPEN_GQL_SECTION, { detail }));

/** One message with what the list needs: its protocol type and, for an event, its number. */
interface Row {
  m: WsMessage;
  /** index in w.messages */
  i: number;
  type?: string;
  /** events only: 1, 2, 3 … */
  n?: number;
}

function rowsOf(w: WsResult): Row[] {
  let n = 0;
  return w.messages.map((m, i) => {
    const type = m.kind === "text" ? frameType(m.data) : undefined;
    return { m, i, type, ...(m.dir === "in" && isEventType(type) && { n: ++n }) };
  });
}

/** The response side of a GraphQL subscription: its events as they stream, the handshake, and the pre-request script's console. */
export function GqlSubResponsePane({ tab, grow }: { tab: Tab; grow: number }) {
  const [sub, setSub] = useState<Sub>("events");
  const scopeFor = useStore((s) => s.scopeFor);
  const w = tab.ws?.gql ? tab.ws : undefined;
  const run = tab.scripts;
  // a new subscription starts on its events
  useEffect(() => setSub("events"), [w?.connId]);

  const shell = (children: React.ReactNode) => (
    <section className="response" style={{ flexGrow: grow }} aria-label="Response">
      {children}
    </section>
  );

  if (!w && run?.failed?.src === "pre")
    return shell(
      <>
        <nav className="subtabs" aria-label="Response">
          <span className="meta">
            <span className="fail">Not subscribed</span>
            <span className="dim">pre-request script failed</span>
          </span>
          <LayoutSwitch />
        </nav>
        <div className="res-body">
          <ScriptFail run={run} tabId={tab.id} />
          <ConsoleList run={run} />
        </div>
      </>,
    );
  if (tab.error)
    return shell(
      <>
        <div className="res-head">
          <LayoutSwitch />
        </div>
        <div className="error-box" role="alert">
          <strong>Could not connect</strong>
          <span className="msg">{tab.error}</span>
        </div>
      </>,
    );
  if (!w) {
    if (tab.inflightId)
      return shell(
        <>
          <div className="res-head">
            <LayoutSwitch />
          </div>
          <div className="empty" role="status">
            <div className="spinner" />
            <span>Subscribing…</span>
          </div>
        </>,
      );
    const def = tab.request.gql;
    const where = resolve(def?.sub?.url?.trim() || wsAddress(tab.request.url), scopeFor(tab.id)).trim();
    const op = def?.operation;
    return shell(
      <>
        <div className="res-head">
          <RunsButton tab={tab} />
          <LayoutSwitch />
        </div>
        <div className="empty">
          <Radio {...icoLg} />
          <strong>Not subscribed</strong>
          <span>
            Subscribe opens a WebSocket{where && <> to <code>{wsAddress(where)}</code></>} and starts {op ? <code>{op}</code> : "the subscription"}. Events show up here as
            the server sends them.
          </span>
        </div>
      </>,
    );
  }
  if (!w.handshake)
    return shell(
      <>
        <div className="res-head">
          <LayoutSwitch />
        </div>
        <div className="empty" role="status">
          <div className="spinner" />
          <span>Connecting…</span>
        </div>
      </>,
    );

  const live = subscribing(tab);
  const gql = w.gql!;
  const events = w.messages.filter((m) => m.dir === "in" && isEventType(frameType(m.data))).length;
  // the server closed before connection_ack (or never sent one): its verdict on connection_init
  const initFailed = !w.refused && !gql.errors && gql.ackMs === undefined && (!!gql.ackTimeoutMs || (!!w.close && w.close.by !== "client"));
  const logs = !!run?.logs.length;
  return shell(
    <>
      {tab.fromHistory && <RunBanner tab={tab} hint="Subscribe to run it again" />}
      <nav className="subtabs" aria-label="Response">
        <button type="button" className="subtab" aria-pressed={sub === "events"} onClick={() => setSub("events")}>
          Events {events > 0 && <span className="n">{events}</span>}
        </button>
        <button type="button" className="subtab" aria-pressed={sub === "handshake"} onClick={() => setSub("handshake")}>
          Handshake
        </button>
        {logs && (
          <button type="button" className="subtab" aria-pressed={sub === "console"} onClick={() => setSub("console")}>
            Console
          </button>
        )}
        <StatusLine w={w} live={live} events={events} />
        {!live && <RunsButton tab={tab} />}
        <LayoutSwitch />
      </nav>
      {sub === "handshake" ? (
        <Handshake w={w} />
      ) : sub === "console" && logs ? (
        <div className="res-body">
          <ConsoleList run={run} />
        </div>
      ) : w.refused ? (
        <Refused tab={tab} w={w} onHandshake={() => setSub("handshake")} />
      ) : initFailed ? (
        <InitFailed tab={tab} w={w} onHandshake={() => setSub("handshake")} />
      ) : (
        <>
          {gql.errors && gql.errors.length > 0 && <GqlErrorList errors={gql.errors} tabId={tab.id} canJump={!tab.example} />}
          <EventList tab={tab} w={w} live={live} />
        </>
      )}
    </>,
  );
}

function StatusLine({ w, live, events }: { w: WsResult; live: boolean; events: number }) {
  const [, tick] = useState(0);
  // the time subscribed counts up while live
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [live]);
  const hs = w.handshake!;
  const gql = w.gql!;
  const size = w.messages.reduce((n, m) => n + m.size, 0);
  const openFor = w.close ? w.close.elapsedMs : Date.now() - w.startedAt - hs.elapsedMs;
  const errors = gql.errors?.length ?? 0;
  const state = w.refused ? (
    <span className="fail">
      {hs.status} {hs.statusText}
    </span>
  ) : gql.ackTimeoutMs ? (
    <span className="fail">No connection_ack</span>
  ) : errors ? (
    <span className="fail">Rejected</span>
  ) : gql.completed ? (
    <span className="ok">Complete</span>
  ) : w.close ? (
    w.close.by === "client" && gql.ackMs !== undefined ? (
      <span className="ok">Unsubscribed</span>
    ) : (
      <span className={closeOk(w.close) ? "ok" : "fail"}>{closeLabel(w.close)}</span>
    )
  ) : (
    <span className="live">
      <span className="live-dot" aria-hidden="true" />
      {gql.ackMs === undefined ? "Connecting" : "Subscribed"}
    </span>
  );
  return (
    <span className="meta">
      {state}
      {errors > 0 && <span className="gql-err">{plural(errors, "error")}</span>}
      <span className="dim">{duration(w.refused ? hs.elapsedMs : Math.max(0, openFor))}</span>
      {!w.refused && <span className="dim">{plural(events, "event")}</span>}
      {!w.refused && <span className="dim">{formatBytes(size)}</span>}
    </span>
  );
}

/** Events newest last (or every protocol message); click one to read it in full. */
function EventList({ tab, w, live }: { tab: Tab; w: WsResult; live: boolean }) {
  const notify = useStore((s) => s.notify);
  const clear = useStore((s) => s.clearSocketMessages);
  const subscribe = useStore((s) => s.sendTab);
  const [show, setShow] = useState<Show>("events");
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const gql = w.gql!;
  const hs = w.handshake!;

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [w.messages.length, w.close]);
  // a cleared list starts its numbers again; rows are keyed by message, so open ones close
  useEffect(() => setOpen(new Set()), [w.messages.length === 0]);

  const rows = useMemo(() => rowsOf(w), [w.messages]);
  const shown = show === "events" ? rows.filter((r) => r.n !== undefined) : rows;
  const events = rows.filter((r) => r.n !== undefined).length;
  const again = tab.example || live ? undefined : () => subscribe(tab.id);

  const copyAll = async () => {
    try {
      const out = shown.map(({ m, type }) =>
        show === "events"
          ? { atMs: m.atMs, ...JSON.parse(eventPayload(m.data).payload) }
          : { dir: m.dir === "in" ? "received" : "sent", atMs: m.atMs, ...(type ? { message: JSON.parse(m.data) } : { data: m.data }) },
      );
      await navigator.clipboard.writeText(JSON.stringify(out, null, 2));
      notify(show === "events" ? `${plural(out.length, "event")} copied` : `${plural(out.length, "message")} copied`);
    } catch (e) {
      notify(`Copy failed: ${e}`);
    }
  };
  const toggle = (i: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <>
      <div className="res-tools">
        <div className="seg" role="group" aria-label="Show">
          <button type="button" aria-pressed={show === "events"} onClick={() => setShow("events")}>
            Events
          </button>
          <button type="button" aria-pressed={show === "all"} onClick={() => setShow("all")}>
            All messages
          </button>
        </div>
        <span style={{ marginLeft: "auto" }} />
        <button
          type="button"
          className="icon-btn"
          title={show === "events" ? "Copy events as JSON" : "Copy messages as JSON"}
          aria-label={show === "events" ? "Copy events" : "Copy messages"}
          disabled={!shown.length}
          onClick={copyAll}
        >
          <Copy {...ico} />
        </button>
        <button type="button" className="icon-btn" title="Clear events" aria-label="Clear events" disabled={!w.messages.length} onClick={() => clear(tab.id)}>
          <Trash2 {...ico} />
        </button>
      </div>
      <div className="res-body">
        <div
          className="stream"
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
          }}
        >
          {show === "all" || gql.ackMs === undefined ? (
            <div className="smsg-sys ok">
              <Plug {...ico} />
              <span className="t">{seconds(0)}</span>
              <span className="s">
                Connected to <code>{w.url}</code> · {hs.status} {hs.statusText}
                {hs.protocol ? (
                  <>
                    {" "}
                    · <code>{hs.protocol}</code>
                  </>
                ) : (
                  ""
                )}
              </span>
            </div>
          ) : (
            <div className="smsg-sys ok">
              <Radio {...ico} />
              <span className="t">{seconds(gql.ackMs)}</span>
              <span className="s">
                Subscribed to <b>{gql.operation || "anonymous subscription"}</b> · <code>{w.url}</code> · {subProtocolLabel(gql.protocol)} · ack in {gql.ackMs} ms
              </span>
            </div>
          )}
          {(w.dropped ?? 0) > 0 && <div className="smsg-wait">{w.dropped} earlier messages not kept</div>}
          {shown.map((r) => (
            <EventRow key={r.i} r={r} all={show === "all"} open={open.has(r.i)} onToggle={() => toggle(r.i)} />
          ))}
          {live && (
            <div className="smsg-wait">
              <span className="spinner" />
              {gql.ackMs === undefined ? "Connected · waiting for connection_ack" : "Subscribed · waiting for events"}
            </div>
          )}
          {!live && <EndRow w={w} events={events} onAgain={again} />}
        </div>
      </div>
    </>
  );
}

const subProtocolLabel = (p: ReturnType<typeof subProtocol>) => (p === "legacy" ? "subscriptions-transport-ws" : "graphql-ws");

function EventRow({ r, all, open, onToggle }: { r: Row; all: boolean; open: boolean; onToggle: () => void }) {
  const { m, type, n } = r;
  const event = n !== undefined;
  const parsed = useMemo(() => (event ? eventPayload(m.data) : undefined), [event, m.data]);
  const body = useMemo(() => {
    if (!open) return null;
    // an event opens as its payload ({ data, errors }); any other message as itself
    const p = pretty(parsed ? parsed.payload : m.data);
    return p ? { html: highlightLines(p, true) } : { text: m.data };
  }, [open, parsed, m.data]);
  const errors = parsed?.errors.length ?? 0;
  const line = all ? (type ? framePayload(m.data) : m.data) : (parsed?.data ?? m.data);
  return (
    <>
      <button
        type="button"
        className={`smsg ${m.dir}${event ? "" : " proto"}${errors ? " has-err" : ""}`}
        aria-expanded={open}
        aria-label={event ? `Event ${n}` : `${m.dir === "in" ? "Received" : "Sent"} ${type ?? "message"}`}
        onClick={onToggle}
      >
        {m.dir === "in" ? <ArrowDown {...ico} /> : <ArrowUp {...ico} />}
        <span className="n">{n ?? ""}</span>
        <span className="t">{seconds(m.atMs)}</span>
        <span className="p">
          {all && type && <span className="ev">{type}</span>}
          {errors > 0 && <span className="gql-err">{plural(errors, "error")}</span>}
          {line}
        </span>
      </button>
      {body && (
        <div className="smsg-open">
          {"html" in body ? <pre className="code" dangerouslySetInnerHTML={{ __html: body.html! }} /> : <pre className="code ws-text">{body.text}</pre>}
        </div>
      )}
    </>
  );
}

/** How the subscription ended, with Subscribe again. */
function EndRow({ w, events, onAgain }: { w: WsResult; events: number; onAgain?: () => void }) {
  const gql = w.gql!;
  const close = w.close;
  const after = close ? duration(close.elapsedMs) : "";
  const errors = gql.errors?.length ?? 0;
  let tag: React.ReactNode;
  let text: string;
  if (errors) {
    tag = <span className="fail">Rejected</span>;
    text = events ? `The server ended the subscription with ${plural(errors, "error")} after ${plural(events, "event")}` : `The server refused the subscription with ${plural(errors, "error")}. Nothing was streamed.`;
  } else if (gql.completed) {
    tag = <span className="ok">Complete</span>;
    text = `The server ended the subscription${after && ` after ${after}`} · ${plural(events, "event")}`;
  } else if (!close) {
    return null;
  } else if (close.by === "client") {
    tag = <span className="ok">Unsubscribed</span>;
    text = `You unsubscribed after ${after} · ${plural(events, "event")}`;
  } else {
    tag = <span className={closeOk(close) ? "ok" : "fail"}>{closeLabel(close)}</span>;
    text = `${close.by === "server" ? "The server closed the connection" : "Connection lost"} after ${after}${close.reason ? ` · “${close.reason}”` : ""}`;
  }
  return (
    <div className="smsg-end" role="status">
      {tag}
      <span className="end-text" title={close?.reason || undefined}>
        {text}
      </span>
      {onAgain && (
        <button type="button" className="link" onClick={onAgain}>
          Subscribe again
        </button>
      )}
    </div>
  );
}

/** Closed (or timed out) between connection_init and connection_ack: the server said no to the connection payload or the auth. */
function InitFailed({ tab, w, onHandshake }: { tab: Tab; w: WsResult; onHandshake: () => void }) {
  const gql = w.gql!;
  const close = w.close;
  const init = w.messages.find((m) => m.dir === "out" && frameType(m.data) === "connection_init");
  const payload = init ? maskedPayload(framePayload(init.data)) : "";
  return (
    <div className="res-body">
      <div className="ws-fail" role="alert">
        <strong>
          <TriangleAlert {...ico} />
          {gql.ackTimeoutMs ? "The server never acknowledged the connection" : "The server closed the connection before subscribing"}
        </strong>
        <span className="msg">
          {gql.ackTimeoutMs
            ? `No connection_ack within ${gql.ackTimeoutMs} ms of connection_init`
            : `${closeLabel(close!)} · after connection_init, before connection_ack`}
          {close?.reason && !gql.ackTimeoutMs ? ` · “${close.reason}”` : ""}
        </span>
        <span className="msg ws-fail-body">
          {payload ? (
            <>
              Servers check the connection payload here. This one sent <code>{payload}</code>.
            </>
          ) : (
            "Servers check the connection payload here. This one sent none: add one in Settings if the server wants auth there."
          )}
        </span>
        {!tab.example && (
          <div className="acts">
            <button type="button" className="link" onClick={() => openSection({ tabId: tab.id, section: "settings" })}>
              Open Settings
            </button>
            <button type="button" className="link" onClick={() => openSection({ tabId: tab.id, section: "auth" })}>
              Open Auth
            </button>
            <button type="button" className="link" onClick={onHandshake}>
              See handshake
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
