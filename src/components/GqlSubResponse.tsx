import "./GqlSubResponse.css";
import { useEffect, useMemo, useState } from "react";
import type { RequestTab, WsClose, WsMessage, WsResult } from "../types";
import { formatBytes } from "../lib/model";
import { highlightLines, prettyJson } from "../lib/highlight";
import { duration, seconds } from "../lib/time";
import { plural } from "../lib/text";
import { CLOSE_NAMES, closeOk } from "../lib/ws";
import { GQL_CLOSE_NAMES, eventPayload, framePayload, frameType, isEventType, type subProtocol, wsAddress } from "../lib/gqlSub";
import { resolve } from "../lib/vars";
import { isSecretKey } from "../lib/mask";
import { subscribing, useStore } from "../store";
import {
  ConsoleList,
  CopyClear,
  EndLine,
  FailBox,
  GqlErrCount,
  GqlErrorList,
  Handshake,
  Idle,
  LiveTag,
  MsgBody,
  Pending,
  Refused,
  ResponseShell,
  ScriptBlocked,
  StreamResponse,
  type SubTab,
  SysLine,
  WaitLine,
  copyJson,
} from "./StreamKit";
import { useOpenRows, useStickToBottom, useTicker } from "./useStream";
import { ArrowDown, ArrowUp, Radio, TriangleAlert, ico, icoLg } from "./Icon";

type Sub = "events" | "handshake" | "console";
type Show = "events" | "all";

const closeLabel = (c: Pick<WsClose, "code">) => `${c.code} ${GQL_CLOSE_NAMES[c.code] ?? CLOSE_NAMES[c.code] ?? ""}`.trim();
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
const openSection = ({ tabId, section }: { tabId: string; section: "settings" | "auth" }) => useStore.getState().openSection(tabId, section);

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
export function GqlSubResponsePane({ tab, grow }: { tab: RequestTab; grow: number }) {
  const scopeFor = useStore((s) => s.scopeFor);
  const w = tab.ws?.gql ? tab.ws : undefined;
  const run = tab.scripts;

  if (!w && run?.failed?.src === "pre")
    return (
      <ResponseShell grow={grow}>
        <ScriptBlocked run={run} tabId={tab.id} status="Not subscribed" />
      </ResponseShell>
    );
  if (tab.error)
    return (
      <ResponseShell grow={grow}>
        <FailBox title="Could not connect" msg={tab.error} />
      </ResponseShell>
    );
  if (!w) {
    if (tab.inflightId)
      return (
        <ResponseShell grow={grow}>
          <Pending label="Subscribing…" />
        </ResponseShell>
      );
    const def = tab.request.gql;
    const where = resolve(def?.sub?.url?.trim() || wsAddress(tab.request.url), scopeFor(tab.id)).trim();
    const op = def?.operation;
    return (
      <ResponseShell grow={grow}>
        <Idle tab={tab}>
          <Radio {...icoLg} />
          <strong>Not subscribed</strong>
          <span>
            Subscribe opens a WebSocket{where && <> to <code>{wsAddress(where)}</code></>} and starts {op ? <code>{op}</code> : "the subscription"}. Events show up here as
            the server sends them.
          </span>
        </Idle>
      </ResponseShell>
    );
  }
  if (!w.handshake)
    return (
      <ResponseShell grow={grow}>
        <Pending label="Connecting…" />
      </ResponseShell>
    );
  // a new subscription starts on its events
  return <Subscription key={w.connId} tab={tab} grow={grow} w={w} />;
}

function Subscription({ tab, grow, w }: { tab: RequestTab; grow: number; w: WsResult }) {
  const [sub, setSub] = useState<Sub>("events");
  const run = tab.scripts;
  const live = subscribing(tab);
  const gql = w.gql!;
  const events = w.messages.filter((m) => m.dir === "in" && isEventType(frameType(m.data))).length;
  // the server closed before connection_ack (or never sent one): its verdict on connection_init
  const initFailed = !w.refused && !gql.errors && gql.ackMs === undefined && (!!gql.ackTimeoutMs || (!!w.close && w.close.by !== "client"));
  const logs = !!run?.logs.length;
  const tabs: SubTab<Sub>[] = [
    { id: "events", label: "Events", count: events },
    { id: "handshake", label: "Handshake" },
  ];
  if (logs) tabs.push({ id: "console", label: "Console" });
  return (
    <StreamResponse
      tab={tab}
      grow={grow}
      hint="Subscribe to run it again"
      tabs={tabs}
      sub={sub}
      onSub={setSub}
      status={<StatusLine w={w} live={live} events={events} />}
      live={live}
    >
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
    </StreamResponse>
  );
}

function StatusLine({ w, live, events }: { w: WsResult; live: boolean; events: number }) {
  // the time subscribed counts up while live
  useTicker(1000, live);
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
    <LiveTag>{gql.ackMs === undefined ? "Connecting" : "Subscribed"}</LiveTag>
  );
  return (
    <span className="meta">
      {state}
      {errors > 0 && <GqlErrCount n={errors} />}
      <span className="dim">{duration(w.refused ? hs.elapsedMs : Math.max(0, openFor))}</span>
      {!w.refused && <span className="dim">{plural(events, "event")}</span>}
      {!w.refused && <span className="dim">{formatBytes(size)}</span>}
    </span>
  );
}

/** Events newest last (or every protocol message); click one to read it in full. */
function EventList({ tab, w, live }: { tab: RequestTab; w: WsResult; live: boolean }) {
  const clear = useStore((s) => s.clearSocketMessages);
  const subscribe = useStore((s) => s.sendTab);
  const [show, setShow] = useState<Show>("events");
  const [open, toggle, setOpen] = useOpenRows();
  const gql = w.gql!;
  const hs = w.handshake!;

  const stick = useStickToBottom([w.messages.length, w.close]);
  // a cleared list starts its numbers again; rows are keyed by message, so open ones close
  useEffect(() => setOpen(new Set()), [w.messages.length === 0]);

  const rows = useMemo(() => rowsOf(w), [w.messages]);
  const shown = show === "events" ? rows.filter((r) => r.n !== undefined) : rows;
  const events = rows.filter((r) => r.n !== undefined).length;
  const again = tab.example || live ? undefined : () => subscribe(tab.id);

  const copyAll = () =>
    copyJson(
      shown.map(({ m, type }) =>
        show === "events"
          ? { atMs: m.atMs, ...JSON.parse(eventPayload(m.data).payload) }
          : { dir: m.dir === "in" ? "received" : "sent", atMs: m.atMs, ...(type ? { message: JSON.parse(m.data) } : { data: m.data }) },
      ),
      show === "events" ? "event" : "message",
    );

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
        <CopyClear
          noun={show === "events" ? "events" : "messages"}
          canCopy={!!shown.length}
          onCopy={copyAll}
          clearLabel="Clear events"
          canClear={!!w.messages.length}
          onClear={() => clear(tab.id)}
        />
      </div>
      <div className="res-body">
        <div className="stream" {...stick}>
          {show === "all" || gql.ackMs === undefined ? (
            <SysLine at={0} tone="ok">
              Connected to <code>{w.url}</code> · {hs.status} {hs.statusText}
              {hs.protocol ? (
                <>
                  {" "}
                  · <code>{hs.protocol}</code>
                </>
              ) : (
                ""
              )}
            </SysLine>
          ) : (
            <SysLine icon={<Radio {...ico} />} at={gql.ackMs} tone="ok">
              Subscribed to <b>{gql.operation || "anonymous subscription"}</b> · <code>{w.url}</code> · {subProtocolLabel(gql.protocol)} · ack in {gql.ackMs} ms
            </SysLine>
          )}
          {(w.dropped ?? 0) > 0 && <div className="smsg-wait">{w.dropped} earlier messages not kept</div>}
          {shown.map((r) => (
            <EventRow key={r.i} r={r} all={show === "all"} open={open.has(r.i)} onToggle={() => toggle(r.i)} />
          ))}
          {live && <WaitLine>{gql.ackMs === undefined ? "Connected · waiting for connection_ack" : "Subscribed · waiting for events"}</WaitLine>}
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
    const p = prettyJson(parsed ? parsed.payload : m.data);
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
          {errors > 0 && <GqlErrCount n={errors} />}
          {line}
        </span>
      </button>
      {body && (
        <div className="smsg-open">
          <MsgBody body={body} />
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
  return <EndLine tag={tag} text={text} title={close?.reason || undefined} again={onAgain} againLabel="Subscribe again" />;
}

/** Closed (or timed out) between connection_init and connection_ack: the server said no to the connection payload or the auth. */
function InitFailed({ tab, w, onHandshake }: { tab: RequestTab; w: WsResult; onHandshake: () => void }) {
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
