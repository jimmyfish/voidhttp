import { describe, expect, test } from "bun:test";
import type { Auth, FolderNode, RequestNode, TreeNode } from "../../types";
import { brunoFormat, importBrunoFolder, importBrunoJson } from "./bruno";
import type { ImportPlan } from "./common";
import exportFixture from "./__fixtures__/bruno-export.json";

/** The files of __fixtures__/bruno-folder, by path inside it, as `read_bruno_folder` hands them over. */
const FOLDER_FILES = [
  "bruno.json",
  "collection.bru",
  "Health.bru",
  "Stream.bru",
  "customers/folder.bru",
  "customers/Create customer.bru",
  "customers/Get a customer.bru",
  "customers/List customers.bru",
  "customers/Upload KYC.bru",
  "environments/local.bru",
  "environments/staging.bru",
  "transfers/folder.bru",
  "transfers/Create transfer.bru",
  "transfers/Transfer history.bru",
];

async function folderFiles(): Promise<{ path: string; text: string }[]> {
  return Promise.all(
    FOLDER_FILES.map(async (path) => {
      const res = await fetch(new URL(`./__fixtures__/bruno-folder/${encodeURI(path)}`, import.meta.url));
      return { path, text: await res.text() };
    }),
  );
}

const folder = (nodes: TreeNode[], name: string) => nodes.find((n): n is FolderNode => n.type === "folder" && n.name === name)!;
const request = (nodes: TreeNode[], name: string) => nodes.find((n): n is RequestNode => n.type === "request" && n.name === name)!;
const noteText = (plan: ImportPlan) => plan.notes.map((n) => n.text).join("\n");
const strip = (rows: { key: string; value: string; enabled: boolean }[] | undefined) => (rows ?? []).map(({ key, value, enabled }) => ({ key, value, enabled }));

/** A one-request folder: `bruno.json` plus the given `.bru` files. */
const plan = (files: Record<string, string>) => importBrunoFolder("/tmp/col", [{ path: "bruno.json", text: '{"name":"C"}' }, ...Object.entries(files).map(([path, text]) => ({ path, text }))]);

const httpBru = (extra: string, auth = "inherit") => `meta {\n  name: R\n  type: http\n  seq: 1\n}\n\nget {\n  url: https://x.test/a\n  body: none\n  auth: ${auth}\n}\n\n${extra}`;

describe("importBrunoFolder: the fixture collection", () => {
  test("names the collection from bruno.json and keeps the collection's auth, headers and variables", async () => {
    const p = importBrunoFolder("somewhere/bruno-folder", await folderFiles());
    expect(p.format).toBe("bruno");
    expect(p.label).toBe("Bruno collection");
    const c = p.collections[0];
    expect(c.name).toBe("trx-service");
    expect(c.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(strip(c.headers)).toEqual([{ key: "X-Client", value: "voidhttp-test", enabled: true }]);
    expect(strip(c.variables)).toEqual([{ key: "apiVersion", value: "v1", enabled: true }]);
  });

  test("orders folders first by seq, then requests by seq, and leaves out the gRPC request", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    expect(c.children.map((n) => `${n.type}:${n.name}`)).toEqual(["folder:customers", "folder:transfers", "request:Health"]);
    expect(folder(c.children, "customers").children.map((n) => n.name)).toEqual(["List customers", "Create customer", "Get a customer", "Upload KYC"]);
    expect(folder(c.children, "transfers").children.map((n) => n.name)).toEqual(["Create transfer", "Transfer history"]);
  });

  test("reads a text body whose own `}` lines are indented", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    const health = request(c.children, "Health");
    expect(health.body.mode).toBe("text");
    expect(health.body.raw).toBe("multi\n}\nline");
    expect(health.auth).toEqual({ type: "none" });
  });

  test("reads query params (disabled ones kept), assert lines and docs", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    const list = request(folder(c.children, "customers").children, "List customers");
    expect(list.url).toBe("{{baseUrl}}/customers?page=1");
    expect(strip(list.params)).toEqual([
      { key: "page", value: "1", enabled: true },
      { key: "limit", value: "50", enabled: false },
    ]);
    expect(list.auth).toEqual({ type: "inherit" });
    expect(list.assertions?.map(({ target, path, rule, value }) => ({ target, path, rule, value }))).toEqual([
      { target: "status", path: "", rule: "eq", value: "200" },
      { target: "body", path: "$.items", rule: "type", value: "array" },
    ]);
    expect(list.description).toBe("Lists customers, newest first.");
  });

  test("reads path params into pathVars", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    const get = request(folder(c.children, "customers").children, "Get a customer");
    expect(get.url).toBe("{{baseUrl}}/customers/:id");
    expect(strip(get.pathVars)).toEqual([{ key: "id", value: "{{customerId}}", enabled: true }]);
  });

  test("rewrites bru scripts to pm and comments out lines with no match", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    const create = request(folder(c.children, "customers").children, "Create customer");
    expect(create.body.mode).toBe("json");
    expect(JSON.parse(create.body.raw)).toEqual({ name: "Ada", address: { city: "Crater" } });
    expect(strip(create.headers)).toEqual([
      { key: "Content-Type", value: "application/json", enabled: true },
      { key: "X-Debug", value: "1", enabled: false },
    ]);
    const post = create.scripts?.post ?? "";
    expect(post).toContain('pm.variables.set("customerId", pm.response.json().id);');
    expect(post).toContain('pm.environment.set("customerId", data.id);');
    expect(post).toContain('// no pm match: bru.runRequest("customers/Get a customer");');
    expect(post).toContain("pm.expect(pm.response.code).to.equal(201);");
    expect(post).not.toMatch(/\bbru\.setEnvVar|\bres\.getBody/);
  });

  test("drops a multipart file path and says so; apikey auth in a header", async () => {
    const p = importBrunoFolder("x", await folderFiles());
    const kyc = request(folder(p.collections[0].children, "customers").children, "Upload KYC");
    expect(kyc.body.mode).toBe("multipart");
    expect(kyc.body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([
      { key: "note", value: "passport", kind: "text" },
      { key: "file", value: "", kind: "file" },
    ]);
    expect(kyc.auth).toEqual({ type: "apikey", key: "X-API-Key", value: "{{apiKey}}", in: "header" });
    expect(noteText(p)).toContain("/Users/someone/Documents/passport.pdf");
    expect(JSON.stringify(p.collections)).not.toContain("passport.pdf");
  });

  test("keeps a folder's auth and scripts on the folder; form body, pre-request vars and asserts on the request", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    const transfers = folder(c.children, "transfers");
    expect(transfers.auth).toEqual({ type: "basic", username: "svc", password: "{{svcPassword}}" });
    expect(transfers.scripts).toEqual({ pre: 'console.log("folder");' });
    const create = request(transfers.children, "Create transfer");
    expect(create.body.mode).toBe("form");
    expect(strip(create.body.form)).toEqual([
      { key: "amount", value: "100", enabled: true },
      { key: "currency", value: "IDR", enabled: true },
      { key: "memo", value: "test", enabled: false },
    ]);
    expect(create.scripts?.pre).toStartWith('pm.variables.set("idem", "abc-123");');
    expect(create.assertions?.map((a) => [a.target, a.path, a.rule, a.value])).toEqual([
      ["status", "", "eq", "201"],
      ["body", "$.state", "in", '["pending", "done"]'],
      ["header", "content-type", "contains", "json"],
    ]);
  });

  test("reads a GraphQL request into gql, its body left empty", async () => {
    const c = importBrunoFolder("x", await folderFiles()).collections[0];
    const gql = request(folder(c.children, "transfers").children, "Transfer history");
    expect(gql.method).toBe("GQL");
    expect(gql.body.mode).toBe("none");
    expect(gql.gql?.query).toStartWith("query History($first: Int) {");
    expect(JSON.parse(gql.gql?.variables ?? "")).toEqual({ first: 5 });
  });

  test("reads environments, secret variables coming in empty", async () => {
    const p = importBrunoFolder("x", await folderFiles());
    expect(p.environments.map((e) => e.name)).toEqual(["local", "staging"]);
    expect(strip(p.environments[0].variables)).toEqual([
      { key: "baseUrl", value: "http://localhost:3000", enabled: true },
      { key: "debug", value: "true", enabled: false },
      { key: "token", value: "", enabled: true },
      { key: "apiKey", value: "", enabled: true },
    ]);
    expect(p.detail).toBe("13 `.bru` files · 2 environments");
  });

  test("notes what changed on the way in", async () => {
    const text = noteText(importBrunoFolder("x", await folderFiles()));
    expect(text).toContain("1 gRPC or WebSocket request is left out");
    expect(text).toContain("`docs` block left out");
    expect(text).toContain("5 `assert` lines become rows in the Assert tab.");
    expect(text).toContain("2 secret variables come in empty.");
  });
});

describe("importBrunoFolder: edge cases", () => {
  test("refuses a folder with no bruno.json and no .bru files", () => {
    expect(() => importBrunoFolder("x", [{ path: "readme.md", text: "hi" }])).toThrow(/No Bruno collection/);
  });

  test("bruno.json alone is an empty collection", () => {
    const p = importBrunoFolder("a/b/MyCol", [{ path: "bruno.json", text: '{"name":"Named"}' }]);
    expect(p.collections[0].name).toBe("Named");
    expect(p.collections[0].children).toEqual([]);
  });

  test("an unreadable bruno.json leaves the folder's name", () => {
    const p = importBrunoFolder("a/b/MyCol", [
      { path: "bruno.json", text: "{nope" },
      { path: "R.bru", text: httpBru("") },
    ]);
    expect(p.collections[0].name).toBe("MyCol");
  });

  test("makes nested folders that have no folder.bru, and keeps an empty one that has", () => {
    const c = plan({ "a/b/Deep.bru": httpBru(""), "empty/folder.bru": "meta {\n  name: Empty one\n  seq: 9\n}" }).collections[0];
    const a = folder(c.children, "a");
    const b = folder(a.children, "b");
    expect(b.children.map((n) => n.name)).toEqual(["R"]);
    const empty = folder(c.children, "Empty one");
    expect(empty.children).toEqual([]);
  });

  test("a request named in meta keeps that name; one with no meta name takes the file's", () => {
    const c = plan({ "Fallback name.bru": "get {\n  url: https://x.test\n}" }).collections[0];
    expect(c.children.map((n) => n.name)).toEqual(["Fallback name"]);
  });

  test("skips a .bru file with no request, and says so", () => {
    const p = plan({ "notes.bru": "docs {\n  nothing here\n}" });
    expect(p.collections[0].children).toEqual([]);
    expect(noteText(p)).toContain("1 `.bru` file with no request is skipped.");
  });

  test("an auth mode voidHTTP lacks becomes none and is named", () => {
    const p = plan({ "R.bru": httpBru("auth:wsse {\n  user: u\n}", "wsse") });
    expect((p.collections[0].children[0] as RequestNode).auth).toEqual({ type: "none" });
    expect(noteText(p)).toContain("`wsse` auth on 1 item is left out.");
  });

  test("reads digest, ntlm and bearer auth", () => {
    const auth = (mode: string, block: string): Auth => (plan({ "R.bru": httpBru(block, mode) }).collections[0].children[0] as RequestNode).auth;
    expect(auth("digest", "auth:digest {\n  username: u\n  password: p\n}")).toEqual({ type: "digest", username: "u", password: "p" });
    expect(auth("ntlm", "auth:ntlm {\n  username: u\n  password: p\n  domain: D\n}")).toEqual({ type: "ntlm", username: "u", password: "p", domain: "D", workstation: "" });
    expect(auth("bearer", "auth:bearer {\n  token: t\n}")).toEqual({ type: "bearer", token: "t" });
    expect(auth("apikey", "auth:apikey {\n  key: k\n  value: v\n  placement: queryparams\n}")).toEqual({ type: "apikey", key: "k", value: "v", in: "query" });
  });

  test("reads OAuth 2.0 from snake_case keys; an unknown grant becomes Authorization code, noted", () => {
    const block = "auth:oauth2 {\n  grant_type: client_credentials\n  access_token_url: https://id.test/token\n  client_id: cid\n  client_secret: sec\n  scope: a b\n  credentials_placement: body\n  token_placement: header\n  token_header_prefix: Token\n  auto_fetch_token: false\n}";
    const a = (plan({ "R.bru": httpBru(block, "oauth2") }).collections[0].children[0] as RequestNode).auth;
    expect(a).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "https://id.test/token", clientId: "cid", clientSecret: "sec", scope: "a b", clientAuth: "body", prefix: "Token", in: "header", auto: false, pkce: false });
    const odd = plan({ "R.bru": httpBru("auth:oauth2 {\n  grant_type: device_code\n}", "oauth2") });
    expect((odd.collections[0].children[0] as RequestNode).auth).toMatchObject({ type: "oauth2", grant: "authorization_code" });
    expect(noteText(odd)).toContain("OAuth 2.0 grant `device_code` becomes Authorization code.");
  });

  test("an AWS profile is left out and named", () => {
    const p = plan({ "R.bru": httpBru("auth:awsv4 {\n  accessKeyId: AK\n  secretAccessKey: SK\n  region: us-east-1\n  service: s3\n  profileName: dev\n}", "awsv4") });
    expect((p.collections[0].children[0] as RequestNode).auth).toEqual({ type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "", region: "us-east-1", service: "s3", in: "header" });
    expect(noteText(p)).toContain("AWS profile `dev` is left out");
  });

  test("folder variables join the collection's, the first of a name winning", () => {
    const c = plan({
      "collection.bru": "vars:pre-request {\n  host: from-collection\n}",
      "f/folder.bru": "meta {\n  name: f\n}\n\nvars:pre-request {\n  host: from-folder\n  extra: 1\n}",
      "f/R.bru": httpBru(""),
    }).collections[0];
    expect(strip(c.variables)).toEqual([
      { key: "host", value: "from-collection", enabled: true },
      { key: "extra", value: "1", enabled: true },
    ]);
  });

  test("a collection whose auth is none keeps no auth", () => {
    const c = plan({ "collection.bru": "auth {\n  mode: none\n}", "R.bru": httpBru("") }).collections[0];
    expect(c.auth).toBeUndefined();
  });

  test("a binary body keeps its mode but not the file path", () => {
    const p = importBrunoFolder("x", [
      { path: "bruno.json", text: "{}" },
      { path: "R.bru", text: "post {\n  url: https://x.test\n  body: file\n}\n\nbody:file {\n  file: @file(/etc/passwd) @contentType(text/plain)\n}" },
    ]);
    const r = p.collections[0].children[0] as RequestNode;
    expect(r.body.mode).toBe("binary");
    expect(r.body.file).toBeUndefined();
    expect(noteText(p)).toContain("/etc/passwd");
  });
});

describe("importBrunoJson", () => {
  test("reads the fixture export", () => {
    const p = importBrunoJson(exportFixture);
    expect(p.label).toBe("Bruno export");
    expect(p.detail).toBe("Moon Grocer (Bruno) · 2 requests · 1 environment");
    const c = p.collections[0];
    expect(c.name).toBe("Moon Grocer (Bruno)");
    const catalog = folder(c.children, "Catalog");
    expect(catalog.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(strip(catalog.headers)).toEqual([{ key: "X-Shop", value: "moon", enabled: true }]);
    const list = request(catalog.children, "List products");
    expect(list.auth).toEqual({ type: "inherit" });
    expect(strip(list.params)).toEqual([
      { key: "q", value: "cheese", enabled: true },
      { key: "limit", value: "5", enabled: false },
    ]);
    expect(list.scripts?.post).toBe('pm.variables.set("first", pm.response.json()[0].id);');
    expect(list.assertions?.map((a) => [a.target, a.rule, a.value])).toEqual([["status", "eq", "200"]]);
    const stock = request(c.children, "Stock");
    expect(stock.method).toBe("GQL");
    expect(stock.gql).toEqual({ query: "{ stock { sku qty } }", variables: "" });
    expect(strip(p.environments[0].variables)).toEqual([
      { key: "baseUrl", value: "https://api.moon-grocer.example", enabled: true },
      { key: "token", value: "", enabled: true },
    ]);
  });

  test("an empty document is an empty collection with defaults", () => {
    const p = importBrunoJson({});
    expect(p.collections[0].name).toBe("Bruno collection");
    expect(p.collections[0].children).toEqual([]);
    expect(p.environments).toEqual([]);
  });

  test("missing names, methods and bodies get defaults", () => {
    const p = importBrunoJson({ items: [{ type: "http-request", request: { url: "https://x.test" } }] });
    const r = p.collections[0].children[0] as RequestNode;
    expect(r.name).toBe("Untitled");
    expect(r.method).toBe("GET");
    expect(r.body.mode).toBe("none");
    expect(r.auth).toEqual({ type: "none" });
  });

  test("reads a multipart file value given as a list, dropping the path", () => {
    const p = importBrunoJson({
      items: [{ type: "http-request", name: "U", request: { url: "u", method: "POST", body: { mode: "multipartForm", multipartForm: [{ name: "f", type: "file", value: ["/home/me/.ssh/id_rsa"] }] } } }],
    });
    const r = p.collections[0].children[0] as RequestNode;
    expect(r.body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([{ key: "f", value: "", kind: "file" }]);
    expect(noteText(p)).toContain("/home/me/.ssh/id_rsa");
  });

  test("an environment's empty-named variable is dropped", () => {
    const p = importBrunoJson({ items: [], environments: [{ variables: [{ name: "", value: "x" }, { name: "a", value: "1", enabled: false }] }] });
    expect(p.environments[0].name).toBe("Environment");
    expect(strip(p.environments[0].variables)).toEqual([{ key: "a", value: "1", enabled: false }]);
  });
});

describe("brunoFormat.sniff", () => {
  test("knows Bruno's JSON export by its items and version or item types", () => {
    expect(brunoFormat.sniff(exportFixture)).toBe(true);
    expect(brunoFormat.sniff({ items: [{ type: "folder" }] })).toBe(true);
    expect(brunoFormat.sniff({ items: [], brunoConfig: {} })).toBe(true);
    expect(brunoFormat.sniff({ items: [{ type: "request" }] })).toBe(false);
    expect(brunoFormat.sniff({ info: {}, item: [] })).toBe(false);
  });
});
