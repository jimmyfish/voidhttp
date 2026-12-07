import { describe, expect, test } from "bun:test";
import type { Auth, Collection, FolderNode, KV, RequestNode } from "../types";
import { authCount, flattenInherited, foldersTo, inheritedHeaders, levelsAbove, levelsFor, resolveAuth, scriptChain, sendsAuth, settingsOf, tidyInherited, withInherited } from "./inherit";
import { newRequest } from "./model";

const h = (key: string, value: string, enabled = true): KV => ({ id: `${key}=${value}`, key, value, enabled });
const req = (id: string, partial: Partial<RequestNode> = {}): RequestNode => ({ ...newRequest({ id, name: id, url: "https://x" }), type: "request", ...partial });
const bearer = (token: string): Extract<Auth, { type: "bearer" }> => ({ type: "bearer", token });

/** Collection (bearer col, header X-Col) > Outer folder (header X-Outer, X-Col override) > Inner folder (basic auth) > r1 */
function fixture(): Collection {
  const r1 = req("r1");
  const inner: FolderNode = { type: "folder", id: "inner", name: "Inner", auth: { type: "basic", username: "u", password: "p" }, scripts: { pre: "inner()" }, children: [r1] };
  const outer: FolderNode = { type: "folder", id: "outer", name: "Outer", headers: [h("X-Outer", "o"), h("x-col", "from-outer")], scripts: { post: "outer()" }, children: [inner, req("r2")] };
  return {
    id: "c1",
    name: "Shop",
    variables: [],
    auth: bearer("col"),
    headers: [h("X-Col", "c"), h("X-Off", "no", false), h("  ", "blank")],
    scripts: { pre: "col()", post: "  " },
    children: [outer, req("r0")],
  };
}

describe("foldersTo / levelsFor", () => {
  test("foldersTo returns the folder trail, [] at the root, null when absent", () => {
    const c = fixture();
    expect(foldersTo(c.children, "r1")?.map((f) => f.id)).toEqual(["outer", "inner"]);
    expect(foldersTo(c.children, "r0")).toEqual([]);
    expect(foldersTo(c.children, "nope")).toBeNull();
  });

  test("levelsFor lists the collection then each folder down", () => {
    const c = fixture();
    const levels = levelsFor([c], { collectionId: "c1", nodeId: "r1" });
    expect(levels.map((l) => [l.kind, l.id])).toEqual([["collection", "c1"], ["folder", "outer"], ["folder", "inner"]]);
    expect(levels.every((l) => l.collectionId === "c1")).toBe(true);
  });

  test("levelsFor is empty for an unsaved request, an unknown collection or the collection itself", () => {
    const c = fixture();
    expect(levelsFor([c], undefined)).toEqual([]);
    expect(levelsFor([c], { collectionId: "zz", nodeId: "r1" })).toEqual([]);
    expect(levelsFor([c], { collectionId: "c1", nodeId: "c1" })).toEqual([]);
    expect(levelsFor([c], { collectionId: "c1", nodeId: "missing" })).toEqual([]);
  });

  test("levelsAbove a folder are the collection and outer folders; none above a collection", () => {
    const c = fixture();
    expect(levelsAbove([c], { collectionId: "c1", folderId: "inner" }).map((l) => l.id)).toEqual(["c1", "outer"]);
    expect(levelsAbove([c], { collectionId: "c1" })).toEqual([]);
  });
});

describe("resolveAuth", () => {
  test("a request's own auth wins", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    expect(resolveAuth(levels, bearer("mine"))).toEqual({ auth: bearer("mine") });
  });

  test("inherit takes the nearest level that sets one", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    const r = resolveAuth(levels, { type: "inherit" });
    expect(r.auth.type).toBe("basic");
    expect(r.from?.id).toBe("inner");
    // r2 sits in Outer, which sets nothing: the collection's
    const r2 = resolveAuth(levelsFor([fixture()], { collectionId: "c1", nodeId: "r2" }), { type: "inherit" });
    expect(r2.auth).toEqual(bearer("col"));
    expect(r2.from?.kind).toBe("collection");
  });

  test("nothing above: no auth", () => {
    expect(resolveAuth([], { type: "inherit" })).toEqual({ auth: { type: "none" } });
  });

  test("an explicit none on the request is its own choice", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    expect(resolveAuth(levels, { type: "none" })).toEqual({ auth: { type: "none" } });
  });

  test("authCount: 1 when auth goes out, 0 for none or an engine-only type on a socket", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    expect(authCount(levels, { type: "inherit" })).toBe(1);
    expect(authCount([], { type: "inherit" })).toBe(0);
    expect(authCount([], { type: "digest", username: "u", password: "p" }, "WS")).toBe(0);
    expect(authCount([], { type: "digest", username: "u", password: "p" }, "GET")).toBe(1);
  });

  test("sendsAuth: digest/ntlm/awsv4 only over HTTP", () => {
    expect(sendsAuth("GET", "digest")).toBe(true);
    expect(sendsAuth("GRPC", "ntlm")).toBe(false);
    expect(sendsAuth("WS", "awsv4")).toBe(false);
    expect(sendsAuth("SIO", "bearer")).toBe(true);
  });
});

describe("headers", () => {
  test("withInherited puts headers from above first; lower levels win by name, case-insensitively", () => {
    const c = fixture();
    const levels = levelsFor([c], { collectionId: "c1", nodeId: "r1" });
    const out = withInherited(req("r1", { headers: [h("X-Outer", "mine")] }), levels);
    expect(out.headers.map((x) => [x.key, x.value])).toEqual([
      ["x-col", "from-outer"],
      ["X-Outer", "mine"],
    ]);
    expect(out.auth.type).toBe("basic");
  });

  test("disabled and blank-named rows above are not sent", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r0" });
    const out = withInherited(req("r0"), levels);
    expect(out.headers.map((x) => x.key)).toEqual(["X-Col"]);
  });

  test("inherited headers are copies, not the level's rows", () => {
    const c = fixture();
    const levels = levelsFor([c], { collectionId: "c1", nodeId: "r0" });
    const out = withInherited(req("r0"), levels);
    out.headers[0].value = "changed";
    expect(c.headers![0].value).toBe("c");
  });

  test("inheritedHeaders marks rows replaced lower down and by whom", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    const list = inheritedHeaders(levels, [h("x-outer", "mine")]);
    const byKey = Object.fromEntries(list.map((x) => [`${x.from.id}:${x.row.key}`, x]));
    expect(byKey["outer:X-Outer"].over).toBe(true);
    expect(byKey["outer:X-Outer"].overBy).toBeUndefined(); // the request itself
    expect(byKey["outer:x-col"].over).toBe(false);
    expect(byKey["c1:X-Col"].over).toBe(true);
    expect(byKey["c1:X-Col"].overBy?.id).toBe("outer");
    // nearest level first
    expect(list[0].from.id).toBe("outer");
  });

  test("brokers (Kafka, MQTT, Pub/Sub) take nothing, and inherit becomes none", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    const out = withInherited(req("r1", { method: "KAFKA" }), levels);
    expect(out.headers).toEqual([]);
    expect(out.auth).toEqual({ type: "none" });
  });

  test("engine-only auth inherited onto a WebSocket sends nothing", () => {
    const c = fixture();
    c.auth = { type: "digest", username: "u", password: "p" };
    const levels = levelsFor([c], { collectionId: "c1", nodeId: "r0" });
    expect(withInherited(req("r0", { method: "WS" }), levels).auth).toEqual({ type: "none" });
    expect(withInherited(req("r0", { method: "GET" }), levels).auth.type).toBe("digest");
  });
});

describe("scripts", () => {
  test("scriptChain runs collection, folders, then the request; blank ones are skipped", () => {
    const levels = levelsFor([fixture()], { collectionId: "c1", nodeId: "r1" });
    const pre = scriptChain(levels, { pre: "mine()" }, "pre");
    expect(pre.map((s) => s.code)).toEqual(["col()", "inner()", "mine()"]);
    expect(pre[0].from).toEqual({ collectionId: "c1", name: "Shop" });
    expect(pre[1].from).toEqual({ collectionId: "c1", folderId: "inner", name: "Inner" });
    expect(pre[2].from).toBeUndefined();
    expect(scriptChain(levels, undefined, "post").map((s) => s.code)).toEqual(["outer()"]);
  });
});

describe("settingsOf / tidyInherited", () => {
  test("settingsOf reads a collection's or a nested folder's settings", () => {
    const c = fixture();
    expect(settingsOf([c], { collectionId: "c1" })?.name).toBe("Shop");
    expect(settingsOf([c], { collectionId: "c1", folderId: "inner" })?.auth?.type).toBe("basic");
    expect(settingsOf([c], { collectionId: "c1", folderId: "nope" })).toBeUndefined();
    expect(settingsOf([c], { collectionId: "zz" })).toBeUndefined();
  });

  test("tidyInherited drops empty parts", () => {
    expect(tidyInherited({ auth: { type: "inherit" }, headers: [h("", "")], scripts: { pre: " ", post: "" } }, false)).toEqual({});
    expect(tidyInherited({ auth: { type: "none" } }, true)).toEqual({});
    expect(tidyInherited({ auth: { type: "none" } }, false)).toEqual({ auth: { type: "none" } });
    expect(tidyInherited({ headers: [h("A", ""), h("", "")], scripts: { post: "x()" } }, false)).toEqual({ headers: [h("A", "")], scripts: { post: "x()" } });
  });
});

describe("flattenInherited", () => {
  test("pushes auth, headers and scripts down onto every request and clears the levels", () => {
    const flat = flattenInherited(fixture());
    expect(flat.auth).toBeUndefined();
    expect(flat.headers).toBeUndefined();
    expect(flat.scripts).toBeUndefined();
    const outer = flat.children[0] as FolderNode;
    expect(outer.headers).toBeUndefined();
    const inner = outer.children[0] as FolderNode;
    expect(inner.auth).toBeUndefined();
    const r1 = inner.children[0] as RequestNode;
    expect(r1.auth.type).toBe("basic");
    expect(r1.headers.map((x) => x.key)).toEqual(["X-Outer", "x-col"]);
    expect(r1.scripts?.pre).toBe("// from collection “Shop”\ncol()\n\n// from folder “Inner”\ninner()");
    expect(r1.scripts?.post).toBe("// from folder “Outer”\nouter()");
    const r0 = flat.children[1] as RequestNode;
    expect(r0.auth).toEqual(bearer("col"));
  });

  test("the request's own script follows the inherited ones", () => {
    const c = fixture();
    (c.children[1] as RequestNode).scripts = { pre: "own()" };
    const r0 = flattenInherited(c).children[1] as RequestNode;
    expect(r0.scripts?.pre).toBe("// from collection “Shop”\ncol()\n\nown()");
  });

  test("assertions become pm.test lines unless keepAssertions", () => {
    const c: Collection = { id: "c", name: "C", variables: [], children: [req("r", { assertions: [{ id: "a", enabled: true, target: "status", path: "", rule: "eq", value: "200" }] })] };
    const r = flattenInherited(c).children[0] as RequestNode;
    expect(r.assertions).toBeUndefined();
    expect(r.scripts?.post).toContain("pm.test(");
    expect(r.scripts?.post).toContain("pm.response.code");
    const kept = flattenInherited(c, { keepAssertions: true }).children[0] as RequestNode;
    expect(kept.assertions).toHaveLength(1);
    expect(kept.scripts).toBeUndefined();
  });

  test("does not change the collection it is given", () => {
    const c = fixture();
    const before = JSON.stringify(c);
    flattenInherited(c);
    expect(JSON.stringify(c)).toBe(before);
  });
});
