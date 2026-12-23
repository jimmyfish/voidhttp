import { describe, expect, test } from "bun:test";
import type { FolderNode, RequestNode, TreeNode } from "../../types";
import type { ImportPlan, Obj, Source } from "./common";
import { buildOpenApi, exampleCount, loadOpenApi, openApiFormat, swaggerFormat, type OpenApiOptions, type RefLoader } from "./openapi";

const SRC: Source = { name: "api.yaml", text: "", path: "/specs/api.yaml" };

async function build(doc: unknown, o: Partial<OpenApiOptions> = {}, src: Source = SRC, load?: RefLoader): Promise<ImportPlan> {
  return buildOpenApi(await loadOpenApi(doc, src, load), { folders: "tags", examples: false, ...o });
}

const reqs = (nodes: TreeNode[]): RequestNode[] => nodes.flatMap((n) => (n.type === "folder" ? reqs(n.children) : [n]));
const only = (p: ImportPlan) => reqs(p.collections[0].children)[0];
const vars = (p: ImportPlan) => Object.fromEntries(p.collections[0].variables.map((v) => [v.key, v.value]));
const strip = (rows: { key: string; value: string; enabled: boolean }[] | undefined) => (rows ?? []).map(({ key, value, enabled }) => ({ key, value, enabled }));
const noteText = (p: ImportPlan) => p.notes.map((n) => n.text).join("\n");

/** An OpenAPI 3 document with one operation. */
const one = (op: Obj, extra: Obj = {}, path = "/things") => ({ openapi: "3.0.3", info: { title: "T", version: "1" }, servers: [{ url: "https://api.test/v1" }], paths: { [path]: { post: op } }, ...extra });

describe("sniff", () => {
  test("OpenAPI by its `openapi` string, Swagger by `swagger`", () => {
    expect(openApiFormat.sniff({ openapi: "3.1.0" })).toBe(true);
    expect(openApiFormat.sniff({ swagger: "2.0" })).toBe(false);
    expect(swaggerFormat.sniff({ swagger: "2.0" })).toBe(true);
    expect(swaggerFormat.sniff({ openapi: "3.0.0" })).toBe(false);
  });
});

describe("buildOpenApi: OpenAPI 3", () => {
  const petstore = {
    openapi: "3.0.3",
    info: { title: "Pets", version: "1.4.0" },
    servers: [{ url: "https://{region}.pets.test/v1/", variables: { region: { default: "eu" } } }],
    tags: [{ name: "store" }, { name: "pets" }, { name: "unused" }],
    paths: {
      "/pets/{petId}": {
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "string", example: "p1" } }],
        get: {
          tags: ["pets"],
          summary: " Get a pet ",
          description: "One pet by id.",
          parameters: [
            { name: "fields", in: "query", schema: { type: "string", enum: ["all", "min"] } },
            { name: "limit", in: "query", required: true, example: 10 },
            { name: "X-Trace", in: "header", example: "t1" },
            { name: "Accept", in: "header", example: "ignored" },
            { name: "session", in: "cookie", example: "abc" },
          ],
          responses: { "200": { description: "OK", content: { "application/json": { example: { id: "p1" } } } } },
        },
      },
      "/files/{name}.json": {
        get: { operationId: "getFile", parameters: [{ name: "name", in: "path", required: true, example: "report" }] },
      },
      "/store/orders": { post: { tags: ["store"], summary: "Order" }, delete: { summary: "Clear" } },
    },
  };

  test("names the collection and plan from info, the server with its variables as {{baseUrl}}", async () => {
    const p = await build(petstore);
    expect(p.format).toBe("openapi");
    expect(p.label).toBe("OpenAPI 3.0.3");
    expect(p.detail).toBe("Pets v1.4.0");
    expect(p.collections[0].name).toBe("Pets");
    expect(vars(p)).toEqual({ region: "eu", baseUrl: "https://{{region}}.pets.test/v1", name: "report" });
  });

  test("folders follow the spec's tag order, empty tags dropped, untagged operations at the root", async () => {
    const c = (await build(petstore)).collections[0];
    expect(c.children.map((n) => `${n.type}:${n.name}`)).toEqual(["folder:store", "folder:pets", "request:getFile", "request:Clear"]);
  });

  test("folders from the first path segment", async () => {
    const c = (await build(petstore, { folders: "paths" })).collections[0];
    expect(c.children.map((n) => n.name)).toEqual(["store", "pets", "files"]);
    expect((c.children[0] as FolderNode).children.map((n) => n.name)).toEqual(["Order", "Clear"]);
  });

  test("a whole-segment path parameter is a :name path variable; one inside a segment is a {{variable}}", async () => {
    const all = reqs((await build(petstore)).collections[0].children);
    const pet = all.find((r) => r.name === "Get a pet")!;
    expect(pet.url.startsWith("{{baseUrl}}/pets/:petId?")).toBe(true);
    expect(strip(pet.pathVars)).toEqual([{ key: "petId", value: "p1", enabled: true }]);
    const file = all.find((r) => r.name === "getFile")!;
    expect(file.url).toBe("{{baseUrl}}/files/{{name}}.json");
    expect(file.pathVars).toBeUndefined();
    expect(vars(await build(petstore)).name).toBe("report");
  });

  test("query params (required ones on), headers (reserved ones left out) and cookies", async () => {
    const pet = reqs((await build(petstore)).collections[0].children).find((r) => r.name === "Get a pet")!;
    expect(strip(pet.params)).toEqual([
      { key: "fields", value: "all", enabled: false },
      { key: "limit", value: "10", enabled: true },
    ]);
    expect(strip(pet.headers)).toEqual([
      { key: "X-Trace", value: "t1", enabled: false },
      { key: "Cookie", value: "session=abc", enabled: true },
    ]);
    expect(pet.description).toBe("One pet by id.");
    expect(pet.method).toBe("GET");
  });

  test("an operation's parameter replaces the path's of the same name and place", async () => {
    const doc = {
      openapi: "3.0.0",
      paths: { "/a": { parameters: [{ name: "q", in: "query", example: "path" }], get: { parameters: [{ name: "q", in: "query", example: "op" }] } } },
    };
    expect(strip(only(await build(doc)).params)).toEqual([{ key: "q", value: "op", enabled: false }]);
  });

  test("response examples become saved examples when asked", async () => {
    expect(reqs((await build(petstore)).collections[0].children).every((r) => !r.examples)).toBe(true);
    const p = await build(petstore, { examples: true });
    expect(exampleCount(p)).toBe(1);
    const ex = reqs(p.collections[0].children).find((r) => r.name === "Get a pet")!.examples![0];
    expect(ex.name).toBe("200 · OK");
    expect(ex.response).toMatchObject({ status: 200, statusText: "OK", body: '{\n  "id": "p1"\n}', headers: [{ key: "Content-Type", value: "application/json" }] });
  });

  test("an empty document is an empty collection with a fallback name", async () => {
    const p = await build({ openapi: "3.0.0" }, {}, { name: "file.yaml", text: "" });
    expect(p.collections[0].name).toBe("file.yaml");
    expect(p.collections[0].children).toEqual([]);
    expect(vars(p)).toEqual({ baseUrl: "" });
  });
});

describe("buildOpenApi: request bodies", () => {
  test("JSON from the media example", async () => {
    const r = only(await build(one({ requestBody: { content: { "application/json": { example: { a: 1 } } } } })));
    expect(r.body).toMatchObject({ mode: "json", raw: '{\n  "a": 1\n}' });
    expect(r.headers).toEqual([]);
  });

  test("JSON from the first named example", async () => {
    const r = only(await build(one({ requestBody: { content: { "application/json": { examples: { first: { value: [1] }, second: { value: [2] } } } } } })));
    expect(JSON.parse(r.body.raw)).toEqual([1]);
  });

  test("JSON built from the schema, read-only fields left out, noted", async () => {
    const schema = {
      type: "object",
      properties: {
        id: { type: "string", readOnly: true },
        name: { type: "string" },
        email: { type: "string", format: "email" },
        when: { type: "string", format: "date-time" },
        count: { type: "integer", minimum: 5 },
        ratio: { type: "number" },
        ok: { type: "boolean" },
        tags: { type: "array", items: { type: "string", enum: ["x", "y"] } },
        kind: { oneOf: [{ type: "null" }, { type: "string", default: "k" }] },
        nested: { allOf: [{ type: "object", properties: { a: { type: "integer" } } }, { type: "object", properties: { b: { const: "B" } } }] },
        maybe: { type: ["null", "boolean"] },
      },
    };
    const p = await build(one({ requestBody: { content: { "application/json": { schema } } } }));
    expect(JSON.parse(only(p).body.raw)).toEqual({ name: "string", email: "user@example.com", when: "2026-01-01T00:00:00Z", count: 5, ratio: 0, ok: false, tags: ["x"], kind: "k", nested: { a: 0, b: "B" }, maybe: false });
    expect(noteText(p)).toContain("1 request body is built from the schema, because the spec has no example.");
  });

  test("a recursive schema stops", async () => {
    const doc = one(
      { requestBody: { content: { "application/json": { schema: { $ref: "#/components/schemas/Node" } } } } },
      { components: { schemas: { Node: { type: "object", properties: { v: { type: "integer" }, next: { $ref: "#/components/schemas/Node" } } } } } },
    );
    expect(JSON.parse(only(await build(doc)).body.raw)).toEqual({ v: 0, next: null });
  });

  test("a vendor JSON type sets its Content-Type", async () => {
    const r = only(await build(one({ requestBody: { content: { "application/vnd.api+json": { example: {} } } } })));
    expect(r.body.mode).toBe("json");
    expect(strip(r.headers)).toEqual([{ key: "Content-Type", value: "application/vnd.api+json", enabled: true }]);
  });

  test("JSON is preferred over the other media types", async () => {
    const r = only(await build(one({ requestBody: { content: { "text/plain": { example: "t" }, "application/json": { example: { j: 1 } } } } })));
    expect(r.body.mode).toBe("json");
  });

  test("a form body from the example's fields", async () => {
    const r = only(await build(one({ requestBody: { content: { "application/x-www-form-urlencoded": { example: { a: 1, b: { c: 2 }, n: null } } } } })));
    expect(r.body.mode).toBe("form");
    expect(strip(r.body.form)).toEqual([
      { key: "a", value: "1", enabled: true },
      { key: "b", value: '{"c":2}', enabled: true },
      { key: "n", value: "", enabled: true },
    ]);
  });

  test("a multipart body: binary fields are files, left empty", async () => {
    const schema = { type: "object", properties: { note: { type: "string", example: "hi" }, doc: { type: "string", format: "binary" } } };
    const r = only(await build(one({ requestBody: { content: { "multipart/form-data": { schema } } } })));
    expect(r.body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([
      { key: "note", value: "hi", kind: "text" },
      { key: "doc", value: "", kind: "file" },
    ]);
  });

  test("an upload media type is a binary body with no file; non-octet-stream sets its Content-Type", async () => {
    const r = only(await build(one({ requestBody: { content: { "image/png": {} } } })));
    expect(r.body.mode).toBe("binary");
    expect(r.body.file).toBeUndefined();
    expect(strip(r.headers)).toEqual([{ key: "Content-Type", value: "image/png", enabled: true }]);
    expect(only(await build(one({ requestBody: { content: { "application/octet-stream": {} } } }))).headers).toEqual([]);
  });

  test("text and XML bodies", async () => {
    const csv = only(await build(one({ requestBody: { content: { "text/csv": { example: "a,b" } } } })));
    expect(csv.body).toMatchObject({ mode: "text", raw: "a,b" });
    expect(strip(csv.headers)).toEqual([{ key: "Content-Type", value: "text/csv", enabled: true }]);
    const xml = only(await build(one({ requestBody: { content: { "application/xml": { example: "<a/>" } } } })));
    expect(xml.body).toMatchObject({ mode: "xml", raw: "<a/>" });
    expect(xml.headers).toEqual([]);
  });

  test("a requestBody given by $ref", async () => {
    const doc = one({ requestBody: { $ref: "#/components/requestBodies/B" } }, { components: { requestBodies: { B: { content: { "application/json": { example: { r: true } } } } } } });
    expect(JSON.parse(only(await build(doc)).body.raw)).toEqual({ r: true });
  });
});

describe("buildOpenApi: security", () => {
  const withScheme = (scheme: Obj, requirement: unknown = []) => one({ security: [{ s: requirement }] }, { components: { securitySchemes: { s: scheme } } });

  test("HTTP basic, digest and NTLM take {{username}} and {{password}}", async () => {
    for (const [scheme, type] of [
      ["basic", "basic"],
      ["Digest", "digest"],
      ["ntlm", "ntlm"],
    ]) {
      const p = await build(withScheme({ type: "http", scheme }));
      expect(only(p).auth).toMatchObject({ type, username: "{{username}}", password: "{{password}}" });
      expect(vars(p)).toMatchObject({ username: "", password: "" });
    }
  });

  test("HTTP bearer and anything unknown become a {{token}} bearer", async () => {
    expect(only(await build(withScheme({ type: "http", scheme: "bearer" }))).auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(only(await build(withScheme({ type: "mutualTLS" }))).auth).toEqual({ type: "bearer", token: "{{token}}" });
  });

  test("API key in a header or the query", async () => {
    expect(only(await build(withScheme({ type: "apiKey", in: "header", name: "X-Key" }))).auth).toEqual({ type: "apikey", key: "X-Key", value: "{{apiKey}}", in: "header" });
    expect(only(await build(withScheme({ type: "apiKey", in: "query", name: "k" }))).auth).toEqual({ type: "apikey", key: "k", value: "{{apiKey}}", in: "query" });
  });

  test("a cookie API key is left out and noted", async () => {
    const p = await build(withScheme({ type: "apiKey", in: "cookie", name: "sid" }));
    expect(only(p).auth).toEqual({ type: "none" });
    expect(noteText(p)).toContain("Cookie API key `sid` is left out.");
  });

  test("API Gateway's SigV4 becomes AWS auth", async () => {
    const p = await build(withScheme({ type: "apiKey", in: "header", name: "Authorization", "x-amazon-apigateway-authtype": "awsSigv4" }));
    expect(only(p).auth).toEqual({ type: "awsv4", accessKey: "{{accessKey}}", secretKey: "{{secretKey}}", sessionToken: "", region: "{{region}}", service: "execute-api", in: "header" });
  });

  test("OAuth 2.0: the preferred flow, its URLs, and the requirement's scopes", async () => {
    const scheme = { type: "oauth2", flows: { implicit: { authorizationUrl: "https://id.test/auth" }, clientCredentials: { tokenUrl: "https://id.test/token" } } };
    const p = await build(withScheme(scheme, ["read", "write"]));
    expect(only(p).auth).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "https://id.test/token", clientId: "{{clientId}}", clientSecret: "{{clientSecret}}", scope: "read write", pkce: false });
    expect(vars(p)).toMatchObject({ clientId: "", clientSecret: "" });
    const code = await build(withScheme({ type: "oauth2", flows: { authorizationCode: { authorizationUrl: "a", tokenUrl: "t" } } }));
    expect(only(code).auth).toMatchObject({ grant: "authorization_code", authUrl: "a", tokenUrl: "t", pkce: true });
  });

  test("OpenID Connect becomes OAuth 2.0 with no URLs, noted", async () => {
    const p = await build(withScheme({ type: "openIdConnect", openIdConnectUrl: "https://id.test/.well-known/openid-configuration" }));
    expect(only(p).auth).toMatchObject({ type: "oauth2", grant: "authorization_code", authUrl: "", tokenUrl: "" });
    expect(noteText(p)).toContain("`https://id.test/.well-known/openid-configuration`");
  });

  test("a scheme the spec does not define: no auth, noted", async () => {
    const p = await build(one({ security: [{ ghost: [] }] }));
    expect(only(p).auth).toEqual({ type: "none" });
    expect(noteText(p)).toContain("Security scheme `ghost` is not defined in the spec");
  });

  test("document-level security applies unless the operation sets its own (an empty list: none)", async () => {
    const doc = {
      openapi: "3.0.0",
      security: [{ b: [] }],
      components: { securitySchemes: { b: { type: "http", scheme: "basic" } } },
      paths: { "/a": { get: { summary: "A" }, post: { summary: "B", security: [] } } },
    };
    const r = reqs((await build(doc)).collections[0].children);
    expect(r.map((x) => [x.name, x.auth.type])).toEqual([
      ["A", "basic"],
      ["B", "none"],
    ]);
  });
});

describe("buildOpenApi: server URLs and notes", () => {
  test("a relative server URL is resolved against the URL the spec came from", async () => {
    const p = await build({ openapi: "3.0.0", servers: [{ url: "/api/" }], paths: {} }, {}, { name: "s", text: "", url: "https://host.test/docs/openapi.json" });
    expect(vars(p).baseUrl).toBe("https://host.test/api");
  });

  test("a relative server URL with nowhere to resolve it is noted", async () => {
    const p = await build({ openapi: "3.0.0", servers: [{ url: "/api" }], paths: {} });
    expect(vars(p).baseUrl).toBe("/api");
    expect(noteText(p)).toContain("The server URL `/api` is relative.");
  });

  test("callbacks and webhooks are counted as left out", async () => {
    const p = await build({ openapi: "3.1.0", webhooks: { a: {}, b: {} }, paths: { "/x": { post: { callbacks: { onDone: {} } } } } });
    expect(noteText(p)).toContain("1 callback (webhooks the API calls) left out.");
    expect(noteText(p)).toContain("2 webhooks left out.");
  });
});

describe("$ref files", () => {
  const root = {
    openapi: "3.0.0",
    paths: {
      "/a": { $ref: "paths/a.yaml" },
      "/b": { get: { summary: "B", requestBody: { content: { "application/json": { schema: { $ref: "../secret.yaml#/S" } } } } } },
      "/c": { get: { summary: "C", requestBody: { content: { "application/json": { schema: { $ref: "/etc/passwd#/x" } } } } } },
      "/d": { get: { summary: "D", requestBody: { content: { "application/json": { schema: { $ref: "missing.yaml#/M" } } } } } },
    },
  };
  const files: Record<string, string> = {
    "/specs/paths/a.yaml": "get:\n  summary: A\n  requestBody:\n    content:\n      application/json:\n        schema:\n          $ref: '../schemas/item.yaml#/Item'\n",
    "/specs/schemas/item.yaml": "Item:\n  type: object\n  properties:\n    sku:\n      type: string\n      example: SKU-1\n",
    "/secret.yaml": "S:\n  example: leaked\n",
  };
  const asked: string[] = [];
  const load: RefLoader = async (key) => {
    asked.push(key);
    if (key in files) return files[key];
    throw new Error("no such file");
  };

  test("follows refs into files beside the spec, and names the files it read", async () => {
    const p = await build(root, {}, SRC, load);
    const a = reqs(p.collections[0].children).find((r) => r.name === "A")!;
    expect(JSON.parse(a.body.raw)).toEqual({ sku: "SKU-1" });
    expect(p.detail).toBe("3 files joined by $ref");
    expect(noteText(p)).toContain("Values were read from `/specs/paths/a.yaml`, `/specs/schemas/item.yaml` through `$ref`.");
  });

  test("never reads a file outside the spec's folder, nor an absolute path", async () => {
    asked.length = 0;
    const p = await build(root, {}, SRC, load);
    expect(asked).not.toContain("/secret.yaml");
    expect(asked).not.toContain("/etc/passwd");
    expect(JSON.stringify(p.collections)).not.toContain("leaked");
    expect(noteText(p)).toContain("`$ref` file `../secret.yaml` is outside the spec's folder and was not read");
    expect(noteText(p)).toContain("`$ref` file `passwd` could not be read");
    expect(noteText(p)).toContain("`$ref` file `missing.yaml` could not be read");
    const r = reqs(p.collections[0].children);
    expect(r.find((x) => x.name === "B")!.body.raw).toBe("");
  });

  test("with no loader, external refs are missing", async () => {
    const p = await build(root);
    expect(reqs(p.collections[0].children).map((r) => r.name)).toEqual(["B", "C", "D"]);
    expect(noteText(p)).toContain("`$ref` file `a.yaml` could not be read");
  });

  test("a spec loaded from a URL resolves refs as URLs", async () => {
    const urls: string[] = [];
    const p = await build(
      { openapi: "3.0.0", paths: { "/x": { $ref: "parts/x.json" } } },
      {},
      { name: "s", text: "", url: "https://h.test/api/openapi.json" },
      async (k) => {
        urls.push(k);
        return JSON.stringify({ get: { summary: "X" } });
      },
    );
    expect(urls).toEqual(["https://h.test/api/parts/x.json"]);
    expect(reqs(p.collections[0].children).map((r) => r.name)).toEqual(["X"]);
  });
});

describe("buildOpenApi: Swagger 2", () => {
  const swagger = {
    swagger: "2.0",
    info: { title: "Old", version: "2" },
    host: "old.test",
    basePath: "/v2",
    schemes: ["http", "https"],
    consumes: ["application/json"],
    securityDefinitions: {
      basic: { type: "basic" },
      key: { type: "apiKey", in: "header", name: "X-Key" },
      oa: { type: "oauth2", flow: "application", tokenUrl: "https://old.test/token", scopes: { r: "read" } },
    },
    paths: {
      "/users/{id}": {
        get: { summary: "Get", security: [{ key: [] }], parameters: [{ name: "id", in: "path", required: true, type: "string", "x-example": "u1" }], responses: { "200": { description: "OK", examples: { "application/json": { id: "u1" } } } } },
        put: { summary: "Put", security: [{ oa: ["r"] }], parameters: [{ name: "id", in: "path", required: true, type: "string" }, { name: "body", in: "body", schema: { type: "object", properties: { n: { type: "integer" } } } }] },
      },
      "/upload": {
        post: { summary: "Up", security: [{ basic: [] }], parameters: [{ name: "f", in: "formData", type: "file" }, { name: "note", in: "formData", type: "string", default: "x" }] },
      },
      "/form": { post: { summary: "Form", consumes: ["application/x-www-form-urlencoded"], parameters: [{ name: "a", in: "formData", type: "string", "x-example": "1" }] } },
    },
  };

  test("reads host, base path and the first scheme as the server", async () => {
    const p = await build(swagger);
    expect(p.format).toBe("swagger");
    expect(p.label).toBe("Swagger 2.0");
    expect(vars(p).baseUrl).toBe("http://old.test/v2");
  });

  test("reads body, formData and security definitions", async () => {
    const r = reqs((await build(swagger, { examples: true })).collections[0].children);
    const get = r.find((x) => x.name === "Get")!;
    expect(strip(get.pathVars)).toEqual([{ key: "id", value: "u1", enabled: true }]);
    expect(get.auth).toEqual({ type: "apikey", key: "X-Key", value: "{{apiKey}}", in: "header" });
    expect(get.examples?.[0].response?.body).toBe('{\n  "id": "u1"\n}');
    const put = r.find((x) => x.name === "Put")!;
    expect(JSON.parse(put.body.raw)).toEqual({ n: 0 });
    expect(put.auth).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "https://old.test/token", scope: "r" });
    const up = r.find((x) => x.name === "Up")!;
    expect(up.body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([
      { key: "f", value: "", kind: "file" },
      { key: "note", value: "x", kind: "text" },
    ]);
    expect(up.auth).toMatchObject({ type: "basic" });
    const form = r.find((x) => x.name === "Form")!;
    expect(form.body.mode).toBe("form");
    expect(strip(form.body.form)).toEqual([{ key: "a", value: "1", enabled: true }]);
  });

  test("no host: the base path alone, noted as relative", async () => {
    const p = await build({ swagger: "2.0", basePath: "/only", paths: {} });
    expect(vars(p).baseUrl).toBe("/only");
    expect(noteText(p)).toContain("is relative");
  });
});
