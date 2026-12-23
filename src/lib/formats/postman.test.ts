import { describe, expect, test } from "bun:test";
import type { Auth, Collection, Environment, FolderNode, RequestNode, TreeNode } from "../../types";
import { blankJwt, blankOAuth2, DEFAULT_CALLBACK } from "../auth";
import { kv, newRequest, uid } from "../model";
import { requestsOf, type Obj } from "./common";
import { exportPostman, exportPostmanEnv, importPostman, importPostmanEnv, postmanEnvFormat, postmanFormat } from "./postman";

const req = (partial: Partial<RequestNode> = {}): RequestNode => ({ type: "request", ...newRequest(partial), ...partial });
const folder = (name: string, children: TreeNode[], extra: Partial<FolderNode> = {}): FolderNode => ({ type: "folder", id: uid(), name, children, ...extra });
const collection = (children: TreeNode[], extra: Partial<Collection> = {}): Collection => ({ id: uid(), name: "Shop", children, variables: [], ...extra });

/** Export then import again: the first collection that comes back. */
const roundTrip = (c: Collection, examples = true) => importPostman(JSON.parse(exportPostman(c, { examples })));
const only = (c: Collection) => requestsOf(c.children)[0];
const authOf = (a: unknown) => importPostman({ info: { name: "x" }, item: [{ name: "r", request: { method: "GET", url: "https://x", auth: a } }] });

describe("importPostman", () => {
  test("reads requests, nested folders, headers and the schema version", () => {
    const plan = importPostman({
      info: { name: "Shop API", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
      item: [
        {
          name: "Orders",
          item: [
            { name: "Archive", item: [{ name: "Old", request: { method: "get", url: "https://x/old" } }] },
            {
              name: "Create",
              request: {
                method: "POST",
                url: { raw: "https://x/orders?a=1" },
                header: [
                  { key: "Accept", value: "application/json" },
                  { key: "X-Off", value: "1", disabled: true },
                ],
              },
            },
          ],
        },
      ],
      variable: [{ key: "base", value: "https://x" }],
    });
    expect(plan.format).toBe("postman");
    expect(plan.label).toBe("Postman v2.1");
    expect(plan.detail).toBe("Shop API · 2 requests");
    const c = plan.collections[0];
    expect(c.name).toBe("Shop API");
    expect(c.variables.map((v) => [v.key, v.value, v.enabled])).toEqual([["base", "https://x", true]]);
    const orders = c.children[0] as FolderNode;
    expect(orders.type).toBe("folder");
    const archive = orders.children[0] as FolderNode;
    expect(archive.type).toBe("folder");
    expect((archive.children[0] as RequestNode).method).toBe("GET");
    const create = orders.children[1] as RequestNode;
    expect(create.url).toBe("https://x/orders?a=1");
    expect(create.params.map((p) => [p.key, p.value])).toEqual([["a", "1"]]);
    expect(create.headers.map((h) => [h.key, h.enabled])).toEqual([
      ["Accept", true],
      ["X-Off", false],
    ]);
    // no auth of its own: inherits
    expect(create.auth).toEqual({ type: "inherit" });
  });

  test("labels v2.0 and an unknown schema", () => {
    expect(importPostman({ info: { schema: "https://schema.getpostman.com/json/collection/v2.0.0/" }, item: [] }).label).toBe("Postman v2.0");
    expect(importPostman({ item: [] }).label).toBe("Postman v2");
  });

  test("tolerates missing fields", () => {
    const plan = importPostman({ item: [{}, { request: "https://x/str" }] });
    const c = plan.collections[0];
    expect(c.name).toBe("Imported collection");
    expect(c.variables).toEqual([]);
    const [a, b] = c.children as RequestNode[];
    expect(a.name).toBe("Request");
    expect(a.method).toBe("GET");
    expect(a.url).toBe("");
    expect(a.body.mode).toBe("none");
    // a request given as a plain URL string
    expect(b.url).toBe("https://x/str");
    expect(b.headers).toEqual([]);
  });

  test("an unknown auth type is left out and noted; the request gets none", () => {
    const plan = authOf({ type: "hawk", hawk: [] });
    expect(only(plan.collections[0]).auth).toEqual({ type: "none" });
    expect(plan.notes.map((n) => n.text)).toContain("`hawk` auth on 1 item is left out.");
  });

  test("maps simple auth types", () => {
    const pick = (a: unknown) => only(authOf(a).collections[0]).auth;
    expect(pick({ type: "noauth" })).toEqual({ type: "none" });
    expect(pick({ type: "bearer", bearer: [{ key: "token", value: "{{t}}" }] })).toEqual({ type: "bearer", token: "{{t}}" });
    expect(pick({ type: "basic", basic: [{ key: "username", value: "u" }, { key: "password", value: "p" }] })).toEqual({ type: "basic", username: "u", password: "p" });
    expect(pick({ type: "apikey", apikey: [{ key: "key", value: "X-Key" }, { key: "value", value: "v" }, { key: "in", value: "query" }] })).toEqual({ type: "apikey", key: "X-Key", value: "v", in: "query" });
    // apikey defaults to a header
    expect(pick({ type: "apikey", apikey: [{ key: "key", value: "k" }] })).toEqual({ type: "apikey", key: "k", value: "", in: "header" });
    expect(pick({ type: "digest", digest: [{ key: "username", value: "u" }] })).toEqual({ type: "digest", username: "u", password: "" });
    expect(pick({ type: "awsv4", awsv4: [{ key: "region", value: "eu-west-1" }, { key: "addAuthDataToQuery", value: true }] })).toMatchObject({ type: "awsv4", region: "eu-west-1", in: "query" });
  });

  test("OAuth 2.0: grant names, PKCE, callback URL replaced, unknown grant noted", () => {
    const o = only(
      authOf({
        type: "oauth2",
        oauth2: [
          { key: "grant_type", value: "authorization_code_with_pkce" },
          { key: "redirect_uri", value: "https://oauth.pstmn.io/v1/callback" },
          { key: "addTokenTo", value: "queryParams" },
          { key: "audience", value: { a: "aud-1" } },
        ],
      }).collections[0],
    ).auth as Extract<Auth, { type: "oauth2" }>;
    expect(o.grant).toBe("authorization_code");
    expect(o.pkce).toBe(true);
    expect(o.callbackUrl).toBe(DEFAULT_CALLBACK);
    expect(o.in).toBe("query");
    expect(o.prefix).toBe("Bearer");
    // audience kept as an object: its first text value
    expect(o.audience).toBe("aud-1");

    const plan = authOf({ type: "oauth2", oauth2: [{ key: "grant_type", value: "device_code" }, { key: "redirect_uri", value: "https://oauth.pstmn.io/v1/callback" }] });
    const texts = plan.notes.map((n) => n.text);
    expect(texts).toContain("OAuth 2.0 grant `device_code` becomes Authorization code.");
    expect(texts.some((t) => t.includes("`https://oauth.pstmn.io/v1/callback`") && t.includes(DEFAULT_CALLBACK))).toBe(true);

    // a loopback callback stays
    const loop = only(authOf({ type: "oauth2", oauth2: [{ key: "grant_type", value: "authorization_code" }, { key: "redirect_uri", value: "http://localhost:9000/cb" }] }).collections[0]).auth as Extract<Auth, { type: "oauth2" }>;
    expect(loop.callbackUrl).toBe("http://localhost:9000/cb");
    expect(loop.pkce).toBe(false);
    // password grant
    expect((only(authOf({ type: "oauth2", oauth2: [{ key: "grant_type", value: "password_credentials" }] }).collections[0]).auth as Extract<Auth, { type: "oauth2" }>).grant).toBe("password");
  });

  test("JWT: unknown algorithm becomes HS256, a custom query key is noted", () => {
    const plan = authOf({
      type: "jwt",
      jwt: [
        { key: "algorithm", value: "XS999" },
        { key: "addTokenTo", value: "queryParam" },
        { key: "queryParamKey", value: "jwt" },
        { key: "isSecretBase64Encoded", value: "true" },
      ],
    });
    const j = only(plan.collections[0]).auth as Extract<Auth, { type: "jwt" }>;
    expect(j.alg).toBe("HS256");
    expect(j.in).toBe("query");
    expect(j.secretBase64).toBe(true);
    expect(j.claims).toBe(false);
    expect(j.payload).toBe("{}");
    const texts = plan.notes.map((n) => n.text);
    expect(texts).toContain("JWT algorithm `XS999` is not supported and becomes HS256.");
    expect(texts).toContain("A JWT sent as the `jwt` query param goes as `token`.");
  });

  test("collection and folder auth and scripts stay on the level; collection No auth is none set", () => {
    const plan = importPostman({
      auth: { type: "noauth" },
      event: [{ listen: "prerequest", script: { exec: ["console.log(1);", "console.log(2);"] } }],
      item: [
        {
          name: "F",
          auth: { type: "bearer", bearer: [{ key: "token", value: "abc" }] },
          event: [{ listen: "test", script: { exec: "pm.test('x', () => {});" } }, { listen: "test", disabled: true, script: { exec: "skipped" } }],
          item: [{ name: "r", request: { method: "GET", url: "https://x" } }],
        },
      ],
    });
    const c = plan.collections[0];
    expect(c.auth).toBeUndefined();
    expect(c.scripts).toEqual({ pre: "console.log(1);\nconsole.log(2);" });
    const f = c.children[0] as FolderNode;
    expect(f.auth).toEqual({ type: "bearer", token: "abc" });
    expect(f.scripts).toEqual({ post: "pm.test('x', () => {});" });
    expect(plan.notes.map((n) => n.text)).toContain("Scripts on 2 folders or the collection kept. They run around every request inside: read them first.");
  });

  test("bodies: raw language, urlencoded, formdata files dropped, binary, disabled", () => {
    const item = (body: Obj) => ({ name: "r", request: { method: "POST", url: "https://x", body } });
    const plan = importPostman({
      item: [
        item({ mode: "raw", raw: "<a/>", options: { raw: { language: "xml" } } }),
        item({ mode: "raw", raw: " [1]" }),
        item({ mode: "raw", raw: "hi" }),
        item({ mode: "urlencoded", urlencoded: [{ key: "a", value: "1" }, { key: "b", value: "2", disabled: true }] }),
        item({ mode: "formdata", formdata: [{ key: "t", value: "v" }, { key: "f", type: "file", src: ["/etc/passwd"] }] }),
        item({ mode: "file", file: { src: "/Users/x/.ssh/id_rsa" } }),
        item({ mode: "raw", raw: "{}", disabled: true }),
      ],
    });
    const [xml, json, text, form, multi, bin, off] = plan.collections[0].children as RequestNode[];
    expect(xml.body.mode).toBe("xml");
    expect(json.body.mode).toBe("json");
    expect(text.body).toMatchObject({ mode: "text", raw: "hi" });
    expect(form.body.mode).toBe("form");
    expect(form.body.form.map((r) => [r.key, r.value, r.enabled])).toEqual([
      ["a", "1", true],
      ["b", "2", false],
    ]);
    expect(multi.body.mode).toBe("multipart");
    expect(multi.body.multipart.map((r) => [r.key, r.value, r.kind])).toEqual([
      ["t", "v", "text"],
      ["f", "", "file"],
    ]);
    expect(bin.body.mode).toBe("binary");
    expect(bin.body.file).toBeUndefined();
    expect(off.body.mode).toBe("none");
    expect(plan.notes[0]).toEqual({ level: "warn", text: "Files left out: `/etc/passwd`, `/Users/x/.ssh/id_rsa`. Choose the files again before sending." });
  });

  test("a GraphQL body makes a GQL request", () => {
    const plan = importPostman({ item: [{ name: "g", request: { method: "POST", url: "https://x/gql", body: { mode: "graphql", graphql: { query: "{ me { id } }", variables: "{\"a\":1}" } } } }] });
    const r = only(plan.collections[0]);
    expect(r.method).toBe("GQL");
    expect(r.gql).toEqual({ query: "{ me { id } }", variables: "{\"a\":1}" });
    expect(r.body.mode).toBe("none");
  });

  test("path variables, disabled query params, options, description and examples", () => {
    const plan = importPostman({
      item: [
        {
          name: "r",
          protocolProfileBehavior: { followRedirects: false, strictSSL: false },
          request: {
            method: "GET",
            description: { content: "  Gets one.\r\n" },
            url: { raw: "https://x/users/:id?a=1", variable: [{ key: "id", value: "7", disabled: true }], query: [{ key: "a", value: "1" }, { key: "off", value: "2", disabled: true }] },
          },
          response: [{ name: "OK", code: 200, status: "OK", header: [{ key: "Content-Type", value: "application/json" }], body: "{\"id\":7}", responseTime: 12 }, { code: 404 }],
        },
      ],
    });
    const r = only(plan.collections[0]);
    expect(r.pathVars?.map((p) => [p.key, p.value, p.enabled])).toEqual([["id", "7", true]]);
    expect(r.params.map((p) => [p.key, p.value, p.enabled])).toEqual([
      ["a", "1", true],
      ["off", "2", false],
    ]);
    expect(r.options).toEqual({ followRedirects: false, insecure: true });
    expect(r.description).toBe("Gets one.");
    expect(r.examples?.map((e) => [e.name, e.response?.status, e.response?.elapsedMs])).toEqual([
      ["OK", 200, 12],
      ["404", 404, 0],
    ]);
    expect(r.examples?.[0].response?.body).toBe("{\"id\":7}");
    // a request that skips TLS verification is named
    expect(plan.notes.some((n) => n.text.startsWith("1 request skips TLS verification") && n.text.includes("“r”"))).toBe(true);
  });

  test("sniff", () => {
    expect(postmanFormat.sniff({ item: [] })).toBe(true);
    expect(postmanFormat.sniff({ values: [] })).toBe(false);
    expect(postmanEnvFormat.sniff({ values: [] })).toBe(true);
  });
});

describe("Postman environment", () => {
  test("import reads values and disabled flags", () => {
    const plan = importPostmanEnv({ name: "Prod", values: [{ key: "a", value: "1", enabled: true }, { key: "b", value: "2", enabled: false }, "junk"] });
    expect(plan.format).toBe("postman-env");
    expect(plan.detail).toBe("Prod · 2 variables");
    expect(plan.environments[0].variables.map((v) => [v.key, v.value, v.enabled])).toEqual([
      ["a", "1", true],
      ["b", "2", false],
    ]);
  });

  test("round-trips through export", () => {
    const env: Environment = { id: uid(), name: "Stage", variables: [kv("host", "x.dev"), kv("off", "1", false)] };
    const back = importPostmanEnv(JSON.parse(exportPostmanEnv(env))).environments[0];
    expect(back.name).toBe("Stage");
    expect(back.variables.map((v) => [v.key, v.value, v.enabled])).toEqual([
      ["host", "x.dev", true],
      ["off", "1", false],
    ]);
  });

  test("a missing name gets a default", () => {
    expect(importPostmanEnv({ values: [] }).environments[0].name).toBe("Imported environment");
  });
});

describe("exportPostman round trip", () => {
  test("keeps folders, methods, urls, headers, params, path vars, scripts and options", () => {
    const c = collection(
      [
        folder("Outer", [
          folder("Inner", [
            req({
              name: "Get user",
              method: "GET",
              url: "{{base}}/users/:id?expand=1",
              params: [kv("expand", "1"), kv("debug", "true", false)],
              pathVars: [kv("id", "42")],
              headers: [kv("Accept", "application/json"), kv("X-Off", "1", false)],
              scripts: { pre: "console.log('a');\nconsole.log('b');", post: "pm.test('ok', () => {});" },
              options: { followRedirects: false },
            }),
          ]),
        ]),
      ],
      { variables: [kv("base", "https://api.example")] },
    );
    const plan = roundTrip(c);
    const back = plan.collections[0];
    expect(back.name).toBe("Shop");
    expect(back.variables.map((v) => [v.key, v.value])).toEqual([["base", "https://api.example"]]);
    const outer = back.children[0] as FolderNode;
    const inner = outer.children[0] as FolderNode;
    expect([outer.name, inner.name]).toEqual(["Outer", "Inner"]);
    const r = inner.children[0] as RequestNode;
    expect(r.name).toBe("Get user");
    expect(r.url).toBe("{{base}}/users/:id?expand=1");
    expect(r.params.map((p) => [p.key, p.value, p.enabled])).toEqual([
      ["expand", "1", true],
      ["debug", "true", false],
    ]);
    expect(r.pathVars?.map((p) => [p.key, p.value])).toEqual([["id", "42"]]);
    expect(r.headers.map((h) => [h.key, h.value, h.enabled])).toEqual([
      ["Accept", "application/json", true],
      ["X-Off", "1", false],
    ]);
    expect(r.scripts).toEqual({ pre: "console.log('a');\nconsole.log('b');", post: "pm.test('ok', () => {});" });
    expect(r.options).toEqual({ followRedirects: false });
  });

  test("keeps every body mode except file paths", () => {
    const body = (b: Partial<RequestNode["body"]>) => ({ mode: "none" as const, raw: "", form: [], multipart: [], ...b });
    const c = collection([
      req({ name: "json", method: "POST", body: body({ mode: "json", raw: "{\"a\":1}" }) }),
      req({ name: "xml", method: "POST", body: body({ mode: "xml", raw: "<a/>" }) }),
      req({ name: "text", method: "POST", body: body({ mode: "text", raw: "hello" }) }),
      req({ name: "form", method: "POST", body: body({ mode: "form", form: [kv("a", "1"), kv("b", "2", false)] }) }),
      req({ name: "multi", method: "POST", body: body({ mode: "multipart", multipart: [{ ...kv("t", "v"), kind: "text" }, { ...kv("f", "/tmp/a.png"), kind: "file" }] }) }),
      req({ name: "bin", method: "PUT", body: body({ mode: "binary", file: { path: "/tmp/b.bin" } }) }),
    ]);
    const plan = roundTrip(c);
    const [json, xml, text, form, multi, bin] = plan.collections[0].children as RequestNode[];
    expect(json.body).toMatchObject({ mode: "json", raw: "{\"a\":1}" });
    expect(xml.body).toMatchObject({ mode: "xml", raw: "<a/>" });
    expect(text.body).toMatchObject({ mode: "text", raw: "hello" });
    expect(form.body.form.map((r) => [r.key, r.value, r.enabled])).toEqual([
      ["a", "1", true],
      ["b", "2", false],
    ]);
    expect(multi.body.multipart.map((r) => [r.key, r.value, r.kind])).toEqual([
      ["t", "v", "text"],
      ["f", "", "file"],
    ]);
    expect(bin.body.mode).toBe("binary");
    expect(plan.notes[0].text).toBe("Files left out: `/tmp/a.png`, `/tmp/b.bin`. Choose the files again before sending.");
  });

  test("keeps every auth type Postman has", () => {
    const auths: Auth[] = [
      { type: "bearer", token: "{{tok}}" },
      { type: "basic", username: "u", password: "p" },
      { type: "apikey", key: "X-Key", value: "v", in: "query" },
      { type: "digest", username: "du", password: "dp" },
      { type: "ntlm", username: "nu", password: "np", domain: "CORP", workstation: "WS1" },
      { type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "ST", region: "us-east-1", service: "s3", in: "query" },
      { ...blankOAuth2(), grant: "authorization_code", pkce: true, authUrl: "https://a/auth", tokenUrl: "https://a/token", clientId: "cid", clientSecret: "cs", scope: "read", audience: "aud", in: "query", prefix: "Token" },
      { ...blankOAuth2(), grant: "password", pkce: false, tokenUrl: "https://a/token", clientId: "cid", username: "pu", password: "pp", clientAuth: "body" },
      { ...blankJwt(), alg: "HS512", secret: "shh", secretBase64: true, payload: "{\"sub\":\"1\"}", header: "{\"kid\":\"k\"}", in: "query" },
    ];
    const c = collection(auths.map((auth, i) => req({ name: `r${i}`, url: "https://x", auth })));
    const back = (roundTrip(c).collections[0].children as RequestNode[]).map((r) => r.auth);
    expect(back.slice(0, 6)).toEqual(auths.slice(0, 6));
    expect(back[6]).toMatchObject({ type: "oauth2", grant: "authorization_code", pkce: true, authUrl: "https://a/auth", tokenUrl: "https://a/token", clientId: "cid", clientSecret: "cs", scope: "read", audience: "aud", in: "query", prefix: "Token", callbackUrl: DEFAULT_CALLBACK });
    expect(back[7]).toMatchObject({ type: "oauth2", grant: "password", pkce: false, username: "pu", password: "pp", clientAuth: "body" });
    expect(back[8]).toMatchObject({ type: "jwt", alg: "HS512", secret: "shh", secretBase64: true, payload: "{\"sub\":\"1\"}", header: "{\"kid\":\"k\"}", in: "query" });
  });

  test("inherit and none export no auth and come back inheriting", () => {
    const c = collection([req({ name: "a", auth: { type: "inherit" } }), req({ name: "b", auth: { type: "none" } })]);
    const doc = JSON.parse(exportPostman(c, { examples: false }));
    expect(doc.item[0].request.auth).toBeUndefined();
    expect(doc.item[1].request.auth).toBeUndefined();
    expect((roundTrip(c).collections[0].children as RequestNode[]).map((r) => r.auth.type)).toEqual(["inherit", "inherit"]);
  });

  test("GraphQL requests go as a graphql body on POST and come back", () => {
    const c = collection([req({ name: "g", method: "GQL", url: "https://x/gql", gql: { query: "{ me { id } }", variables: "{\"a\":1}" } })]);
    const doc = JSON.parse(exportPostman(c, { examples: false }));
    expect(doc.item[0].request.method).toBe("POST");
    expect(doc.item[0].request.body.mode).toBe("graphql");
    const r = only(roundTrip(c).collections[0]);
    expect(r.method).toBe("GQL");
    expect(r.gql).toEqual({ query: "{ me { id } }", variables: "{\"a\":1}" });
  });

  test("leaves out requests Postman v2.1 has no form of", () => {
    const c = collection(["GRPC", "WS", "SIO", "KAFKA", "MQTT", "PUBSUB", "DELETE"].map((method) => req({ name: method, method, url: "x" })));
    expect((roundTrip(c).collections[0].children as RequestNode[]).map((r) => r.method)).toEqual(["DELETE"]);
  });

  test("examples are written only when asked", () => {
    const r = req({ name: "r", url: "https://x" });
    r.examples = [
      {
        id: uid(),
        name: "OK",
        savedAt: 0,
        masked: [],
        request: newRequest({ url: "https://x" }),
        response: { status: 200, statusText: "OK", httpVersion: "HTTP/1.1", url: "https://x", headers: [{ key: "Content-Type", value: "application/json" }], body: "{\"a\":1}", bodyEncoding: "utf8", size: 7, elapsedMs: 3 },
      },
    ];
    const c = collection([r]);
    const withDoc = JSON.parse(exportPostman(c, { examples: true }));
    expect(withDoc.item[0].response[0]).toMatchObject({ name: "OK", code: 200, status: "OK", body: "{\"a\":1}", _postman_previewlanguage: "json" });
    expect(JSON.parse(exportPostman(c, { examples: false })).item[0].response).toEqual([]);
    const back = only(roundTrip(c, true).collections[0]);
    expect(back.examples?.map((e) => [e.name, e.response?.status, e.response?.body])).toEqual([["OK", 200, "{\"a\":1}"]]);
  });

  test("insecure option round-trips as strictSSL", () => {
    const c = collection([req({ name: "r", url: "https://x", options: { insecure: true } })]);
    const doc = JSON.parse(exportPostman(c, { examples: false }));
    expect(doc.item[0].protocolProfileBehavior).toEqual({ strictSSL: false });
    expect(only(roundTrip(c).collections[0]).options).toEqual({ insecure: true });
  });
});
