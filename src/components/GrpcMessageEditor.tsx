import type { GrpcDef, RequestTab } from "../types";
import { useScope, useStore } from "../store";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { CodeArea } from "./CodeArea";
import { keyLabel } from "../lib/platform";
import { Braces, Send, WandSparkles, WrapText, ico } from "./Icon";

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
  const notify = useStore((s) => s.notify);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const setSettings = useStore((s) => s.setSettings);
  const st = useStore.getState();
  const body = tab.request.body;
  const open = !!tab.inflightId && !!tab.grpc?.sendOpen;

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
        <button type="button" className="icon-btn" title="Beautify" aria-label="Beautify" onClick={beautify}>
          <WandSparkles {...ico} />
        </button>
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
