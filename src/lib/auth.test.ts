import { describe, expect, test } from "bun:test";
import { callsTo, onInvoke } from "../test/tauri";
import {
  AUTH_TYPES,
  blankAuth,
  DEFAULT_CALLBACK,
  engineAuth,
  expiryText,
  failureText,
  GrantCancelled,
  jwtArgs,
  jwtUsesSecret,
  materialize,
  runGrant,
  tokenKeyFor,
  tokenState,
  withDefaults,
} from "./auth";
import type { Level } from "./inherit";
import type { Auth, JwtAuth, OAuth2Auth, OAuth2Token, RequestDef } from "../types";
import { newRequest } from "./model";
import { buildScope } from "./vars";

const scope = buildScope([
  { id: "1", key: "user", value: "ann", enabled: true },
  { id: "2", key: "secret", value: "s3cr3t", enabled: true },
  { id: "3", key: "host", value: "auth.test", enabled: true },
]);

describe("blankAuth / withDefaults", () => {
  test("every type in the select has a blank of that type", () => {
    for (const t of AUTH_TYPES) expect(blankAuth(t).type).toBe(t);
  });

  test("withDefaults fills fields an older or imported auth lacks, keeping what it has", () => {
    const old = { type: "oauth2", grant: "client_credentials", tokenUrl: "https://t", clientId: "id", scope: null } as unknown as OAuth2Auth;
    const a = withDefaults(old);
    expect(a.grant).toBe("client_credentials");
    expect(a.tokenUrl).toBe("https://t");
    // null and missing fields take the blank's value
    expect(a.scope).toBe("");
    expect(a.callbackUrl).toBe(DEFAULT_CALLBACK);
    expect(a.prefix).toBe("Bearer");
    expect(a.auto).toBe(true);
  });

  test("withDefaults leaves simple types as they are", () => {
    const b: Auth = { type: "bearer", token: "t" };
    expect(withDefaults(b)).toBe(b);
  });

  test("jwtUsesSecret: HMAC algorithms take a secret, the rest a key file", () => {
    expect(jwtUsesSecret("HS256")).toBe(true);
    expect(jwtUsesSecret("RS256")).toBe(false);
    expect(jwtUsesSecret("EdDSA")).toBe(false);
  });
});

describe("tokenKeyFor", () => {
  const level = (id: string, auth?: Auth): Level => ({ kind: "collection", id, collectionId: id, name: id, auth }) as Level;

  test("an inherited OAuth 2.0 token is kept by the level that sets it", () => {
    expect(tokenKeyFor([level("c1", blankAuth("oauth2"))], { type: "inherit" }, { nodeId: "r1" }, "tab1")).toBe("c1");
  });

  test("the request's own auth is kept by the saved request, or by the tab when unsaved", () => {
    const own = blankAuth("oauth2");
    expect(tokenKeyFor([level("c1", blankAuth("oauth2"))], own, { nodeId: "r1" }, "tab1")).toBe("r1");
    expect(tokenKeyFor([], own, undefined, "tab1")).toBe("tab1");
  });
});

describe("tokenState / expiryText", () => {
  const now = 1_000_000_000;
  const tok = (expiresAt?: number): OAuth2Token => ({ accessToken: "a", obtainedAt: now - 1000, ...(expiresAt !== undefined && { expiresAt }) });

  test("no token, a token with no expiry, one about to expire and one well inside its time", () => {
    expect(tokenState(undefined, now)).toBe("none");
    expect(tokenState({ accessToken: "", obtainedAt: now }, now)).toBe("none");
    expect(tokenState(tok(), now)).toBe("valid");
    // treated as expired 30 s early
    expect(tokenState(tok(now + 30_000), now)).toBe("expired");
    expect(tokenState(tok(now + 30_001), now)).toBe("valid");
    expect(tokenState(tok(now - 1), now)).toBe("expired");
  });

  test("expiryText picks a unit that reads well", () => {
    expect(expiryText(tok(), now)).toBe("no expiry given");
    expect(expiryText(tok(now + 45_000), now)).toBe("expires in 45 s");
    expect(expiryText(tok(now + 52 * 60_000), now)).toBe("expires in 52 min");
    expect(expiryText(tok(now - 3 * 3600_000), now)).toBe("expired 3 h ago");
    expect(expiryText(tok(now + 5 * 86_400_000), now)).toBe("expires in 5 days");
  });
});

describe("failureText", () => {
  test("joins the error and its description", () => {
    expect(failureText({ error: "invalid_client", elapsedMs: 1 })).toBe("invalid_client");
    expect(failureText({ error: "invalid_client", description: "bad secret", elapsedMs: 1 })).toBe("invalid_client: bad secret");
  });
});

describe("runGrant", () => {
  const auth: OAuth2Auth = {
    ...withDefaults(blankAuth("oauth2") as OAuth2Auth),
    grant: "password",
    tokenUrl: "https://{{host}}/token",
    clientId: "cli",
    clientSecret: "{{secret}}",
    username: "{{user}}",
    callbackUrl: "",
  };

  test("sends the grant with variables applied and turns expires_in into a time", async () => {
    onInvoke(() => ({ outcome: "token", accessToken: "at", refreshToken: "rt", expiresIn: 60, tokenType: "Bearer" }));
    const before = Date.now();
    const { token, failed } = await runGrant("g1", auth, scope, { insecure: true });
    const [{ args }] = callsTo("oauth2_token");
    expect(args).toMatchObject({ id: "g1", grant: "password", tokenUrl: "https://auth.test/token", clientSecret: "s3cr3t", username: "ann", insecure: true, refreshToken: "" });
    // an empty callback falls back to the default
    expect(args.callbackUrl).toBe(DEFAULT_CALLBACK);
    expect(failed).toBeUndefined();
    expect(token).toMatchObject({ accessToken: "at", refreshToken: "rt", tokenType: "Bearer" });
    expect(token!.expiresAt! - token!.obtainedAt).toBe(60_000);
    expect(token!.obtainedAt).toBeGreaterThanOrEqual(before);
    expect(token).not.toHaveProperty("scope");
  });

  test("a refresh sends the refresh_token grant", async () => {
    onInvoke(() => ({ outcome: "token", accessToken: "at2" }));
    const { token } = await runGrant("g1", auth, scope, { insecure: false, refreshToken: "rt" });
    expect(callsTo("oauth2_token")[0].args).toMatchObject({ grant: "refresh_token", refreshToken: "rt" });
    expect(token).not.toHaveProperty("expiresAt");
  });

  test("a refused grant comes back as `failed`", async () => {
    onInvoke(() => ({ outcome: "failed", error: "invalid_grant", status: 400, elapsedMs: 9 }));
    expect(await runGrant("g1", auth, scope, { insecure: false })).toEqual({ failed: { error: "invalid_grant", status: 400, elapsedMs: 9 } });
  });

  test("a cancelled grant throws GrantCancelled, which reads as 'cancelled'", async () => {
    onInvoke(() => ({ outcome: "cancelled" }));
    const e = await runGrant("g1", auth, scope, { insecure: false }).catch((x) => x);
    expect(e).toBeInstanceOf(GrantCancelled);
    expect(String(e)).toBe("cancelled");
  });
});

describe("materialize", () => {
  const req = (auth: Auth): RequestDef => newRequest({ auth });
  const token: OAuth2Token = { accessToken: "tok", obtainedAt: 0 };

  test("OAuth 2.0 becomes an Authorization header with its prefix", async () => {
    const out = await materialize(req(blankAuth("oauth2")), scope, async () => token);
    expect(out.auth).toEqual({ type: "apikey", key: "Authorization", value: "Bearer tok", in: "header" });
  });

  test("OAuth 2.0 with no prefix sends the bare token; in the query it is access_token", async () => {
    const bare = await materialize(req({ ...(blankAuth("oauth2") as OAuth2Auth), prefix: "  " }), scope, async () => token);
    expect(bare.auth).toEqual({ type: "apikey", key: "Authorization", value: "tok", in: "header" });
    const query = await materialize(req({ ...(blankAuth("oauth2") as OAuth2Auth), in: "query" }), scope, async () => token);
    expect(query.auth).toEqual({ type: "apikey", key: "access_token", value: "tok", in: "query" });
  });

  test("no OAuth 2.0 token sends no auth", async () => {
    const out = await materialize(req(blankAuth("oauth2")), scope, async () => undefined);
    expect(out.auth).toEqual({ type: "none" });
  });

  test("JWT is signed in Rust with variables applied, then sent with its prefix", async () => {
    onInvoke(() => "signed.jwt.value");
    const jwt: JwtAuth = { ...(blankAuth("jwt") as JwtAuth), secret: "{{secret}}", payload: '{"sub":"{{user}}"}', prefix: "JWT" };
    const out = await materialize(req(jwt), scope, async () => undefined);
    expect(callsTo("auth_jwt_sign")[0].jwt).toMatchObject({ alg: "HS256", secret: "s3cr3t", payload: '{"sub":"ann"}', claims: true, expiresIn: 300 });
    expect(out.auth).toEqual({ type: "apikey", key: "Authorization", value: "JWT signed.jwt.value", in: "header" });
  });

  test("other types pass unchanged", async () => {
    const r = req({ type: "bearer", token: "x" });
    expect(await materialize(r, scope, async () => token)).toBe(r);
  });

  test("jwtArgs resolves the key file path too", () => {
    const jwt: JwtAuth = { ...(blankAuth("jwt") as JwtAuth), alg: "RS256", keyFile: "/keys/{{user}}.pem" };
    expect(jwtArgs(jwt, scope).keyFile).toBe("/keys/ann.pem");
  });
});

describe("engineAuth", () => {
  const r = (s: string) => s.replace("{{user}}", "ann");

  test("Digest, NTLM and AWS Signature go to the engine with variables applied", () => {
    expect(engineAuth({ type: "digest", username: "{{user}}", password: "p" }, r)).toEqual({ type: "digest", username: "ann", password: "p" });
    // fields an older NTLM lacks are filled in
    expect(engineAuth({ type: "ntlm", username: "{{user}}", password: "p" } as Auth, r)).toEqual({ type: "ntlm", username: "ann", password: "p", domain: "", workstation: "" });
    expect(engineAuth({ type: "awsv4", accessKey: "{{user}}", secretKey: "s", sessionToken: "", region: "us-east-1", service: "s3", in: "query" }, r)).toEqual({
      type: "awsv4",
      accessKey: "ann",
      secretKey: "s",
      sessionToken: "",
      region: "us-east-1",
      service: "s3",
      in: "query",
    });
  });

  test("header-made types are not the engine's", () => {
    expect(engineAuth({ type: "bearer", token: "t" }, r)).toBeUndefined();
    expect(engineAuth({ type: "none" }, r)).toBeUndefined();
  });
});
