import { Fragment, useMemo, useState, type ReactNode } from "react";
import type { PubsubInfo, PubsubMode, PubsubSession, RequestTab, WsMessage, WsResult } from "../types";
import { formatBytes } from "../lib/model";
import { duration, seconds } from "../lib/time";
import { hexDump, hexPreview, parseMaybe } from "../lib/ws";
import { recordTime, threadRecords } from "../lib/kafka";
import { defaultPubsub } from "../lib/pubsub";
import { useStore } from "../store";
import {
  AckRow as AckShell,
  CopyClear,
  DirFilter,
  type Dir,
  EndLine,
  FailBox,
  FailedStatus,
  HeaderRows,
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
import { ArrowDown, ArrowUp, Download, Eye, Plug, RefreshCw, Search, TriangleAlert, ico, icoLg } from "./Icon";

type Sub = "messages" | "topic";

/** "sa-qa-pubsub@acme.iam.gserviceaccount.com" → "sa-qa-pubsub" */
const who = (email?: string) => email?.split("@")[0];

/** How each way of failing reads in the status line. */
const FAILED: Record<string, string> = {
  auth: "Sign-in failed",
  topic: "Topic not found",
  subscription: "Subscription failed",
};

/** The response side of a Pub/Sub tab: messages read and published, and the topic with its subscriptions. */
export function PubsubResponsePane({ tab, grow }: { tab: RequestTab; grow: number }) {
  const w = tab.ws;
  if (tab.error)
    return (
      <ResponseShell grow={grow}>
        <FailBox title="Could not connect" msg={tab.error} />
      </ResponseShell>
    );
  if (!w?.pubsub)
    return (
      <ResponseShell grow={grow}>
        <Idle tab={tab}>
          <Plug {...icoLg} />
          <strong>Not connected</strong>
          <span>Connect signs in, checks the topic, and starts reading as set in Read. Messages you read and publish show up here.</span>
          <span className="why">By default voidHTTP reads through its own temporary subscription, so your services' subscriptions keep every message.</span>
        </Idle>
      </ResponseShell>
    );
  if (!w.pubsub.info && !w.pubsub.failed)
    return (
      <ResponseShell grow={grow}>
        <Pending label="Signing in…" />
      </ResponseShell>
    );
  // a new connection starts on its messages
  return <Connection key={w.connId} tab={tab} grow={grow} w={w} p={w.pubsub} />;
}

function Connection({ tab, grow, w, p }: { tab: RequestTab; grow: number; w: WsResult; p: PubsubSession }) {
  const [sub, setSub] = useState<Sub>("messages");
  const live = !!tab.inflightId;
  const count = (w.dropped ?? 0) + w.messages.filter((m) => m.kind === "record").length;
  return (
    <StreamResponse
      tab={tab}
      grow={grow}
      hint="Connect to read it again"
      tabs={[
        { id: "messages", label: "Messages", count },
        { id: "topic", label: "Topic", disabled: !p.info },
      ]}
      sub={sub}
      onSub={setSub}
      status={<StatusLine w={w} p={p} live={live} />}
      live={live}
    >
      {p.failed ? <Failed tab={tab} p={p} /> : sub === "topic" ? <TopicView tab={tab} info={p.info!} live={live} /> : <MessageList tab={tab} w={w} p={p} live={live} />}
    </StreamResponse>
  );
}

function StatusLine({ w, p, live }: { w: WsResult; p: PubsubSession; live: boolean }) {
  // the time connected counts up
  useTicker(1000, live);
  const size = w.messages.reduce((n, m) => n + (m.kind === "record" ? m.size : 0), 0);
  if (p.failed) return <FailedStatus label={FAILED[p.failed.stage] ?? "Failed"} ms={p.failed.elapsedMs} />;
  const openFor = w.close ? w.close.elapsedMs : Math.max(0, Date.now() - w.startedAt - (p.connectedMs ?? 0));
  const pulls = p.pulls?.length ?? 0;
  return (
    <span className="meta">
      {w.close ? (
        <span className={w.close.by === "client" ? "ok" : "fail"}>{w.close.by === "client" ? "Disconnected" : "Connection lost"}</span>
      ) : p.mode === "peek" ? (
        <span className="redir">Peeking</span>
      ) : p.mode === "publish" ? (
        <span className="ok">Connected</span>
      ) : p.paused ? (
        <span className="redir">Paused</span>
      ) : (
        <LiveTag>Reading</LiveTag>
      )}
      {p.info?.subscription && <span className="dim">{p.info.subscription}</span>}
      {p.mode === "peek" && <span className="dim">{pulls === 1 ? "1 pull" : `${pulls} pulls`}</span>}
      <span className="dim">{duration(openFor)}</span>
      <span className="dim">{formatBytes(size)}</span>
    </span>
  );
}

// ---------- messages ----------

const dataText = (m: WsMessage) => (m.valueBin ? hexPreview(m.data) : m.data);
const attrText = (m: WsMessage) => (m.headers ?? []).map((h) => `${h.key}=${h.value}`).join(" ");

const MODE_LINE: Record<PubsubMode, (info: PubsubInfo) => ReactNode> = {
  temp: (i) => (
    <span>
      temporary subscription <code>{i.subscription}</code> on <code>{i.topic}</code>
    </span>
  ),
  peek: (i) => (
    <>
      <span>
        peeking <code>{i.subscription}</code>
      </span>
      <span>nothing is acked</span>
    </>
  ),
  consume: (i) => (
    <>
      <span>
        consuming <code>{i.subscription}</code>
      </span>
      <span>every message is acked</span>
    </>
  ),
  publish: (i) => (
    <>
      <span>
        publishing to <code>{i.topic}</code>
      </span>
      <span>not reading</span>
    </>
  ),
};

function MessageList({ tab, w, p, live }: { tab: RequestTab; w: WsResult; p: PubsubSession; live: boolean }) {
  const clear = useStore((s) => s.clearSocketMessages);
  const pause = useStore((s) => s.pausePubsub);
  const pull = useStore((s) => s.pullPubsub);
  const reconnect = useStore((s) => s.openSocket);
  const [show, setShow] = useState<Dir>("all");
  const [query, setQuery] = useState("");
  const [open, toggle] = useOpenRows();
  const base = w.dropped ?? 0;
  const info = p.info!;
  const pullMax = Math.min(1000, Math.max(1, Math.floor(tab.request.pubsub?.pullMax || defaultPubsub().pullMax)));

  // follow new messages while the list is scrolled to the bottom
  const stick = useStickToBottom([w.messages.length, w.close, p.pulls?.length]);

  const all = useMemo(() => w.messages.map((m, i) => ({ m, n: base + i + 1 })), [w.messages, base]);
  const q = query.trim().toLowerCase();
  const keep = ({ m }: { m: WsMessage }) =>
    m.kind === "ack" ||
    ((show === "all" || m.dir === show) && (!q || dataText(m).toLowerCase().includes(q) || attrText(m).toLowerCase().includes(q) || (m.key ?? "").toLowerCase().includes(q)));
  const shown = all.filter(keep);
  const rows = threadRecords(shown, all, live);
  const records = shown.filter(({ m }) => m.kind === "record");
  // Peek: each pull's line sits above the first message it brought
  const pullsBefore = (n: number) => (p.pulls ?? []).filter((x) => x.after === n - 1);
  const pullsAfterAll = (p.pulls ?? []).filter((x) => x.after >= base + w.messages.length);
  const pullLine = (x: NonNullable<PubsubSession["pulls"]>[number]) => (
    <SysLine key={`p${x.n}`} icon={<Download {...ico} />} at={x.atMs}>
      <span>
        Pull {x.n}: {x.count === 1 ? "1 message" : `${x.count} messages`}
        {x.skipped > 0 && `, ${x.skipped} already shown`}
        {x.count + x.skipped > 0 && ", handed back"}
      </span>
      {x.n === 1 && info.deadLetter && <span>dead-letter after {info.deadLetter.maxAttempts} attempts</span>}
    </SysLine>
  );

  const copyAll = () =>
    copyJson(
      records.map(({ m }) => ({
        dir: m.dir === "in" ? "received" : "published",
        ...(m.messageId && { messageId: m.messageId }),
        ...(m.ts !== undefined && { publishTime: new Date(m.ts).toISOString() }),
        ...(m.key !== undefined && { orderingKey: m.key }),
        ...(m.headers?.length && { attributes: Object.fromEntries(m.headers.map((h) => [h.key, h.value])) }),
        data: m.valueBin ? { base64: m.data } : parseMaybe(m.data),
      })),
      "message",
    );

  const reading = p.mode === "temp" || p.mode === "consume";
  return (
    <>
      <div className="res-tools">
        <DirFilter show={show} onChange={setShow} inLabel="Received" outLabel="Published" />
        <label className="res-search">
          <Search {...ico} />
          <input placeholder="Data or attribute contains" aria-label="Filter by data or attribute" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <span style={{ marginLeft: "auto" }} />
        {live && p.mode === "peek" && (
          <button type="button" className="btn" title="Pull once; every message goes straight back to the subscription" onClick={() => pull(tab.id)}>
            <Download {...ico} />
            Pull {pullMax}
          </button>
        )}
        {live && reading && <PauseToggle paused={!!p.paused} onChange={(v) => pause(tab.id, v)} />}
        <CopyClear noun="messages" canCopy={!!records.length} onCopy={copyAll} clearLabel="Clear the list" canClear={!!w.messages.length} onClear={() => clear(tab.id)} />
      </div>
      <div className="res-body">
        <div className="stream" {...stick}>
          <SysLine icon={p.mode === "peek" ? <Eye {...ico} /> : <Plug {...ico} />} at={0} tone="ok">
            <span>
              Connected to <b>{info.project}</b>
            </span>
            {MODE_LINE[info.mode](info)}
            {info.emulator ? <span>emulator</span> : info.identity && <span title={info.identity}>{who(info.identity)}</span>}
            {p.connectedMs !== undefined && <span>{p.connectedMs} ms</span>}
          </SysLine>
          {base > 0 && <div className="smsg-wait">{num(base)} earlier messages not kept</div>}
          {rows.map((r) => (
            <Fragment key={`${r.slot}${r.n}`}>
              {r.slot === "msg" && r.m.dir === "in" && pullsBefore(r.n).map(pullLine)}
              {r.slot === "wait" ? (
                <WaitLine kind="ack">Waiting for Pub/Sub</WaitLine>
              ) : r.slot === "ack" ? (
                <AckRow n={r.recN ?? r.n} m={r.m} />
              ) : (
                <MessageRow n={r.n} m={r.m} info={info} open={open.has(r.n)} onToggle={() => toggle(r.n)} />
              )}
            </Fragment>
          ))}
          {pullsAfterAll.map(pullLine)}
          {live && reading && !p.paused && <WaitLine>Reading, waiting for new messages</WaitLine>}
          {live && reading && p.paused && <WaitLine kind="paused">Paused. New messages wait on the subscription; Resume reads them.</WaitLine>}
          {live && p.mode === "peek" && (
            <div className="smsg-wait">
              <Eye {...ico} />
              {p.pulls?.length ? "Pull reads again. Peek never reads on its own." : "Press Pull to look into the subscription. Peek never reads on its own."}
            </div>
          )}
          {w.close && (
            <EndLine
              tag={<span className={w.close.by === "client" ? "ok" : "fail"}>{w.close.by === "client" ? "Disconnected" : "Lost"}</span>}
              text={w.close.by === "client" ? `${w.close.reason || "You disconnected"} · after ${duration(w.close.elapsedMs)}` : `${w.close.reason} · after ${duration(w.close.elapsedMs)}`}
              title={w.close.reason}
              again={tab.example || live ? undefined : () => reconnect(tab.id)}
            />
          )}
          {!live && !w.close && records.length === 0 && <div className="smsg-wait">No messages</div>}
        </div>
      </div>
    </>
  );
}

function MessageRow({ n, m, info, open, onToggle }: { n: number; m: WsMessage; info: PubsubInfo; open: boolean; onToggle: () => void }) {
  const body = useMemo(() => {
    if (!open) return null;
    return m.valueBin ? { hex: hexDump(m.data) } : jsonBody(m.data);
  }, [open, m.valueBin, m.data]);
  const max = info.deadLetter?.maxAttempts;
  return (
    <>
      <button type="button" className={`smsg ${m.dir}`} aria-expanded={open} aria-label={`${m.dir === "in" ? "Received" : "Published"} message ${n}`} onClick={onToggle}>
        {m.dir === "in" ? <ArrowDown {...ico} /> : <ArrowUp {...ico} />}
        <span className="n">{n}</span>
        <span className="t">{seconds(m.atMs)}</span>
        <span className="p">
          {m.dir === "in" && m.messageId && <span className="kp">{m.messageId}</span>}
          {m.attempt !== undefined && <span className="rtag">attempt {m.attempt}</span>}
          {m.key ? <span className="ev">{m.key}</span> : <span className="ev nokey">unordered</span>}
          {dataText(m) || <i className="null">no data</i>}
        </span>
      </button>
      {open && body && (
        <div className="smsg-open">
          <dl className="kdetail">
            {m.messageId && (
              <>
                <dt>Message ID</dt>
                <dd>{m.messageId}</dd>
              </>
            )}
            {m.ts !== undefined && (
              <>
                <dt>Published</dt>
                <dd>{recordTime(m.ts)}</dd>
              </>
            )}
            <dt>Ordering key</dt>
            <dd>{m.key || <span className="dim">none</span>}</dd>
            {!!m.headers?.length && (
              <>
                <dt>Attributes</dt>
                <dd>
                  <HeaderRows headers={m.headers} />
                </dd>
              </>
            )}
            {m.attempt !== undefined && (
              <>
                <dt>Delivery</dt>
                <dd>
                  attempt {m.attempt}
                  {max ? ` of ${max}` : ""}
                  {max && info.deadLetter && m.attempt >= max - 1 && <span className="dim"> one more and it moves to {info.deadLetter.topic}</span>}
                </dd>
              </>
            )}
            {m.handed && (
              <>
                <dt>Ack</dt>
                <dd>
                  {m.handed === "acked" ? "acked" : "handed back"}
                  <span className="dim">
                    {m.handed === "returned" ? " ack deadline set to 0" : info.mode === "temp" ? " temporary subscription, nobody else reads it" : ` gone from ${info.subscription}`}
                  </span>
                </dd>
              </>
            )}
          </dl>
          <p className="kvalue-h">Data · {formatBytes(m.size)}</p>
          <MsgBody body={body} />
        </div>
      )}
    </>
  );
}

/** Pub/Sub's answer to a publish: the message ID it gave, or why it refused. */
function AckRow({ n, m }: { n: number; m: WsMessage }) {
  return (
    <AckShell n={n} m={m}>
      <span className="ack-tag">published</span>
      message ID <b>{m.messageId}</b>
      {m.ackMs !== undefined && ` · ${m.ackMs} ms`}
    </AckShell>
  );
}

// ---------- topic ----------

function TopicView({ tab, info, live }: { tab: RequestTab; info: PubsubInfo; live: boolean }) {
  const refresh = useStore((s) => s.refreshPubsub);
  const subs = info.subscriptions;
  return (
    <div className="res-body">
      <div className="hs">
        <div>
          <h4>
            {info.topic}
            {live && (
              <button type="button" className="btn btn--quiet hs-refresh" onClick={() => refresh(tab.id)}>
                <RefreshCw {...ico} />
                Refresh
              </button>
            )}
          </h4>
          <dl>
            <dt>Name</dt>
            <dd>
              projects/{info.project}/topics/{info.topic}
            </dd>
            <dt>Endpoint</dt>
            <dd>{info.emulator ? `${info.endpoint} (emulator)` : info.endpoint}</dd>
            <dt>Message retention</dt>
            <dd>{info.retention ?? <span className="dim">off</span>}</dd>
            <dt>Schema</dt>
            <dd>{info.schema ?? <span className="dim">none</span>}</dd>
            <dt>Encryption</dt>
            <dd>{info.kms ?? "Google-managed key"}</dd>
            {info.labels.length > 0 && (
              <>
                <dt>Labels</dt>
                <dd>
                  {info.labels.map((l) => (
                    <span key={l.key} className="hrow">
                      {l.key}: {l.value}
                    </span>
                  ))}
                </dd>
              </>
            )}
            {info.identity && (
              <>
                <dt>Signed in as</dt>
                <dd>{info.identity}</dd>
              </>
            )}
          </dl>
        </div>
        <div>
          <h4>
            Subscriptions {subs && <span className="dim">{subs.length}</span>}
          </h4>
          {subs ? (
            subs.length ? (
              <table className="ktable">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Delivery</th>
                    <th className="num">Ack deadline</th>
                    <th>Filter</th>
                    <th>Dead letter</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.name}>
                      <td>
                        {s.name}
                        {info.mode === "temp" && s.name === info.subscription && (
                          <>
                            {" "}
                            <span className="rpc-tag rpc-tag--stream">yours</span>
                          </>
                        )}
                      </td>
                      <td>{s.endpoint ? `${s.delivery} · ${s.endpoint}` : s.delivery}</td>
                      <td className="num">{s.delivery === "Pull" || s.delivery === "Push" ? `${s.ackDeadline} s` : "n/a"}</td>
                      <td className={s.filter ? "wrap" : "dim"}>{s.filter ?? "none"}</td>
                      <td className={s.deadLetter ? undefined : "dim"}>{s.deadLetter ?? "none"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="hs-note">No subscriptions on this topic yet.</p>
            )
          ) : (
            <p className="hs-note">{info.subsError ?? "Subscriptions could not be listed."}</p>
          )}
          <p className="hs-note">
            Peek and Consume work on Pull subscriptions only.
            {info.mode === "temp" && (
              <>
                {" "}
                <b>yours</b> is deleted on Disconnect.
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------- failures ----------

function Failed({ tab, p }: { tab: RequestTab; p: PubsubSession }) {
  const openModal = useStore((s) => s.openModal);
  const update = useStore((s) => s.updateRequest);
  const f = p.failed!;
  const def = tab.request.pubsub ?? defaultPubsub();
  const setMode = (mode: PubsubMode) => update(tab.id, { pubsub: { ...def, mode } });
  const title =
    f.stage === "auth"
      ? "Couldn’t get an access token"
      : f.stage === "topic"
        ? `Couldn’t open topic ${p.topic} in ${p.project}`
        : p.mode === "temp"
          ? "Couldn’t make the temporary subscription"
          : `Couldn’t read subscription ${def.subscription || ""}`.trim();
  const denied = /PERMISSION_DENIED|403/.test(f.message);
  const network = /dns|resolve|connect|timed out|unreachable|refused/i.test(f.message) && !/PERMISSION|UNAUTH/.test(f.message);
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
          {f.stage === "subscription" && p.mode === "temp" && denied && !tab.example && (
            <>
              <button type="button" className="link" onClick={() => setMode("peek")}>
                Peek instead
              </button>
              <button type="button" className="link" onClick={() => setMode("publish")}>
                Publish only
              </button>
            </>
          )}
          {(f.stage === "auth" || denied) && <span className="muted">Check the Auth tab.</span>}
          {network && (
            <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "network" })}>
              Open Network settings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
