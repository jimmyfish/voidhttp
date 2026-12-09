import "./PubsubPane.css";
import { keyLabel } from "../lib/platform";
import { RequestTitle } from "./RequestTitle";
import { useEffect, useState } from "react";
import { useScope, useStore } from "../store";
import type { PubsubDef, RequestTab } from "../types";
import { MODES, authLabel, defaultPubsub } from "../lib/pubsub";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { MethodMenu } from "./MethodMenu";
import { UrlInput } from "./UrlInput";
import type { PaneProps, SwitchProps } from "./paneProps";
import { KVEditor } from "./KVEditor";
import { CodeArea } from "./CodeArea";
import { Plug, Send, TriangleAlert, Unplug, WandSparkles, WrapText, ico } from "./Icon";
import { AuthEditor } from "./PubsubAuth";
import { ProjectPicker, SubscriptionPicker, TopicPicker } from "./PubsubPickers";

type Section = "message" | "attributes" | "read" | "auth" | "settings";

type Props = PaneProps & SwitchProps;

/** The request side of a Pub/Sub tab: project and topic, Connect / Disconnect, the next message, how to read, auth and settings. */
export function PubsubRequestPane({ tab, grow, lookup, vars, missing, path, saveControls, onKind }: Props) {
  const [section, setSection] = useState<Section>("message");
  const update = useStore((s) => s.updateRequest);
  const st = useStore.getState(); // actions only

  const req = tab.request;
  const def: PubsubDef = req.pubsub ?? defaultPubsub();
  const setDef = (patch: Partial<PubsubDef>) => update(tab.id, { pubsub: { ...def, ...patch } });
  const ex = tab.example;
  const busy = !!tab.inflightId;
  const ready = busy && !!tab.ws?.pubsub?.info;
  const lock = !!ex || busy;

  const n = (count: number) => (count ? <span className="n">{count}</span> : null);
  const enabledAttrs = req.headers.filter((h) => h.enabled && h.key).length;
  const d = defaultPubsub();
  const changed = (def.endpoint.trim() ? 1 : 0) + (def.ackDeadline !== d.ackDeadline ? 1 : 0) + (def.keep !== d.keep ? 1 : 0);
  const tabs: [Section, string, number][] = [
    ["message", "Message", 0],
    ["attributes", "Attributes", enabledAttrs],
    ["read", "Read", 0],
    ["auth", "Auth", 0],
    ["settings", "Settings", changed],
  ];

  return (
    <div className="req-pane" style={{ flexGrow: grow }}>
      <form
        className="request-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ex) busy ? st.closeSocket(tab.id) : st.openSocket(tab.id);
        }}
      >
        <div className={`url-field pubsub-field${busy ? " is-live" : ""}`}>
          <MethodMenu value="PUBSUB" disabled={lock} className="method-pick m-PUBSUB" title={busy ? "Disconnect to change the method" : undefined} onPick={onKind}>
            PSUB
          </MethodMenu>
          <div className="rpc-anchor ps-anchor">
            <UrlInput
              lookup={lookup}
              vars={vars}
              aria-label="Google Cloud project ID"
              spellCheck={false}
              autoFocus={!ex}
              readOnly={lock}
              title={busy ? "Disconnect to change the project" : "The Google Cloud project ID"}
              placeholder="Project ID, e.g. acme-staging, or {{gcpProject}}"
              value={req.url}
              onChange={(v) => update(tab.id, { url: v })}
            />
            {!lock && <ProjectPicker tab={tab} def={def} onPick={(url) => update(tab.id, { url })} />}
          </div>
          <span className="mq-scheme" title="How voidHTTP signs in. Change it in Auth.">
            {authLabel(def)}
          </span>
          <span className="gf-sep" aria-hidden="true" />
          <div className="rpc-anchor ps-topic">
            <label className="ns-seg" title={busy ? "Disconnect to change the topic" : undefined}>
              <span className="ns-lbl">Topic</span>
              <input aria-label="Topic" spellCheck={false} placeholder="topic id" readOnly={lock} value={def.topic} onChange={(e) => setDef({ topic: e.target.value })} />
            </label>
            {!lock && <TopicPicker tab={tab} def={def} onPick={(topic) => setDef({ topic })} />}
          </div>
        </div>

        {ex ? null : busy ? (
          <button type="submit" className="btn ws-disconnect" aria-busy={!ready || undefined}>
            <Unplug {...ico} />
            {ready ? "Disconnect" : "Cancel"}
          </button>
        ) : (
          <button type="submit" className="btn btn--primary ws-connect">
            <Plug {...ico} />
            Connect
          </button>
        )}
        {saveControls}
      </form>

      <RequestTitle tab={tab} path={path} missing={missing} lookup={lookup} />

      <nav className="subtabs" aria-label="Request">
        {tabs.map(([s, label, count]) => (
          <button key={s} type="button" className="subtab" aria-pressed={section === s} onClick={() => setSection(s)}>
            {label}
            {n(count)}
          </button>
        ))}
      </nav>

      <div className="section">
        <fieldset className="ro" disabled={!!ex}>
          {section === "message" && <MessageEditor tab={tab} def={def} onChange={setDef} />}
          {section === "attributes" && (
            <>
              <KVEditor rows={req.headers} nameLabel="Attribute" addLabel="Add an attribute" onChange={(headers) => update(tab.id, { headers })} />
              <p className="kv-note">
                Sent with each published message, up to 100. Subscription filters such as <code>attributes.eventType = "x"</code> match on these. Variables work here.
              </p>
            </>
          )}
          {section === "read" && <ReadEditor tab={tab} def={def} lock={busy} onChange={setDef} />}
          {section === "auth" && <AuthEditor tab={tab} def={def} onChange={setDef} />}
          {section === "settings" && <SettingsEditor def={def} onChange={setDef} />}
        </fieldset>
      </div>
    </div>
  );
}

// ---------- the next message ----------

function MessageEditor({ tab, def, onChange }: { tab: RequestTab; def: PubsubDef; onChange: (patch: Partial<PubsubDef>) => void }) {
  const { layers: varLayers } = useScope(tab.id);
  const update = useStore((s) => s.updateRequest);
  const notify = useStore((s) => s.notify);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const setSettings = useStore((s) => s.setSettings);
  const st = useStore.getState();
  const body = tab.request.body;
  const json = body.mode !== "text";
  const setFormat = (mode: "json" | "text") => update(tab.id, { body: { ...body, mode } });
  const w = tab.ws;
  const ready = !!tab.inflightId && !!w?.pubsub?.info && !w.close;
  const connecting = !!tab.inflightId && !ready;

  const beautify = () => {
    try {
      JSON.parse(stripJsonComments(body.raw));
      update(tab.id, { body: { ...body, raw: formatJsonc(body.raw) } });
    } catch (e) {
      notify(`Invalid JSON: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <div className="emit-head">
        <label className="lbl" htmlFor={`ok-${tab.id}`}>
          Ordering key
        </label>
        <input
          id={`ok-${tab.id}`}
          className="ev-input"
          spellCheck={false}
          placeholder="none"
          title="Messages with the same key reach subscribers in order, when the subscription has ordering on"
          value={def.orderingKey}
          onChange={(e) => onChange({ orderingKey: e.target.value })}
        />
        <div className="seg" role="group" aria-label="Format">
          <button type="button" aria-pressed={!json} onClick={() => setFormat("text")}>
            Text
          </button>
          <button type="button" aria-pressed={json} onClick={() => setFormat("json")}>
            JSON
          </button>
        </div>
      </div>
      <CodeArea
        value={body.raw}
        doc={tab.id}
        json={json}
        label="Message data"
        vars={varLayers}
        onChange={(raw) => update(tab.id, { body: { ...body, raw } })}
        placeholder={json ? '{ "transfer_id": "trf_77a0c3" }' : "Text data"}
        wrap={wrap}
        tools={
          <>
            <button
              type="button"
              className="icon-btn"
              title={wrap ? "Don't wrap lines" : "Wrap lines"}
              aria-label="Wrap lines"
              aria-pressed={wrap}
              onClick={() => setSettings({ wrapRequestBody: !wrap })}
            >
              <WrapText {...ico} />
            </button>
            {json && (
              <button type="button" className="btn btn--quiet" onClick={beautify}>
                <WandSparkles {...ico} />
                Beautify
              </button>
            )}
          </>
        }
      />
      <div className="composer-bar">
        <button type="button" className="btn btn--primary" disabled={!ready} onClick={() => st.sendSocketMessage(tab.id)}>
          <Send {...ico} />
          Publish
        </button>
        {ready ? (
          <span className="hint-text push">
            <kbd>{keyLabel("⌘")}</kbd> <kbd>Enter</kbd> publishes to <code>{w!.pubsub!.topic}</code>
          </span>
        ) : connecting ? (
          <span className="hint-text push">Signing in…</span>
        ) : (
          <span className="hint-text push">Connect first, then publish. How messages are read is set in Read.</span>
        )}
      </div>
    </>
  );
}

// ---------- read ----------

function ReadEditor({ tab, def, lock, onChange }: { tab: RequestTab; def: PubsubDef; lock: boolean; onChange: (patch: Partial<PubsubDef>) => void }) {
  const [pullMax, setPullMax] = useState(String(def.pullMax));
  useEffect(() => setPullMax(String(def.pullMax)), [def.pullMax]);
  const existing = def.mode === "peek" || def.mode === "consume";
  const sub = def.subscription.trim() || "the subscription";
  return (
    <>
      <div className="set-list sio-settings kafka-settings">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="ps-mode">
              Read
            </span>
            <span className="desc">
              {def.mode === "temp"
                ? "voidHTTP makes its own subscription on the topic and deletes it on Disconnect. Your services' subscriptions are not touched."
                : def.mode === "peek"
                  ? "Pull from an existing subscription when you press Pull, and hand every message straight back."
                  : def.mode === "consume"
                    ? "Read an existing subscription and ack, like a real subscriber."
                    : "Don't read; only publish. For accounts that may only publish."}
            </span>
          </div>
          <div className="set-ctl">
            <div className="seg seg--lg" role="group" aria-labelledby="ps-mode" title={lock ? "Disconnect to change how it reads" : undefined}>
              {MODES.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={def.mode === v} disabled={lock} onClick={() => onChange({ mode: v })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {def.mode === "temp" && (
          <>
            <div className="set-item">
              <div className="set-text">
                <label className="set-label" htmlFor="ps-filter">
                  Filter
                </label>
                <span className="desc">
                  Optional. Only messages whose attributes match reach the list, e.g. <code>attributes.eventType = "transfer.completed"</code>.
                </span>
              </div>
              <div className="set-ctl">
                <input id="ps-filter" className="field mono" spellCheck={false} placeholder="all messages" readOnly={lock} value={def.filter} onChange={(e) => onChange({ filter: e.target.value })} />
              </div>
            </div>
            <div className="set-item">
              <div className="set-text">
                <span className="set-label" id="ps-order">
                  Message ordering
                </span>
                <span className="desc">Messages with the same ordering key arrive in order.</span>
              </div>
              <div className="set-ctl">
                <input type="checkbox" className="switch" role="switch" aria-labelledby="ps-order" disabled={lock} checked={def.ordering} onChange={(e) => onChange({ ordering: e.target.checked })} />
              </div>
            </div>
          </>
        )}

        {existing && (
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="ps-sub">
                Subscription
              </label>
              <span className="desc">
                A Pull subscription on <code>{def.topic.trim() || "the topic"}</code>.
              </span>
            </div>
            <div className="set-ctl">
              <div className="rpc-anchor ps-sub">
                <input
                  id="ps-sub"
                  className="field mono"
                  spellCheck={false}
                  placeholder="subscription id"
                  readOnly={lock}
                  value={def.subscription}
                  onChange={(e) => onChange({ subscription: e.target.value })}
                />
                {!lock && <SubscriptionPicker tab={tab} def={def} onPick={(subscription) => onChange({ subscription })} />}
              </div>
            </div>
          </div>
        )}
        {def.mode === "peek" && (
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="ps-max">
                Messages per pull
              </label>
              <span className="desc">Messages already in the list are skipped.</span>
            </div>
            <div className="set-ctl">
              <input
                id="ps-max"
                className="field mono narrow"
                inputMode="numeric"
                value={pullMax}
                onChange={(e) => setPullMax(e.target.value.replace(/\D/g, ""))}
                onBlur={() => {
                  const v = Math.min(1000, Math.max(1, Math.floor(Number(pullMax) || 10)));
                  setPullMax(String(v));
                  if (v !== def.pullMax) onChange({ pullMax: v });
                }}
              />
              <span className="unit">messages</span>
            </div>
          </div>
        )}
      </div>
      {def.mode === "temp" && (
        <p className="k-foot">
          Only messages published after Connect arrive. Needs <code>pubsub.subscriptions.create</code> (Pub/Sub Editor); without it, use Peek. If voidHTTP quits without deleting
          it, Google removes the subscription after 24 hours unused.
        </p>
      )}
      {def.mode === "peek" && (
        <p className="set-notice" role="note">
          <TriangleAlert {...ico} />
          <span>
            Each peek counts as a <b>delivery attempt</b>. On a subscription with a dead-letter policy, a message peeked too often moves to the dead-letter topic.
          </span>
        </p>
      )}
      {def.mode === "consume" && (
        <p className="set-notice" role="note">
          <TriangleAlert {...ico} />
          <span>
            Messages voidHTTP reads here are <b>acked and gone</b> for every reader of <code>{sub}</code>, including the service that owns it. Use a subscription made for testing.
          </span>
        </p>
      )}
    </>
  );
}

// ---------- settings ----------

function SettingsEditor({ def, onChange }: { def: PubsubDef; onChange: (patch: Partial<PubsubDef>) => void }) {
  const [ack, setAck] = useState(String(def.ackDeadline));
  const [keep, setKeep] = useState(String(def.keep));
  useEffect(() => setAck(String(def.ackDeadline)), [def.ackDeadline]);
  useEffect(() => setKeep(String(def.keep)), [def.keep]);
  return (
    <>
      <div className="set-list sio-settings kafka-settings">
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="ps-ep">
              Endpoint
            </label>
            <span className="desc">
              A regional endpoint such as <code>asia-southeast2-pubsub.googleapis.com</code> keeps messages in that region.
            </span>
          </div>
          <div className="set-ctl">
            <input id="ps-ep" className="field mono" spellCheck={false} placeholder="pubsub.googleapis.com" value={def.endpoint} onChange={(e) => onChange({ endpoint: e.target.value })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="ps-ack">
              Ack deadline
            </label>
            <span className="desc">For Temporary and Consume. How long a message stays with voidHTTP before Pub/Sub sends it again.</span>
          </div>
          <div className="set-ctl">
            <input
              id="ps-ack"
              className="field mono narrow"
              inputMode="numeric"
              value={ack}
              onChange={(e) => setAck(e.target.value.replace(/\D/g, ""))}
              onBlur={() => {
                const v = Math.min(600, Math.max(10, Math.floor(Number(ack) || 60)));
                setAck(String(v));
                if (v !== def.ackDeadline) onChange({ ackDeadline: v });
              }}
            />
            <span className="unit">seconds</span>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="ps-keep">
              Keep in the list
            </label>
            <span className="desc">Older messages drop off the list. Nothing changes on the topic.</span>
          </div>
          <div className="set-ctl">
            <input
              id="ps-keep"
              className="field mono narrow"
              inputMode="numeric"
              value={keep}
              onChange={(e) => setKeep(e.target.value.replace(/\D/g, ""))}
              onBlur={() => {
                const v = Math.min(100_000, Math.max(50, Math.floor(Number(keep) || 1000)));
                setKeep(String(v));
                if (v !== def.keep) onChange({ keep: v });
              }}
            />
            <span className="unit">messages</span>
          </div>
        </div>
      </div>
      <p className="k-foot">Not built yet: Avro and Protobuf data through Pub/Sub schemas, seeking a subscription to a time or snapshot.</p>
    </>
  );
}
