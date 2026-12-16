import { useStore } from "../store";
import type { MqttDef, MqttWill } from "../types";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { CodeArea } from "./CodeArea";
import { WandSparkles, ico } from "./Icon";
import { QosSeg } from "./MqttFields";
import { NumField } from "./NumField";

export function WillEditor({ doc, def, onChange }: { doc: string; def: MqttDef; onChange: (patch: Partial<MqttDef>) => void }) {
  const w = def.will;
  const set = (patch: Partial<MqttWill>) => onChange({ will: { ...w, ...patch } });
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const notify = useStore((s) => s.notify);
  const v5 = def.version === "5";
  const off = !w.enabled;
  const beautify = () => {
    try {
      JSON.parse(stripJsonComments(w.payload));
      set({ payload: formatJsonc(w.payload) });
    } catch (e) {
      notify(`Invalid JSON: ${(e as Error).message}`);
    }
  };
  return (
    <>
      <div className="set-list sio-settings proto-settings mq-settings">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="w-on">
              Send a Last Will
            </span>
            <span className="desc">If voidHTTP drops off without Disconnect, the broker publishes this message for you.</span>
          </div>
          <div className="set-ctl">
            <input type="checkbox" className="switch" role="switch" aria-labelledby="w-on" checked={w.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          </div>
        </div>
        <div className={`set-item${off ? " off" : ""}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="w-topic">
              Topic
            </label>
          </div>
          <div className="set-ctl">
            <input id="w-topic" className="field mono" spellCheck={false} disabled={off} placeholder="devices/42/status" value={w.topic} onChange={(e) => set({ topic: e.target.value })} />
          </div>
        </div>
        <div className={`set-item${off ? " off" : ""}`}>
          <div className="set-text">
            <span className="set-label">QoS</span>
          </div>
          <div className="set-ctl">
            <QosSeg value={w.qos} lg label="Last Will QoS" onChange={(qos) => set({ qos })} />
          </div>
        </div>
        <div className={`set-item${off ? " off" : ""}`}>
          <div className="set-text">
            <span className="set-label" id="w-ret">
              Retain
            </span>
            <span className="desc">Late subscribers still see the will.</span>
          </div>
          <div className="set-ctl">
            <input type="checkbox" className="switch" role="switch" aria-labelledby="w-ret" disabled={off} checked={w.retain} onChange={(e) => set({ retain: e.target.checked })} />
          </div>
        </div>
        <div className={`set-item${off || !v5 ? " off" : ""}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="w-delay">
              Will delay <span className="v5">MQTT 5</span>
            </label>
            <span className="desc">Wait this long before publishing; a quick reconnect cancels it.</span>
          </div>
          <div className="set-ctl">
            <NumField id="w-delay" value={w.delay} disabled={off || !v5} onChange={(v) => set({ delay: v ?? 0 })} />
            <span className="unit">seconds</span>
          </div>
        </div>
      </div>
      <div className={`mq-head${off ? " off" : ""}`}>
        <span className="lbl">Will message</span>
        <div className="seg push" role="group" aria-label="Format">
          <button type="button" aria-pressed={!w.json} onClick={() => set({ json: false })}>
            Text
          </button>
          <button type="button" aria-pressed={w.json} onClick={() => set({ json: true })}>
            JSON
          </button>
        </div>
      </div>
      <div className={off ? "mq-off" : undefined}>
        <CodeArea
          value={w.payload}
          doc={doc}
          lang={w.json ? "json" : undefined}
          label="Will message"
          onChange={(payload) => set({ payload })}
          placeholder={w.json ? '{ "state": "OFFLINE" }' : "Text message"}
          wrap={wrap}
          tools={
            w.json ? (
              <button type="button" className="btn btn--quiet" onClick={beautify}>
                <WandSparkles {...ico} />
                Beautify
              </button>
            ) : undefined
          }
        />
      </div>
    </>
  );
}
