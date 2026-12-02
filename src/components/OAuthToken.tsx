import "./OAuthToken.css";
import { useEffect, useState, type ReactNode } from "react";
import { useStore } from "../store";
import type { OAuth2Auth, OAuth2Token } from "../types";
import { DEFAULT_CALLBACK, expiryText, failureText, tokenState, type OAuthFailure } from "../lib/auth";
import { ExternalLink, KeyRound, RefreshCw, ico } from "./Icon";

// the OAuth 2.0 token card, shared by the auth editor and the inherit card (kept apart so neither imports the other)

/** Re-renders every 30 s, so "expires in" counts down and an expired token says so. */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** The token of the auth a tab edits or inherits, and what can be done with it. */
export function useOAuthToken(key: string) {
  const token = useStore((s) => s.oauthTokens[key]);
  const running = useStore((s) => !!s.oauthRuns[key]);
  const failed = useStore((s) => s.oauthFailed[key]);
  return { token, running, failed };
}

/** The token card's frame; in the inherit card the parts sit in that card instead. */
const Card = ({ compact, cls = "", children }: { compact?: boolean; cls?: string; children: ReactNode }) =>
  compact ? <>{children}</> : <div className={`inh-card auth-tok${cls}`}>{children}</div>;

/** What Send will use: the token and its state, signing in, or why the last try failed. */
export function TokenCard({
  tokenKey,
  auth,
  tabId,
  token,
  running,
  failed,
  compact,
}: {
  tokenKey: string;
  auth: OAuth2Auth;
  tabId: string;
  token?: OAuth2Token;
  running: boolean;
  failed?: OAuthFailure;
  /** in the inherit card: no card of its own, no Clear */
  compact?: boolean;
}) {
  const now = useNow();
  const st = useStore.getState();
  const fetch = (refresh?: boolean) => st.fetchOAuthToken(tokenKey, auth, st.scopeFor(tabId), refresh);
  const state = tokenState(token, now);
  const browser = auth.grant === "authorization_code" || auth.grant === "implicit";

  if (running)
    return (
      <Card compact={compact}>
        <div className="auth-tok-head">
          <span className="spinner" role="status" aria-label="Working" />
          <span className="auth-now">{browser ? "Waiting for you to sign in" : "Getting a token"}</span>
          <span className="push">
            {browser && (
              <button type="button" className="btn btn--quiet" onClick={() => st.reopenOAuth(tokenKey)}>
                <ExternalLink {...ico} />
                Open again
              </button>
            )}
            <button type="button" className="btn btn--quiet" onClick={() => st.cancelOAuth(tokenKey)}>
              Cancel
            </button>
          </span>
        </div>
        {browser && (
          <p className="auth-msg">
            Your browser opened the sign-in page. voidHTTP listens on <code>{auth.callbackUrl || DEFAULT_CALLBACK}</code> until you finish, for up to 5 minutes.
          </p>
        )}
      </Card>
    );

  if (failed)
    return (
      <Card compact={compact} cls=" is-err">
        <div className="auth-tok-head">
          <span className="auth-state is-err">Failed</span>
          {failed.status ? `${failed.status} from the token URL, ${failed.elapsedMs} ms` : "No token"}
          <span className="push">
            <button type="button" className="btn btn--quiet" onClick={() => fetch()}>
              <RefreshCw {...ico} />
              Try again
            </button>
          </span>
        </div>
        <p className="auth-msg">{failureText(failed)}</p>
        {failed.body && <pre className="auth-raw">{failed.body}</pre>}
      </Card>
    );

  if (!token)
    return (
      <Card compact={compact}>
        <div className="auth-tok-head">
          <span className="auth-state is-none">No token</span>
          {auth.auto ? "Send gets one when it needs it" : "Get one before you send"}
          {compact && (
            <span className="push">
              <button type="button" className="btn btn--quiet" onClick={() => fetch()}>
                <KeyRound {...ico} />
                Get token
              </button>
            </span>
          )}
        </div>
      </Card>
    );

  return (
    <Card compact={compact}>
      <div className="auth-tok-head">
        <span className={`auth-state ${state === "valid" ? "is-ok" : "is-old"}`}>{state === "valid" ? "Valid" : "Expired"}</span>
        {expiryText(token, now)}
        <span className="push">
          <button type="button" className="btn btn--quiet" onClick={() => fetch(!!token.refreshToken)} title={token.refreshToken ? "Use the refresh token" : "Run the grant again"}>
            <RefreshCw {...ico} />
            Refresh
          </button>
          {!compact && (
            <button type="button" className="btn btn--quiet" onClick={() => st.clearOAuthToken(tokenKey)}>
              Clear
            </button>
          )}
        </span>
      </div>
      {!compact && (
        <dl className="inh-vals">
          <div className="inh-val">
            <dt>Access token</dt>
            <dd title={token.accessToken}>{token.accessToken}</dd>
          </div>
          {token.scope && (
            <div className="inh-val">
              <dt>Scope</dt>
              <dd>{token.scope}</dd>
            </div>
          )}
          <div className="inh-val">
            <dt>Refresh token</dt>
            <dd>{token.refreshToken ? "kept, used when this one expires" : "none"}</dd>
          </div>
        </dl>
      )}
    </Card>
  );
}
