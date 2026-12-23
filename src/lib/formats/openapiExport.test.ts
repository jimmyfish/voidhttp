import { describe, expect, test } from "bun:test";
import type { Auth, Collection, Environment, Example, FolderNode, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, uid } from "../model";
import { blankOAuth2 } from "../auth";
import { parseDoc, type Obj } from "./common";
import { buildOpenApi, loadOpenApi } from "./openapi";
import { exportOpenApi } from "./openapiExport";

interface MediaObj {
  schema: { type?: string; format?: string; required?: string[]; properties?: Obj; items?: Obj; nullable?: boolean };
  example?: unknown;
  examples?: Record<string, { value: unknown }>;
}
interface OperationObj {
  summary?: string;
  operationId?: string;
  tags?: string[];
  servers?: { url: string; description?: string }[];
  security?: Record<string, string[]>[];
  parameters?: Obj[];
  requestBody?: { required?: boolean; content: Record<string, MediaObj> };
  responses: Record<string, { description: string; content?: Record<string, MediaObj> }>;
}
interface SpecDoc {
  openapi: string;
  info: { title: string; version: string };
  servers: { url: string; description?: string; variables?: Record<string, { default: string }> }[];
  tags?: { name: string }[];
  paths: Record<string, Record<string, OperationObj>>;
  components: { securitySchemes: Record<string, Obj> };
}

const req = (partial: Partial<RequestNode>): RequestNode => ({ type: "request", ...newRequest({ auth: { type: "none" }, ...partial }), ...partial });
const dir = (name: string, children: TreeNode[]): FolderNode => ({ type: "folder", id: uid(), name, children });
const col = (children: TreeNode[], variables = [kv("baseUrl", "https://api.test")]): Collection => ({ id: uid(), name: "Shop API", children, variables });
const env = (name: string, rows: [string, string][]): Environment => ({ id: uid(), name, variables: rows.map(([k, v]) => kv(k, v)) });
const spec = (c: Collection, envs: Environment[] = []): SpecDoc => JSON.parse(exportOpenApi(c, envs, { as: "json" }).text) as SpecDoc;
const example = (status: number, body: string, contentType = "application/json", name = `${status}`, encoding: "utf8" | "base64" = "utf8"): Example => ({
  id: uid(),
  name,
  savedAt: 0,
  request: newRequest(),
  response: { status, statusText: status === 200 ? "OK" : "", httpVersion: "HTTP/1.1", url: "", headers: contentType ? [{ key: "Content-Type", value: contentType }] : [], body, bodyEncoding: encoding, size: body.length, elapsedMs: 1 },
  masked: [],
});

describe("exportOpenApi: document", () => {
  test("writes an OpenAPI 3.0.3 document named after the collection", () => {
    const d = spec(col([req({ name: "Health", url: "{{baseUrl}}/health" })]));
    expect(d.openapi).toBe("3.0.3");
    expect(d.info).toEqual({ title: "Shop API", version: "1.0.0" });
    expect(d.servers).toEqual([{ url: "https://api.test" }]);
    expect(d.paths["/health"].get).toEqual({ summary: "Health", operationId: "health", responses: { default: { description: "No saved example" } } });
  });

  test("YAML and JSON say the same", () => {
    const c = col([req({ name: "A", url: "{{baseUrl}}/a" })]);
    expect(parseDoc(exportOpenApi(c, [], { as: "yaml" }).text)).toEqual(JSON.parse(exportOpenApi(c, [], { as: "json" }).text));
  });

  test("one server per environment the address resolves in, named after it", () => {
    const d = spec(col([req({ url: "{{baseUrl}}/a" })], []), [env("Local", [["baseUrl", "http://localhost:3000/"]]), env("Prod", [["baseUrl", "https://api.prod.test"]]), env("Empty", [])]);
    expect(d.servers).toEqual([
      { url: "http://localhost:3000", description: "Local" },
      { url: "https://api.prod.test", description: "Prod" },
    ]);
  });

  test("an address that resolves nowhere becomes a server variable", () => {
    const d = spec(col([req({ url: "{{host}}/a" })], []));
    expect(d.servers).toEqual([{ url: "{host}", variables: { host: { default: "" } } }]);
  });

  test("the address most requests share is the spec's server; others go on their operation", () => {
    const d = spec(col([req({ name: "A", url: "{{baseUrl}}/a" }), req({ name: "B", url: "{{baseUrl}}/b" }), req({ name: "C", url: "https://other.test/c" })]));
    expect(d.servers).toEqual([{ url: "https://api.test" }]);
    expect(d.paths["/a"].get.servers).toBeUndefined();
    expect(d.paths["/c"].get.servers).toEqual([{ url: "https://other.test" }]);
  });

  test("folders become tags, nested ones joined by ` / `", () => {
    const d = spec(col([dir("Users", [req({ name: "List", url: "{{baseUrl}}/users" }), dir("Admin", [req({ name: "Ban", method: "POST", url: "{{baseUrl}}/ban" })])])]));
    expect(d.tags).toEqual([{ name: "Users" }, { name: "Users / Admin" }]);
    expect(d.paths["/users"].get.tags).toEqual(["Users"]);
    expect(d.paths["/ban"].post.tags).toEqual(["Users / Admin"]);
  });

  test("counts requests with no operation, and those merged into an earlier one", () => {
    const out = exportOpenApi(
      col([
        req({ name: "A", url: "{{baseUrl}}/a" }),
        req({ name: "A again", url: "{{baseUrl}}/a?x=1" }),
        req({ name: "Call", method: "GRPC", url: "localhost:1" }),
        req({ name: "Sock", method: "WS", url: "wss://x" }),
        req({ name: "Odd", method: "PROPFIND", url: "{{baseUrl}}/p" }),
      ]),
      [],
      { as: "json" },
    );
    expect(out.merged).toBe(1);
    expect(out.skipped).toBe(3);
    expect(Object.keys(JSON.parse(out.text).paths)).toEqual(["/a"]);
  });

  test("operation ids are camelCase from the name, unique", () => {
    const d = spec(col([req({ name: "Get a user!", url: "{{baseUrl}}/u" }), req({ name: "get a user", method: "POST", url: "{{baseUrl}}/u" }), req({ name: "", method: "PUT", url: "{{baseUrl}}/x/y" })]));
    expect(d.paths["/u"].get.operationId).toBe("getAUser");
    expect(d.paths["/u"].post.operationId).toBe("getAUser2");
    expect(d.paths["/x/y"].put.operationId).toBe("putXY");
  });
});

describe("exportOpenApi: parameters", () => {
  test(":name and {{name}} in a path become {name} path parameters, with examples from the row or scope", () => {
    const d = spec(col([req({ url: "{{baseUrl}}/users/:id/files/{{fileId}}", pathVars: [kv("id", "42")] })], [kv("baseUrl", "https://api.test"), kv("fileId", "f9")]));
    expect(Object.keys(d.paths)).toEqual(["/users/{id}/files/{fileId}"]);
    expect(d.paths["/users/{id}/files/{fileId}"].get.parameters).toEqual([
      { name: "id", in: "path", required: true, schema: { type: "string" }, example: "42" },
      { name: "fileId", in: "path", required: true, schema: { type: "string" }, example: "f9" },
    ]);
  });

  test("query params from the table and the URL, required when on", () => {
    const d = spec(col([req({ url: "{{baseUrl}}/s?q=cheese&page=2", params: [kv("q", "cheese"), kv("debug", "1", false)] })]));
    expect(d.paths["/s"].get.parameters).toEqual([
      { name: "q", in: "query", required: true, schema: { type: "string" }, example: "cheese" },
      { name: "debug", in: "query", required: false, schema: { type: "string" }, example: "1" },
      { name: "page", in: "query", required: true, schema: { type: "string" }, example: "2" },
    ]);
  });

  test("no example for generated values, unresolved variables or empty values", () => {
    const d = spec(col([req({ url: "{{baseUrl}}/s", params: [kv("a", "{{$guid}}"), kv("b", "{{missing}}"), kv("c", "")] })]));
    expect(d.paths["/s"].get.parameters?.map((p) => "example" in p)).toEqual([false, false, false]);
  });

  test("headers, reserved ones and the API key's own left out; cookies split into cookie parameters", () => {
    const d = spec(
      col([
        req({
          url: "{{baseUrl}}/h",
          headers: [kv("Accept", "x"), kv("Content-Type", "y"), kv("Authorization", "Bearer s3cret"), kv("X-Key", "k"), kv("X-Trace", "t"), kv("Cookie", "a=1; b")],
          auth: { type: "apikey", key: "x-key", value: "k", in: "header" },
        }),
      ]),
    );
    expect(d.paths["/h"].get.parameters).toEqual([
      { name: "X-Trace", in: "header", required: true, schema: { type: "string" }, example: "t" },
      { name: "a", in: "cookie", required: true, schema: { type: "string" }, example: "1" },
      { name: "b", in: "cookie", required: true, schema: { type: "string" } },
    ]);
  });
});

describe("exportOpenApi: bodies", () => {
  const body = (b: Partial<RequestNode["body"]>, extra: Partial<RequestNode> = {}) => spec(col([req({ method: "POST", url: "{{baseUrl}}/b", body: { mode: "none", raw: "", form: [], multipart: [], ...b }, ...extra })])).paths["/b"].post.requestBody!;

  test("JSON gets a schema read from its value", () => {
    const rb = body({ mode: "json", raw: '{"id":"3fa85f64-5717-4562-b3fc-2c963f66afa6","n":1,"r":1.5,"ok":true,"at":"2026-01-01T10:00:00Z","tags":["a"],"x":null,"e":[]}' });
    expect(rb.required).toBe(true);
    expect(rb.content["application/json"].schema).toEqual({
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        n: { type: "integer" },
        r: { type: "number" },
        ok: { type: "boolean" },
        at: { type: "string", format: "date-time" },
        tags: { type: "array", items: { type: "string" } },
        x: { nullable: true },
        e: { type: "array", items: {} },
      },
    });
  });

  test("JSON with comments and bare {{variables}} still reads", () => {
    const rb = body({ mode: "json", raw: '{\n  // the count\n  "n": {{count}},\n  "s": "{{name}}"\n}' });
    expect(rb.content["application/json"].example).toEqual({ n: "{{count}}", s: "{{name}}" });
  });

  test("broken JSON is kept as its text, with an empty schema", () => {
    expect(body({ mode: "json", raw: "{nope" }).content["application/json"]).toEqual({ schema: {}, example: "{nope" });
  });

  test("the Content-Type header names the media type", () => {
    const rb = body({ mode: "json", raw: "{}" }, { headers: [kv("Content-Type", "application/vnd.api+json; charset=utf-8")] });
    expect(Object.keys(rb.content)).toEqual(["application/vnd.api+json"]);
  });

  test("text, XML, form and binary", () => {
    expect(body({ mode: "text", raw: "hi" }).content).toEqual({ "text/plain": { schema: { type: "string" }, example: "hi" } });
    expect(body({ mode: "xml", raw: "<a/>" }).content).toEqual({ "application/xml": { schema: { type: "string" }, example: "<a/>" } });
    expect(body({ mode: "form", form: [kv("a", "1"), kv("b", "2", false)] }).content).toEqual({
      "application/x-www-form-urlencoded": { schema: { type: "object", properties: { a: { type: "string" }, b: { type: "string" } } }, example: { a: "1" } },
    });
    expect(body({ mode: "binary", file: { path: "/Users/me/secret.bin", type: "image/png" } }).content).toEqual({ "image/png": { schema: { type: "string", format: "binary" } } });
  });

  test("a multipart file row is a binary field, its path never an example", () => {
    const d = spec(col([req({ method: "POST", url: "{{baseUrl}}/u", body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("doc", "/Users/me/.ssh/id_rsa"), kind: "file" }, { ...kv("note", "hi"), kind: "text" }] } })]));
    expect(d.paths["/u"].post.requestBody!.content["multipart/form-data"]).toEqual({
      schema: { type: "object", properties: { doc: { type: "string", format: "binary" }, note: { type: "string" } } },
      example: { note: "hi" },
    });
    expect(JSON.stringify(d)).not.toContain("id_rsa");
  });

  test("GraphQL is a POST of its JSON payload", () => {
    const d = spec(col([req({ name: "Q", method: "GQL", url: "{{baseUrl}}/graphql", gql: { query: "query Me { me { id } }", variables: '{"a":1}', operation: "Me" } as RequestNode["gql"] })]));
    const rb = d.paths["/graphql"].post.requestBody!;
    expect(rb.content["application/json"].example).toEqual({ query: "query Me { me { id } }", variables: { a: 1 }, operationName: "Me" });
    expect(rb.content["application/json"].schema.required).toEqual(["query"]);
  });

  test("a merged request's body becomes a named example beside the first", () => {
    const d = spec(col([req({ name: "One", method: "POST", url: "{{baseUrl}}/m", body: { mode: "json", raw: '{"a":1}', form: [], multipart: [] } }), req({ name: "Two", method: "POST", url: "{{baseUrl}}/m", body: { mode: "json", raw: '{"a":2}', form: [], multipart: [] } })]));
    expect(d.paths["/m"].post.requestBody!.content["application/json"].examples).toEqual({ One: { value: { a: 1 } }, Two: { value: { a: 2 } } });
  });
});

describe("exportOpenApi: responses", () => {
  test("saved examples become responses by status code, sorted", () => {
    const d = spec(col([req({ url: "{{baseUrl}}/r", examples: [example(404, '{"err":"x"}', "application/json", "Missing"), example(200, "[1]"), example(204, "", ""), example(200, "PNGDATA", "image/png", "img", "base64")] })]));
    const r = d.paths["/r"].get.responses;
    expect(Object.keys(r)).toEqual(["200", "204", "404"]);
    expect(r["200"].description).toBe("OK");
    expect(r["200"].content!["application/json"]).toEqual({ schema: { type: "array", items: { type: "integer" } }, example: [1] });
    expect(r["200"].content!["image/png"]).toEqual({ schema: { type: "string", format: "binary" } });
    expect(r["204"]).toEqual({ description: "204" });
    expect(r["404"]).toEqual({ description: "Missing", content: { "application/json": { schema: { type: "object", properties: { err: { type: "string" } } }, example: { err: "x" } } } });
  });

  test("a response body that is not JSON is a string example", () => {
    const d = spec(col([req({ url: "{{baseUrl}}/t", examples: [example(200, "plain", "text/plain")] })]));
    expect(d.paths["/t"].get.responses["200"].content).toEqual({ "text/plain": { schema: { type: "string" }, example: "plain" } });
  });
});

describe("exportOpenApi: security", () => {
  const authOf = (...auths: Auth[]) => spec(col(auths.map((auth, i) => req({ name: `R${i}`, url: `{{baseUrl}}/r${i}`, auth }))));

  test("each auth becomes a scheme, never its values", () => {
    const d = authOf(
      { type: "bearer", token: "tok-secret" },
      { type: "basic", username: "u", password: "pw-secret" },
      { type: "apikey", key: "X-Key", value: "key-secret", in: "header" },
      { type: "apikey", key: "k", value: "key2", in: "query" },
      { type: "digest", username: "u", password: "p" },
      { type: "ntlm", username: "u", password: "p", domain: "", workstation: "" },
      { type: "awsv4", accessKey: "AK", secretKey: "SK-secret", sessionToken: "", region: "r", service: "s", in: "header" },
      { type: "none" },
      { type: "inherit" },
    );
    expect(d.components.securitySchemes).toEqual({
      bearerAuth: { type: "http", scheme: "bearer" },
      basicAuth: { type: "http", scheme: "basic" },
      apiKey: { type: "apiKey", in: "header", name: "X-Key" },
      apiKey2: { type: "apiKey", in: "query", name: "k" },
      digestAuth: { type: "http", scheme: "digest" },
      ntlmAuth: { type: "http", scheme: "ntlm" },
      sigv4: { type: "apiKey", in: "header", name: "Authorization", "x-amazon-apigateway-authtype": "awsSigv4" },
    });
    expect(d.paths["/r0"].get.security).toEqual([{ bearerAuth: [] }]);
    expect(d.paths["/r7"].get.security).toBeUndefined();
    expect(d.paths["/r8"].get.security).toBeUndefined();
    expect(JSON.stringify(d)).not.toMatch(/secret/);
  });

  test("the same auth shares one scheme; OAuth 2.0 scopes join it", () => {
    const o = (scope: string): Auth => ({ ...blankOAuth2(), grant: "client_credentials", tokenUrl: "{{idp}}/token", scope });
    const c = col(
      [req({ name: "A", url: "{{baseUrl}}/a", auth: o("read") }), req({ name: "B", url: "{{baseUrl}}/b", auth: o("read write") })],
      [kv("baseUrl", "https://api.test"), kv("idp", "https://id.test")],
    );
    const d = spec(c);
    expect(d.components.securitySchemes).toEqual({ oauth2: { type: "oauth2", flows: { clientCredentials: { tokenUrl: "https://id.test/token", scopes: { read: "", write: "" } } } } });
    expect(d.paths["/a"].get.security).toEqual([{ oauth2: ["read"] }]);
    expect(d.paths["/b"].get.security).toEqual([{ oauth2: ["read", "write"] }]);
  });
});

describe("OpenAPI export, then import", () => {
  const original = col(
    [
      dir("Users", [
        req({ name: "Get user", url: "{{baseUrl}}/users/:id?full=true", params: [kv("full", "true")], pathVars: [kv("id", "u1")], headers: [kv("X-Trace", "t1")], auth: { type: "bearer", token: "x" }, description: "One user.", examples: [example(200, '{"id":"u1"}')] }),
        req({ name: "Create user", method: "POST", url: "{{baseUrl}}/users", body: { mode: "json", raw: '{"name":"Ada","age":36}', form: [], multipart: [] }, auth: { type: "basic", username: "a", password: "b" } }),
      ]),
      req({ name: "Login", method: "POST", url: "{{baseUrl}}/login", body: { mode: "form", raw: "", form: [kv("user", "a")], multipart: [] }, auth: { type: "apikey", key: "X-Key", value: "v", in: "header" } }),
      req({ name: "Upload", method: "PUT", url: "{{baseUrl}}/files/{{fileId}}", body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("f", "/tmp/x"), kind: "file" }, { ...kv("note", "n"), kind: "text" }] } }),
    ],
    [kv("baseUrl", "https://api.test"), kv("fileId", "f1")],
  );

  async function roundTrip() {
    const text = exportOpenApi(original, [], { as: "yaml" }).text;
    const doc = parseDoc(text);
    return buildOpenApi(await loadOpenApi(doc, { name: "shop.yaml", text }), { folders: "tags", examples: true });
  }

  test("keeps the name, server, folders and order", async () => {
    const p = await roundTrip();
    const c = p.collections[0];
    expect(c.name).toBe("Shop API");
    expect(c.variables.find((v) => v.key === "baseUrl")?.value).toBe("https://api.test");
    expect(c.children.map((n) => `${n.type}:${n.name}`)).toEqual(["folder:Users", "request:Login", "request:Upload"]);
    expect((c.children[0] as FolderNode).children.map((n) => n.name)).toEqual(["Get user", "Create user"]);
  });

  test("keeps methods, paths, params, headers, auth types, descriptions and examples", async () => {
    const users = (await roundTrip()).collections[0].children[0] as FolderNode;
    const get = users.children[0] as RequestNode;
    expect(get.method).toBe("GET");
    expect(get.url).toBe("{{baseUrl}}/users/:id?full=true");
    expect(get.pathVars?.map((p) => [p.key, p.value])).toEqual([["id", "u1"]]);
    expect(get.params.map((p) => [p.key, p.value, p.enabled])).toEqual([["full", "true", true]]);
    expect(get.headers.map((h) => [h.key, h.value])).toEqual([["X-Trace", "t1"]]);
    expect(get.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(get.description).toBe("One user.");
    expect(get.examples?.map((e) => [e.response?.status, JSON.parse(e.response?.body ?? "")])).toEqual([[200, { id: "u1" }]]);
    const create = users.children[1] as RequestNode;
    expect(create.auth.type).toBe("basic");
    expect(JSON.parse(create.body.raw)).toEqual({ name: "Ada", age: 36 });
  });

  test("keeps form and multipart bodies and the API key's header", async () => {
    const c = (await roundTrip()).collections[0];
    const login = c.children[1] as RequestNode;
    expect(login.body.form.map((f) => [f.key, f.value])).toEqual([["user", "a"]]);
    expect(login.auth).toEqual({ type: "apikey", key: "X-Key", value: "{{apiKey}}", in: "header" });
    const up = c.children[2] as RequestNode;
    expect(up.method).toBe("PUT");
    expect(up.url).toBe("{{baseUrl}}/files/:fileId");
    expect(up.pathVars?.map((p) => [p.key, p.value])).toEqual([["fileId", "f1"]]);
    expect(up.body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([
      { key: "f", value: "", kind: "file" },
      { key: "note", value: "n", kind: "text" },
    ]);
  });
});
