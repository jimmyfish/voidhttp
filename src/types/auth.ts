/** How a request signs in: the Auth tab's types (src/lib/auth.ts). */
// type-only: nothing of auth.ts loads at runtime
import type { JWT_ALGS } from "../lib/auth";

export type Auth =
  /** use the auth of the nearest folder or collection above that sets one (src/lib/inherit.ts); none when nothing does */
  | { type: "inherit" }
  | { type: "none" }
  | { type: "bearer"; token: string }
  | { type: "basic"; username: string; password: string }
  | { type: "apikey"; key: string; value: string; in: "header" | "query" }
  | OAuth2Auth
  | JwtAuth
  | { type: "digest"; username: string; password: string }
  | { type: "ntlm"; username: string; password: string; domain: string; workstation: string }
  | AwsAuth;

export type OAuth2Grant = "authorization_code" | "client_credentials" | "password" | "implicit";

/**
 * OAuth 2.0: the grant's settings. The token it gets is not kept here but in `tokens.json`, by the id of the
 * request, folder or collection that sets the auth (src/lib/auth.ts), so a refresh never makes a request unsaved.
 */
export interface OAuth2Auth {
  type: "oauth2";
  grant: OAuth2Grant;
  authUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  scope: string;
  /** a loopback URL voidHTTP listens on while the user signs in (authorization code, implicit) */
  callbackUrl: string;
  pkce: boolean;
  /** password grant */
  username: string;
  password: string;
  /** how the client authenticates at the token URL: HTTP Basic or client_id/client_secret in the body */
  clientAuth: "header" | "body";
  audience: string;
  resource: string;
  /** before the token in the Authorization header; empty sends the bare token */
  prefix: string;
  in: "header" | "query";
  /** on Send: get a token when there is none, refresh it when it expired */
  auto: boolean;
}

/** An OAuth 2.0 token as kept in tokens.json. */
export interface OAuth2Token {
  accessToken: string;
  tokenType?: string;
  refreshToken?: string;
  /** ms since epoch; missing = the server did not say */
  expiresAt?: number;
  scope?: string;
  obtainedAt: number;
}

export type JwtAlg = (typeof JWT_ALGS)[number];

/** JWT Bearer: signed on every send. */
export interface JwtAuth {
  type: "jwt";
  alg: JwtAlg;
  /** HS*: the shared secret */
  secret: string;
  secretBase64: boolean;
  /** RS*, PS*, ES*, EdDSA: a PEM private key file, kept by path */
  keyFile: string;
  /** extra header fields, JSON */
  header: string;
  /** the claims, JSON */
  payload: string;
  /** add iat, and exp = now + expiresIn seconds, unless the payload sets them */
  claims: boolean;
  expiresIn: number;
  prefix: string;
  in: "header" | "query";
}

/** AWS Signature v4: signed by the HTTP engine as the request goes out. */
export interface AwsAuth {
  type: "awsv4";
  accessKey: string;
  secretKey: string;
  sessionToken: string;
  region: string;
  service: string;
  in: "header" | "query";
}
