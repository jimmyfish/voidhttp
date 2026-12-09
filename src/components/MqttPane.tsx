import "./MqttPane.css";
import { keyLabel } from "../lib/platform";
import { TopicsEditor } from "./MqttTopics";
import { RequestTitle } from "./RequestTitle";
import { useEffect, useState, type ReactNode } from "react";
import { useScope, useStore } from "../store";
import type { MqttDef, RequestTab } from "../types";
import { defaultMqtt, propCount, schemeLabel, transportOf } from "../lib/mqtt";
import { resolve } from "../lib/vars";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { MethodMenu } from "./MethodMenu";
import { UrlInput } from "./UrlInput";
import type { PaneProps, SwitchProps } from "./paneProps";
import { KVEditor } from "./KVEditor";
import { CodeArea } from "./CodeArea";
import { CircleCheck, Plug, Send, Unplug, WandSparkles, WrapText, ico } from "./Icon";
import { NumField, QosSeg } from "./MqttFields";
import { WillEditor } from "./MqttWill";

type Section = "message" | "topics" | "auth" | "will" | "settings";

type Props = PaneProps & SwitchProps;

/** The request side of an MQTT tab: broker URL, Connect / Disconnect, the next message, the subscriptions, auth, Last Will and settings. */
export function MqttRequestPane({ tab, grow, lookup, vars, missing, path, saveControls, onKind }: Props) {
  const [section, setSection] = useState<Section>("message");
  const update = useStore((s) => s.updateRequest);
  const st = useStore.getState(); // actions only

  const req = tab.request;
  const def: MqttDef = req.mqtt ?? defaultMqtt();
  const setDef = (patch: Partial<MqttDef>) => update(tab.id, { mqtt: { ...def, ...patch } });
  const ex = tab.example;
  const busy = !!tab.inflightId;
  const ready = busy && !!tab.ws?.mqtt?.conn && !tab.ws.close;
  const lock = !!ex || busy;

  // while connected, the Topics list is the broker's: an edit subscribes or unsubscribes shortly after
  const subsKey = JSON.stringify(def.subs.map((s) => [s.filter, s.qos, s.enabled, s.noLocal, s.retainAsPublished, s.retainHandling]));
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => useStore.getState().syncMqttSubs(tab.id), 400);
    return () => clearTimeout(t);
  }, [ready, subsKey, tab.id]);

  const n = (count: number) => (count ? <span className="n">{count}</span> : null);
  const d = defaultMqtt();
  const changed =
    (def.version !== d.version ? 1 : 0) +
    (def.clientId.trim() ? 1 : 0) +
    (def.cleanStart !== d.cleanStart ? 1 : 0) +
    (def.version === "5" && def.sessionExpiry > 0 ? 1 : 0) +
    (def.keepAlive !== d.keepAlive ? 1 : 0) +
    (def.keep !== d.keep ? 1 : 0);
  const tabs: [Section, string, ReactNode][] = [
    ["message", "Message", null],
    ["topics", "Topics", n(def.subs.filter((s) => s.enabled && s.filter.trim()).length)],
    ["auth", "Auth", n(def.username ? 1 : 0)],
    // biome-ignore lint/correctness/useJsxKeyInIterable: a tuple field, rendered inside a keyed element
    ["will", "Last Will", def.will.enabled ? <span className="mq-has" aria-label="on" /> : null],
    ["settings", "Settings", n(changed)],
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
        <div className={`url-field mqtt-field${busy ? " is-live" : ""}`}>
          <MethodMenu value="MQTT" disabled={lock} className="method-pick m-MQTT" title={busy ? "Disconnect to change the method" : undefined} onPick={onKind}>
            MQTT
          </MethodMenu>
          <UrlInput
            lookup={lookup}
            vars={vars}
            aria-label="Broker URL"
            spellCheck={false}
            autoFocus={!ex}
            readOnly={lock}
            title={busy ? "Disconnect to change the broker" : "mqtt:// TCP · mqtts:// TCP + TLS · ws:// WebSocket · wss:// WebSocket + TLS"}
            placeholder="mqtt://broker.example.com:1883 or {{mqttBroker}}"
            value={req.url}
            onChange={(v) => update(tab.id, { url: v })}
          />
          <SchemeChip url={req.url} version={def.version} tab={tab} />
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
        {tabs.map(([s, label, badge]) => (
          <button key={s} type="button" className="subtab" aria-pressed={section === s} onClick={() => setSection(s)}>
            {label}
            {badge}
          </button>
        ))}
      </nav>

      <div className="section">
        <fieldset className="ro" disabled={!!ex}>
          {section === "message" && <MessageEditor tab={tab} def={def} onChange={setDef} />}
          {section === "topics" && <TopicsEditor tab={tab} def={def} onChange={setDef} />}
          {section === "auth" && <AuthEditor tab={tab} def={def} onChange={setDef} />}
          {section === "will" && <WillEditor doc={tab.id} def={def} onChange={setDef} />}
          {section === "settings" && <SettingsEditor def={def} onChange={setDef} />}
        </fieldset>
      </div>
    </div>
  );
}

/** "MQTT 5 · TLS": the version, and the transport the URL's scheme picks. */
function SchemeChip({ url, version, tab }: { url: string; version: MqttDef["version"]; tab: RequestTab }) {
  const { scope } = useScope(tab.id);
  const resolved = resolve(url, scope);
  const known = transportOf(resolved) !== null;
  return (
    <span
      className={`mq-scheme${known ? "" : " bad"}`}
      title={known ? "From the URL: mqtt:// TCP, mqtts:// TCP + TLS, ws:// WebSocket, wss:// WebSocket + TLS" : "Use mqtt://, mqtts://, ws:// or wss://"}
    >
      {known ? schemeLabel(resolved, version) : "Unknown scheme"}
    </span>
  );
}

// ---------- message ----------

function MessageEditor({ tab, def, onChange }: { tab: RequestTab; def: MqttDef; onChange: (patch: Partial<MqttDef>) => void }) {
  const { layers: varLayers } = useScope(tab.id);
  const [part, setPart] = useState<"payload" | "props">("payload");
  const update = useStore((s) => s.updateRequest);
  const notify = useStore((s) => s.notify);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const setSettings = useStore((s) => s.setSettings);
  const st = useStore.getState();
  const { scope } = useScope(tab.id);
  const body = tab.request.body;
  const json = body.mode !== "text";
  const v5 = def.version === "5";
  const w = tab.ws;
  const ready = !!tab.inflightId && !!w?.mqtt?.conn && !w.close;
  const connecting = !!tab.inflightId && !ready;
  const props = propCount(tab.request);
  const showProps = part === "props" && v5;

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
      <div className="mq-head">
        <label className="lbl" htmlFor={`mq-topic-${tab.id}`}>
          Topic
        </label>
        <input
          id={`mq-topic-${tab.id}`}
          className="ev-input"
          spellCheck={false}
          placeholder="devices/42/cmd"
          value={def.topic}
          onChange={(e) => onChange({ topic: e.target.value })}
        />
        <span className="lbl gap">QoS</span>
        <QosSeg value={def.qos} onChange={(qos) => onChange({ qos })} />
        <label className="mq-check gap" title="The broker keeps the last retained message of a topic and hands it to new subscribers">
          <input type="checkbox" className="switch" role="switch" checked={def.retain} onChange={(e) => onChange({ retain: e.target.checked })} />
          Retain
        </label>
        <div className="seg push" role="group" aria-label="Part">
          <button type="button" aria-pressed={!showProps} onClick={() => setPart("payload")}>
            Payload
          </button>
          <button type="button" aria-pressed={showProps} disabled={!v5} title={v5 ? "MQTT 5 publish properties" : "MQTT 5 only: switch the version in Settings"} onClick={() => setPart("props")}>
            Properties
            {v5 && props > 0 && <span className="mq-has" aria-label="has properties" />}
          </button>
        </div>
      </div>

      {showProps ? (
        <PropsEditor tab={tab} def={def} onChange={onChange} />
      ) : (
        <CodeArea
          value={body.raw}
          doc={tab.id}
          json={json}
          label="Payload"
          vars={varLayers}
          onChange={(raw) => update(tab.id, { body: { ...body, raw } })}
          placeholder={json ? '{ "reason": "cash_jam" }' : "Text payload"}
          wrap={wrap}
          tools={
            <>
              <div className="seg" role="group" aria-label="Format">
                <button type="button" aria-pressed={!json} onClick={() => update(tab.id, { body: { ...body, mode: "text" } })}>
                  Text
                </button>
                <button type="button" aria-pressed={json} onClick={() => update(tab.id, { body: { ...body, mode: "json" } })}>
                  JSON
                </button>
              </div>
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
      )}
      <div className="composer-bar">
        <button type="button" className="btn btn--primary" disabled={!ready} onClick={() => st.sendSocketMessage(tab.id)}>
          <Send {...ico} />
          Publish
        </button>
        {ready ? (
          <span className="hint-text push">
            <kbd>{keyLabel("⌘")}</kbd> <kbd>Enter</kbd> publishes to <code>{resolve(def.topic, scope).trim() || "…"}</code>
          </span>
        ) : connecting ? (
          <span className="hint-text push">Connecting to the broker…</span>
        ) : (
          <span className="hint-text push">Connect first, then publish. Subscriptions live in Topics.</span>
        )}
      </div>
    </>
  );
}

/** MQTT 5 publish properties: a row list, then user properties as key/value rows (the request's headers). */
function PropsEditor({ tab, def, onChange }: { tab: RequestTab; def: MqttDef; onChange: (patch: Partial<MqttDef>) => void }) {
  const update = useStore((s) => s.updateRequest);
  return (
    <>
      <div className="set-list sio-settings mq-props">
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="p-ct">
              Content type
            </label>
            <span className="desc">Any string the subscriber understands, usually a MIME type.</span>
          </div>
          <div className="set-ctl">
            <input id="p-ct" className="field mono" spellCheck={false} placeholder="application/json" value={def.contentType} onChange={(e) => onChange({ contentType: e.target.value })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="p-pf">
              Payload format
            </span>
            <span className="desc">UTF-8 tells the broker and subscribers the payload is text.</span>
          </div>
          <div className="set-ctl">
            <div className="seg seg--lg" role="group" aria-labelledby="p-pf">
              <button type="button" aria-pressed={!def.utf8} onClick={() => onChange({ utf8: false })}>
                Bytes
              </button>
              <button type="button" aria-pressed={def.utf8} onClick={() => onChange({ utf8: true })}>
                UTF-8
              </button>
            </div>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="p-rt">
              Response topic
            </label>
            <span className="desc">Where the receiver should answer. Subscribe to it in Topics to see the reply.</span>
          </div>
          <div className="set-ctl">
            <input id="p-rt" className="field mono" spellCheck={false} placeholder="devices/42/cmd/reply" value={def.responseTopic} onChange={(e) => onChange({ responseTopic: e.target.value })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="p-cd">
              Correlation data
            </label>
            <span className="desc">Echoed back with the reply, so you can match the two.</span>
          </div>
          <div className="set-ctl">
            <input id="p-cd" className="field mono" spellCheck={false} placeholder="{{$guid}}" value={def.correlation} onChange={(e) => onChange({ correlation: e.target.value })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="p-exp">
              Message expiry
            </label>
            <span className="desc">The broker drops the message if nobody took it in time. Empty = never.</span>
          </div>
          <div className="set-ctl">
            <NumField id="p-exp" value={def.messageExpiry} min={1} placeholder="never" onChange={(messageExpiry) => onChange({ messageExpiry })} />
            <span className="unit">seconds</span>
          </div>
        </div>
      </div>
      <p className="mq-sub-h">User properties</p>
      <KVEditor rows={tab.request.headers} nameLabel="Name" addLabel="Add a user property" onChange={(headers) => update(tab.id, { headers })} />
    </>
  );
}

// ---------- auth ----------

function AuthEditor({ tab, def, onChange }: { tab: RequestTab; def: MqttDef; onChange: (patch: Partial<MqttDef>) => void }) {
  const { scope } = useScope(tab.id);
  const t = transportOf(resolve(tab.request.url, scope));
  return (
    <>
      <div className="set-list sio-settings mq-settings">
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mq-user">
              Username
            </label>
            <span className="desc">Leave both empty for a broker without login.</span>
          </div>
          <div className="set-ctl">
            <input id="mq-user" className="field mono" spellCheck={false} placeholder="{{mqttUser}}" value={def.username} onChange={(e) => onChange({ username: e.target.value })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mq-pass">
              Password
            </label>
            <span className="desc">Use a variable so the password stays out of exports.</span>
          </div>
          <div className="set-ctl">
            <input
              id="mq-pass"
              className="field mono"
              spellCheck={false}
              type={def.password.startsWith("{{") ? "text" : "password"}
              placeholder="{{mqttPassword}}"
              value={def.password}
              onChange={(e) => onChange({ password: e.target.value })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <span className="set-label">TLS</span>
            <span className="desc">
              {t?.tls ? "On: " : "Off: "}
              the URL starts with <code>{t?.tls ? (t.ws ? "wss://" : "mqtts://") : t?.ws ? "ws://" : "mqtt://"}</code>. For TLS use <code>mqtts://</code> or <code>wss://</code>. CA and client certificates (mTLS, as
              AWS IoT Core needs) come from Settings › Certificates.
            </span>
          </div>
          <div className="set-ctl">{t?.tls ? <CircleCheck {...ico} className="ico ok-ico" /> : <span className="unit">Off</span>}</div>
        </div>
      </div>
      <p className="k-foot">Not built yet: MQTT 5 enhanced authentication (AUTH packets, e.g. SCRAM or Kerberos).</p>
    </>
  );
}

// ---------- settings ----------

function SettingsEditor({ def, onChange }: { def: MqttDef; onChange: (patch: Partial<MqttDef>) => void }) {
  const v5 = def.version === "5";
  return (
    <>
      <div className="set-list sio-settings mq-settings">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="s-ver">
              MQTT version
            </span>
            <span className="desc">3.1.1 has no publish properties and no MQTT 5 topic options.</span>
          </div>
          <div className="set-ctl">
            <div className="seg seg--lg" role="group" aria-labelledby="s-ver">
              {(["5", "3.1.1"] as MqttDef["version"][]).map((v) => (
                <button key={v} type="button" aria-pressed={def.version === v} onClick={() => onChange({ version: v })}>
                  {v === "5" ? "5.0" : v}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="s-cid">
              Client ID
            </label>
            <span className="desc">Two clients with the same ID kick each other off. Empty = a new random ID on every Connect.</span>
          </div>
          <div className="set-ctl">
            <input id="s-cid" className="field mono" spellCheck={false} placeholder="random: voidhttp + 10 hex digits" value={def.clientId} onChange={(e) => onChange({ clientId: e.target.value })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="s-clean">
              Clean start
            </span>
            <span className="desc">Start fresh: the broker forgets old subscriptions and drops messages it queued for this client ID.</span>
          </div>
          <div className="set-ctl">
            <input type="checkbox" className="switch" role="switch" aria-labelledby="s-clean" checked={def.cleanStart} onChange={(e) => onChange({ cleanStart: e.target.checked })} />
          </div>
        </div>
        <div className={`set-item${v5 ? "" : " off"}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="s-exp">
              Session expiry <span className="v5">MQTT 5</span>
            </label>
            <span className="desc">How long the broker keeps the session after you disconnect. 0 = ends with the connection.</span>
          </div>
          <div className="set-ctl">
            <NumField id="s-exp" value={def.sessionExpiry} disabled={!v5} onChange={(v) => onChange({ sessionExpiry: v ?? 0 })} />
            <span className="unit">seconds</span>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="s-ka">
              Keep alive
            </label>
            <span className="desc">voidHTTP pings the broker this often when nothing else is sent. 0 = never.</span>
          </div>
          <div className="set-ctl">
            <NumField id="s-ka" value={def.keepAlive} max={65_535} onChange={(v) => onChange({ keepAlive: v ?? 0 })} />
            <span className="unit">seconds</span>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="s-keep">
              Keep in the list
            </label>
            <span className="desc">Older messages drop off the list. Nothing changes on the broker.</span>
          </div>
          <div className="set-ctl">
            <NumField id="s-keep" value={def.keep} min={50} max={100_000} onChange={(v) => onChange({ keep: v ?? 1000 })} />
            <span className="unit">messages</span>
          </div>
        </div>
      </div>
      <p className="k-foot">
        WebSocket brokers: put the path in the URL, e.g. <code>wss://broker.example.com/mqtt</code>; without a path voidHTTP uses <code>/mqtt</code>. Not built yet: MQTT 3.1 (protocol
        level 3), topic aliases.
      </p>
    </>
  );
}
