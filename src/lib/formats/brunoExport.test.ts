import { describe, expect, test } from "bun:test";
import type { Auth, Collection, Environment, FolderNode, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, uid } from "../model";
import { blankAuth, blankOAuth2 } from "../auth";
import { newAssertion } from "../assert";
import { parseBru } from "./bruLang";
import { importBrunoFolder } from "./bruno";
import { brunoLeavesOut, exportBruno, requestToBru } from "./brunoExport";

const req = (partial: Partial<RequestNode>): RequestNode => ({ type: "request", ...newRequest(partial), ...partial });
const dir = (name: string, children: TreeNode[]): FolderNode => ({ type: "folder", id: uid(), name, children });
const col = (children: TreeNode[], variables = [kv("baseUrl", "https://api.test")]): Collection => ({ id: uid(), name: "Shop", children, variables });
const block = (text: string, name: string) => parseBru(text).find((b) => b.name === name);
const strip = (rows: { key: string; value: string; enabled: boolean }[] | undefined) => (rows ?? []).map(({ key, value, enabled }) => ({ key, value, enabled }));
const fileAt = (files: { path: string; text: string }[], path: string) => files.find((f) => f.path === path)?.text;

describe("brunoLeavesOut", () => {
  test("keeps Bruno's HTTP methods and GraphQL, leaves out everything else", () => {
    for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "GQL"]) expect(brunoLeavesOut(m)).toBe(false);
    for (const m of ["GRPC", "WS", "SIO", "KAFKA", "MQTT", "PUBSUB", "PROPFIND"]) expect(brunoLeavesOut(m)).toBe(true);
  });
});

describe("requestToBru", () => {
  test("writes meta, the method block, params, headers and a JSON body", () => {
    const text = requestToBru(
      req({
        name: "Create\nuser",
        method: "POST",
        url: "{{baseUrl}}/users/:id?x=1",
        params: [kv("x", "1"), kv("y", "2", false)],
        pathVars: [kv("id", "42")],
        headers: [kv("Accept", "application/json")],
        body: { mode: "json", raw: '{\n  "a": 1\n}', form: [], multipart: [] },
        auth: { type: "none" },
      }),
      3,
    );
    expect(block(text, "meta")?.entries.map((e) => [e.key, e.value])).toEqual([
      ["name", "Create user"],
      ["type", "http"],
      ["seq", "3"],
    ]);
    expect(block(text, "post")?.entries.map((e) => [e.key, e.value])).toEqual([
      ["url", "{{baseUrl}}/users/:id?x=1"],
      ["body", "json"],
      ["auth", "none"],
    ]);
    expect(block(text, "params:query")?.entries).toEqual([
      { key: "x", value: "1", enabled: true },
      { key: "y", value: "2", enabled: false },
    ]);
    expect(block(text, "params:path")?.entries).toEqual([{ key: "id", value: "42", enabled: true }]);
    expect(block(text, "body:json")?.text).toBe('{\n  "a": 1\n}');
    expect(text.endsWith("}\n")).toBe(true);
  });

  test("a path variable with no row is written empty", () => {
    const text = requestToBru(req({ url: "https://x.test/a/:id/b/:other", pathVars: [kv("id", "1")] }), 1);
    expect(block(text, "params:path")?.entries.map((e) => [e.key, e.value])).toEqual([
      ["id", "1"],
      ["other", ""],
    ]);
  });

  test("GraphQL goes as a post with its query and variables", () => {
    const text = requestToBru(req({ method: "GQL", url: "https://x.test/graphql", gql: { query: "{ me { id } }", variables: '{"a":1}' } as RequestNode["gql"] }), 1);
    expect(block(text, "meta")?.entries.find((e) => e.key === "type")?.value).toBe("graphql");
    expect(block(text, "post")?.entries.find((e) => e.key === "body")?.value).toBe("graphql");
    expect(block(text, "body:graphql")?.text).toBe("{ me { id } }");
    expect(block(text, "body:graphql:vars")?.text).toBe('{"a":1}');
  });

  test("a binary body is written with its file and type; one with no file has no block", () => {
    const withFile = requestToBru(req({ method: "PUT", body: { mode: "binary", raw: "", form: [], multipart: [], file: { path: "/tmp/a.png", type: "image/png" } } }), 1);
    expect(block(withFile, "body:file")?.entries[0].value).toBe("@file(/tmp/a.png) @contentType(image/png)");
    const none = requestToBru(req({ method: "PUT", body: { mode: "binary", raw: "", form: [], multipart: [] } }), 1);
    expect(block(none, "body:file")).toBeUndefined();
    expect(block(none, "put")?.entries.find((e) => e.key === "body")?.value).toBe("file");
  });

  test("JWT auth becomes none, with a line in docs", () => {
    const text = requestToBru(req({ auth: blankAuth("jwt"), description: "Own docs." }), 1);
    expect(block(text, "get")?.entries.find((e) => e.key === "auth")?.value).toBe("none");
    expect(block(text, "docs")?.text).toStartWith("Own docs.\n\nJWT");
    expect(block(text, "docs")?.text).toContain("Bruno has no JWT auth");
  });

  test("Assert tab rows Bruno has become assert lines; others become pm.test lines in the post-response script", () => {
    const text = requestToBru(
      req({
        assertions: [newAssertion("status", "eq", "200"), newAssertion("body", "exists", "", "$.id"), newAssertion("statusText", "eq", "OK")],
      }),
      1,
    );
    expect(block(text, "assert")?.entries.map((e) => [e.key, e.value])).toEqual([
      ["res.status", "eq 200"],
      ["res.body.id", "isDefined"],
    ]);
    const post = block(text, "script:post-response")?.text ?? "";
    expect(post).toContain("// from the Assert tab");
    expect(post).toContain("test(");
  });

  test("rewrites pm scripts to bru", () => {
    const text = requestToBru(req({ scripts: { pre: 'pm.environment.set("a", "1");' } }), 1);
    expect(block(text, "script:pre-request")?.text).toBe('bru.setEnvVar("a", "1");');
  });
});

describe("exportBruno", () => {
  test("writes bruno.json, collection variables, folders and environments", () => {
    const envs: Environment[] = [{ id: uid(), name: "Local", variables: [kv("baseUrl", "http://localhost")] }];
    const files = exportBruno(col([dir("Users", [req({ name: "List" })]), req({ name: "Health" })]), envs);
    expect(files.map((f) => f.path)).toEqual(["bruno.json", "collection.bru", "Users/folder.bru", "Users/List.bru", "Health.bru", "environments/Local.bru"]);
    expect(JSON.parse(fileAt(files, "bruno.json")!)).toEqual({ version: "1", name: "Shop", type: "collection", ignore: ["node_modules", ".git"] });
    expect(block(fileAt(files, "collection.bru")!, "vars:pre-request")?.entries).toEqual([{ key: "baseUrl", value: "https://api.test", enabled: true }]);
    expect(block(fileAt(files, "Users/folder.bru")!, "meta")?.entries.map((e) => [e.key, e.value])).toEqual([
      ["name", "Users"],
      ["seq", "1"],
    ]);
    expect(block(fileAt(files, "Health.bru")!, "meta")?.entries.find((e) => e.key === "seq")?.value).toBe("2");
    expect(block(fileAt(files, "environments/Local.bru")!, "vars")?.entries).toEqual([{ key: "baseUrl", value: "http://localhost", enabled: true }]);
  });

  test("no collection variables: no collection.bru", () => {
    expect(exportBruno(col([], []), []).map((f) => f.path)).toEqual(["bruno.json"]);
  });

  test("leaves out requests Bruno cannot hold", () => {
    const files = exportBruno(col([req({ name: "Call", method: "GRPC" }), req({ name: "Sock", method: "WS" }), req({ name: "Ok" })]), []);
    expect(files.map((f) => f.path)).toEqual(["bruno.json", "collection.bru", "Ok.bru"]);
    expect(block(fileAt(files, "Ok.bru")!, "meta")?.entries.find((e) => e.key === "seq")?.value).toBe("1");
  });

  test("makes file names safe, unique (case ignored) and not reserved", () => {
    const files = exportBruno(
      col([req({ name: "a/b:c" }), req({ name: "Dup" }), req({ name: "dup" }), req({ name: "folder" }), req({ name: "..hidden " }), req({ name: "" }), dir("collection", [])], []),
      [
        { id: uid(), name: "Prod", variables: [] },
        { id: uid(), name: "prod", variables: [] },
      ],
    );
    expect(files.map((f) => f.path)).toEqual([
      "bruno.json",
      "a-b-c.bru",
      "Dup.bru",
      "dup (2).bru",
      "folder (2).bru",
      "hidden.bru",
      "untitled.bru",
      "collection (2)/folder.bru",
      "environments/Prod.bru",
      "environments/prod (2).bru",
    ]);
  });
});

describe("Bruno export, then import", () => {
  const oauth: Auth = { ...blankOAuth2(), grant: "client_credentials", tokenUrl: "https://id.test/token", clientId: "cid", clientSecret: "sec", scope: "read write", clientAuth: "body", auto: false };
  const original = col([
    dir("Users", [
      req({
        name: "Get user",
        url: "{{baseUrl}}/users/:id?full=true",
        params: [kv("full", "true"), kv("debug", "1", false)],
        pathVars: [kv("id", "{{userId}}")],
        headers: [kv("Accept", "application/json"), kv("X-Off", "1", false)],
        auth: { type: "bearer", token: "{{token}}" },
        assertions: [newAssertion("status", "eq", "200"), newAssertion("header", "contains", "json", "Content-Type"), newAssertion("body", "type", "array", "$.items")],
        description: "Fetches one user.",
      }),
      dir("Nested", [
        req({
          name: "Create",
          method: "POST",
          url: "{{baseUrl}}/users",
          body: { mode: "form", raw: "", form: [kv("name", "Ada"), kv("memo", "x", false)], multipart: [] },
          auth: { type: "basic", username: "u", password: "{{pw}}" },
          scripts: { pre: 'pm.environment.set("a", "1");' },
        }),
      ]),
    ]),
    req({ name: "Upload", method: "POST", url: "{{baseUrl}}/up", body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("note", "hi"), kind: "text" }] }, auth: { type: "apikey", key: "k", value: "v", in: "query" } }),
    req({ name: "Token", method: "POST", url: "{{baseUrl}}/t", body: { mode: "text", raw: "line 1\n}\nline 3", form: [], multipart: [] }, auth: oauth }),
    req({ name: "Graph", method: "GQL", url: "{{baseUrl}}/graphql", gql: { query: "query { a }", variables: '{\n  "x": 1\n}' } as RequestNode["gql"], auth: { type: "digest", username: "d", password: "p" } }),
    req({ name: "Signed", method: "DELETE", url: "{{baseUrl}}/s", auth: { type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "", region: "eu-west-1", service: "s3", in: "header" } }),
  ]);
  const envs: Environment[] = [{ id: uid(), name: "Local", variables: [kv("baseUrl", "http://localhost"), kv("off", "1", false)] }];
  const back = importBrunoFolder("Shop", exportBruno(original, envs));
  const c = back.collections[0];
  const users = c.children.find((n): n is FolderNode => n.type === "folder" && n.name === "Users")!;
  const byName = (nodes: TreeNode[], name: string) => nodes.find((n): n is RequestNode => n.type === "request" && n.name === name)!;

  test("keeps the tree, its order and the collection's variables", () => {
    expect(c.name).toBe("Shop");
    expect(strip(c.variables)).toEqual([{ key: "baseUrl", value: "https://api.test", enabled: true }]);
    expect(c.children.map((n) => n.name)).toEqual(["Users", "Upload", "Token", "Graph", "Signed"]);
    expect(users.children.map((n) => n.name)).toEqual(["Nested", "Get user"]);
  });

  test("keeps URL, params, path variables, headers, assertions and description", () => {
    const get = byName(users.children, "Get user");
    expect(get.url).toBe("{{baseUrl}}/users/:id?full=true");
    expect(strip(get.params)).toEqual([
      { key: "full", value: "true", enabled: true },
      { key: "debug", value: "1", enabled: false },
    ]);
    expect(strip(get.pathVars)).toEqual([{ key: "id", value: "{{userId}}", enabled: true }]);
    expect(strip(get.headers)).toEqual([
      { key: "Accept", value: "application/json", enabled: true },
      { key: "X-Off", value: "1", enabled: false },
    ]);
    expect(get.auth).toEqual({ type: "bearer", token: "{{token}}" });
    expect(get.assertions?.map((a) => [a.target, a.path, a.rule, a.value])).toEqual([
      ["status", "", "eq", "200"],
      ["header", "content-type", "contains", "json"],
      ["body", "$.items", "type", "array"],
    ]);
    expect(get.description).toBe("Fetches one user.");
  });

  test("keeps form bodies, basic auth and scripts", () => {
    const nested = users.children.find((n): n is FolderNode => n.type === "folder")!;
    const create = byName(nested.children, "Create");
    expect(create.method).toBe("POST");
    expect(strip(create.body.form)).toEqual([
      { key: "name", value: "Ada", enabled: true },
      { key: "memo", value: "x", enabled: false },
    ]);
    expect(create.auth).toEqual({ type: "basic", username: "u", password: "{{pw}}" });
    expect(create.scripts).toEqual({ pre: 'pm.environment.set("a", "1");' });
  });

  test("keeps multipart text fields and apikey placement", () => {
    const up = byName(c.children, "Upload");
    expect(up.body.multipart.map(({ key, value, kind, enabled }) => ({ key, value, kind, enabled }))).toEqual([{ key: "note", value: "hi", kind: "text", enabled: true }]);
    expect(up.auth).toEqual({ type: "apikey", key: "k", value: "v", in: "query" });
  });

  test("keeps a text body with a brace line, and OAuth 2.0 settings", () => {
    const t = byName(c.children, "Token");
    expect(t.body).toMatchObject({ mode: "text", raw: "line 1\n}\nline 3" });
    expect(t.auth).toMatchObject({ type: "oauth2", grant: "client_credentials", tokenUrl: "https://id.test/token", clientId: "cid", clientSecret: "sec", scope: "read write", clientAuth: "body", in: "header", auto: false });
  });

  test("keeps GraphQL, digest and AWS", () => {
    const g = byName(c.children, "Graph");
    expect(g.method).toBe("GQL");
    expect(g.gql).toEqual({ query: "query { a }", variables: '{\n  "x": 1\n}' });
    expect(g.auth).toEqual({ type: "digest", username: "d", password: "p" });
    expect(byName(c.children, "Signed").auth).toEqual({ type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "", region: "eu-west-1", service: "s3", in: "header" });
  });

  test("keeps environments", () => {
    expect(back.environments.map((e) => e.name)).toEqual(["Local"]);
    expect(strip(back.environments[0].variables)).toEqual([
      { key: "baseUrl", value: "http://localhost", enabled: true },
      { key: "off", value: "1", enabled: false },
    ]);
  });

  test("a multipart file row's path goes out and is dropped on the way back in", () => {
    const files = exportBruno(col([req({ name: "F", method: "POST", body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("doc", "/tmp/a.pdf"), kind: "file" }] } })]), []);
    expect(fileAt(files, "F.bru")).toContain("doc: @file(/tmp/a.pdf)");
    const r = importBrunoFolder("x", files).collections[0].children[0] as RequestNode;
    expect(r.body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([{ key: "doc", value: "", kind: "file" }]);
  });
});
