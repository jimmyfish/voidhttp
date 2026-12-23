import { describe, expect, test } from "bun:test";
import { parse as parseYaml } from "yaml";
import type { Auth, Collection, Environment, FolderNode, RequestNode, TreeNode } from "../../types";
import { blankJwt, blankOAuth2 } from "../auth";
import { kv, newRequest, uid } from "../model";
import { parseDoc, requestsOf, type Obj } from "./common";
import { exportInsomnia, importInsomnia, insomniaFormat, insomniaLeavesOut } from "./insomnia";

const fixture = async (name: string): Promise<unknown> => parseDoc(await (await fetch(new URL(`./__fixtures__/${name}`, import.meta.url))).text());

const req = (partial: Partial<RequestNode> = {}): RequestNode => ({ type: "request", ...newRequest(partial), ...partial });
const folder = (name: string, children: TreeNode[]): FolderNode => ({ type: "folder", id: uid(), name, children });
const collection = (children: TreeNode[], extra: Partial<Collection> = {}): Collection => ({ id: uid(), name: "Shop", children, variables: [], ...extra });
const byName = (c: Collection, name: string) => requestsOf(c.children).find((r) => r.name === name)!;
const rows = (list: { key: string; value: string; enabled: boolean }[] | undefined) => (list ?? []).map((r) => [r.key, r.value, r.enabled]);

const roundTrip = (c: Collection, envs: Environment[] = []) => importInsomnia(parseYaml(exportInsomnia(c, envs)));

/** A v5 document with one request holding `fields`. */
const v5 = (fields: Obj) => ({ type: "collection.insomnia.rest/5.0", name: "W", collection: [{ name: "r", meta: { id: "req_1" }, method: "GET", url: "https://x", ...fields }] });

const v4Doc = await fixture("insomnia-v4.json");
const v5Doc = await fixture("insomnia-v5.yaml");

describe("importInsomnia v4 fixture", () => {
  const plan = importInsomnia(v4Doc);
  const c = plan.collections[0];

  test("labels the version and source", () => {
    expect(plan.format).toBe("insomnia");
    expect(plan.label).toBe("Insomnia v4");
    expect(plan.detail).toBe("Insomnia 2023.5.8 · 1 collection, 2 environments");
    expect(insomniaFormat.sniff(v4Doc)).toBe(true);
  });

  test("folders sort by metaSortKey; folder auth and headers stay on the folder", () => {
    expect(c.name).toBe("Moon Grocer API");
    expect(c.children.map((n) => n.name)).toEqual(["Auth", "Customers", "Order history", "Get balance", "Delivery events"]);
    const cust = c.children[1] as FolderNode;
    expect(cust.auth).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "{{baseUrl}}/auth/token" });
    expect(rows(cust.headers)).toEqual([["X-Tenant", "moon", true]]);
    expect(byName(c, "List customers").auth).toEqual({ type: "inherit" });
  });

  test("templates become {{variables}} and dynamic variables", () => {
    expect(byName(c, "Get token").url).toBe("{{baseUrl}}/auth/token");
    expect(byName(c, "Create customer").body.raw).toContain("\"id\": \"{{$guid}}\"");
    // a response tag becomes an empty collection variable named after its JSONPath
    expect(byName(c, "Who am I").headers[0].value).toBe("Bearer {{access_token}}");
    expect(rows(c.variables)).toEqual([
      ["baseUrl", "https://api.moon-grocer.example", true],
      ["db.region", "mare-tranquillitatis", true],
      ["access_token", "", true],
    ]);
    const note = plan.notes.find((n) => n.text.includes("template tag like"))!;
    expect(note.text).toContain("the **Get token** script sets it instead.");
    expect(note.text).toContain("'$.access_token'");
  });

  test("query params: enabled join the URL, disabled stay as rows", () => {
    expect(byName(c, "List customers").url).toBe("{{baseUrl}}/customers?page=1&limit=20");
    expect(rows(byName(c, "Who am I").params)).toEqual([["verbose", "1", false]]);
  });

  test("bodies, path params and file paths", () => {
    const upd = byName(c, "Update customer");
    expect(upd.body.mode).toBe("form");
    expect(rows(upd.body.form)).toEqual([
      ["name", "Ada", true],
      ["tier", "gold", false],
    ]);
    expect(rows(upd.pathVars)).toEqual([["id", "c_42", true]]);
    const kyc = byName(c, "Upload KYC");
    expect(kyc.body.multipart.map((f) => [f.key, f.value, f.kind])).toEqual([
      ["note", "passport", "text"],
      ["file", "", "file"],
    ]);
    expect(plan.notes[0].text).toBe("File left out: `/Users/someone/.ssh/id_rsa`. Choose the file again before sending.");
  });

  test("GraphQL, gRPC and WebSocket requests", () => {
    const gql = byName(c, "Order history");
    expect(gql.method).toBe("GQL");
    expect(gql.gql?.query).toBe("query Orders($first: Int) { orders(first: $first) { id total } }");
    expect(JSON.parse(gql.gql!.variables)).toEqual({ first: 10 });
    // a GraphQL request sends its own JSON Content-Type
    expect(gql.headers).toEqual([]);
    expect(gql.auth).toEqual({ type: "apikey", key: "X-API-Key", value: "{{apiKey}}", in: "header" });

    const grpc = byName(c, "Get balance");
    expect(grpc.method).toBe("GRPC");
    expect(grpc.url).toBe("grpc.moon-grocer.example:443");
    expect(grpc.grpc).toMatchObject({ tls: true, service: "wallet.v1.WalletService", method: "GetBalance" });
    expect(grpc.headers[0].value).toBe("{{$guid}}");

    const ws = byName(c, "Delivery events");
    expect(ws.method).toBe("WS");
    expect(ws.ws).toBeDefined();
  });

  test("scripts are read as pm", () => {
    expect(byName(c, "Get token").scripts?.post).toBe("const body = pm.response.json();\npm.environment.set(\"access_token\", body.access_token);");
    expect(plan.notes.map((n) => n.text)).toContain("Scripts use `insomnia.*`, which is read as `pm.*`.");
  });

  test("sub environments become environments", () => {
    expect(plan.environments.map((e) => e.name)).toEqual(["Development", "Production"]);
    expect(rows(plan.environments[0].variables)).toEqual([
      ["baseUrl", "http://localhost:8080", true],
      ["apiKey", "dev-key-123", true],
    ]);
  });
});

describe("importInsomnia v5 fixture", () => {
  const doc = v5Doc;
  const plan = importInsomnia(doc);
  const c = plan.collections[0];

  test("reads the tree, folder auth and folder scripts", () => {
    expect(insomniaFormat.sniff(doc)).toBe(true);
    expect(plan.label).toBe("Insomnia v5");
    expect(plan.detail).toBe("1 collection, 2 environments");
    const orders = c.children[0] as FolderNode;
    expect(orders.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(orders.scripts).toEqual({ pre: "console.log(\"folder script\")" });
    expect(orders.children.map((n) => n.name)).toEqual(["List orders", "Place order"]);
  });

  test("requests: params, scripts, auth, dynamic tags", () => {
    const list = byName(c, "List orders");
    expect(list.url).toBe("{{baseUrl}}/orders?status=open");
    expect(rows(list.params)).toEqual([
      ["status", "open", true],
      ["sort", "created", false],
    ]);
    expect(list.scripts?.pre).toBe("pm.variables.set(\"started\", Date.now());");
    expect(list.scripts?.post).toContain("pm.expect(pm.response.code).to.equal(200);");
    const place = byName(c, "Place order");
    expect(place.auth).toEqual({ type: "basic", username: "{{user}}", password: "hunter2" });
    expect(place.body.raw).toContain("\"placedAt\": \"{{$isoTimestamp}}\"");
  });

  test("unknown template tags are kept as text and noted", () => {
    expect(byName(c, "Health").headers[0].value).toBe("{% base64 'encode', 'normal', 'hi' %}");
    expect(plan.notes.map((n) => n.text)).toContain("The `{% base64 %}` template tag is kept as text. voidHTTP does not run them.");
  });

  test("base environment becomes collection variables, subs become environments", () => {
    expect(rows(c.variables)).toEqual([
      ["baseUrl", "https://api.moon-grocer.example", true],
      ["user", "ada", true],
    ]);
    expect(plan.environments.map((e) => [e.name, rows(e.variables)])).toEqual([
      ["Local", [["baseUrl", "http://localhost:8080", true], ["token", "local-token", true]]],
      ["Staging", [["baseUrl", "https://staging.moon-grocer.example", true], ["token", "staging-token", true]]],
    ]);
  });
});

describe("importInsomnia edge cases", () => {
  test("an unknown auth type becomes none and is noted", () => {
    const plan = importInsomnia(v5({ authentication: { type: "hawk", id: "x" } }));
    expect(requestsOf(plan.collections[0].children)[0].auth).toEqual({ type: "none" });
    expect(plan.notes.map((n) => n.text)).toContain("`hawk` auth on 1 item is left out.");
  });

  test("disabled auth is none; empty auth inherits; cookie api keys are left out", () => {
    const one = (authentication: unknown) => requestsOf(importInsomnia(v5({ authentication })).collections[0].children)[0].auth;
    expect(one({ type: "bearer", token: "t", disabled: true })).toEqual({ type: "none" });
    expect(one({})).toEqual({ type: "inherit" });
    expect(one(undefined)).toEqual({ type: "inherit" });
    expect(one({ type: "apikey", key: "k", value: "v", addTo: "cookie" })).toEqual({ type: "none" });
    expect(one({ type: "apikey", key: "k", value: "v", addTo: "queryParams" })).toEqual({ type: "apikey", key: "k", value: "v", in: "query" });
  });

  test("NTLM keeps the domain from the user name; IAM becomes AWS v4", () => {
    const one = (authentication: unknown) => requestsOf(importInsomnia(v5({ authentication })).collections[0].children)[0].auth;
    expect(one({ type: "ntlm", username: "CORP\\jane", password: "p" })).toEqual({ type: "ntlm", username: "jane", password: "p", domain: "CORP", workstation: "" });
    expect(one({ type: "iam", accessKeyId: "AK", secretAccessKey: "SK", region: "eu", service: "s3" })).toMatchObject({ type: "awsv4", accessKey: "AK", secretKey: "SK", region: "eu", service: "s3", in: "header" });
  });

  test("OAuth 2.0 prefix and unknown grants", () => {
    const plan = importInsomnia(v5({ authentication: { type: "oauth2", grantType: "device", tokenPrefix: "NO_PREFIX", usePkce: true, credentialsInBody: true } }));
    const a = requestsOf(plan.collections[0].children)[0].auth as Extract<Auth, { type: "oauth2" }>;
    expect(a.grant).toBe("authorization_code");
    expect(a.prefix).toBe("");
    expect(a.pkce).toBe(true);
    expect(a.clientAuth).toBe("body");
    expect(plan.notes.map((n) => n.text)).toContain("OAuth 2.0 grant `device` becomes Authorization code.");
  });

  test("Nunjucks forms: _['name'], faker and now unix", () => {
    const r = requestsOf(importInsomnia(v5({ url: "{{ _['my var'] }}/{% faker 'randomEmail' %}/{% now 'unix' %}/{{ plain }}" })).collections[0].children)[0];
    expect(r.url).toBe("{{my var}}/{{$randomEmail}}/{{$timestamp}}/{{plain}}");
  });

  test("follow-redirect settings", () => {
    const one = (settings: Obj) => requestsOf(importInsomnia(v5({ settings })).collections[0].children)[0].options;
    expect(one({ followRedirects: "off" })).toEqual({ followRedirects: false });
    expect(one({ followRedirects: "on" })).toEqual({ followRedirects: true });
    expect(one({ followRedirects: "global" })).toBeUndefined();
  });

  test("an environment-only export becomes environments", () => {
    const plan = importInsomnia({ type: "environment.insomnia.rest/5.0", name: "Envs", environments: { name: "Base", data: { a: "1" }, subEnvironments: [{ name: "Dev", data: { a: "2" } }] } });
    expect(plan.collections).toEqual([]);
    expect(plan.environments.map((e) => [e.name, rows(e.variables)])).toEqual([
      ["Base", [["a", "1", true]]],
      ["Dev", [["a", "2", true]]],
    ]);
  });

  test("an empty v5 document", () => {
    const plan = importInsomnia({ type: "collection.insomnia.rest/5.0" });
    expect(plan.collections[0].name).toBe("Insomnia collection");
    expect(plan.collections[0].children).toEqual([]);
  });

  test("deeply nested v4 folders stop at 64 levels", () => {
    const resources: Obj[] = [{ _id: "wrk", _type: "workspace", name: "W" }];
    for (let i = 0; i < 70; i++) resources.push({ _id: `f${i}`, _type: "request_group", parentId: i ? `f${i - 1}` : "wrk", name: `F${i}` });
    const plan = importInsomnia({ _type: "export", __export_format: 4, resources });
    let depth = 0;
    for (let n: TreeNode | undefined = plan.collections[0].children[0]; n && n.type === "folder"; n = n.children[0]) depth++;
    expect(depth).toBe(65);
  });
});

describe("exportInsomnia round trip", () => {
  test("keeps folders, requests, variables and environments", () => {
    const c = collection(
      [
        folder("Outer", [
          folder("Inner", [
            req({
              name: "Get",
              method: "GET",
              url: "{{base}}/users/:id?x=1",
              params: [kv("x", "1"), kv("off", "2", false)],
              pathVars: [kv("id", "{{uid}}")],
              headers: [kv("Accept", "application/json"), kv("X-Off", "1", false)],
              scripts: { pre: "pm.environment.set('a', 1);", post: "pm.test('ok', () => {});" },
              options: { followRedirects: false },
              description: "Gets one.",
            }),
          ]),
        ]),
      ],
      { variables: [kv("base", "https://api.example"), kv("disabled", "x", false)] },
    );
    const envs: Environment[] = [{ id: uid(), name: "Dev", variables: [kv("base", "http://localhost")] }];
    const plan = roundTrip(c, envs);
    const back = plan.collections[0];
    expect(back.name).toBe("Shop");
    // disabled variables have no place in Insomnia's environment data
    expect(rows(back.variables)).toEqual([["base", "https://api.example", true]]);
    expect(plan.environments.map((e) => [e.name, rows(e.variables)])).toEqual([["Dev", [["base", "http://localhost", true]]]]);
    const outer = back.children[0] as FolderNode;
    const inner = outer.children[0] as FolderNode;
    expect([outer.name, inner.name]).toEqual(["Outer", "Inner"]);
    const r = inner.children[0] as RequestNode;
    expect(r.url).toBe("{{base}}/users/:id?x=1");
    expect(rows(r.params)).toEqual([
      ["x", "1", true],
      ["off", "2", false],
    ]);
    expect(rows(r.pathVars)).toEqual([["id", "{{uid}}", true]]);
    expect(rows(r.headers)).toEqual([
      ["Accept", "application/json", true],
      ["X-Off", "1", false],
    ]);
    expect(r.scripts).toEqual({ pre: "pm.environment.set('a', 1);", post: "pm.test('ok', () => {});" });
    expect(r.options).toEqual({ followRedirects: false });
    expect(r.description).toBe("Gets one.");
  });

  test("dynamic variables survive as Insomnia tags", () => {
    const c = collection([req({ name: "r", url: "https://x/{{$guid}}/{{$timestamp}}/{{$isoTimestamp}}/{{$randomEmail}}/{{a.b}}/{{my var}}" })]);
    const yaml = exportInsomnia(c, []);
    expect(yaml).toContain("{% uuid 'v4' %}");
    expect(yaml).toContain("{{ _.a.b }}");
    expect(yaml).toContain("{{ _['my var'] }}");
    expect(byName(roundTrip(c).collections[0], "r").url).toBe("https://x/{{$guid}}/{{$timestamp}}/{{$isoTimestamp}}/{{$randomEmail}}/{{a.b}}/{{my var}}");
  });

  test("keeps auth types Insomnia has; JWT is left out with a reason", () => {
    const auths: Auth[] = [
      { type: "bearer", token: "{{tok}}" },
      { type: "basic", username: "u", password: "p" },
      { type: "apikey", key: "X-Key", value: "v", in: "query" },
      { type: "digest", username: "du", password: "dp" },
      { type: "ntlm", username: "nu", password: "np", domain: "CORP", workstation: "" },
      { type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "ST", region: "us-east-1", service: "s3", in: "header" },
      { ...blankOAuth2(), grant: "client_credentials", pkce: false, tokenUrl: "https://a/token", clientId: "cid", clientSecret: "cs", clientAuth: "body", prefix: "" },
      { ...blankJwt(), secret: "shh" },
    ];
    const c = collection(auths.map((auth, i) => req({ name: `r${i}`, url: "https://x", auth })));
    const back = requestsOf(roundTrip(c).collections[0].children);
    expect(back.slice(0, 6).map((r) => r.auth)).toEqual(auths.slice(0, 6));
    expect(back[6].auth).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "https://a/token", clientId: "cid", clientSecret: "cs", clientAuth: "body", prefix: "" });
    expect(back[7].auth).toEqual({ type: "inherit" });
    expect(back[7].description).toContain("Insomnia has no JWT auth");
  });

  test("bodies: json, form, multipart, binary and GraphQL", () => {
    const body = (b: Partial<RequestNode["body"]>) => ({ mode: "none" as const, raw: "", form: [], multipart: [], ...b });
    const c = collection([
      req({ name: "json", method: "POST", body: body({ mode: "json", raw: "{\"a\":\"{{v}}\"}" }) }),
      req({ name: "xml", method: "POST", body: body({ mode: "xml", raw: "<a/>" }) }),
      req({ name: "form", method: "POST", body: body({ mode: "form", form: [kv("a", "1"), kv("b", "2", false)] }) }),
      req({ name: "multi", method: "POST", body: body({ mode: "multipart", multipart: [{ ...kv("t", "v"), kind: "text" }, { ...kv("f", "/tmp/a.png"), kind: "file" }] }) }),
      req({ name: "bin", method: "PUT", body: body({ mode: "binary", file: { path: "/tmp/b.bin", type: "image/png" } }) }),
      req({ name: "gql", method: "GQL", url: "https://x/gql", gql: { query: "{ me }", variables: "{\"a\":1}", operation: "Me" } }),
    ]);
    const plan = roundTrip(c);
    const back = plan.collections[0];
    expect(byName(back, "json").body).toMatchObject({ mode: "json", raw: "{\"a\":\"{{v}}\"}" });
    expect(byName(back, "xml").body).toMatchObject({ mode: "xml", raw: "<a/>" });
    expect(rows(byName(back, "form").body.form)).toEqual([
      ["a", "1", true],
      ["b", "2", false],
    ]);
    expect(byName(back, "multi").body.multipart.map((f) => [f.key, f.value, f.kind])).toEqual([
      ["t", "v", "text"],
      ["f", "", "file"],
    ]);
    expect(byName(back, "bin").body.mode).toBe("binary");
    const gql = byName(back, "gql");
    expect(gql.method).toBe("GQL");
    expect(gql.gql?.query).toBe("{ me }");
    expect(gql.gql?.operation).toBe("Me");
    expect(JSON.parse(gql.gql!.variables)).toEqual({ a: 1 });
    // the exported Content-Type is dropped again on the way in
    expect(gql.headers).toEqual([]);
    expect(plan.notes[0].text).toBe("Files left out: `/tmp/a.png`, `/tmp/b.bin`. Choose the files again before sending.");
  });

  test("gRPC keeps service, method and TLS; Socket.IO and friends are left out", () => {
    const g = req({ name: "g", method: "GRPC", url: "grpc.example:443" });
    g.grpc = { tls: true, service: "pkg.Svc", method: "Do", source: "reflection", protoFiles: [], importPaths: [] };
    const c = collection([g, req({ name: "ws", method: "WS", url: "wss://x" }), ...["SIO", "KAFKA", "MQTT", "PUBSUB"].map((method) => req({ name: method, method }))]);
    expect(["SIO", "KAFKA", "MQTT", "PUBSUB"].every(insomniaLeavesOut)).toBe(true);
    const back = requestsOf(roundTrip(c).collections[0].children);
    expect(back.map((r) => r.method)).toEqual(["GRPC", "WS"]);
    expect(back[0].url).toBe("grpc.example:443");
    expect(back[0].grpc).toMatchObject({ tls: true, service: "pkg.Svc", method: "Do" });
    expect(back[1].url).toBe("wss://x");
  });

  test("an empty collection exports a valid v5 document", () => {
    const doc = parseYaml(exportInsomnia(collection([]), []));
    expect(doc.type).toBe("collection.insomnia.rest/5.0");
    expect(doc.collection).toEqual([]);
    expect(doc.environments.subEnvironments).toBeUndefined();
  });
});
