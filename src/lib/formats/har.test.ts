import { describe, expect, test } from "bun:test";
import type { Collection, Example, FolderNode, RequestNode, TreeNode } from "../../types";
import { kv, newRequest, uid } from "../model";
import { buildScope } from "../vars";
import { defaultPick, exportHar, harFormat, harPlan, harToCollection, readHar, type HarOptions } from "./har";

type Entry = Record<string, unknown>;

const entry = (method: string, url: string, extra: { mime?: string; type?: string; status?: number; headers?: { name: string; value: string }[]; postData?: unknown; text?: string; started?: string } = {}): Entry => ({
  startedDateTime: extra.started ?? "2026-01-01T10:00:00.000Z",
  time: 12.6,
  ...(extra.type && { _resourceType: extra.type }),
  request: { method, url, headers: extra.headers ?? [], ...(extra.postData !== undefined && { postData: extra.postData }) },
  response: {
    status: extra.status ?? 200,
    statusText: "OK",
    httpVersion: "HTTP/1.1",
    headers: [{ name: "Content-Type", value: extra.mime ?? "application/json" }],
    content: { size: 10, mimeType: extra.mime ?? "application/json", ...(extra.text !== undefined && { text: extra.text }) },
  },
});

const har = (entries: Entry[], pageTitle?: string) => ({
  log: { version: "1.2", creator: { name: "WebInspector", version: "537.36" }, ...(pageTitle && { pages: [{ title: pageTitle }] }), entries },
});

const opts = (o: Partial<HarOptions> = {}): HarOptions => ({ strip: true, hostVars: true, examples: false, folders: "none", ...o });
const strip = (rows: { key: string; value: string; enabled: boolean }[] | undefined) => (rows ?? []).map(({ key, value, enabled }) => ({ key, value, enabled }));
const reqs = (nodes: TreeNode[]): RequestNode[] => nodes.flatMap((n) => (n.type === "folder" ? reqs(n.children) : [n]));

describe("readHar", () => {
  test("lists entries with host, path, status, size and time", () => {
    const f = readHar(har([entry("get", "https://api.shop.test/items?page=2", { type: "fetch" })]));
    expect(f.label).toBe("HAR 1.2");
    expect(f.detail).toBe("WebInspector 537 · 1 entries");
    expect(f.rows).toHaveLength(1);
    const r = f.rows[0];
    expect(r).toMatchObject({ id: "r0", method: "GET", host: "api.shop.test", rest: "/items?page=2", status: 200, size: 10, time: 13, api: true, preflight: false });
    expect(r.dupOf).toBeUndefined();
  });

  test("tells API calls from assets by resource type, else by MIME type", () => {
    const f = readHar(
      har([
        entry("GET", "https://a.test/x", { type: "xhr" }),
        entry("GET", "https://a.test/s.js", { type: "script", mime: "application/json" }),
        entry("GET", "https://a.test/img", { mime: "image/png" }),
        entry("GET", "https://a.test/data", { mime: "application/json" }),
        entry("GET", "https://a.test/empty", { mime: "" }),
      ]),
    );
    expect(f.rows.map((r) => r.api)).toEqual([true, false, false, true, false]);
  });

  test("marks repeats and CORS preflights", () => {
    const f = readHar(
      har([
        entry("POST", "https://a.test/x", { type: "fetch", postData: { text: "1" } }),
        entry("POST", "https://a.test/x", { type: "fetch", postData: { text: "1" } }),
        entry("POST", "https://a.test/x", { type: "fetch", postData: { text: "2" } }),
        entry("OPTIONS", "https://a.test/x", { type: "fetch", headers: [{ name: "Access-Control-Request-Method", value: "POST" }] }),
      ]),
    );
    expect(f.rows.map((r) => r.dupOf)).toEqual([undefined, "r0", undefined, undefined]);
    expect(f.rows.map((r) => r.preflight)).toEqual([false, false, false, true]);
    expect(defaultPick(f)).toEqual(new Set(["r0", "r2"]));
  });

  test("switches on the page's own site hosts, third parties off", () => {
    const f = readHar(
      har(
        [
          entry("GET", "https://www.shop.co.id/", { type: "document", mime: "text/html" }),
          entry("GET", "https://api.shop.co.id/a", { type: "fetch" }),
          entry("GET", "https://cdn.tracker.test/t", { type: "fetch" }),
        ],
        "https://www.shop.co.id/",
      ),
    );
    expect(f.hosts).toEqual([
      { host: "www.shop.co.id", count: 1 },
      { host: "api.shop.co.id", count: 1 },
      { host: "cdn.tracker.test", count: 1 },
    ]);
    // www has no API call, so only api.shop.co.id is on
    expect(f.defaultHosts).toEqual(["api.shop.co.id"]);
    expect(defaultPick(f)).toEqual(new Set(["r1"]));
  });

  test("with no page, the host with the most API calls is the site", () => {
    const f = readHar(har([entry("GET", "https://other.test/1", { type: "fetch" }), entry("GET", "https://api.main.test/1", { type: "fetch" }), entry("GET", "https://api.main.test/2", { type: "fetch" })]));
    expect(f.defaultHosts).toEqual(["api.main.test"]);
  });

  test("survives missing fields and URLs that do not parse", () => {
    const f = readHar({ log: { entries: [{}, { request: { url: "not a url" } }] } });
    expect(f.label).toBe("HAR 1.2");
    expect(f.rows.map((r) => ({ method: r.method, host: r.host, rest: r.rest, status: r.status }))).toEqual([
      { method: "GET", host: "", rest: "", status: 0 },
      { method: "GET", host: "", rest: "not a url", status: 0 },
    ]);
    expect(readHar({}).rows).toEqual([]);
  });

  test("the detail counts minutes between the first and last call", () => {
    const f = readHar(har([entry("GET", "https://a.test/1", { started: "2026-01-01T10:00:00Z" }), entry("GET", "https://a.test/2", { started: "2026-01-01T10:05:00Z" })]));
    expect(f.detail).toBe("WebInspector 537 · 2 entries over 5 min");
  });
});

describe("harFormat.sniff", () => {
  test("knows a HAR by its log entries", () => {
    expect(harFormat.sniff({ log: { entries: [] } })).toBe(true);
    expect(harFormat.sniff({ log: {} })).toBe(false);
    expect(harFormat.sniff({})).toBe(false);
  });
});

describe("harToCollection", () => {
  const file = readHar(
    har([
      entry("GET", "https://api.shop.test/items?q=a&n=2", {
        type: "fetch",
        headers: [
          { name: ":authority", value: "api.shop.test" },
          { name: "Host", value: "api.shop.test" },
          { name: "Accept", value: "application/json" },
          { name: "Cookie", value: "sid=1" },
          { name: "Authorization", value: "Bearer abc" },
          { name: "Content-Length", value: "0" },
        ],
        text: '{"ok":true}',
      }),
      entry("POST", "https://api.shop.test/items", { type: "fetch", postData: { mimeType: "application/json", text: '{"a":1}' } }),
      entry("POST", "https://auth.shop.test/login", { type: "fetch", postData: { mimeType: "application/x-www-form-urlencoded", text: "user=a&pass=b" } }),
      entry("POST", "https://api.shop.test/upload", { type: "fetch", postData: { mimeType: "multipart/form-data", params: [{ name: "note", value: "hi" }, { name: "f", fileName: "a.png" }] } }),
      entry("POST", "https://api.shop.test/xml", { type: "fetch", postData: { mimeType: "application/xml", text: "<a/>" } }),
      entry("POST", "https://api.shop.test/bad", { type: "fetch", postData: { mimeType: "application/json", text: "{nope" } }),
    ]),
  );
  const all = new Set(file.rows.map((r) => r.id));

  test("only the picked rows become requests", () => {
    const { collection } = harToCollection(file, new Set(["r1"]), "Picked", opts());
    expect(collection.name).toBe("Picked");
    expect(reqs(collection.children).map((r) => `${r.method} ${r.name}`)).toEqual(["POST /items"]);
  });

  test("puts the most used origin in {{baseUrl}} and the others in their own variables", () => {
    const { collection } = harToCollection(file, all, "C", opts());
    expect(strip(collection.variables)).toEqual([
      { key: "baseUrl", value: "https://api.shop.test", enabled: true },
      { key: "authUrl", value: "https://auth.shop.test", enabled: true },
    ]);
    const urls = reqs(collection.children).map((r) => r.url);
    expect(urls[0]).toBe("{{baseUrl}}/items?q=a&n=2");
    expect(urls[2]).toBe("{{authUrl}}/login");
  });

  test("without host variables, URLs stay as captured", () => {
    const { collection } = harToCollection(file, all, "C", opts({ hostVars: false }));
    expect(collection.variables).toEqual([]);
    expect(reqs(collection.children)[0].url).toBe("https://api.shop.test/items?q=a&n=2");
  });

  test("drops pseudo and transport headers, strips credentials and counts them", () => {
    const { collection, notes } = harToCollection(file, new Set(["r0"]), "C", opts());
    const r = reqs(collection.children)[0];
    expect(strip(r.headers)).toEqual([{ key: "Accept", value: "application/json", enabled: true }]);
    expect(strip(r.params)).toEqual([
      { key: "q", value: "a", enabled: true },
      { key: "n", value: "2", enabled: true },
    ]);
    expect(notes).toEqual([{ level: "info", text: "2 `Cookie` / `Authorization` headers left out." }]);
    const kept = harToCollection(file, new Set(["r0"]), "C", opts({ strip: false }));
    expect(reqs(kept.collection.children)[0].headers.map((h) => h.key)).toEqual(["Accept", "Cookie", "Authorization"]);
    expect(kept.notes).toEqual([]);
  });

  test("reads JSON (pretty-printed), form, multipart, XML and broken JSON bodies", () => {
    const r = reqs(harToCollection(file, all, "C", opts()).collection.children);
    expect(r[1].body).toMatchObject({ mode: "json", raw: '{\n  "a": 1\n}' });
    expect(r[2].body.mode).toBe("form");
    expect(strip(r[2].body.form)).toEqual([
      { key: "user", value: "a", enabled: true },
      { key: "pass", value: "b", enabled: true },
    ]);
    expect(r[3].body.mode).toBe("multipart");
    expect(r[3].body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([
      { key: "note", value: "hi", kind: "text" },
      { key: "f", value: "", kind: "file" },
    ]);
    expect(r[4].body).toMatchObject({ mode: "xml", raw: "<a/>" });
    expect(r[5].body).toMatchObject({ mode: "json", raw: "{nope" });
    expect(r[0].body.mode).toBe("none");
  });

  test("groups by host or by first path segment", () => {
    const byHost = harToCollection(file, all, "C", opts({ folders: "host" })).collection.children as FolderNode[];
    expect(byHost.map((f) => [f.name, f.children.length])).toEqual([
      ["api.shop.test", 5],
      ["auth.shop.test", 1],
    ]);
    const byPath = harToCollection(file, all, "C", opts({ folders: "path" })).collection.children as FolderNode[];
    expect(byPath.map((f) => f.name)).toEqual(["items", "login", "upload", "xml", "bad"]);
  });

  test("saves the captured response as an example when asked", () => {
    const { collection } = harToCollection(file, new Set(["r0", "r1"]), "C", opts({ examples: true }));
    const [withBody, noBody] = reqs(collection.children);
    expect(withBody.examples).toHaveLength(1);
    const ex = withBody.examples![0];
    expect(ex.name).toBe("200 OK");
    expect(ex.savedAt).toBe(Date.parse("2026-01-01T10:00:00.000Z"));
    expect(ex.response).toMatchObject({ status: 200, body: '{"ok":true}', bodyEncoding: "utf8", elapsedMs: 13 });
    // no content.text: nothing to save
    expect(noBody.examples).toBeUndefined();
  });

  test("harPlan wraps the collection with the file's label", () => {
    const p = harPlan(file, new Set(["r1"]), "C", opts());
    expect(p.format).toBe("har");
    expect(p.label).toBe("HAR 1.2");
    expect(p.collections).toHaveLength(1);
    expect(p.environments).toEqual([]);
  });
});

describe("exportHar", () => {
  const example = (status: number, savedAt: number, body: string): Example => ({
    id: uid(),
    name: String(status),
    savedAt,
    request: newRequest(),
    response: { status, statusText: "OK", httpVersion: "HTTP/1.1", url: "", headers: [{ key: "Content-Type", value: "application/json" }], body, bodyEncoding: "utf8", size: body.length, elapsedMs: 40 },
    masked: [],
  });
  const c: Collection = {
    id: uid(),
    name: "Shop",
    variables: [kv("baseUrl", "https://api.shop.test")],
    children: [
      {
        type: "folder",
        id: uid(),
        name: "F",
        children: [
          {
            type: "request",
            ...newRequest({ name: "List", url: "{{baseUrl}}/items?q=a", headers: [kv("Accept", "application/json")], auth: { type: "bearer", token: "{{tok}}" } }),
            examples: [example(200, 1000, "[1]"), example(201, 2000, "[2]")],
          },
        ],
      },
      { type: "request", ...newRequest({ name: "Create", method: "POST", url: "{{baseUrl}}/items", body: { mode: "json", raw: '{"a":1}', form: [], multipart: [] }, auth: { type: "none" } }) },
      { type: "request", ...newRequest({ name: "Form", method: "POST", url: "{{baseUrl}}/f", body: { mode: "form", raw: "", form: [kv("a", "1"), kv("b", "2", false)], multipart: [] }, auth: { type: "none" } }) },
      { type: "request", ...newRequest({ name: "Up", method: "POST", url: "{{baseUrl}}/u", body: { mode: "multipart", raw: "", form: [], multipart: [{ ...kv("doc", "/tmp/a.pdf"), kind: "file" }, { ...kv("n", "x"), kind: "text" }] }, auth: { type: "none" } }) },
      { type: "request", ...newRequest({ name: "Call", method: "GRPC", url: "localhost:50051" }) },
      { type: "request", ...newRequest({ name: "Sock", method: "WS", url: "wss://x" }) },
    ],
  };
  const scope = buildScope(c.variables, [kv("tok", "secret-token")]);
  const out = exportHar(c, scope, "0.1.12");
  const doc = JSON.parse(out.text);

  test("writes HAR 1.2 with voidHTTP as creator, leaving out non-HTTP requests", () => {
    expect(doc.log.version).toBe("1.2");
    expect(doc.log.creator).toEqual({ name: "voidHTTP", version: "0.1.12" });
    expect(out.skipped).toBe(2);
    expect(doc.log.entries.map((e: Entry) => e.comment)).toEqual(["List", "Create", "Form", "Up"]);
  });

  test("fills in variables and auth, and lists the query string", () => {
    const e = doc.log.entries[0];
    expect(e.request.method).toBe("GET");
    expect(e.request.url).toBe("https://api.shop.test/items?q=a");
    expect(e.request.queryString).toEqual([{ name: "q", value: "a" }]);
    expect(e.request.headers).toContainEqual({ name: "Authorization", value: "Bearer secret-token" });
    expect(e.request.postData).toBeUndefined();
    expect(e.request.bodySize).toBe(-1);
  });

  test("uses the latest saved example as the response", () => {
    const e = doc.log.entries[0];
    expect(e.response.status).toBe(201);
    expect(e.response.content).toEqual({ size: 3, mimeType: "application/json", text: "[2]" });
    expect(e.startedDateTime).toBe(new Date(2000).toISOString());
    expect(e.time).toBe(40);
  });

  test("a request with no example gets an empty response", () => {
    expect(doc.log.entries[1].response).toMatchObject({ status: 0, content: { size: 0, mimeType: "" } });
  });

  test("writes text, form and multipart bodies", () => {
    const [, json, form, multi] = doc.log.entries;
    expect(json.request.postData).toEqual({ mimeType: "application/json", text: '{"a":1}' });
    expect(json.request.bodySize).toBe(7);
    expect(form.request.postData).toEqual({ mimeType: "application/x-www-form-urlencoded", params: [{ name: "a", value: "1" }], text: "a=1" });
    expect(multi.request.postData).toEqual({ mimeType: "multipart/form-data", params: [{ name: "doc", fileName: "/tmp/a.pdf" }, { name: "n", value: "x" }] });
  });

  test("reads back: export, then import", () => {
    const f = readHar(doc);
    expect(f.rows.map((r) => `${r.method} ${r.rest}`)).toEqual(["GET /items?q=a", "POST /items", "POST /f", "POST /u"]);
    const { collection } = harToCollection(f, new Set(f.rows.map((r) => r.id)), "Back", opts({ strip: false }));
    const r = reqs(collection.children);
    expect(strip(collection.variables)).toEqual([{ key: "baseUrl", value: "https://api.shop.test", enabled: true }]);
    expect(r.map((x) => x.url)).toEqual(["{{baseUrl}}/items?q=a", "{{baseUrl}}/items", "{{baseUrl}}/f", "{{baseUrl}}/u"]);
    expect(r[0].headers.find((h) => h.key === "Authorization")?.value).toBe("Bearer secret-token");
    expect(r[1].body).toMatchObject({ mode: "json", raw: '{\n  "a": 1\n}' });
    expect(strip(r[2].body.form)).toEqual([{ key: "a", value: "1", enabled: true }]);
    // the file name came along in HAR but the path is never brought back in
    expect(r[3].body.multipart.map(({ key, value, kind }) => ({ key, value, kind }))).toEqual([
      { key: "doc", value: "", kind: "file" },
      { key: "n", value: "x", kind: "text" },
    ]);
  });
});
