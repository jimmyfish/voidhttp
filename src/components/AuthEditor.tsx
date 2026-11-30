import "./AuthEditor.css";
import { useEffect, useState, type ReactNode } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useStore } from "../store";
import type { Auth, AwsAuth, JwtAuth, OAuth2Auth, OAuth2Grant, OAuth2Token } from "../types";
import type { Level } from "../lib/inherit";
import {
  AUTH_NAME,
  AUTH_TYPES,
  DEFAULT_CALLBACK,
  GRANT_NAME,
  JWT_ALGS,
  blankAuth,
  expiryText,
  failureText,
  jwtUsesSecret,
  sendsAuth,
  tokenState,
  withDefaults,
  type OAuthFailure,
} from "../lib/auth";
import { Select } from "./Select";
import { CodeArea } from "./CodeArea";
import { InheritedAuth } from "./Inherit";
import { ChevronRight, ExternalLink, KeyRound, RefreshCw, TriangleAlert, ico } from "./Icon";

export interface InheritCtx {
  levels: Level[];
  /** what is being edited, for the chain's last step ("this request") */
  self: string;
  saved: boolean;
}

/**
 * Auth of a request, folder or collection. `inherit` offers "Inherit from parent" and says what that sends:
 * the levels above, what is being edited, and whether it is saved anywhere. A collection has nothing above it,
 * so it gets no `inherit`. `tabId` finds the OAuth 2.0 token and the variables; `method` hides the types its
 * connection can't send (Digest, NTLM and AWS Signature on gRPC, WebSocket and Socket.IO).
 */
export function AuthEditor({ auth: raw, onChange, inherit, tabId, method = "GET" }: { auth: Auth; onChange: (a: Auth) => void; inherit?: InheritCtx; tabId: string; method?: string }) {
  const auth = withDefaults(raw);
  const value = auth.type === "inherit" && !inherit ? "none" : auth.type;
  const types = AUTH_TYPES.filter((t) => (t !== "inherit" || inherit) && (sendsAuth(method, t) || t === value));
  return (
    <div className="auth-form">
      <label className="form-row">
        <span>Type</span>
        <Select className="field" value={value} onChange={(e) => onChange(blankAuth(e.target.value as Auth["type"]))}>
          {types.map((t) => (
            <option key={t} value={t}>
              {AUTH_NAME[t]}
            </option>
          ))}
        </Select>
      </label>
      {!sendsAuth(method, auth.type) && (
        <p className="auth-help auth-warn">
          <TriangleAlert {...ico} />
          {AUTH_NAME[auth.type]} needs a plain HTTP request; this connection goes without auth.
        </p>
      )}
      {auth.type === "inherit" && inherit && <InheritedAuth {...inherit} tabId={tabId} method={method} />}
      {auth.type === "bearer" && <Text label="Token" value={auth.token} placeholder="{{token}}" mono onChange={(token) => onChange({ ...auth, token })} />}
      {auth.type === "basic" && (
        <>
          <Text label="Username" value={auth.username} onChange={(username) => onChange({ ...auth, username })} />
          <Text label="Password" value={auth.password} secret onChange={(password) => onChange({ ...auth, password })} />
        </>
      )}
      {auth.type === "apikey" && (
        <>
          <Text label="Key" value={auth.key} placeholder="X-API-Key" onChange={(key) => onChange({ ...auth, key })} />
          <Text label="Value" value={auth.value} onChange={(value) => onChange({ ...auth, value })} />
          <label className="form-row">
            <span>Add to</span>
            <Select className="field" value={auth.in} onChange={(e) => onChange({ ...auth, in: e.target.value as "header" | "query" })}>
              <option value="header">Header</option>
              <option value="query">Query params</option>
            </Select>
          </label>
        </>
      )}
      {auth.type === "oauth2" && <OAuth2Form auth={auth} onChange={onChange} tabId={tabId} />}
      {auth.type === "jwt" && <JwtForm auth={auth} onChange={onChange} />}
      {auth.type === "digest" && (
        <>
          <Text label="Username" value={auth.username} mono onChange={(username) => onChange({ ...auth, username })} />
          <Text label="Password" value={auth.password} secret onChange={(password) => onChange({ ...auth, password })} />
          <Help>
            Send goes out once, reads the server's 401 challenge (realm, nonce, <code>qop=auth</code>, MD5 or SHA-256), then goes again with the answer. You see the
            second response; the time covers both.
          </Help>
        </>
      )}
      {auth.type === "ntlm" && (
        <>
          <Text label="Username" value={auth.username} mono onChange={(username) => onChange({ ...auth, username })} />
          <Text label="Password" value={auth.password} secret onChange={(password) => onChange({ ...auth, password })} />
          <Text label="Domain" value={auth.domain} placeholder="Optional" mono onChange={(domain) => onChange({ ...auth, domain })} />
          <Text label="Workstation" value={auth.workstation} placeholder="Optional" mono onChange={(workstation) => onChange({ ...auth, workstation })} />
          <Help>NTLMv2: negotiate, challenge, answer over one kept-alive HTTP/1.1 connection. HTTP/2 is turned off for this request.</Help>
        </>
      )}
      {auth.type === "awsv4" && <AwsForm auth={auth as AwsAuth} onChange={onChange} />}
    </div>
  );
}

// ---------- small parts ----------

function Text({ label, value, onChange, placeholder, mono, secret }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; secret?: boolean }) {
  return (
    <label className="form-row">
      <span>{label}</span>
      <input
        className={`field${mono ? " mono" : ""}`}
        type={secret ? "password" : "text"}
        spellCheck={false}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Row({ label, children, top }: { label: string; children: ReactNode; top?: boolean }) {
  return (
    <div className={`form-row${top ? " is-top" : ""}`}>
      <span>{label}</span>
      {children}
    </div>
  );
}

const Help = ({ children }: { children: ReactNode }) => <p className="auth-help">{children}</p>;

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Switch({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <span className="auth-sw">
      <input type="checkbox" className="switch" role="switch" checked={checked} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
      {children ?? label}
    </span>
  );
}

const ADD_TO: ["header" | "query", string][] = [
  ["header", "Header"],
  ["query", "Query params"],
];

// ---------- OAuth 2.0 ----------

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

function OAuth2Form({ auth, onChange, tabId }: { auth: OAuth2Auth; onChange: (a: Auth) => void; tabId: string }) {
  const set = (patch: Partial<OAuth2Auth>) => onChange({ ...auth, ...patch });
  const key = useStore((s) => s.tokenKeyOf(tabId));
  const { token, running, failed } = useOAuthToken(key);
  const [more, setMore] = useState(false);
  const browser = auth.grant === "authorization_code" || auth.grant === "implicit";
  const getToken = () => {
    const st = useStore.getState();
    st.fetchOAuthToken(key, auth, st.scopeFor(tabId));
  };
  return (
    <>
      <label className="form-row">
        <span>Grant type</span>
        <Select className="field" value={auth.grant} onChange={(e) => set({ grant: e.target.value as OAuth2Grant })}>
          {(Object.keys(GRANT_NAME) as OAuth2Grant[]).map((g) => (
            <option key={g} value={g}>
              {GRANT_NAME[g]}
            </option>
          ))}
        </Select>
      </label>
      <TokenCard tokenKey={key} auth={auth} tabId={tabId} token={token} running={running} failed={failed} />
      {browser && <Text label="Auth URL" value={auth.authUrl} placeholder="https://…/authorize" mono onChange={(authUrl) => set({ authUrl })} />}
      {auth.grant !== "implicit" && <Text label="Token URL" value={auth.tokenUrl} placeholder="https://…/token" mono onChange={(tokenUrl) => set({ tokenUrl })} />}
      <Text label="Client ID" value={auth.clientId} mono onChange={(clientId) => set({ clientId })} />
      {auth.grant !== "implicit" && (
        <Text
          label="Client secret"
          value={auth.clientSecret}
          placeholder={auth.grant === "authorization_code" && auth.pkce ? "Optional with PKCE" : "Optional for a public client"}
          secret
          onChange={(clientSecret) => set({ clientSecret })}
        />
      )}
      {auth.grant === "password" && (
        <>
          <Text label="Username" value={auth.username} mono onChange={(username) => set({ username })} />
          <Text label="Password" value={auth.password} secret onChange={(password) => set({ password })} />
        </>
      )}
      <Text label="Scope" value={auth.scope} placeholder="Space-separated" mono onChange={(scope) => set({ scope })} />
      {browser && (
        <>
          <Text label="Callback URL" value={auth.callbackUrl} placeholder={DEFAULT_CALLBACK} mono onChange={(callbackUrl) => set({ callbackUrl })} />
          <Help>Register this with your provider. voidHTTP listens there only while you sign in.</Help>
        </>
      )}
      {auth.grant === "authorization_code" && (
        <Row label="PKCE">
          <Switch label="Send a code challenge (S256)" checked={auth.pkce} onChange={(pkce) => set({ pkce })} />
        </Row>
      )}
      <button type="button" className="auth-more" aria-expanded={more} onClick={() => setMore(!more)}>
        <ChevronRight {...ico} />
        Advanced
      </button>
      {more && (
        <div className="auth-adv">
          {auth.grant !== "implicit" && (
            <Row label="Client auth">
              <Seg
                label="Client authentication"
                value={auth.clientAuth}
                options={[
                  ["header", "Basic auth header"],
                  ["body", "In the body"],
                ]}
                onChange={(clientAuth) => set({ clientAuth })}
              />
            </Row>
          )}
          <Text label="Audience" value={auth.audience} placeholder="Optional" mono onChange={(audience) => set({ audience })} />
          <Text label="Resource" value={auth.resource} placeholder="Optional" mono onChange={(resource) => set({ resource })} />
          <Text label="Token prefix" value={auth.prefix} mono onChange={(prefix) => set({ prefix })} />
          <Row label="Add token to">
            <Seg label="Add token to" value={auth.in} options={ADD_TO} onChange={(v) => set({ in: v })} />
          </Row>
        </div>
      )}
      <Row label="">
        <div className="auth-go">
          <button type="button" className="btn" disabled={running} onClick={getToken}>
            <KeyRound {...ico} />
            Get new access token
          </button>
        </div>
      </Row>
      <Row label="On Send">
        <Switch label="Get or refresh the token when it is missing or expired" checked={auth.auto} onChange={(v) => set({ auto: v })} />
      </Row>
    </>
  );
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

// ---------- JWT Bearer ----------

function JwtForm({ auth, onChange }: { auth: JwtAuth; onChange: (a: Auth) => void }) {
  const set = (patch: Partial<JwtAuth>) => onChange({ ...auth, ...patch });
  const secret = jwtUsesSecret(auth.alg);
  const choose = async () => {
    const picked = await open({ multiple: false, filters: [{ name: "PEM private key", extensions: ["pem", "key", "p8"] }] });
    if (typeof picked === "string") set({ keyFile: picked });
  };
  return (
    <>
      <label className="form-row">
        <span>Algorithm</span>
        <Select className="field" value={auth.alg} onChange={(e) => set({ alg: e.target.value as JwtAuth["alg"] })}>
          {JWT_ALGS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      </label>
      {secret ? (
        <>
          <Text label="Secret" value={auth.secret} secret onChange={(s) => set({ secret: s })} />
          <Row label="">
            <Switch label="Secret is base64" checked={auth.secretBase64} onChange={(secretBase64) => set({ secretBase64 })} />
          </Row>
        </>
      ) : (
        <>
          <Row label="Private key">
            <div className="auth-pick">
              <input className="field mono" spellCheck={false} value={auth.keyFile} placeholder="~/keys/signing.pem" aria-label="Private key file" onChange={(e) => set({ keyFile: e.target.value })} />
              <button type="button" className="btn" onClick={choose}>
                Choose…
              </button>
            </div>
          </Row>
          <Help>PKCS#8 PEM file (an RSA key may also be PKCS#1), kept by path only. HS256, HS384 and HS512 ask for a secret here instead.</Help>
        </>
      )}
      <Row label="Header" top>
        <div className="auth-ed is-short">
          <CodeArea value={auth.header} json label="JWT header" placeholder='{ "kid": "…" }' onChange={(header) => set({ header })} />
        </div>
      </Row>
      <Row label="Payload" top>
        <div className="auth-ed">
          <CodeArea value={auth.payload} json label="JWT payload" placeholder='{ "sub": "…" }' onChange={(payload) => set({ payload })} />
        </div>
      </Row>
      <Row label="Claims">
        <Switch label="Add iat and exp" checked={auth.claims} onChange={(claims) => set({ claims })}>
          Add <code>iat</code> and <code>exp</code>, expiring in
          <span className="unit-field">
            <input
              className="field"
              inputMode="numeric"
              aria-label="Expires in seconds"
              value={auth.expiresIn}
              disabled={!auth.claims}
              onChange={(e) => set({ expiresIn: Math.max(0, parseInt(e.target.value.replace(/\D/g, "") || "0", 10)) })}
            />
            <span className="unit">s</span>
          </span>
        </Switch>
      </Row>
      <Help>A fresh token is signed on every Send. Values in the payload win over these.</Help>
      <Text label="Token prefix" value={auth.prefix} mono onChange={(prefix) => set({ prefix })} />
      <Row label="Add token to">
        <Seg label="Add token to" value={auth.in} options={ADD_TO} onChange={(v) => set({ in: v })} />
      </Row>
    </>
  );
}

// ---------- AWS Signature ----------

function AwsForm({ auth, onChange }: { auth: AwsAuth; onChange: (a: Auth) => void }) {
  const set = (patch: Partial<AwsAuth>) => onChange({ ...auth, ...patch });
  return (
    <>
      <Text label="Access key ID" value={auth.accessKey} mono onChange={(accessKey) => set({ accessKey })} />
      <Text label="Secret key" value={auth.secretKey} secret onChange={(secretKey) => set({ secretKey })} />
      <Text label="Session token" value={auth.sessionToken} placeholder="Optional, for temporary credentials" secret onChange={(sessionToken) => set({ sessionToken })} />
      <Text label="Region" value={auth.region} placeholder="ap-southeast-3" mono onChange={(region) => set({ region })} />
      <Text label="Service" value={auth.service} placeholder="execute-api" mono onChange={(service) => set({ service })} />
      <Row label="Add signature to">
        <Seg
          label="Add signature to"
          value={auth.in}
          options={[
            ["header", "Headers"],
            ["query", "Query params"],
          ]}
          onChange={(v) => set({ in: v })}
        />
      </Row>
      <Help>
        Signed at Send, after variables and scripts, over the URL, headers and a hash of the body. A form-data body is signed as <code>UNSIGNED-PAYLOAD</code>.
      </Help>
    </>
  );
}
