import "./MqttTopics.css";
import { useEffect, useState, type ReactNode } from "react";
import { useDismiss } from "./useDismiss";
import { useScope } from "../store";
import type { MqttDef, MqttSub, RequestTab } from "../types";
import { filterProblem, mqttSub } from "../lib/mqtt";
import { resolve } from "../lib/vars";
import { Ellipsis, X, ico } from "./Icon";
import { QosSeg } from "./MqttFields";

export function TopicsEditor({ tab, def, onChange }: { tab: RequestTab; def: MqttDef; onChange: (patch: Partial<MqttDef>) => void }) {
  const [draft, setDraft] = useState("");
  const { scope } = useScope(tab.id);
  const w = tab.ws;
  const ready = !!tab.inflightId && !!w?.mqtt?.conn && !w.close;
  const v5 = def.version === "5";
  const setSub = (id: string, patch: Partial<MqttSub>) => onChange({ subs: def.subs.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const add = () => {
    const f = draft.trim();
    if (!f) return;
    onChange({ subs: [...def.subs, mqttSub(f, def.subs[def.subs.length - 1]?.qos ?? 0)] });
    setDraft("");
  };

  const state = (s: MqttSub): ReactNode => {
    const filter = resolve(s.filter, scope).trim();
    if (!filter) return null;
    if (!s.enabled) return <span className="dim">Off</span>;
    const local = filterProblem(filter);
    if (local) return <span className="fail" title={local}>{local}</span>;
    if (!ready) return null;
    const got = w!.mqtt!.subs[filter];
    if (!got || got.qos !== s.qos) return <span className="dim">Subscribing…</span>;
    if (got.error)
      return (
        <span className="fail" title={got.error}>
          {got.error}
        </span>
      );
    return (
      <>
        <span className="ok">Granted QoS {got.granted}</span>
        {got.granted !== undefined && got.granted < got.qos && <span className="dim"> · asked {got.qos}</span>}
      </>
    );
  };

  return (
    <>
      <table className="kv subs">
        <thead>
          <tr>
            <th className="check">
              <span className="visually-hidden">Subscribed</span>
            </th>
            <th>Topic filter</th>
            <th className="qos-cell">QoS</th>
            <th className="state-cell">{ready ? "Broker" : ""}</th>
            <th className="opt-cell">
              <span className="visually-hidden">Options</span>
            </th>
            <th className="del">
              <span className="visually-hidden">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {def.subs.map((s) => {
            const st = state(s);
            const denied = ready && s.enabled && !!w!.mqtt!.subs[resolve(s.filter, scope).trim()]?.error;
            return (
              <tr key={s.id} className={!s.enabled ? "off" : denied ? "denied" : ""}>
                <td className="check">
                  <input type="checkbox" checked={s.enabled} aria-label={`Subscribe to ${s.filter}`} onChange={(e) => setSub(s.id, { enabled: e.target.checked })} />
                </td>
                <td>
                  <FilterInput value={s.filter} onCommit={(filter) => setSub(s.id, { filter })} />
                </td>
                <td className="qos-cell">
                  <QosSeg value={s.qos} onChange={(qos) => setSub(s.id, { qos })} />
                </td>
                <td className="state-cell">{st}</td>
                <td className="opt-cell">{v5 && <SubOptions sub={s} onChange={(patch) => setSub(s.id, patch)} />}</td>
                <td className="del">
                  <button type="button" className="icon-btn" aria-label={`Remove ${s.filter}`} title="Remove" onClick={() => onChange({ subs: def.subs.filter((x) => x.id !== s.id) })}>
                    <X {...ico} />
                  </button>
                </td>
              </tr>
            );
          })}
          <tr className="add">
            <td className="check" />
            <td>
              <input
                className="field"
                spellCheck={false}
                placeholder="Add a topic filter, e.g. sensors/+/temp"
                aria-label="Add a topic filter"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
                onBlur={add}
              />
            </td>
            <td className="qos-cell" />
            <td className="state-cell" />
            <td className="opt-cell" />
            <td className="del" />
          </tr>
        </tbody>
      </table>
      <div className="subs-foot">
        <span className="hint-text">
          {ready ? "Changes apply at once while connected. " : "Connect subscribes to every row that's on. "}
          <code>+</code> matches one level, <code>#</code> the rest. {v5 && <><code>$share/group/…</code> shares messages with other clients in the group.</>}
        </span>
      </div>
    </>
  );
}

/** A topic filter, kept on Enter or when the field loses focus (Escape goes back), so a half-typed filter is never subscribed. */
function FilterInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    if (text !== value) onCommit(text);
  };
  return (
    <input
      className="field"
      spellCheck={false}
      aria-label="Topic filter"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        } else if (e.key === "Escape") setText(value);
      }}
    />
  );
}

/** MQTT 5 options of one subscription, behind its "…". */
function SubOptions({ sub, onChange }: { sub: MqttSub; onChange: (patch: Partial<MqttSub>) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const set = sub.noLocal || sub.retainAsPublished || sub.retainHandling !== 0;
  return (
    <div className="opt-wrap" ref={ref}>
      <button
        type="button"
        className={`icon-btn${set ? " on" : ""}`}
        aria-label={`Options for ${sub.filter}`}
        title={set ? "MQTT 5 options (changed)" : "MQTT 5 options"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis {...ico} />
      </button>
      {open && (
        <div className="menu sub-menu" role="menu" aria-label="Subscription options">
          <label className="opt">
            <span>
              <span className="t">No local</span>
              <span className="d">Skip messages this connection published itself</span>
            </span>
            <input type="checkbox" className="switch" role="switch" checked={sub.noLocal} onChange={(e) => onChange({ noLocal: e.target.checked })} />
          </label>
          <label className="opt">
            <span>
              <span className="t">Retain as published</span>
              <span className="d">Keep the retain flag the publisher set</span>
            </span>
            <input type="checkbox" className="switch" role="switch" checked={sub.retainAsPublished} onChange={(e) => onChange({ retainAsPublished: e.target.checked })} />
          </label>
          <hr />
          <div className="opt">
            <span>
              <span className="t">Retained messages</span>
              <span className="d">What the broker sends right after subscribing</span>
            </span>
            <div className="seg" role="group" aria-label="Retained messages">
              {(
                [
                  [0, "Send"],
                  [1, "If new"],
                  [2, "Never"],
                ] as [MqttSub["retainHandling"], string][]
              ).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={sub.retainHandling === v} onClick={() => onChange({ retainHandling: v })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <p className="menu-note">MQTT 5 only. A change subscribes again.</p>
        </div>
      )}
    </div>
  );
}
