import "./GrpcResponse.css";
import { keyLabel } from "../lib/platform";
import { useEffect, useMemo, useState } from "react";
import type { GrpcResult, RequestTab } from "../types";
import { formatBytes } from "../lib/model";
import { highlightLines, prettyOrSelf } from "../lib/highlight";
import { durationSecs, seconds } from "../lib/time";
import { grpcSide } from "../lib/compare";
import { useStore } from "../store";
import { BodyViewer, ExampleBanner, PairsTable, useTabExample } from "./ResponseBody";
import { RunsButton } from "./Runs";
import { Comparable, CompareButton } from "./ResponseDiff";
import { ConsoleView, FailBox, FailConsole, Idle, Pending, ResponseShell, ScriptBlocked, TestsView, copyJson } from "./StreamKit";
import { useLevels } from "./Inherit";
import { TimingButton, TimingCard } from "./Timing";
import { scriptChain } from "../lib/inherit";
import { useOpenRows, useStickToBottom, useTicker } from "./useStream";
import { FoldingCode } from "./useCodeFold";
import { ArrowDown, ArrowUp, BookmarkPlus, Copy, Trash2, ico } from "./Icon";

type Sub = "body" | "metadata" | "trailers" | "tests" | "console";

/** Compare mode's tab names for a unary call. */
const GRPC_LABELS = { body: "Message", groups: ["Metadata", "Trailers"] };

/** "Save as example", once the call has ended; an example tab has nothing to save. */
function SaveExampleButton({ tab, g }: { tab: RequestTab; g: GrpcResult }) {
  const openModal = useStore((s) => s.openModal);
  if (tab.example || !g.end || tab.inflightId) return null;
  return (
    <button
      type="button"
      className="icon-btn"
      title="Save as example"
      aria-label="Save as example"
      onClick={() => openModal({ kind: "example", request: useStore.getState().effectiveRequest(tab.id), response: g, target: tab.savedRef })}
    >
      <BookmarkPlus {...ico} />
    </button>
  );
}

/** The response side of a gRPC tab: one reply (or error) for unary calls, a live message list for streams. */
export function GrpcResponsePane({ tab, grow }: { tab: RequestTab; grow: number }) {
  const [sub, setSub] = useState<Sub>("body");
  const example = useTabExample(tab);
  const g = tab.grpc;
  // a new call starts on its messages; trailers do not exist yet
  useEffect(() => setSub("body"), [g?.callId]);
  const bodyDropped = !!tab.fromHistory?.bodyDropped;
  // an ended unary call as one side of a comparison
  const side = useMemo(() => (g ? grpcSide(g, bodyDropped) : null), [g, bodyDropped]);
  // Tests and Console show for a request with scripts, or after a call that ran some (its own, or its collection's and folders')
  const run = tab.scripts;
  const levels = useLevels(tab);
  const scripted = !!run || scriptChain(levels, tab.request.scripts, "pre").length > 0 || scriptChain(levels, tab.request.scripts, "post").length > 0;

  if (tab.error)
    return (
      <ResponseShell grow={grow}>
        <FailBox title="Could not call the method" msg={tab.error}>
          {tab.errorTiming && <TimingCard t={tab.errorTiming} />}
        </FailBox>
        <FailConsole run={tab.scripts} />
      </ResponseShell>
    );
  if (!g && run?.failed?.src === "pre")
    return (
      <ResponseShell grow={grow}>
        <ScriptBlocked run={run} tabId={tab.id} status="Not called" />
      </ResponseShell>
    );
  // the pre-request scripts are running: the call has not started yet
  if (tab.inflightId && g?.callId !== tab.inflightId)
    return (
      <ResponseShell grow={grow}>
        <Pending label="Calling…" />
      </ResponseShell>
    );
  if (!g)
    return (
      <ResponseShell grow={grow}>
        <Idle tab={tab}>
          <strong>No response yet</strong>
          <span>
            Press <kbd>{keyLabel("⌘")}</kbd> <kbd>Enter</kbd> to invoke
          </span>
        </Idle>
      </ResponseShell>
    );

  const streamed = g.stream !== "unary";
  // History sits in the body's toolbar, where a narrow pane still shows it; only a view without one keeps it up here
  const unaryEmpty = g.end?.code === 0 && !g.messages.some((m) => m.dir === "in");
  const runsInTools = sub === "body" && (streamed || (!!g.end && !unaryEmpty));
  if (!streamed && !g.end)
    return (
      <ResponseShell grow={grow}>
        <Pending label="Calling…" />
      </ResponseShell>
    );

  return (
    <ResponseShell grow={grow}>
      {/* a call running again keeps its last reply on screen, not the comparison */}
      <Comparable tab={tab} side={tab.inflightId ? null : side} labels={GRPC_LABELS} meta={<StatusLine g={g} live={false} />} hint="Invoke to call it again">
        {tab.example && <ExampleBanner example={example} />}
        <nav className="subtabs" aria-label="Response">
          <button type="button" className="subtab" aria-pressed={sub === "body"} onClick={() => setSub("body")}>
            {streamed ? (
              <>
                Messages <span className="n">{(g.dropped ?? 0) + g.messages.length}</span>
              </>
            ) : g.end?.code === 0 ? (
              "Message"
            ) : (
              "Error"
            )}
          </button>
          <button type="button" className="subtab" aria-pressed={sub === "metadata"} onClick={() => setSub("metadata")}>
            Metadata {g.headers.length > 0 && <span className="n">{g.headers.length}</span>}
          </button>
          <button
            type="button"
            className="subtab"
            aria-pressed={sub === "trailers"}
            disabled={!g.end}
            title={g.end ? undefined : "Trailers arrive when the call ends"}
            onClick={() => setSub("trailers")}
          >
            Trailers {!!g.end?.trailers.length && <span className="n">{g.end.trailers.length}</span>}
          </button>
          {scripted && (
            <button type="button" className="subtab" aria-pressed={sub === "tests"} onClick={() => setSub("tests")}>
              Tests
              {!!run?.tests.length && (
                <span className={`n${run.tests.some((t) => !t.passed) ? " fail" : ""}`}>
                  {run.tests.filter((t) => t.passed).length}/{run.tests.length}
                </span>
              )}
            </button>
          )}
          {scripted && (
            <button type="button" className="subtab" aria-pressed={sub === "console"} onClick={() => setSub("console")}>
              Console
              {!!run?.logs.length && <span className={`n${run.logs.some((l) => l.level === "error") ? " fail" : ""}`}>{run.logs.length}</span>}
            </button>
          )}
          <StatusLine g={g} live={!!tab.inflightId} />
          {!tab.inflightId && !runsInTools && <RunsButton tab={tab} />}
        </nav>

        {sub === "tests" && scripted ? (
          <TestsView run={run} tab={tab} grpc />
        ) : sub === "console" && scripted ? (
          <ConsoleView run={run} tabId={tab.id} />
        ) : sub === "metadata" ? (
          <PairsTable rows={g.headers} empty="The server sent no metadata." />
        ) : sub === "trailers" && g.end ? (
          <PairsTable rows={g.end.trailers} empty="The server sent no trailers." />
        ) : streamed ? (
          <MessageList tab={tab} g={g} />
        ) : (
          <UnaryBody tab={tab} g={g} />
        )}
      </Comparable>
    </ResponseShell>
  );
}

function StatusLine({ g, live }: { g: GrpcResult; live: boolean }) {
  // the elapsed time counts up while a stream is open
  useTicker(1000, live);
  const received = g.messages.filter((m) => m.dir === "in");
  const sent = g.messages.length - received.length;
  const size = received.reduce((n, m) => n + m.size, 0);
  const count =
    g.stream === "unary"
      ? null
      : g.stream === "server"
        ? `${(g.dropped ?? 0) + received.length} received`
        : `${sent} sent · ${received.length} received`;
  const elapsed = durationSecs(g.end ? g.end.elapsedMs : Date.now() - g.startedAt);
  return (
    <span className="meta">
      {g.end ? (
        <span className={g.end.code === 0 ? "ok" : "fail"}>
          {g.end.code} {g.end.status}
        </span>
      ) : (
        <span className="live">
          <span className="live-dot" aria-hidden="true" />
          Streaming
        </span>
      )}
      {/* while a unary call runs (or a stream before its headers) the time just ticks */}
      {g.end || (g.timing && g.stream !== "unary") ? (
        <TimingButton
          t={g.timing}
          label={elapsed}
          protocol={["gRPC", g.timing?.tls].filter(Boolean).join(" · ")}
          title={g.stream === "unary" ? "Timing" : "Timing until headers"}
        />
      ) : (
        <span className="dim">{elapsed}</span>
      )}
      {count && <span className="dim">{count}</span>}
      {g.end && <span className="dim">{formatBytes(size)}</span>}
      <span className="dim">{g.tls ? "gRPC · TLS" : "gRPC"}</span>
    </span>
  );
}

/** A unary reply, or the error status with its details, in the same viewer as an HTTP body. */
function UnaryBody({ tab, g }: { tab: RequestTab; g: GrpcResult }) {
  const maxMb = useStore((s) => s.settings.keepResponseMaxMb ?? 1);
  const end = g.end!;
  const reply = [...g.messages].reverse().find((m) => m.dir === "in");
  if (end.code === 0 && !reply)
    return tab.fromHistory?.bodyDropped ? (
      <div className="empty">
        <strong>Message not kept</strong>
        <span>It was over the {maxMb} MB history limit. Status and metadata were kept.</span>
      </div>
    ) : (
      <div className="empty">
        <strong>No message</strong>
        <span>The call ended OK without a reply.</span>
      </div>
    );
  const body =
    end.code === 0
      ? reply!.json
      : JSON.stringify({
          code: end.code,
          status: end.status,
          message: end.message,
          ...(end.details && { details: JSON.parse(end.details) }),
        });
  return (
    <BodyViewer
      key={`${g.callId}-${end.code}`}
      tabId={tab.id}
      body={body}
      contentType="application/json"
      example={!!tab.example}
      lead={!tab.inflightId && <RunsButton tab={tab} />}
      tools={
        <>
          <CompareButton tab={tab} />
          <SaveExampleButton tab={tab} g={g} />
        </>
      }
    />
  );
}

/** Stream messages, newest last; click one to read it in full. */
function MessageList({ tab, g }: { tab: RequestTab; g: GrpcResult }) {
  const clear = useStore((s) => s.clearGrpcMessages);
  const [open, toggle] = useOpenRows();
  const base = g.dropped ?? 0;

  // follow new messages while the list is scrolled to the bottom
  const stick = useStickToBottom([g.messages.length, g.end]);

  const copyAll = () =>
    copyJson(
      g.messages.map((m) => {
        try {
          return JSON.parse(m.json);
        } catch {
          return m.json;
        }
      }),
      "message",
    );

  const end = g.end;
  const live = !!tab.inflightId && !end;
  return (
    <>
      <div className="res-tools">
        <span className="dir-legend">
          <span className="out">
            <ArrowUp {...ico} />
            Sent
          </span>
          <span className="in">
            <ArrowDown {...ico} />
            Received
          </span>
        </span>
        <span style={{ marginLeft: "auto" }} />
        {!tab.inflightId && <RunsButton tab={tab} />}
        <SaveExampleButton tab={tab} g={g} />
        <button
          type="button"
          className="icon-btn"
          title="Copy all messages as JSON"
          aria-label="Copy all messages"
          disabled={!g.messages.length}
          onClick={copyAll}
        >
          <Copy {...ico} />
        </button>
        {!tab.example && (
          <button type="button" className="icon-btn" title="Clear messages" aria-label="Clear messages" disabled={!g.messages.length} onClick={() => clear(tab.id)}>
            <Trash2 {...ico} />
          </button>
        )}
      </div>
      <div className="res-body">
        <div className="stream" {...stick}>
          {base > 0 && <div className="smsg-wait">{base} earlier messages not kept</div>}
          {g.messages.map((m, i) => {
            const n = base + i + 1;
            return (
              <MessageRow key={n} n={n} m={m} open={open.has(n)} onToggle={() => toggle(n)} />
            );
          })}
          {live && (
            <div className="smsg-wait">
              <span className="spinner" />
              {g.sendOpen ? "Stream open · waiting for the server" : "Waiting for the next message"}
            </div>
          )}
          {end && <EndRow end={end} />}
          {!live && !end && g.messages.length === 0 && <div className="smsg-wait">No messages</div>}
        </div>
      </div>
    </>
  );
}

function MessageRow({ n, m, open, onToggle }: { n: number; m: GrpcResult["messages"][number]; open: boolean; onToggle: () => void }) {
  const html = useMemo(() => (open ? highlightLines(prettyOrSelf(m.json), true) : ""), [open, m.json]);
  return (
    <>
      <button
        type="button"
        className={`smsg ${m.dir}`}
        aria-expanded={open}
        aria-label={`${m.dir === "in" ? "Received" : "Sent"} message ${n}`}
        onClick={onToggle}
      >
        {m.dir === "in" ? <ArrowDown {...ico} /> : <ArrowUp {...ico} />}
        <span className="n">{n}</span>
        <span className="t">{seconds(m.atMs)}</span>
        <span className="p">{m.json}</span>
      </button>
      {open && (
        <div className="smsg-open">
          <FoldingCode html={html} />
        </div>
      )}
    </>
  );
}

function EndRow({ end }: { end: NonNullable<GrpcResult["end"]> }) {
  const [showDetails, setShowDetails] = useState(false);
  const html = useMemo(() => (end.details && showDetails ? highlightLines(prettyOrSelf(end.details), true) : ""), [end.details, showDetails]);
  const after = durationSecs(end.elapsedMs);
  const text =
    end.code === 0
      ? `Server ended the stream after ${after}`
      : end.code === 1 && end.message === "Cancelled by you"
        ? `Cancelled by you after ${after}`
        : end.message || `Ended after ${after}`;
  return (
    <>
      <div className="smsg-end" role="status">
        <span className={end.code === 0 ? "ok" : "fail"}>
          {end.code} {end.status}
        </span>
        <span className="end-text">{text}</span>
        {end.details && (
          <button type="button" className="link" onClick={() => setShowDetails(!showDetails)}>
            {showDetails ? "Hide details" : "Details"}
          </button>
        )}
      </div>
      {showDetails && (
        <div className="smsg-open">
          <FoldingCode html={html} />
        </div>
      )}
    </>
  );
}
