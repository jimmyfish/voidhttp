import { describe, expect, test } from "bun:test";
import type { GrpcResult, HttpResponse, KV, RequestDef } from "../types";
import { applyMasks, findSensitive, isCookieName, isSecretKey, maskValue, scrubEchoes, scrubGrpcEchoes, sentSecrets } from "./mask";
import { newRequest } from "./model";

const DOTS = "••••••••";
const kv = (key: string, value: string, enabled = true): KV => ({ id: key, key, value, enabled });

const httpRes = (partial: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 200,
  statusText: "OK",
  httpVersion: "HTTP/1.1",
  url: "https://api.test/u?api_key=sekret-12345",
  headers: [{ key: "Set-Cookie", value: "sid=abc123; Path=/; HttpOnly" }, { key: "Content-Type", value: "application/json" }],
  body: JSON.stringify({ data: [{ email: "jane@example.com", phone: "+62 812-3456-7890", id: 1 }, { email: "bob@example.com", id: 2 }], token: "tok_abcdef" }),
  bodyEncoding: "utf8",
  size: 0,
  elapsedMs: 5,
  ...partial,
});

const httpReq = (partial: Partial<RequestDef> = {}): RequestDef =>
  newRequest({
    method: "POST",
    url: "https://api.test/u?api_key=sekret-12345&q=1",
    params: [kv("api_key", "sekret-12345"), kv("q", "1")],
    headers: [kv("Authorization", "Bearer abc.def.ghi"), kv("X-Trace", "t1"), kv("Cookie", "{{cookie}}"), kv("X-Api-Key", "off", false)],
    body: { mode: "json", raw: '{\n  // comment\n  "user": { "password": "hunter2", "name": "Jane Doe" }\n}', form: [], multipart: [] },
    auth: { type: "basic", username: "u", password: "pw" },
    ...partial,
  });

describe("names", () => {
  test("isSecretKey matches exact names and parts, ignoring case, - and _", () => {
    for (const k of ["Authorization", "proxy-authorization", "Set-Cookie", "X-API-Key", "access_token", "client_secret", "PASSWORD", "sessionId", "sid"]) expect(isSecretKey(k)).toBe(true);
    for (const k of ["name", "email", "id", "content-type", "x-trace"]) expect(isSecretKey(k)).toBe(false);
  });

  test("isCookieName", () => {
    expect(isCookieName("Cookie")).toBe(true);
    expect(isCookieName(" set-cookie ")).toBe(true);
    expect(isCookieName("Set-Cookie2")).toBe(true);
    expect(isCookieName("cookies")).toBe(false);
  });
});

describe("maskValue", () => {
  test("secrets are masked whole, keeping an auth scheme", () => {
    expect(maskValue("hunter2", "secret", "partial")).toBe(DOTS);
    expect(maskValue("Bearer abc.def", "secret", "partial")).toBe(`Bearer ${DOTS}`);
    expect(maskValue("basic dXNlcjpwYXNz", "secret", "full")).toBe(`basic ${DOTS}`);
  });

  test("a cookie keeps its names and attributes, never its values", () => {
    expect(maskValue("theme=dark; session=abc; Path=/; HttpOnly", "secret", "partial", true)).toBe(`theme=${DOTS}; session=${DOTS}; Path=/; HttpOnly`);
    // a bare token and one that is only = padding are masked whole
    expect(maskValue("abcdef", "secret", "partial", true)).toBe(DOTS);
    expect(maskValue("abc==", "secret", "partial", true)).toBe(DOTS);
    expect(maskValue("a=", "secret", "partial", true)).toBe("a=");
  });

  test("a non-cookie base64 value is masked whole, not read as name=value", () => {
    expect(maskValue("abc==", "secret", "partial")).toBe(DOTS);
  });

  test("personal data: partial keeps a hint, full hides all", () => {
    expect(maskValue("jane@example.com", "pii", "partial")).toBe("j••@example.com");
    expect(maskValue("+62 812-3456-7890", "pii", "partial")).toBe("•••••••••7890");
    expect(maskValue("Jane Doe", "pii", "partial")).toBe("J••• D••");
    expect(maskValue("J", "pii", "partial")).toBe("J••");
    expect(maskValue("jane@example.com", "pii", "full")).toBe(DOTS);
  });
});

describe("findSensitive (HTTP)", () => {
  const groups = findSensitive(httpReq(), httpRes());
  const by = (where: string, label: string) => groups.find((g) => g.where === where && g.label === label);

  test("finds headers, query, auth and JSON fields in request and response", () => {
    expect(by("Request header", "Authorization")?.kind).toBe("secret");
    expect(by("Request query", "api_key")?.kind).toBe("secret");
    expect(by("Request auth", "Basic password")?.sample).toBe("pw");
    expect(by("Request body", "$.user.password")?.kind).toBe("secret");
    expect(by("Request body", "$.user.name")?.kind).toBe("pii");
    expect(by("Response header", "Set-Cookie")?.kind).toBe("secret");
    expect(by("Response body", "$.token")?.kind).toBe("secret");
  });

  test("array items share one group", () => {
    const g = by("Response body", "$.data[*].email");
    expect(g?.locs).toHaveLength(2);
    expect(g?.sample).toBe("jane@example.com");
  });

  test("skips plain fields, disabled rows and {{variable}} values", () => {
    expect(by("Request header", "X-Trace")).toBeUndefined();
    expect(by("Request header", "X-Api-Key")).toBeUndefined();
    expect(by("Request header", "Cookie")).toBeUndefined();
    expect(groups.some((g) => g.label.endsWith(".id"))).toBe(false);
  });

  test("extra names and $ paths typed in are found as personal data", () => {
    const extra = findSensitive(httpReq(), httpRes(), ["x-trace", "$.data[*].id"]);
    expect(extra.find((g) => g.label === "X-Trace")?.kind).toBe("pii");
    expect(extra.find((g) => g.label === "$.data[*].id")?.locs).toHaveLength(2);
  });

  test("a body that is not JSON is skipped", () => {
    expect(() => findSensitive(httpReq({ body: { mode: "json", raw: "{oops", form: [], multipart: [] } }), httpRes({ body: "<html>" }))).not.toThrow();
  });

  test("form and multipart text fields are found; file fields are not", () => {
    const req = httpReq({
      body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("password", "x1"), kind: "file" }, { ...kv("password", "x2"), kind: "text" }] },
    });
    const g = findSensitive(req, httpRes()).find((x) => x.where === "Request body" && x.label === "password");
    expect(g?.sample).toBe("x2");
  });
});

describe("applyMasks", () => {
  test("masks the chosen groups in copies and leaves the originals alone", () => {
    const req = httpReq();
    const res = httpRes();
    const reqBefore = JSON.stringify(req);
    const resBefore = JSON.stringify(res);
    const groups = findSensitive(req, res);
    const { request, response } = applyMasks(req, res, groups, "partial");
    expect(JSON.stringify(req)).toBe(reqBefore);
    expect(JSON.stringify(res)).toBe(resBefore);

    expect(request.headers[0].value).toBe(`Bearer ${DOTS}`);
    expect(request.params[0].value).toBe(DOTS);
    expect(request.url).toBe(`https://api.test/u?api_key=${DOTS}&q=1`);
    expect(request.auth).toEqual({ type: "basic", username: "u", password: DOTS });
    const body = JSON.parse(request.body.raw);
    expect(body.user.password).toBe(DOTS);
    expect(body.user.name).toBe("J••• D••");

    expect(response.headers[0].value).toBe(`sid=${DOTS}; Path=/; HttpOnly`);
    const rb = JSON.parse(response.body);
    expect(rb.token).toBe(DOTS);
    expect(rb.data[0].email).toBe("j••@example.com");
    expect(rb.data[1].email).toBe("b••@example.com");
    expect(rb.data[0].id).toBe(1);
    expect(response.size).toBe(new TextEncoder().encode(response.body).length);
    // the response URL becomes the masked request URL
    expect(response.url).toBe(request.url);
  });

  test("an unchosen group is left as it was", () => {
    const req = httpReq();
    const res = httpRes();
    const only = findSensitive(req, res).filter((g) => g.label === "Authorization");
    const { request, response } = applyMasks(req, res, only, "full");
    expect(request.auth).toEqual(req.auth);
    expect(JSON.parse(response.body).token).toBe("tok_abcdef");
  });

  test("a query secret echoed in the response body is scrubbed", () => {
    const res = httpRes({ body: JSON.stringify({ next: "https://api.test/u?api_key=sekret-12345&page=2" }) });
    const { response } = applyMasks(httpReq(), res, [], "partial");
    expect(response.body).not.toContain("sekret-12345");
  });

  test("GraphQL masks its variables, not its body", () => {
    const req = httpReq({ method: "GQL", gql: { query: "{x}", variables: '{"password":"p4ss"}' } as RequestDef["gql"], body: { mode: "json", raw: '{"password":"body"}', form: [], multipart: [] } });
    const groups = findSensitive(req, httpRes());
    expect(groups.find((g) => g.where === "GraphQL variables")?.sample).toBe("p4ss");
    expect(groups.find((g) => g.where === "Request body" && g.label === "$.password")).toBeUndefined();
    const { request } = applyMasks(req, httpRes(), groups, "partial");
    expect(JSON.parse(request.gql!.variables).password).toBe(DOTS);
    expect(request.body.raw).toBe('{"password":"body"}');
  });
});

describe("gRPC", () => {
  const grpcRes = (): GrpcResult => ({
    startedAt: 0,
    stream: "unary",
    tls: false,
    headers: [{ key: "authorization", value: "Bearer zzz" }],
    messages: [
      { dir: "out", json: '{"password":"p1"}', size: 0, atMs: 0 },
      { dir: "in", json: '{\n  "email": "a@b.co"\n}', size: 0, atMs: 1 },
    ],
    end: { code: 0, status: "OK", message: "", details: '[{"token":"t-1"}]', trailers: [{ key: "x-secret", value: "s" }], elapsedMs: 2 },
  });

  test("finds metadata, sent and received messages, trailers and details", () => {
    const groups = findSensitive(httpReq({ method: "GRPC", params: [kv("api_key", "nope-not-sent")] }), grpcRes());
    const wheres = new Set(groups.map((g) => g.where));
    for (const w of ["Request metadata", "Response metadata", "Sent message", "Received message", "Response trailer", "Error details"]) expect(wheres.has(w)).toBe(true);
    // a gRPC call has no query
    expect(wheres.has("Request query")).toBe(false);
  });

  test("applyMasks keeps each message's layout and updates its size", () => {
    const res = grpcRes();
    const groups = findSensitive(httpReq({ method: "GRPC", headers: [] }), res).filter((g) => g.where !== "Request auth" && g.where !== "Request message");
    const { response } = applyMasks(httpReq({ method: "GRPC" }), res, groups, "partial");
    expect(response.messages[0].json).toBe(`{"password":"${DOTS}"}`);
    expect(response.messages[1].json).toBe('{\n  "email": "a••@b.co"\n}');
    expect(response.messages[1].size).toBe(new TextEncoder().encode(response.messages[1].json).length);
    expect(response.end?.trailers[0].value).toBe(DOTS);
    expect(JSON.parse(response.end!.details!)[0].token).toBe(DOTS);
    expect(response.headers[0].value).toBe(`Bearer ${DOTS}`);
    expect(res.messages[0].json).toBe('{"password":"p1"}');
  });

  test("scrubGrpcEchoes scrubs everywhere and keeps untouched messages byte for byte", () => {
    const g = grpcRes();
    g.messages.push({ dir: "in", json: '{ "x" : 1 }', size: 11, atMs: 3 });
    g.end!.message = "bad p1 here";
    const out = scrubGrpcEchoes(g, ["p1"], "***");
    expect(out.messages[0].json).toBe('{"password":"***"}');
    expect(out.messages[2]).toBe(g.messages[2]);
    expect(out.end?.message).toBe("bad *** here");
    expect(scrubGrpcEchoes(g, [], "***")).toBe(g);
  });
});

describe("sentSecrets / scrubEchoes", () => {
  test("collects secret-looking query values of 8+ characters in their encoded forms", () => {
    const out = sentSecrets("https://x/?token=a%2Fb%2Fcdefgh&short=1&password=abc&q=notsecret123#frag", { type: "none" });
    expect(out).toContain("a%2Fb%2Fcdefgh");
    expect(out).toContain("a/b/cdefgh");
    expect(out).toContain("a\\/b\\/cdefgh");
    expect(out.some((v) => v.includes("notsecret"))).toBe(false);
    expect(out.some((v) => v === "abc")).toBe(false);
    // longest first
    expect(out).toEqual([...out].sort((a, b) => b.length - a.length));
  });

  test("API-key auth in the query counts whatever its name", () => {
    expect(sentSecrets("https://x/?k=abcdefgh123", { type: "apikey", key: "k", value: "", in: "query" })).toContain("abcdefgh123");
    expect(sentSecrets("https://x/?k=abcdefgh123", { type: "apikey", key: "k", value: "", in: "header" })).toEqual([]);
    expect(sentSecrets("https://x/no-query", { type: "none" })).toEqual([]);
  });

  test("a malformed escape does not throw", () => {
    expect(() => sentSecrets("https://x/?token=%E0%A4%A_bad_value", { type: "none" })).not.toThrow();
  });

  test("scrubEchoes replaces in headers and body, including \\u-escaped JSON strings", () => {
    const res = httpRes({ headers: [{ key: "Link", value: "<https://x/?token=SECRET123>" }], body: '{"u":"\\u0053ECRET123"}' });
    const out = scrubEchoes(res, ["SECRET123"], "XX");
    expect(out.headers[0].value).toBe("<https://x/?token=XX>");
    expect(JSON.parse(out.body).u).toBe("XX");
    expect(out.size).toBe(new TextEncoder().encode(out.body).length);
    expect(scrubEchoes(res, [], "XX")).toBe(res);
  });

  test("a binary body is left alone", () => {
    const res = httpRes({ bodyEncoding: "base64", body: "U0VDUkVUMTIz" });
    expect(scrubEchoes(res, ["U0VDUkVU"], "XX").body).toBe("U0VDUkVUMTIz");
  });
});
