import "./MqttResponse.css";
import { useMemo, useState, type ReactNode } from "react";
import type { MqttConnInfo, MqttSession, RequestTab, WsMessage, WsResult } from "../types";
import { formatBytes } from "../lib/model";
import { duration, seconds } from "../lib/time";
import { hexDump, hexPreview, parseMaybe } from "../lib/ws";
import { recordTime, threadRecords } from "../lib/kafka";
import { reasonWords, topicMatches } from "../lib/mqtt";
import { useStore } from "../store";
import {
  AckRow as AckShell,
  CopyClear,
  DirFilter,
  type Dir,
  EndLine,
  FailBox,
  FailedStatus,
  FilterMenu,
  Idle,
  LiveTag,
  MsgBody,
  Pending,
  PauseToggle,
  ResponseShell,
  StreamResponse,
  SysLine,
  WaitLine,
  copyJson,
  jsonBody,
  num,
} from "./StreamKit";
import { useOpenRows, useStickToBottom, useTicker } from "./useStream";
import { ArrowDown, ArrowUp, Check, CornerDownLeft, Plug, Search, TriangleAlert, ico, icoLg } from "./Icon";

type Sub = "messages" | "connection";

const hex = (c: number) => `0x${c.toString(16).toUpperCase().padStart(2, "0")}`;

/** How each way of failing reads in the status line. */
const FAILED: Record<string, string> = {
  connect: "No connection",
  tls: "TLS failed",
  ws: "WebSocket refused",
  mqtt: "No MQTT answer",
  refused: "Refused",
};

/** The response side of an MQTT tab: messages received and published, and the broker's answer to Connect. */
export function MqttResponsePane({ tab, grow }: { tab: RequestTab; grow: number }) {
  const w = tab.ws;
  if (tab.error)
    return (
      <ResponseShell grow={grow}>
        <FailBox title="Could not connect" msg={tab.error} />
      </ResponseShell>
    );
  if (!w?.mqtt)
    return (
      <ResponseShell grow={grow}>
        <Idle tab={tab}>
          <Plug {...icoLg} />
          <strong>Not connected</strong>
          <span>Connect subscribes to the filters in Topics. Messages you receive and publish show up here.</span>
        </Idle>
      </ResponseShell>
    );
  if (!w.mqtt.conn && !w.mqtt.failed && !w.close)
    return (
      <ResponseShell grow={grow}>
        <Pending label="Connecting to the broker…" />
      </ResponseShell>
    );
  // a new connection starts on its messages, the list unpaused
  return <Connection key={w.connId} tab={tab} grow={grow} w={w} m={w.mqtt} />;
}

function Connection({ tab, grow, w, m }: { tab: RequestTab; grow: number; w: WsResult; m: MqttSession }) {
  const [sub, setSub] = useState<Sub>("messages");
  const live = !!tab.inflightId;
  const count = (w.dropped ?? 0) + w.messages.filter((x) => x.kind === "publish").length;
  return (
    <StreamResponse
      tab={tab}
      grow={grow}
      hint="Connect to subscribe again"
      tabs={[
        { id: "messages", label: "Messages", count },
        { id: "connection", label: "Connection", disabled: !m.conn },
      ]}
      sub={sub}
      onSub={setSub}
      status={<StatusLine w={w} m={m} live={live} />}
      live={live}
    >
      {m.failed ? <Failed m={m} /> : sub === "connection" && m.conn ? <ConnectionView c={m.conn} /> : <MessageList tab={tab} w={w} m={m} live={live} />}
    </StreamResponse>
  );
}

function StatusLine({ w, m, live }: { w: WsResult; m: MqttSession; live: boolean }) {
  // the time connected counts up
  useTicker(1000, live);
  const size = w.messages.reduce((n, x) => n + (x.kind === "publish" ? x.size : 0), 0);
  if (m.failed)
    return (
      <FailedStatus
        label={m.failed.stage === "refused" && m.failed.code !== undefined ? m.failed.message.replace(/^CONNACK /, "") : (FAILED[m.failed.stage] ?? "Failed")}
        ms={m.failed.elapsedMs}
      />
    );
  const openFor = w.close ? w.close.elapsedMs : Math.max(0, Date.now() - w.startedAt - (m.conn?.connectMs ?? 0));
  const granted = Object.values(m.subs).filter((s) => s.granted !== undefined).length;
  const c = w.close;
  return (
    <span className="meta">
      {c ? (
        <span className={c.by === "client" ? "ok" : "fail"}>{c.by === "client" ? "Disconnected" : c.by === "server" ? reasonWords(c.reason).split(":")[0] : "Connection lost"}</span>
      ) : (
        <LiveTag>Connected</LiveTag>
      )}
      <span className="dim">{granted === 1 ? "1 subscription" : `${granted} subscriptions`}</span>
      <span className="dim">{duration(openFor)}</span>
      <span className="dim">{formatBytes(size)}</span>
    </span>
  );
}

// ---------- messages ----------

/** QoS 0: the broker never acks the publish. */
const qos0 = (m: WsMessage) => !m.qos;

const payloadText = (m: WsMessage) => (m.valueBin ? hexPreview(m.data) : m.data);

function MessageList({ tab, w, m, live }: { tab: RequestTab; w: WsResult; m: MqttSession; live: boolean }) {
  const clear = useStore((s) => s.clearSocketMessages);
  const reconnect = useStore((s) => s.openSocket);
  const [show, setShow] = useState<Dir>("all");
  const [only, setOnly] = useState<Set<string> | null>(null);
  const [query, setQuery] = useState("");
  const [open, toggle] = useOpenRows();
  // paused: the list stops growing here (messages still arrive and are kept)
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const base = w.dropped ?? 0;

  // follow new messages while the list is scrolled to the bottom
  const stick = useStickToBottom([w.messages.length, w.close, pausedAt]);

  const total = base + w.messages.length;
  const cut = pausedAt === null ? w.messages.length : Math.max(0, Math.min(w.messages.length, pausedAt - base));
  const all = useMemo(() => w.messages.slice(0, cut).map((x, i) => ({ m: x, n: base + i + 1 })), [w.messages, base, cut]);
  const waiting = pausedAt === null ? 0 : w.messages.slice(cut).filter((x) => x.kind === "publish" && x.dir === "in").length;
  const topics = useMemo(() => {
    const seen = new Map<string, number>();
    for (const x of w.messages) if (x.kind === "publish" && x.topic) seen.set(x.topic, (seen.get(x.topic) ?? 0) + 1);
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [w.messages]);
  const q = query.trim().toLowerCase();
  const keep = ({ m: x }: { m: WsMessage }) =>
    x.kind === "ack" ||
    ((show === "all" || x.dir === show) && (!only || only.has(x.topic ?? "")) && (!q || (x.topic ?? "").toLowerCase().includes(q) || payloadText(x).toLowerCase().includes(q)));
  const shown = all.filter(keep);
  // a publish refused before it left (bad topic, over the broker's limits) has an ack and no publish row
  const rows = threadRecords(shown, all, live, qos0);
  const pubs = shown.filter(({ m: x }) => x.kind === "publish");

  const copyAll = () =>
    copyJson(
      pubs.map(({ m: x }) => ({
        dir: x.dir === "in" ? "received" : "published",
        topic: x.topic,
        qos: x.qos ?? 0,
        ...(x.retain && { retain: true }),
        ...(x.props && { properties: x.props }),
        payload: x.valueBin ? { base64: x.data } : parseMaybe(x.data),
      })),
      "message",
    );

  const conn = m.conn;
  const subs = Object.entries(m.subs);
  const denied = subs.filter(([, s]) => s.error);
  const lowered = subs.filter(([, s]) => s.granted !== undefined && s.granted < s.qos);
  const granted = subs.filter(([, s]) => s.granted !== undefined);
  // where a received message came from: the granted filters it matches
  const matched = (topic?: string) => (topic ? granted.filter(([f]) => topicMatches(f, topic)).map(([f, s]) => `${f} · QoS ${s.granted}`) : []);
  const startAt = w.startedAt + (conn?.connectMs ?? 0);

  return (
    <>
      <div className="res-tools">
        <DirFilter show={show} onChange={setShow} inLabel="Received" outLabel="Published" />
        <FilterMenu
          label="Topics"
          items={topics.map(([t, count]) => ({ key: t, name: t, count }))}
          only={only}
          onChange={setOnly}
          allLabel="Show all topics"
          note="Only the list is filtered; the subscriptions stay as they are."
          disabled={!topics.length}
        />
        <label className="res-search">
          <Search {...ico} />
          <input placeholder="Topic or payload contains" aria-label="Filter by topic or payload" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <span style={{ marginLeft: "auto" }} />
        {live && (
          <PauseToggle
            paused={pausedAt !== null}
            onChange={(v) => setPausedAt(v ? total : null)}
            pauseTitle="Pause the list (messages are still received)"
            resumeTitle="Resume the list"
          />
        )}
        <CopyClear
          noun="messages"
          canCopy={!!pubs.length}
          onCopy={copyAll}
          clearLabel="Clear the list"
          canClear={!!w.messages.length}
          onClear={() => {
            setPausedAt(null);
            clear(tab.id);
          }}
        />
      </div>
      <div className="res-body">
        <div className="stream" {...stick}>
          {conn && (
            <SysLine at={0} tone="ok">
              <span>
                Connected to <b>{conn.broker}</b>
              </span>{" "}
              · MQTT {conn.version} · {conn.transport}
              {conn.cleanStart ? " · clean start" : conn.sessionPresent ? " · session resumed" : " · new session"} · {conn.connectMs} ms
            </SysLine>
          )}
          {subs.length > 0 && (
            <SysLine
              icon={denied.length ? <TriangleAlert {...ico} /> : <Check {...ico} />}
              tone={denied.length ? "warn" : "ok"}
              title={subs.map(([f, s]) => `${f}: ${s.error ?? `QoS ${s.granted}`}`).join("\n")}
            >
              Subscribed to{" "}
              <span className="grant">
                {granted.length === subs.length ? (granted.length === 1 ? "1 filter" : `${granted.length} filters`) : `${granted.length} of ${subs.length}`}
              </span>
              {denied.map(([f, s]) => (
                <span key={f}>
                  {" · "}
                  <code>{f}</code> <span className="deny">{s.error}</span>
                </span>
              ))}
              {lowered.map(([f, s]) => (
                <span key={f}>
                  {" · "}
                  <code>{f}</code> granted QoS {s.granted}, asked {s.qos}
                </span>
              ))}
            </SysLine>
          )}
          {base > 0 && <div className="smsg-wait">{num(base)} earlier messages not kept</div>}
          {rows.map((r) =>
            r.slot === "wait" ? (
              <WaitLine key={`w${r.n}`} kind="ack">
                Waiting for the broker
              </WaitLine>
            ) : r.slot === "sent" ? (
              <div key={`s${r.n}`} className="smsg ack q0" role="status">
                <CornerDownLeft {...ico} />
                <span className="n">{r.n}</span>
                <span className="t">{seconds(r.m.atMs)}</span>
                <span className="p">
                  <span className="ack-tag">sent</span>QoS 0 has no ack from the broker
                </span>
              </div>
            ) : r.slot === "ack" ? (
              <AckRow key={`a${r.n}`} n={r.recN ?? r.n} m={r.m} />
            ) : (
              <MessageRow key={r.n} n={r.n} m={r.m} open={open.has(r.n)} onToggle={() => toggle(r.n)} matched={matched} startAt={startAt} />
            ),
          )}
          {live && pausedAt === null && (
            <WaitLine>
              {granted.length ? `Listening on ${granted.length === 1 ? "1 topic filter" : `${granted.length} topic filters`}` : "Connected. Add a topic filter in Topics to receive messages."}
            </WaitLine>
          )}
          {live && pausedAt !== null && (
            <WaitLine kind="paused">
              {waiting === 0 ? "Paused. Nothing new yet." : `Paused. ${num(waiting)} new ${waiting === 1 ? "message" : "messages"} since then; Resume shows them.`}
            </WaitLine>
          )}
          {w.close && <CloseRow tab={tab} w={w} conn={conn} live={live} onReconnect={() => reconnect(tab.id)} />}
          {!live && !w.close && pubs.length === 0 && <div className="smsg-wait">No messages</div>}
        </div>
      </div>
    </>
  );
}

function CloseRow({ tab, w, conn, live, onReconnect }: { tab: RequestTab; w: WsResult; conn?: MqttConnInfo; live: boolean; onReconnect: () => void }) {
  const c = w.close!;
  const after = `after ${duration(c.elapsedMs)}`;
  let lead: ReactNode;
  let text: string;
  if (c.by === "client") {
    lead = <span className="ok">Disconnected</span>;
    text = c.reason === "Cancelled" ? "You stopped the connect" : `You disconnected ${after}`;
  } else if (c.by === "server") {
    lead = <span className="warn">{`${hex(c.code)} ${reasonWords(c.reason).split(":")[0]}`}</span>;
    const why = c.reason.includes(":") ? c.reason.slice(c.reason.indexOf(":") + 1).trim() : "";
    text =
      c.code === 0x8e
        ? `Broker closed the connection ${after}: another client connected with client ID ${conn?.clientId ?? "this one"}.${conn && !conn.randomId ? " Leave Client ID empty for a random one." : ""}`
        : `Broker closed the connection ${after}${why ? `: ${why}` : ""}`;
  } else {
    lead = <span className="fail">Lost</span>;
    text = `${c.reason} · ${after}`;
  }
  return <EndLine tag={lead} text={text} title={c.reason} again={tab.example || live ? undefined : onReconnect} />;
}

function MessageRow({
  n,
  m,
  open,
  onToggle,
  matched,
  startAt,
}: {
  n: number;
  m: WsMessage;
  open: boolean;
  onToggle: () => void;
  matched: (topic?: string) => string[];
  startAt: number;
}) {
  const text = payloadText(m);
  const body = useMemo(() => {
    if (!open) return null;
    return m.valueBin ? { hex: hexDump(m.data) } : jsonBody(m.data);
  }, [open, m.valueBin, m.data]);
  const p = m.props;
  const from = m.dir === "in" ? matched(m.topic) : [];
  return (
    <>
      <button type="button" className={`smsg ${m.dir}`} aria-expanded={open} aria-label={`${m.dir === "in" ? "Received" : "Published"} message ${n}`} onClick={onToggle}>
        {m.dir === "in" ? <ArrowDown {...ico} /> : <ArrowUp {...ico} />}
        <span className="n">{n}</span>
        <span className="t">{seconds(m.atMs)}</span>
        <span className="p">
          <span className="ev" title={m.topic}>
            {m.topic}
          </span>
          <span className="qtag">Q{m.qos ?? 0}</span>
          {m.retain && <span className="rtag">retained</span>}
          {m.size === 0 ? <i className="null">empty</i> : text}
        </span>
      </button>
      {open && body && (
        <div className="smsg-open">
          <dl className="kdetail">
            <dt>Topic</dt>
            <dd>{m.topic}</dd>
            {from.length > 0 && (
              <>
                <dt>Matched</dt>
                <dd>
                  {from.map((f) => (
                    <span key={f} className="hrow">
                      {f}
                    </span>
                  ))}
                </dd>
              </>
            )}
            <dt>QoS</dt>
            <dd>
              {m.qos ?? 0}
              {m.packetId !== undefined && <span className="dim"> · packet {m.packetId}</span>}
              {m.dup && <span className="dim"> · resent (dup)</span>}
            </dd>
            <dt>Retained</dt>
            <dd>{m.retain ? (m.dir === "in" ? "yes: the broker kept it and sent it on subscribe" : "yes") : "no"}</dd>
            <dt>Time</dt>
            <dd>{recordTime(startAt + m.atMs)}</dd>
            {p && (
              <>
                <dt>Properties</dt>
                <dd>
                  {p.contentType !== undefined && (
                    <span className="hrow">
                      <span className="hk">content-type:</span> {p.contentType}
                    </span>
                  )}
                  {p.utf8 !== undefined && (
                    <span className="hrow">
                      <span className="hk">payload-format:</span> {p.utf8 ? "UTF-8" : "bytes"}
                    </span>
                  )}
                  {p.messageExpiry !== undefined && (
                    <span className="hrow">
                      <span className="hk">message-expiry:</span> {p.messageExpiry} s
                    </span>
                  )}
                  {p.responseTopic !== undefined && (
                    <span className="hrow">
                      <span className="hk">response-topic:</span> {p.responseTopic}
                    </span>
                  )}
                  {p.correlation !== undefined && (
                    <span className="hrow">
                      <span className="hk">correlation-data:</span> {p.correlationBin ? `${hexPreview(p.correlation)} (hex)` : p.correlation}
                    </span>
                  )}
                  {p.subscriptionIds?.length ? (
                    <span className="hrow">
                      <span className="hk">subscription-id:</span> {p.subscriptionIds.join(", ")}
                    </span>
                  ) : null}
                  {p.user?.map((u, i) => (
                    <span key={i} className="hrow">
                      <span className="hk">{u.key}:</span> {u.value} <span className="dim">user property</span>
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
          <p className="kvalue-h">
            Payload · {formatBytes(m.size)}
            {m.valueBin && " · not text, shown as hex"}
          </p>
          <MsgBody body={body} empty={<i className="null">empty</i>} />
        </div>
      )}
    </>
  );
}

/** The broker's answer to a publish, or why it never left. */
function AckRow({ n, m }: { n: number; m: WsMessage }) {
  return (
    <AckShell n={n} m={m}>
      <span className="ack-tag">{m.ack === "PUBACK" ? "acked" : "delivered"}</span>
      <b>{m.ack}</b>
      {m.packetId !== undefined && ` · packet ${m.packetId}`}
      {m.reason ? ` · ${m.reason}` : " · 0x00 Success"}
      {m.ackMs !== undefined && ` · ${m.ackMs} ms`}
    </AckShell>
  );
}

// ---------- connection ----------

const yesNo = (b?: boolean) => (b === undefined ? "available" : b ? "available" : "not available");

function ConnectionView({ c }: { c: MqttConnInfo }) {
  const v5 = c.version.startsWith("5");
  const row = (label: string, value: ReactNode) => (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
  return (
    <div className="res-body">
      <div className="hs">
        <div>
          <h4>CONNECT</h4>
          <dl>
            {row(
              "Broker",
              <>
                {c.broker}
                {c.ip && <span className="dim"> ({c.ip})</span>}
              </>,
            )}
            {row(
              "Transport",
              <>
                {c.transport}
                {c.path && <span className="dim"> · path {c.path}</span>}
              </>,
            )}
            {row("Protocol", `MQTT ${c.version}`)}
            {row(
              "Client ID",
              <>
                {c.clientId}
                {c.assignedId ? <span className="dim"> assigned by the broker</span> : c.randomId ? <span className="dim"> random</span> : null}
              </>,
            )}
            {row("Clean start", c.cleanStart ? "yes" : "no")}
            {v5 &&
              row(
                "Session expiry",
                c.sessionExpiry === 0 ? (
                  <>
                    0 <span className="dim">ends with the connection</span>
                  </>
                ) : (
                  `${num(c.sessionExpiry)} s`
                ),
              )}
            {row("Username", c.username ?? <span className="dim">none</span>)}
            {row("Last Will", c.will ?? <span className="dim">none</span>)}
          </dl>
        </div>
        <div>
          <h4>
            CONNACK <span className="ok">0x00 {v5 ? "Success" : "Connection Accepted"}</span>
          </h4>
          <dl>
            {row("Session present", c.sessionPresent ? "yes: the broker kept your earlier subscriptions and queued messages" : "no")}
            {row(
              "Keep alive",
              c.serverKeepAlive !== undefined ? (
                <>
                  <span className="warn-v">{c.keepAlive} s</span> <span className="dim">the broker set it</span>
                </>
              ) : c.keepAlive === 0 ? (
                "off"
              ) : (
                `${c.keepAlive} s`
              ),
            )}
            {v5 && (
              <>
                {row("Maximum QoS", c.maxQos ?? 2)}
                {row("Retain", yesNo(c.retainAvailable))}
                {row("Wildcards", yesNo(c.wildcards))}
                {row("Shared subscriptions", yesNo(c.shared))}
                {row("Subscription IDs", yesNo(c.subIds))}
                {row("Receive maximum", c.receiveMax ?? 65535)}
                {row("Max packet size", c.maxPacketSize !== undefined ? formatBytes(c.maxPacketSize) : <span className="dim">no limit</span>)}
                {row("Topic alias maximum", c.topicAliasMax ?? 0)}
                {c.responseInfo !== undefined && row("Response information", c.responseInfo)}
                {c.reason !== undefined && row("Reason", c.reason)}
                {!!c.user?.length &&
                  row(
                    "User properties",
                    c.user.map((u, i) => (
                      <span key={i} className="hrow">
                        <span className="hk">{u.key}:</span> {u.value}
                      </span>
                    )),
                  )}
              </>
            )}
          </dl>
          {!v5 && <p className="hs-note">MQTT 3.1.1 brokers don’t say more about themselves; MQTT 5 ones list their limits here.</p>}
        </div>
      </div>
    </div>
  );
}

// ---------- failures ----------

function Failed({ m }: { m: MqttSession }) {
  const openModal = useStore((s) => s.openModal);
  const f = m.failed!;
  const title =
    f.stage === "refused"
      ? `${f.broker} refused the connection`
      : f.stage === "tls"
        ? `TLS with ${f.broker} failed`
        : f.stage === "ws"
          ? `${f.broker} refused the WebSocket`
          : f.stage === "mqtt"
            ? `${f.broker} didn’t answer as an MQTT broker`
            : `Couldn’t reach ${f.broker}`;
  const network = f.stage === "connect" && /resolve|DNS|VPN/.test(f.hint ?? "");
  const login = f.stage === "refused" && f.code !== undefined && [0x86, 0x87, 4, 5].includes(f.code);
  return (
    <div className="res-body">
      <div className="ws-fail" role="alert">
        <strong>
          <TriangleAlert {...ico} />
          {title}
        </strong>
        <span className="msg">{f.message}</span>
        {f.hint && <span className="why">{f.hint}</span>}
        <div className="acts">
          {(login || f.stage === "tls") && <span className="muted">Check the Auth tab.</span>}
          {network && (
            <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "network" })}>
              Open Network settings
            </button>
          )}
          {f.stage === "tls" && (
            <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "certificates" })}>
              Open Certificates
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
