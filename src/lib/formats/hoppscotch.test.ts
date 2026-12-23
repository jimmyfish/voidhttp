import { describe, expect, test } from "bun:test";
import type { FolderNode } from "../../types";
import { DEFAULT_CALLBACK } from "../auth";
import { parseDoc, requestsOf, type Obj } from "./common";
import { hoppscotchEnvFormat, hoppscotchFormat, importHoppscotch, importHoppscotchEnv } from "./hoppscotch";

const fixture = async (name: string): Promise<unknown> => parseDoc(await (await fetch(new URL(`./__fixtures__/${name}`, import.meta.url))).text());
const collectionDoc = await fixture("hoppscotch-collection.json");
const envDoc = await fixture("hoppscotch-env.json");

const rows = (list: { key: string; value: string; enabled: boolean }[] | undefined) => (list ?? []).map((r) => [r.key, r.value, r.enabled]);
/** One REST request holding `fields`, in a collection. */
const oneReq = (fields: Obj, coll: Obj = {}) => importHoppscotch({ name: "C", requests: [{ name: "r", method: "GET", endpoint: "https://x", ...fields }], ...coll });
const firstReq = (plan: ReturnType<typeof importHoppscotch>) => requestsOf(plan.collections[0].children)[0];

describe("importHoppscotch fixture", () => {
  const plan = importHoppscotch(collectionDoc);
  const c = plan.collections[0];
  const byName = (name: string) => requestsOf(c.children).find((r) => r.name === name)!;

  test("detection and summary", () => {
    expect(hoppscotchFormat.sniff(collectionDoc)).toBe(true);
    expect(plan.format).toBe("hoppscotch");
    expect(plan.detail).toBe("Moon Grocer (Hoppscotch) · 3 requests");
  });

  test("collection auth and headers stay on the collection; <<vars>> become {{vars}}", () => {
    expect(c.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(rows(c.headers)).toEqual([["X-Shop", "moon", true]]);
    // a folder set to inherit has no auth of its own
    const cart = c.children[0] as FolderNode;
    expect(cart.name).toBe("Cart");
    expect(cart.auth).toBeUndefined();
    expect(plan.notes.map((n) => n.text)).toContain("`<<variable>>` references become `{{variable}}`.");
  });

  test("folders come before requests", () => {
    expect(c.children.map((n) => [n.type, n.name])).toEqual([
      ["folder", "Cart"],
      ["request", "Ping"],
    ]);
  });

  test("collection variables: secret ones come in empty", () => {
    expect(rows(c.variables)).toEqual([
      ["apiVersion", "v1", true],
      ["adminKey", "", true],
    ]);
    expect(plan.notes.map((n) => n.text)).toContain("1 secret variable comes in empty. Hoppscotch does not export their values.");
  });

  test("a request: params, path vars, body, scripts, request variables and examples", () => {
    const add = byName("Add to cart");
    expect(add.url).toBe("{{baseUrl}}/cart/:cartId/items");
    expect(rows(add.params)).toEqual([["dryRun", "true", false]]);
    expect(add.pathVars?.map((p) => p.key)).toEqual(["cartId"]);
    expect(add.body).toMatchObject({ mode: "json", raw: "{\n  \"sku\": \"cheese-01\",\n  \"qty\": 1\n}" });
    expect(add.auth).toEqual({ type: "inherit" });
    // request variables become pm.variables.set lines ahead of the rewritten pre-request script
    expect(add.scripts?.pre).toBe("pm.variables.set(\"cartId\", \"cart_1\");\n\npm.environment.set(\"started\", Date.now().toString());");
    expect(add.scripts?.post).toContain("pm.test(\"added\"");
    expect(add.scripts?.post).not.toContain("pw.");
    expect(add.examples?.map((e) => [e.name, e.response?.status, e.response?.statusText, e.response?.body])).toEqual([["Added", 201, "Created", "{\"items\":[{\"sku\":\"cheese-01\"}]}"]]);
    expect(plan.tags?.[add.id]).toBe("scripts");
  });

  test("url-encoded body as key: value lines, # disables", () => {
    const co = byName("Checkout");
    expect(co.body.mode).toBe("form");
    expect(rows(co.body.form)).toEqual([
      ["method", "card", true],
      ["coupon", "MOON10", false],
    ]);
    expect(co.auth).toEqual({ type: "basic", username: "{{user}}", password: "pa55word" });
  });

  test("a request with auth none and a query in the endpoint", () => {
    const ping = byName("Ping");
    expect(ping.auth).toEqual({ type: "none" });
    expect(ping.url).toBe("{{baseUrl}}/ping?verbose=1");
    expect(rows(ping.params)).toEqual([["verbose", "1", true]]);
    expect(ping.body.mode).toBe("none");
  });
});

describe("importHoppscotchEnv fixture", () => {
  test("variables, secret ones empty", () => {
    expect(hoppscotchEnvFormat.sniff(envDoc)).toBe(true);
    expect(hoppscotchFormat.sniff(envDoc)).toBe(false);
    const plan = importHoppscotchEnv(envDoc);
    expect(plan.detail).toBe("Moon prod · 2 variables");
    expect(rows(plan.environments[0].variables)).toEqual([
      ["baseUrl", "https://api.moon-grocer.example", true],
      ["token", "", true],
    ]);
  });

  test("a list of several environments", () => {
    const plan = importHoppscotchEnv([{ name: "A", variables: [{ key: "x", value: "<<y>>" }] }, { variables: [] }]);
    expect(plan.detail).toBe("2 environments");
    expect(plan.environments.map((e) => e.name)).toEqual(["A", "Environment"]);
    expect(plan.environments[0].variables[0].value).toBe("{{y}}");
  });
});

describe("importHoppscotch edge cases", () => {
  test("a single collection object, missing names and fields", () => {
    const plan = importHoppscotch({ requests: [{}] });
    const c = plan.collections[0];
    expect(c.name).toBe("Hoppscotch collection");
    const r = firstReq(plan);
    expect(r.name).toBe("Request");
    expect(r.method).toBe("GET");
    expect(r.url).toBe("");
    // no auth at all: inherit
    expect(r.auth).toEqual({ type: "inherit" });
  });

  test("an unknown auth type becomes none and is noted", () => {
    const plan = oneReq({ auth: { authType: "hawk", authActive: true } });
    expect(firstReq(plan).auth).toEqual({ type: "none" });
    expect(plan.notes.map((n) => n.text)).toContain("`hawk` auth on 1 item is left out.");
  });

  test("inactive auth is none", () => {
    expect(firstReq(oneReq({ auth: { authType: "bearer", authActive: false, token: "t" } })).auth).toEqual({ type: "none" });
  });

  test("api key, digest and AWS signature", () => {
    expect(firstReq(oneReq({ auth: { authType: "api-key", key: "k", value: "<<v>>", addTo: "QUERY_PARAMS" } })).auth).toEqual({ type: "apikey", key: "k", value: "{{v}}", in: "query" });
    expect(firstReq(oneReq({ auth: { authType: "digest", username: "u", password: "p" } })).auth).toEqual({ type: "digest", username: "u", password: "p" });
    expect(firstReq(oneReq({ auth: { authType: "aws-signature", accessKey: "AK", secretKey: "SK", serviceToken: "ST", region: "eu", serviceName: "s3", addTo: "HEADERS" } })).auth).toEqual({
      type: "awsv4",
      accessKey: "AK",
      secretKey: "SK",
      sessionToken: "ST",
      region: "eu",
      service: "s3",
      in: "header",
    });
  });

  test("OAuth 2.0: newer grantTypeInfo, older PKCE form, unknown grant", () => {
    const cc = oneReq({ auth: { authType: "oauth-2", grantTypeInfo: { grantType: "CLIENT_CREDENTIALS", authEndpoint: "https://a/token", clientID: "cid", clientSecret: "cs", clientAuthentication: "AS_BASIC_AUTH_HEADERS" } } });
    expect(firstReq(cc).auth).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "https://a/token", authUrl: "", clientId: "cid", clientSecret: "cs", clientAuth: "header" });

    const code = oneReq({ auth: { authType: "oauth-2", grantTypeInfo: { grantType: "AUTHORIZATION_CODE", authEndpoint: "https://a/auth", tokenEndpoint: "https://a/token", isPKCE: true } } });
    expect(firstReq(code).auth).toMatchObject({ grant: "authorization_code", authUrl: "https://a/auth", tokenUrl: "https://a/token", pkce: true, callbackUrl: DEFAULT_CALLBACK, clientAuth: "body" });
    expect(code.notes.map((n) => n.text)).toContain(`An OAuth 2.0 sign-in comes back to \`${DEFAULT_CALLBACK}\` instead of Hoppscotch's page. Allow it at the provider.`);

    const old = oneReq({ auth: { authType: "oauth-2", authURL: "https://a/auth", accessTokenURL: "https://a/token", clientID: "cid", scope: "s", addTo: "QUERY_PARAMS" } });
    expect(firstReq(old).auth).toMatchObject({ grant: "authorization_code", pkce: true, authUrl: "https://a/auth", tokenUrl: "https://a/token", clientId: "cid", scope: "s", in: "query" });

    const odd = oneReq({ auth: { authType: "oauth-2", grantTypeInfo: { grantType: "DEVICE" } } });
    expect(odd.notes.map((n) => n.text)).toContain("OAuth 2.0 grant `DEVICE` becomes Authorization code.");
  });

  test("JWT: defaults, base64 flag and a custom query param noted", () => {
    const plan = oneReq({ auth: { authType: "jwt", algorithm: "HS384", secret: "<<s>>", isSecretBase64Encoded: true, addTo: "QUERY_PARAMS", paramName: "access" } });
    expect(firstReq(plan).auth).toMatchObject({ type: "jwt", alg: "HS384", secret: "{{s}}", secretBase64: true, payload: "{}", prefix: "Bearer", in: "query", claims: false });
    expect(plan.notes.map((n) => n.text)).toContain("A JWT sent as the `access` query param goes as `token`.");
  });

  test("bodies: multipart files dropped, binary noted, xml, url-encoded as rows", () => {
    const plan = importHoppscotch({
      name: "C",
      requests: [
        { name: "m", body: { contentType: "multipart/form-data", body: [{ key: "t", value: "<<v>>" }, { key: "f", isFile: true, value: ["/tmp/x.png"], active: false }] } },
        { name: "b", body: { contentType: "application/octet-stream", body: null } },
        { name: "x", body: { contentType: "application/xml", body: "<a/>" } },
        { name: "f", body: { contentType: "application/x-www-form-urlencoded", body: [{ key: "a", value: "1" }] } },
      ],
    });
    const [m, b, x, f] = requestsOf(plan.collections[0].children);
    expect(m.body.multipart.map((r) => [r.key, r.value, r.kind, r.enabled])).toEqual([
      ["t", "{{v}}", "text", true],
      ["f", "", "file", false],
    ]);
    expect(plan.tags?.[m.id]).toBe("multipart");
    expect(b.body.mode).toBe("binary");
    expect(x.body).toMatchObject({ mode: "xml", raw: "<a/>" });
    expect(rows(f.body.form)).toEqual([["a", "1", true]]);
    const texts = plan.notes.map((n) => n.text);
    expect(texts).toContain("File left out: `/tmp/x.png`. Choose the file again before sending.");
    expect(texts).toContain("1 binary body came in without its file: Hoppscotch exports don't carry them. Choose the file in Body before sending.");
  });

  test("a GraphQL collection request", () => {
    const r = firstReq(importHoppscotch({ name: "G", requests: [{ name: "q", url: "https://x/gql", query: "{ me }", variables: "{\"a\":<<n>>}" }] }));
    expect(r.method).toBe("GQL");
    expect(r.url).toBe("https://x/gql");
    expect(r.gql).toEqual({ query: "{ me }", variables: "{\"a\":{{n}}}" });
  });

  test("several collections and nested folders with their own auth and headers", () => {
    const plan = importHoppscotch([
      { name: "A", folders: [{ name: "F1", auth: { authType: "basic", username: "u", password: "p" }, headers: [{ key: "X", value: "1" }, { key: "", value: "blank" }], folders: [{ name: "F2", requests: [{ name: "deep" }] }] }] },
      { name: "B", requests: [] },
    ]);
    expect(plan.detail).toBe("2 collections · 1 request");
    const f1 = plan.collections[0].children[0] as FolderNode;
    expect(f1.auth).toEqual({ type: "basic", username: "u", password: "p" });
    expect(rows(f1.headers)).toEqual([["X", "1", true]]);
    const f2 = f1.children[0] as FolderNode;
    expect(f2.name).toBe("F2");
    expect(f2.children[0].name).toBe("deep");
  });

  test("collection auth none is no auth set", () => {
    expect(importHoppscotch({ name: "C", auth: { authType: "none" }, requests: [] }).collections[0].auth).toBeUndefined();
  });

  test("sniff rejects things that are not collections", () => {
    expect(hoppscotchFormat.sniff([])).toBe(false);
    expect(hoppscotchFormat.sniff({ name: "x" })).toBe(false);
    expect(hoppscotchFormat.sniff([{ requests: [] }, { name: "y" }])).toBe(false);
    expect(hoppscotchEnvFormat.sniff({ name: "x", variables: {} })).toBe(false);
  });
});
