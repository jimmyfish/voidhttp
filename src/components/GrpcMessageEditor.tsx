import "./GrpcMessageEditor.css";
import type { GrpcDef, RequestTab } from "../types";
import { useScope, useStore } from "../store";
import { CodeArea } from "./CodeArea";
import { keyLabel } from "../lib/platform";
import { Braces, Send, ico } from "./Icon";
import { JsonCodeToolbar } from "./PaneKit";

// ---------- message ----------

export function GrpcMessageEditor({
  tab,
  def,
  streamsOut,
  canFill,
  onFill,
}: {
  tab: RequestTab;
  def: GrpcDef;
  streamsOut: boolean;
  canFill: boolean;
  onFill: () => void;
}) {
  const { layers: varLayers } = useScope(tab.id);
  const update = useStore((s) => s.updateRequest);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const st = useStore.getState();
  const body = tab.request.body;
  const open = !!tab.inflightId && !!tab.grpc?.sendOpen;

  return (
    <>
      <div className="msg-head">
        <span className="msg-title">
          <span className="lbl">{streamsOut ? "Next message" : "Request"}</span>
          {def.inputType && (
            <span className="type" title={def.inputType}>
              {def.inputType}
            </span>
          )}
        </span>
        <button type="button" className="btn btn--quiet push" title="Fill every field with a sample value" disabled={!canFill} onClick={onFill}>
          <Braces {...ico} />
          Fill example
        </button>
        {/* in the header, not floating over the editor: there they covered the ends of long lines */}
        <JsonCodeToolbar value={body.raw} onChange={(raw) => update(tab.id, { body: { ...body, raw } })} iconOnly />
      </div>
      <CodeArea
        value={body.raw}
        doc={tab.id}
        lang="json"
        label={streamsOut ? "Next message" : "Request message"}
        vars={varLayers}
        onChange={(raw) => update(tab.id, { body: { ...body, mode: "json", raw } })}
        placeholder="{ }"
        wrap={wrap}
      />
      {streamsOut && (
        <div className="composer-bar">
          {open ? (
            <>
              <button type="button" className="btn btn--primary" onClick={() => st.sendGrpcMessage(tab.id)}>
                <Send {...ico} />
                Send message
              </button>
              <span className="hint-text">
                <kbd>{keyLabel("⌘")}</kbd> <kbd>Enter</kbd> sends the next message
              </span>
              <button
                type="button"
                className="btn push"
                title="Tell the server you are done sending; replies keep coming"
                onClick={() => st.endGrpcSending(tab.id)}
              >
                End sending
              </button>
            </>
          ) : (
            <span className="hint-text">
              {tab.inflightId ? "Sending has ended; replies keep coming until the server ends the call." : "Invoke opens the stream, then you send messages one by one."}
            </span>
          )}
        </div>
      )}
    </>
  );
}
