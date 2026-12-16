import "./ResponsePane.css";
import { keyLabel } from "../lib/platform";
import { useMemo, useState } from "react";
import type { RequestTab } from "../types";
import { formatBytes } from "../lib/model";
import { subscribing, useStore } from "../store";
import { isGqlSub } from "../lib/gqlSub";
import { GqlSubResponsePane } from "./GqlSubResponse";
import { isGrpc } from "../lib/grpc";
import { GrpcResponsePane } from "./GrpcResponse";
import { WsResponsePane } from "./WsResponse";
import { isSocket } from "../lib/sio";
import { isKafka } from "../lib/kafka";
import { KafkaResponsePane } from "./KafkaResponse";
import { isMqtt } from "../lib/mqtt";
import { MqttResponsePane } from "./MqttResponse";
import { isPubsub } from "../lib/pubsub";
import { PubsubResponsePane } from "./PubsubResponse";
import { BodyViewer, ExampleBanner, PairsTable, useTabExample } from "./ResponseBody";
import { RunsButton } from "./Runs";
import { Comparable, CompareButton } from "./ResponseDiff";
import { httpSide } from "../lib/compare";
import { BookmarkPlus, Copy, Download, ico } from "./Icon";
import { saveResponseToFile } from "../lib/saveResponse";
import { scriptChain } from "../lib/inherit";
import { useLevels } from "./Inherit";
import { gqlErrors, isGql } from "../lib/graphql";
import { TimingButton, TimingCard, failMessage } from "./Timing";
import { ConsoleView, FailBox, FailConsole, GqlErrCount, GqlErrorList, Idle, Pending, ResponseShell, ScriptBlocked, TestsView } from "./StreamKit";
import { copyText } from "../lib/clipboard";
import { headerOf } from "../lib/headerNames";

/** Compare mode's tab names for an HTTP or GraphQL response. */
const HTTP_LABELS = { body: "Body", groups: ["Headers"] };

export function ResponsePane({ tab, grow }: { tab: RequestTab; grow: number }) {
  if (isKafka(tab.request)) return <KafkaResponsePane tab={tab} grow={grow} />;
  if (isMqtt(tab.request)) return <MqttResponsePane tab={tab} grow={grow} />;
  if (isPubsub(tab.request)) return <PubsubResponsePane tab={tab} grow={grow} />;
  if (isSocket(tab.request)) return <WsResponsePane tab={tab} grow={grow} />;
  // a GraphQL subscription (or one still open after the picked operation changed) streams like a socket
  if (isGqlSub(tab.request) || subscribing(tab)) return <GqlSubResponsePane tab={tab} grow={grow} />;
  return isGrpc(tab.request) ? <GrpcResponsePane tab={tab} grow={grow} /> : <HttpResponsePane tab={tab} grow={grow} />;
}

function HttpResponsePane({ tab, grow }: { tab: RequestTab; grow: number }) {
  const [sub, setSub] = useState<"body" | "headers" | "tests" | "console">("body");
  const notify = useStore((s) => s.notify);
  const openModal = useStore((s) => s.openModal);
  const maxMb = useStore((s) => s.settings.keepResponseMaxMb ?? 1);
  // an example tab reads when it was saved and what was masked from the example in its collection
  const example = useTabExample(tab);
  const res = tab.response;
  const run = tab.scripts;
  const bodyDropped = !!tab.fromHistory?.bodyDropped;
  // this response as one side of a comparison
  const side = useMemo(() => (res ? httpSide(res, bodyDropped) : null), [res, bodyDropped]);
  // GraphQL errors ride on 200 OK: counted beside the status, listed above the body
  const gql = isGql(tab.request);
  const errors = useMemo(() => (gql && res && res.bodyEncoding === "utf8" ? gqlErrors(res.body) : []), [gql, res]);
  // Tests and Console show for a request with scripts, or after a send that ran some
  // (its own, or ones its collection or folders run around it)
  const levels = useLevels(tab);
  const scripted =
    !!run ||
    !!tab.request.assertions?.some((a) => a.enabled) ||
    scriptChain(levels, tab.request.scripts, "pre").length > 0 ||
    scriptChain(levels, tab.request.scripts, "post").length > 0;

  if (tab.inflightId)
    return (
      <ResponseShell grow={grow}>
        <Pending label="Sending…" />
      </ResponseShell>
    );
  if (tab.error)
    return (
      <ResponseShell grow={grow}>
        <FailBox title="Could not get a response" msg={failMessage(tab.error, tab.errorTiming)}>
          {tab.errorTiming && <TimingCard t={tab.errorTiming} />}
        </FailBox>
        <FailConsole run={run} />
      </ResponseShell>
    );
  if (!res && run?.failed?.src === "pre")
    return (
      <ResponseShell grow={grow}>
        <ScriptBlocked run={run} tabId={tab.id} status="Not sent" />
      </ResponseShell>
    );
  if (!res)
    return (
      <ResponseShell grow={grow}>
        <Idle tab={tab}>
          <strong>No response yet</strong>
          <span>
            Press <kbd>{keyLabel("⌘")}</kbd> <kbd>Enter</kbd> to send
          </span>
        </Idle>
      </ResponseShell>
    );

  const contentType = headerOf(res.headers, "content-type") ?? "";
  const statusClass = res.status < 300 ? "ok" : res.status < 400 ? "redir" : "fail";
  const isImage = /^image\//i.test(contentType);
  const dropped = bodyDropped;

  const copyRaw = () => copyText(res.body, "Response copied");
  const saveExample = !tab.example && (
    <button
      type="button"
      className="icon-btn"
      title="Save as example"
      aria-label="Save as example"
      onClick={() => openModal({ kind: "example", request: useStore.getState().effectiveRequest(tab.id), response: res, target: tab.savedRef })}
    >
      <BookmarkPlus {...ico} />
    </button>
  );
  const compareBtn = <CompareButton tab={tab} />;
  const saveFile = (
    <button type="button" className="icon-btn" title="Save response to file" aria-label="Save response to file" onClick={() => void saveResponseToFile(res, { notify, clear: () => useStore.setState({ toast: null, toastAction: null }) })}>
      <Download {...ico} />
    </button>
  );

  const meta = (
    <span className="meta">
      <span className={statusClass}>
        {res.status} {res.statusText}
      </span>
      {errors.length > 0 && <GqlErrCount n={errors.length} />}
      <TimingButton
        t={res.timing}
        label={`${res.elapsedMs} ms`}
        protocol={[res.httpVersion.replace(/^HTTP\/([23])\.0$/, "HTTP/$1"), res.timing?.tls].filter(Boolean).join(" · ")}
      />
      <span className="dim">{formatBytes(res.size)}</span>
    </span>
  );

  return (
    <ResponseShell grow={grow}>
      <Comparable tab={tab} side={side} labels={HTTP_LABELS} meta={meta} hint="Send to get a fresh response">
        {tab.example && <ExampleBanner example={example} />}
        <nav className="subtabs" aria-label="Response">
          <button type="button" className="subtab" aria-pressed={sub === "body"} onClick={() => setSub("body")}>
            Body
          </button>
          <button type="button" className="subtab" aria-pressed={sub === "headers"} onClick={() => setSub("headers")}>
            Headers <span className="n">{res.headers.length}</span>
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
          {meta}
          {/* History sits in the body's toolbar, where a narrow pane still shows it; views without one keep it up here */}
          {!(sub === "body" && !dropped) && <RunsButton tab={tab} />}
        </nav>

        {sub === "tests" && scripted ? (
          <TestsView run={run} tab={tab} />
        ) : sub === "console" && scripted ? (
          <ConsoleView run={run} tabId={tab.id} />
        ) : sub === "headers" ? (
          <PairsTable rows={res.headers} />
        ) : dropped ? (
          <div className="empty">
            <strong>Body not kept</strong>
            <span>
              {formatBytes(res.size)} is over the {maxMb} MB history limit. Status and headers were kept.
            </span>
          </div>
        ) : res.bodyEncoding === "base64" ? (
          <>
            <div className="res-tools">
              <span className="push" />
              <RunsButton tab={tab} />
              {compareBtn}
              {saveExample}
              {saveFile}
              <button type="button" className="icon-btn" title="Copy response" aria-label="Copy response" onClick={copyRaw}>
                <Copy {...ico} />
              </button>
            </div>
            {isImage ? (
              <img className="preview-img" src={`data:${contentType};base64,${res.body}`} alt="Response image" />
            ) : (
              <p className="binary">
                Binary response ({formatBytes(res.size)}, {contentType || "unknown type"}). Not displayed.
              </p>
            )}
          </>
        ) : (
          <>
            {errors.length > 0 && <GqlErrorList errors={errors} tabId={tab.id} canJump={!tab.example} />}
            <BodyViewer tabId={tab.id} body={res.body} contentType={contentType} example={!!tab.example} lead={<RunsButton tab={tab} />} tools={<>{compareBtn}{saveExample}{saveFile}</>} />
          </>
        )}
      </Comparable>
    </ResponseShell>
  );
}
