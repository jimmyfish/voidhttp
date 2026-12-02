import "./RequestSettings.css";
import { useState } from "react";
import type { RequestOptions } from "../types";
import { useStore } from "../store";

/**
 * An HTTP or GraphQL request's own timeout, redirects and TLS check. Each row shows what this request uses;
 * changing it makes it the request's own (a dot by the name, Reset beside it), the rest follow Settings › Requests.
 */
export function RequestSettings({
  options,
  subscription,
  onChange,
}: {
  options: RequestOptions | undefined;
  /** a GraphQL subscription: a WebSocket upgrade, which follows no redirects and waits for connection_ack, not a response */
  subscription?: boolean;
  onChange: (o: RequestOptions | undefined) => void;
}) {
  const app = useStore((s) => s.settings);
  const openModal = useStore((s) => s.openModal);
  const own = options ?? {};
  const put = (patch: RequestOptions) => {
    const next: RequestOptions = { ...own, ...patch };
    for (const k of Object.keys(next) as (keyof RequestOptions)[]) if (next[k] === undefined) delete next[k];
    onChange(Object.keys(next).length ? next : undefined);
  };

  const timeout = own.timeoutMs ?? app.timeoutMs;
  const [draft, setDraft] = useState(String(timeout));
  // the field follows the timeout whenever it changes (Reset, Settings, a valid entry); adjusted during render,
  // not in an effect, so it never paints a stale value first
  const [shown, setShown] = useState(timeout);
  if (shown !== timeout) {
    setShown(timeout);
    setDraft(String(timeout));
  }

  const reset = (k: keyof RequestOptions) => (
    <button type="button" className="btn btn--quiet" onClick={() => put({ [k]: undefined })}>
      Reset
    </button>
  );
  const onOff = (v: boolean) => (v ? "on" : "off");

  return (
    <>
      <div className="set-list req-settings">
        <div className={`set-item${own.timeoutMs !== undefined ? " is-own" : ""}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="rs-timeout">
              Timeout
            </label>
            <span className="desc">
              {own.timeoutMs !== undefined ? `App setting: ${app.timeoutMs} ms.` : "Uses the app setting."}{" "}
              {subscription ? (
                <>
                  How long to wait for the handshake, then for <code>connection_ack</code>.
                </>
              ) : (
                "How long to wait for the whole response."
              )}
            </span>
          </div>
          <div className="set-ctl">
            {own.timeoutMs !== undefined && reset("timeoutMs")}
            <span className="unit-field">
              <input
                id="rs-timeout"
                className="field"
                type="number"
                min={1}
                step={1000}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  const n = Math.floor(Number(e.target.value));
                  if (n >= 1) put({ timeoutMs: n });
                }}
                onBlur={() => setDraft(String(timeout))}
              />
              <span className="unit">ms</span>
            </span>
          </div>
        </div>
        {!subscription && <div className={`set-item${own.followRedirects !== undefined ? " is-own" : ""}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="rs-redirects">
              Follow redirects
            </label>
            <span className="desc">
              {own.followRedirects !== undefined ? `App setting: ${onOff(app.followRedirects)}.` : "Uses the app setting."} Follows 3xx answers, up to 10.
            </span>
          </div>
          <div className="set-ctl">
            {own.followRedirects !== undefined && reset("followRedirects")}
            <input
              id="rs-redirects"
              className="switch"
              type="checkbox"
              role="switch"
              checked={own.followRedirects ?? app.followRedirects}
              onChange={(e) => put({ followRedirects: e.target.checked })}
            />
          </div>
        </div>}
        <div className={`set-item${own.insecure !== undefined ? " is-own" : ""}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="rs-insecure">
              Skip TLS verification
            </label>
            <span className="desc">
              {own.insecure !== undefined ? `App setting: ${onOff(app.insecure)}.` : "Uses the app setting."} Accepts self-signed and expired certificates for this
              request only.
            </span>
          </div>
          <div className="set-ctl">
            {own.insecure !== undefined && reset("insecure")}
            <input
              id="rs-insecure"
              className="switch switch--warn"
              type="checkbox"
              role="switch"
              checked={own.insecure ?? app.insecure}
              onChange={(e) => put({ insecure: e.target.checked })}
            />
          </div>
        </div>
      </div>
      <p className="k-foot">
        Anything not changed here follows{" "}
        <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "requests" })}>
          Settings › Requests
        </button>
        . A changed row is marked with a dot.
      </p>
    </>
  );
}

/** How many of the request's settings are its own, for the tab's count. */
export const ownSettings = (o: RequestOptions | undefined) => (o ? Object.values(o).filter((v) => v !== undefined).length : 0);
