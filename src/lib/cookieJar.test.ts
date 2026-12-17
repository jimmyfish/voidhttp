import { describe, expect, test } from "bun:test";
import type { FolderNode, RequestNode, TreeNode } from "../types";
import { DAY, bare, firstHost, idOf } from "./cookieJar";
import { newRequest } from "./model";

const req = (url: string, name = url): RequestNode => ({ ...newRequest({ url, name }), type: "request" });
const folder = (children: TreeNode[], name = "folder"): FolderNode => ({
  type: "folder",
  id: `f-${name}`,
  name,
  children,
});

describe("DAY", () => {
  test("is one day in milliseconds", () => {
    expect(DAY).toBe(86_400_000);
  });
});

describe("bare", () => {
  test("strips a leading dot", () => {
    expect(bare(".shopfront.test")).toBe("shopfront.test");
  });

  test("strips only one leading dot", () => {
    expect(bare("..shopfront.test")).toBe(".shopfront.test");
  });

  test("leaves a domain without a leading dot alone", () => {
    expect(bare("shopfront.test")).toBe("shopfront.test");
    expect(bare("api.shopfront.test.")).toBe("api.shopfront.test.");
  });

  test("empty stays empty", () => {
    expect(bare("")).toBe("");
  });
});

describe("idOf", () => {
  test("joins domain, path and name with newlines", () => {
    expect(idOf({ domain: ".shopfront.test", path: "/", name: "sid" })).toBe(".shopfront.test\n/\nsid");
  });

  test("distinct keys give distinct ids", () => {
    const ids = [
      { domain: "a.test", path: "/", name: "sid" },
      { domain: "b.test", path: "/", name: "sid" },
      { domain: "a.test", path: "/api", name: "sid" },
      { domain: "a.test", path: "/", name: "token" },
      { domain: ".a.test", path: "/", name: "sid" },
    ].map(idOf);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("the same key gives the same id", () => {
    expect(idOf({ domain: "a.test", path: "/", name: "sid" })).toBe(idOf({ domain: "a.test", path: "/", name: "sid" }));
  });
});

describe("firstHost", () => {
  test("empty tree gives an empty string", () => {
    expect(firstHost([])).toBe("");
  });

  test("the first request's URL wins", () => {
    expect(firstHost([req("https://api.shopfront.test/orders"), req("https://other.test/x")])).toBe("api.shopfront.test");
  });

  test("recurses into folders depth-first", () => {
    const tree = [folder([folder([req("https://deep.test/a")], "inner")], "outer"), req("https://after.test/b")];
    expect(firstHost(tree)).toBe("deep.test");
  });

  test("an empty folder is skipped", () => {
    expect(firstHost([folder([]), req("https://next.test/")])).toBe("next.test");
  });

  test("skips empty and whitespace-only URLs", () => {
    expect(firstHost([req(""), req("   "), req("https://filled.test/")])).toBe("filled.test");
  });

  test("a folder of empty URLs falls through to the next node", () => {
    expect(firstHost([folder([req(""), req(" ")]), req("https://sibling.test/")])).toBe("sibling.test");
  });

  test("adds http:// when the URL has no scheme", () => {
    expect(firstHost([req("api.shopfront.test/orders")])).toBe("api.shopfront.test");
    expect(firstHost([req("localhost:3000/health")])).toBe("localhost");
  });

  test("trims the URL", () => {
    expect(firstHost([req("  https://trim.test/x  ")])).toBe("trim.test");
  });

  test("keeps a non-HTTP scheme's host", () => {
    expect(firstHost([req("mqtt://broker.test:1883")])).toBe("broker.test");
  });

  test("lowercases the host", () => {
    expect(firstHost([req("HTTPS://API.ShopFront.TEST/Orders")])).toBe("api.shopfront.test");
    expect(firstHost([req("mqtt://Broker.Example.TEST:1883")])).toBe("broker.example.test");
  });

  test("an IPv4 host passes", () => {
    expect(firstHost([req("http://127.0.0.1:8080/x")])).toBe("127.0.0.1");
  });

  test("an IPv6 host gives an empty string", () => {
    expect(firstHost([req("http://[::1]:8080/x")])).toBe("");
  });

  test("a {{variable}} host gives an empty string", () => {
    expect(firstHost([req("{{baseUrl}}/x")])).toBe("");
    expect(firstHost([req("https://{{host}}/x")])).toBe("");
  });

  test("stops at the first non-empty URL even when its host is invalid", () => {
    expect(firstHost([req("{{baseUrl}}/x"), req("https://valid.test/")])).toBe("");
  });

  test("an invalid host inside a folder stops only that folder; the search goes on after it", () => {
    const tree = [folder([req("{{baseUrl}}/x"), req("https://inner.test/")]), req("https://valid.test/")];
    expect(firstHost(tree)).toBe("valid.test");
  });

  test("an unparsable URL gives an empty string", () => {
    expect(firstHost([req("http://")])).toBe("");
  });
});
