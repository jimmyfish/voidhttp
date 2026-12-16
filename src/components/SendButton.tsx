import "./SendButton.css";
import { keyLabel } from "../lib/platform";
import { useState } from "react";
import { subscribing, useStore } from "../store";
import type { RequestTab } from "../types";
import { toCurl } from "../lib/curl";
import { hasScript } from "../lib/script";
import { isGql } from "../lib/graphql";
import { isGqlSub } from "../lib/gqlSub";
import { KEYS } from "../shortcuts";
import { ChevronDown, CircleStop, CodeXml, Copy, LoaderCircle, Radio, SendHorizontal, SlidersHorizontal, ico } from "./Icon";
import { copyText } from "../lib/clipboard";
import { useDismiss } from "./useDismiss";

/**
 * The request line's submit control for HTTP and GraphQL: Send with its menu, Cancel while a request is out, or for a
 * subscription Subscribe, then Cancel / Unsubscribe. The form's submit sends or cancels; this only draws the state.
 */
export function SendButton({ tab, onSettings }: { tab: RequestTab; onSettings: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));
  const st = useStore.getState(); // actions only
  const req = tab.request;
  // a subscription goes over a WebSocket: Subscribe instead of Send; `live` once its socket is connecting or open
  const subOp = isGql(req) && isGqlSub(req);
  const live = subscribing(tab);
  const loading = !!tab.inflightId;

  const copyCurl = async () => {
    setMenuOpen(false);
    // a token already in hand goes in; Copy never starts a sign-in
    const built = await st.sendable(tab.id, { req, fetch: false }).catch((e) => void st.notify(`Could not copy: ${e}`));
    if (built) await copyText(toCurl(built.req, built.options), "cURL copied to clipboard");
  };

  if (live || (subOp && loading))
    return (
      // Cancel while the scripts run or the socket opens, Unsubscribe once the server acknowledged
      <button type="submit" className="btn ws-disconnect" aria-busy={tab.ws?.gql?.ackMs === undefined || undefined}>
        <CircleStop {...ico} />
        {tab.ws?.gql?.ackMs !== undefined ? "Unsubscribe" : "Cancel"}
      </button>
    );
  if (subOp)
    return (
      <button type="submit" className="btn btn--primary ws-connect" title={`Subscribe  ${keyLabel(KEYS.send)}`}>
        <Radio {...ico} />
        Subscribe
      </button>
    );
  if (loading)
    return (
      // the slot keeps Send's width, so Save never moves while a request is out
      <div className="send-slot">
        <button type="submit" className="btn btn--danger btn--send btn--cancel" aria-busy="true" title={`Cancel  ${keyLabel(KEYS.cancel)}`}>
          <LoaderCircle {...ico} className="ico send-spin" />
          <span>Cancel</span>
          <span className="send-kbd" aria-hidden="true">
            {keyLabel(KEYS.cancel)}
          </span>
        </button>
      </div>
    );
  return (
    <div className="send-slot">
      <div className="joined send-group" ref={menuRef}>
        {/* the label and its shortcut inside the button, as ypacapy's Run */}
        <button type="submit" className="btn btn--primary btn--send" title={`Send  ${keyLabel(KEYS.send)}`}>
          <span>Send</span>
          <span className="send-kbd" aria-hidden="true">
            {keyLabel(KEYS.send)}
          </span>
        </button>
        <button
          type="button"
          className="btn btn--primary joined-tail"
          aria-label="More send options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <ChevronDown {...ico} />
        </button>
        {menuOpen && (
          <div className="menu" role="menu" aria-label="Send options">
            {(hasScript(req.scripts?.pre) || hasScript(req.scripts?.post)) && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  st.sendTab(tab.id, { skipScripts: true });
                }}
              >
                <SendHorizontal {...ico} />
                Send without scripts
              </button>
            )}
            <button type="button" role="menuitem" onClick={copyCurl}>
              <Copy {...ico} />
              Copy as cURL
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                st.openModal({ kind: "code", tabId: tab.id });
              }}
            >
              <CodeXml {...ico} />
              Generate code…
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onSettings();
              }}
            >
              <SlidersHorizontal {...ico} />
              Request settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
