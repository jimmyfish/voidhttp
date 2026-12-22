/**
 * Auth types beyond a plain header: OAuth 2.0 (tokens kept in tokens.json, by the id of the request, folder or
 * collection that sets the auth), JWT Bearer (signed in Rust on every send), and Digest, NTLM and AWS Signature
 * (applied by the HTTP engine, src-tauri/src/auth/).
 *
 * Before a send, `materialize` turns OAuth 2.0 and JWT into the header or query param they send, so every
 * protocol (HTTP, GraphQL, gRPC, WebSocket, Socket.IO) and Copy as cURL go through the same plain path.
 */
import { invoke } from "@tauri-apps/api/core";
import type { Auth, JwtAuth, OAuth2Auth, OAuth2Grant, OAuth2Token, RequestDef } from "../types";
import { markLiteral, resolve, type VarScope } from "./vars";
import { resolveAuth, type Level } from "./inherit";

export const AUTH_NAME: Record<Auth["type"], string> = {
  inherit: "Inherit from parent",
  none: "No auth",
  bearer: "Bearer token",
  basic: "Basic auth",
  apikey: "API key",
  oauth2: "OAuth 2.0",
  jwt: "JWT Bearer",
  digest: "Digest auth",
  ntlm: "NTLM",
  awsv4: "AWS Signature",
};

/** The order of the Type select. */
export const AUTH_TYPES: Auth["type"][] = ["inherit", "none", "bearer", "basic", "apikey", "oauth2", "jwt", "digest", "ntlm", "awsv4"];

// lives in ./inherit, which needs it for the Auth tab's count without importing this module back
export { sendsAuth } from "./inherit";

export const GRANT_NAME: Record<OAuth2Grant, string> = {
  authorization_code: "Authorization code",
  client_credentials: "Client credentials",
  password: "Password",
  implicit: "Implicit",
};

/** Which fields a grant uses: a browser sign-in (auth URL, callback), the token endpoint (token URL, secret), a username and password. */
export function grantUses(grant: OAuth2Grant): { browser: boolean; tokenEndpoint: boolean; password: boolean } {
  return { browser: grant === "authorization_code" || grant === "implicit", tokenEndpoint: grant !== "implicit", password: grant === "password" };
}

export const DEFAULT_CALLBACK = "http://127.0.0.1:53682/callback";

export const JWT_ALGS = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "EdDSA"] as const;
export const jwtUsesSecret = (alg: string) => alg.startsWith("HS");

/** A fresh auth of `type`, as the Type select switches to it. */
export function blankAuth(type: Auth["type"]): Auth {
  switch (type) {
    case "inherit":
    case "none":
      return { type };
    case "bearer":
      return { type, token: "" };
    case "basic":
      return { type, username: "", password: "" };
    case "apikey":
      return { type, key: "", value: "", in: "header" };
    case "oauth2":
      return blankOAuth2();
    case "jwt":
      return blankJwt();
    case "digest":
      return { type, username: "", password: "" };
    case "ntlm":
      return { type, username: "", password: "", domain: "", workstation: "" };
    case "awsv4":
      return { type, accessKey: "", secretKey: "", sessionToken: "", region: "", service: "", in: "header" };
  }
}

export const blankOAuth2 = (): OAuth2Auth => ({
  type: "oauth2",
  grant: "authorization_code",
  authUrl: "",
  tokenUrl: "",
  clientId: "",
  clientSecret: "",
  scope: "",
  callbackUrl: DEFAULT_CALLBACK,
  pkce: true,
  username: "",
  password: "",
  clientAuth: "header",
  audience: "",
  resource: "",
  prefix: "Bearer",
  in: "header",
  auto: true,
});

export const blankJwt = (): JwtAuth => ({
  type: "jwt",
  alg: "HS256",
  secret: "",
  secretBase64: false,
  keyFile: "",
  header: "",
  payload: "{\n  \n}",
  claims: true,
  expiresIn: 300,
  prefix: "Bearer",
  in: "header",
});

/** `a` over `blank`; a field `a` lacks, or holds as null or undefined, keeps the blank's value. */
function fill<A extends Auth>(blank: Auth, a: A): A {
  const own = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== null));
  return { ...blank, ...own } as A;
}

/** Fills in fields an older or imported auth may lack. Keeps the type it is given, so callers need no cast. */
export function withDefaults<A extends Auth>(a: A): A {
  if (a.type === "oauth2" || a.type === "jwt" || a.type === "ntlm" || a.type === "awsv4") return fill(blankAuth(a.type), a);
  return a;
}

// ---------- OAuth 2.0 tokens ----------

/**
 * Where a request's OAuth 2.0 token is kept: by the level that sets the auth (so every request inheriting it
 * shares one token), by the saved request, or by the tab for a request saved nowhere.
 */
export function tokenKeyFor(levels: Level[], own: Auth, saved: { nodeId: string } | undefined, tabId: string): string {
  const { from } = resolveAuth(levels, own);
  if (from) return from.id;
  return saved?.nodeId ?? tabId;
}

export type TokenState = "valid" | "expired" | "none";

/** Treated as expired a little early, so a request never leaves with a token that dies on the way. */
const EARLY_MS = 30_000;

export function tokenState(t: OAuth2Token | undefined, now = Date.now()): TokenState {
  if (!t?.accessToken) return "none";
  return t.expiresAt !== undefined && t.expiresAt - EARLY_MS <= now ? "expired" : "valid";
}

/** "expires in 52 min", "expired 3 h ago", "no expiry given". */
export function expiryText(t: OAuth2Token, now = Date.now()): string {
  if (t.expiresAt === undefined) return "no expiry given";
  const d = t.expiresAt - now;
  const span = (ms: number) => {
    const s = Math.round(Math.abs(ms) / 1000);
    if (s < 60) return `${s} s`;
    if (s < 3600) return `${Math.round(s / 60)} min`;
    if (s < 86_400 * 2) return `${Math.round(s / 3600)} h`;
    return `${Math.round(s / 86_400)} days`;
  };
  return d > 0 ? `expires in ${span(d)}` : `expired ${span(d)} ago`;
}

export interface OAuthFailure {
  error: string;
  description?: string;
  status?: number;
  body?: string;
  elapsedMs: number;
}

/** How a grant ended (src-tauri/src/auth/oauth.rs OAuthOut). */
type OAuthOut =
  | { outcome: "token"; accessToken: string; tokenType?: string; refreshToken?: string; expiresIn?: number; scope?: string }
  | ({ outcome: "failed" } & OAuthFailure)
  | { outcome: "cancelled" };

/** Thrown by `runGrant` when the grant is cancelled. String(e) is "cancelled", as when Rust rejected with that string. */
export class GrantCancelled extends Error {
  constructor() {
    super("cancelled");
  }
  override toString() {
    return this.message;
  }
}

/** Runs a grant (or a refresh) in Rust. Throws GrantCancelled when cancelled; a refused grant comes back as `failed`. */
export async function runGrant(
  id: string,
  auth: OAuth2Auth,
  scope: VarScope,
  opts: { insecure: boolean; refreshToken?: string },
): Promise<{ token?: OAuth2Token; failed?: OAuthFailure }> {
  const r = (s: string) => resolve(s ?? "", scope);
  const out = await invoke<OAuthOut>("oauth2_token", {
    args: {
      id,
      grant: opts.refreshToken ? "refresh_token" : auth.grant,
      authUrl: r(auth.authUrl),
      tokenUrl: r(auth.tokenUrl),
      clientId: r(auth.clientId),
      clientSecret: r(auth.clientSecret),
      scope: r(auth.scope),
      callbackUrl: r(auth.callbackUrl) || DEFAULT_CALLBACK,
      pkce: auth.pkce,
      username: r(auth.username),
      password: r(auth.password),
      clientAuth: auth.clientAuth,
      audience: r(auth.audience),
      resource: r(auth.resource),
      refreshToken: opts.refreshToken ?? "",
      insecure: opts.insecure,
    },
  });
  if (out.outcome === "cancelled") throw new GrantCancelled();
  if (out.outcome === "failed") {
    const { outcome: _, ...failed } = out;
    return { failed };
  }
  const t = out;
  const now = Date.now();
  return {
    token: {
      accessToken: t.accessToken,
      ...(t.tokenType && { tokenType: t.tokenType }),
      ...(t.refreshToken && { refreshToken: t.refreshToken }),
      ...(t.expiresIn !== undefined && { expiresAt: now + t.expiresIn * 1000 }),
      ...(t.scope && { scope: t.scope }),
      obtainedAt: now,
    },
  };
}

export const cancelGrant = (id: string) => invoke("oauth2_cancel", { id }).catch(() => undefined);
export const reopenGrant = (id: string) => invoke("oauth2_reopen", { id });

/** A refused grant, as one line. */
export const failureText = (f: OAuthFailure) => (f.description ? `${f.error}: ${f.description}` : f.error);

// ---------- turning OAuth 2.0 and JWT into what they send ----------

/** The header or query param a token goes out as, written as an API key so every send path takes it as is. */
function asSent(token: string, prefix: string, where: "header" | "query", queryKey: string): Auth {
  if (where === "query") return { type: "apikey", key: queryKey, value: markLiteral(token), in: "query" };
  const value = prefix.trim() ? `${prefix.trim()} ${token}` : token;
  return { type: "apikey", key: "Authorization", value: markLiteral(value), in: "header" };
}

export function jwtArgs(a: JwtAuth, scope: VarScope) {
  const r = (s: string) => resolve(s ?? "", scope);
  return {
    alg: a.alg,
    secret: r(a.secret),
    secretBase64: a.secretBase64,
    keyFile: r(a.keyFile),
    header: r(a.header),
    payload: r(a.payload),
    claims: a.claims,
    expiresIn: a.expiresIn,
  };
}

export const signJwt = (a: JwtAuth, scope: VarScope) => invoke<string>("auth_jwt_sign", { jwt: jwtArgs(a, scope) });

/**
 * The request with OAuth 2.0 and JWT turned into the header or param they send. `token` gets the OAuth 2.0
 * token to use (and may fetch or refresh one); undefined sends no auth. Other types pass unchanged.
 * Variables in the token are not expanded: the API key path resolves its value, so `{{` in a token would be read
 * as a variable; tokens never hold that.
 */
export async function materialize(req: RequestDef, scope: VarScope, token: (a: OAuth2Auth) => Promise<OAuth2Token | undefined>): Promise<RequestDef> {
  const a = req.auth;
  if (a.type === "oauth2") {
    const o = withDefaults(a);
    const t = await token(o);
    return { ...req, auth: t ? asSent(t.accessToken, o.prefix, o.in, "access_token") : { type: "none" } };
  }
  if (a.type === "jwt") {
    const j = withDefaults(a);
    const signed = await signJwt(j, scope);
    return { ...req, auth: asSent(signed, j.prefix, j.in, "token") };
  }
  return req;
}

/** The engine's form of Digest, NTLM and AWS Signature, variables filled in (src-tauri/src/auth.rs EngineAuth). */
export type EngineAuth = Extract<Auth, { type: "digest" | "ntlm" | "awsv4" }>;

export function engineAuth(a: Auth, r: (s: string) => string): EngineAuth | undefined {
  if (a.type === "digest") return { type: "digest", username: r(a.username), password: r(a.password) };
  if (a.type === "ntlm") {
    const n = withDefaults(a);
    return { type: "ntlm", username: r(n.username), password: r(n.password), domain: r(n.domain), workstation: r(n.workstation) };
  }
  if (a.type === "awsv4") {
    const w = withDefaults(a);
    return { type: "awsv4", accessKey: r(w.accessKey), secretKey: r(w.secretKey), sessionToken: r(w.sessionToken), region: r(w.region), service: r(w.service), in: w.in };
  }
  return undefined;
}
