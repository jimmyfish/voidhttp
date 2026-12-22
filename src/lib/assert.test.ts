import { describe, expect, test } from "bun:test";
import type { Assertion, AssertRule, AssertTarget, HttpResponse } from "../types";
import { assertionAsPmTest, assertionsAsScript, assertName, checkAssertions, normalPath, pathAsJs, saneAssertions, show } from "./assert";

const res = (partial: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 200,
  statusText: "OK",
  httpVersion: "HTTP/1.1",
  url: "https://api.test/x",
  headers: [
    { key: "Content-Type", value: "application/json" },
    { key: "X-Rate", value: "212" },
    { key: "Set-Cookie", value: "a=1" },
    { key: "set-cookie", value: "b=2" },
  ],
  body: JSON.stringify({ id: "cus_123", count: 3, ok: true, none: null, items: [{ n: 1 }, { n: 2 }], tags: ["a", "b"], price: "200", obj: { a: 1, b: 2 } }),
  bodyEncoding: "utf8",
  size: 120,
  elapsedMs: 184,
  ...partial,
});

const row = (target: AssertTarget, rule: AssertRule, value = "", path = "", enabled = true): Assertion => ({ id: `${target}-${rule}-${path}-${value}`, enabled, target, path, rule, value });

/** One row checked against `r`: the Tests entry. */
const check = (a: Assertion, r = res(), scope = new Map<string, string>()) => checkAssertions([a], r, scope)[0];
const passes = (a: Assertion, r?: HttpResponse) => check(a, r).passed;

describe("rules", () => {
  test("eq / neq on status, with JSON-or-text comparison", () => {
    expect(passes(row("status", "eq", "200"))).toBe(true);
    expect(passes(row("status", "eq", "201"))).toBe(false);
    expect(passes(row("status", "neq", "201"))).toBe(true);
    expect(passes(row("status", "neq", "200"))).toBe(false);
    // a header's text equals an expected number
    expect(passes(row("header", "eq", "212", "x-rate"))).toBe(true);
    // a body string "200" equals an expected 200
    expect(passes(row("body", "eq", "200", "$.price"))).toBe(true);
    expect(passes(row("body", "eq", '"cus_123"', "$.id"))).toBe(true);
    expect(passes(row("body", "eq", "cus_123", "id"))).toBe(true);
  });

  test("eq compares objects and arrays deeply", () => {
    expect(passes(row("body", "eq", '{"b":2,"a":1}', "$.obj"))).toBe(true);
    expect(passes(row("body", "eq", '{"a":1}', "$.obj"))).toBe(false);
    expect(passes(row("body", "eq", '["a","b"]', "$.tags"))).toBe(true);
    expect(passes(row("body", "eq", '["b","a"]', "$.tags"))).toBe(false);
  });

  test("gt / gte / lt / lte", () => {
    expect(passes(row("time", "lt", "200"))).toBe(true);
    expect(passes(row("time", "gt", "184"))).toBe(false);
    expect(passes(row("time", "gte", "184"))).toBe(true);
    expect(passes(row("time", "lte", "183"))).toBe(false);
    // a numeric string reads as a number
    expect(passes(row("body", "gt", "100", "$.price"))).toBe(true);
    expect(check(row("time", "gt", "abc")).error).toBe('"abc" is not a number');
    expect(check(row("body", "gt", "1", "$.id")).error).toContain("expected a number");
  });

  test("in / notIn take a JSON array or a comma list", () => {
    expect(passes(row("status", "in", "[200, 201]"))).toBe(true);
    expect(passes(row("status", "in", "200,201"))).toBe(true);
    expect(passes(row("status", "in", "201, 204"))).toBe(false);
    expect(passes(row("status", "notIn", "500,502"))).toBe(true);
    expect(passes(row("status", "notIn", "[200]"))).toBe(false);
  });

  test("contains / notContains on text, lists and objects", () => {
    expect(passes(row("header", "contains", "json", "content-type"))).toBe(true);
    expect(passes(row("body", "contains", "a", "$.tags"))).toBe(true);
    expect(passes(row("body", "contains", "z", "$.tags"))).toBe(false);
    expect(passes(row("body", "contains", "a", "$.obj"))).toBe(true); // object: has the key
    expect(passes(row("body", "notContains", "c", "$.obj"))).toBe(true);
    expect(check(row("body", "contains", "1", "$.count")).error).toContain("expected text, a list or an object");
  });

  test("exists / notExists", () => {
    expect(passes(row("header", "exists", "", "content-type"))).toBe(true);
    expect(passes(row("header", "exists", "", "x-missing"))).toBe(false);
    expect(passes(row("header", "notExists", "", "x-missing"))).toBe(true);
    expect(passes(row("body", "exists", "", "$.none"))).toBe(true); // null is there
    expect(passes(row("body", "notExists", "", "$.nope"))).toBe(true);
    expect(check(row("body", "exists", "", "$.nope")).actual).toBe("missing");
  });

  test("any other rule on a missing value fails and says so", () => {
    const t = check(row("header", "eq", "x", "x-missing"));
    expect(t.passed).toBe(false);
    expect(t.error).toContain("there is no x-missing header");
  });

  test("type", () => {
    expect(passes(row("body", "type", "string", "$.id"))).toBe(true);
    expect(passes(row("body", "type", "number", "$.count"))).toBe(true);
    expect(passes(row("body", "type", "boolean", "$.ok"))).toBe(true);
    expect(passes(row("body", "type", "null", "$.none"))).toBe(true);
    expect(passes(row("body", "type", "Array", "$.tags"))).toBe(true);
    expect(passes(row("body", "type", "object", "$.obj"))).toBe(true);
    expect(passes(row("body", "type", "object", "$.tags"))).toBe(false);
    expect(check(row("body", "type", "integer", "$.count")).error).toContain("unknown type");
  });

  test("length", () => {
    expect(passes(row("body", "length", "2", "$.tags"))).toBe(true);
    expect(passes(row("body", "length", "7", "$.id"))).toBe(true);
    expect(passes(row("body", "length", "2", "$.obj"))).toBe(true);
    expect(passes(row("body", "length", "3", "$.tags"))).toBe(false);
    expect(check(row("body", "length", "1", "$.count")).error).toContain("expected text, a list or an object");
    expect(check(row("body", "length", "x", "$.tags")).error).toContain("is not a number");
  });

  test("matches: plain pattern or /re/flags; a bad pattern fails with a message", () => {
    expect(passes(row("body", "matches", "^cus_", "$.id"))).toBe(true);
    expect(passes(row("body", "matches", "/^CUS_/i", "$.id"))).toBe(true);
    expect(passes(row("body", "matches", "/^CUS_/", "$.id"))).toBe(false);
    // g and y are dropped so .test has no lastIndex state
    expect(passes(row("body", "matches", "/cus/g", "$.id"))).toBe(true);
    expect(check(row("body", "matches", "(", "$.id")).error).toContain("bad pattern");
  });
});

describe("targets", () => {
  test("header values of the same name join with a comma, case-insensitively", () => {
    expect(check(row("header", "eq", "a=1, b=2", "SET-COOKIE")).passed).toBe(true);
  });

  test("a header row with no name is an error", () => {
    expect(check(row("header", "exists", "", "  ")).error).toBe("no header name");
  });

  test("the whole body: JSON when it parses, text otherwise", () => {
    expect(passes(row("body", "contains", "id", ""))).toBe(true);
    const text = res({ body: "hello world", headers: [] });
    expect(passes(row("body", "contains", "world", ""), text)).toBe(true);
    expect(passes(row("body", "matches", "^hello", "$"), text)).toBe(true);
  });

  test("a path into a non-JSON or binary body is an error", () => {
    expect(check(row("body", "eq", "1", "$.a"), res({ body: "nope" })).error).toBe("the body is not JSON");
    expect(check(row("body", "eq", "1", "$.a"), res({ bodyEncoding: "base64" })).error).toBe("the body is binary");
    expect(check(row("body", "eq", "1", ""), res({ bodyEncoding: "base64" })).error).toBe("the body is binary");
  });

  test("a bad JSONPath is reported, not thrown", () => {
    const t = check(row("body", "eq", "1", "$.[[["));
    expect(t.passed).toBe(false);
    expect(t.error).toStartWith("bad path:");
  });

  test("a wildcard path compares the list of hits", () => {
    expect(passes(row("body", "eq", "[1,2]", "$.items[*].n"))).toBe(true);
  });

  test("statusText and size", () => {
    expect(passes(row("statusText", "eq", "OK"))).toBe(true);
    expect(passes(row("size", "lt", "1000"))).toBe(true);
    expect(check(row("statusText", "eq", "x"), res({ statusText: "" })).actual).toBe("(none)");
  });
});

describe("checkAssertions", () => {
  test("skips disabled rows and keeps order", () => {
    const rows = [row("status", "eq", "200"), row("status", "eq", "500", "", false), row("time", "lt", "1")];
    const out = checkAssertions(rows, res(), new Map());
    expect(out.map((t) => t.passed)).toEqual([true, false]);
    expect(out[0].assert).toBe(rows[0].id);
    expect(out[1].assert).toBe(rows[2].id);
  });

  test("{{variables}} resolve, and the error names the variable", () => {
    const scope = new Map([["code", "200"], ["cur", "IDR"]]);
    expect(check(row("status", "eq", "{{code}}"), res(), scope).passed).toBe(true);
    const t = check(row("body", "eq", "{{cur}}", "$.id"), res(), scope);
    expect(t.passed).toBe(false);
    expect(t.error).toContain("({{cur}})");
  });

  test("reports what the response had", () => {
    expect(check(row("time", "lt", "1")).actual).toBe("184 ms");
    expect(check(row("body", "eq", "1", "$.id")).actual).toBe('"cus_123"');
  });
});

describe("helpers", () => {
  test("normalPath", () => {
    expect(normalPath("")).toBe("$");
    expect(normalPath(" $ ")).toBe("$");
    expect(normalPath("a.b")).toBe("$.a.b");
    expect(normalPath("[0].a")).toBe("$[0].a");
    expect(normalPath("$.x")).toBe("$.x");
  });

  test("show truncates long values and names undefined", () => {
    expect(show(undefined)).toBe("nothing");
    expect(show("x")).toBe('"x"');
    expect(show([1, 2])).toBe("[1,2]");
    const long = show("y".repeat(200));
    expect(long.length).toBe(80);
    expect(long.endsWith("…")).toBe(true);
  });

  test("assertName", () => {
    expect(assertName(row("status", "eq", "200"))).toBe("Status code equals `200`");
    expect(assertName(row("time", "lt", "500"))).toBe("Response time less than `500 ms`");
    expect(assertName(row("header", "exists", "", "X-Id"))).toBe("Header `X-Id` exists");
    expect(assertName(row("body", "eq", "1", "$.a"))).toBe("`$.a` equals `1`");
    expect(assertName(row("body", "type", "object", ""))).toBe("Body is type `object`");
  });

  test("saneAssertions keeps well-formed rows with fresh ids and stringified values", () => {
    const out = saneAssertions([
      { id: "old", target: "status", rule: "eq", value: 200 },
      { target: "body", rule: "exists", path: "$.a", enabled: false },
      { target: "bogus", rule: "eq" },
      { target: "status", rule: "bogus" },
      null,
      "x",
    ]);
    expect(out).toHaveLength(2);
    expect(out![0].id).not.toBe("old");
    expect(out![0].value).toBe("200");
    expect(out![0].enabled).toBe(true);
    expect(out![1]).toMatchObject({ target: "body", rule: "exists", path: "$.a", enabled: false, value: "" });
    expect(saneAssertions([{ target: "nope" }])).toBeUndefined();
    expect(saneAssertions("nope")).toBeUndefined();
  });
});

describe("as pm.test", () => {
  test("pathAsJs turns simple paths into optional access, and gives up on filters and wildcards", () => {
    expect(pathAsJs("$")).toBe("");
    expect(pathAsJs("$.a.b[0]")).toBe("?.a?.b?.[0]");
    expect(pathAsJs("a[-1]")).toBe("?.a?.at(-1)");
    expect(pathAsJs("$['x-y']")).toBe('?.["x-y"]');
    expect(pathAsJs("$.a[*]")).toBeNull();
    expect(pathAsJs("$..a")).toBeNull();
    expect(pathAsJs("$.a[?(@.b)]")).toBeNull();
  });

  test("one line per rule, with the right chai form", () => {
    expect(assertionAsPmTest(row("status", "eq", "200"))).toBe('pm.test("Status code equals 200", () => pm.expect(pm.response.code).to.eql(200));');
    expect(assertionAsPmTest(row("header", "contains", "json", "Content-Type"))).toBe('pm.test("Header Content-Type contains json", () => pm.expect(pm.response.headers.get("Content-Type")).to.include("json"));');
    expect(assertionAsPmTest(row("body", "type", "array", "$.tags"))).toContain('pm.response.json()?.tags).to.be.an("array")');
    expect(assertionAsPmTest(row("body", "type", "null", "$.none"))).toContain(".to.be.null");
    expect(assertionAsPmTest(row("body", "matches", "/^a/i", "$.id"))).toContain(".to.match(/^a/i)");
    expect(assertionAsPmTest(row("status", "in", "200,201"))).toContain(".to.be.oneOf([200,201])");
    expect(assertionAsPmTest(row("body", "exists", "", ""))).toContain("pm.expect(pm.response.text()).to.not.be.undefined");
  });

  test("a variable is replaced at run time", () => {
    expect(assertionAsPmTest(row("status", "eq", "{{code}}"))).toContain('pm.variables.replaceIn("{{code}}")');
  });

  test("a disabled row is commented out; a wildcard path is left out with a note", () => {
    expect(assertionAsPmTest(row("status", "eq", "200", "", false))).toStartWith("// pm.test(");
    expect(assertionAsPmTest(row("body", "eq", "1", "$.items[*].n"))).toStartWith("// Assert row left out:");
  });

  test("a name with quotes stays a valid string literal", () => {
    const line = assertionAsPmTest(row("body", "eq", '"a"', '$["x\\"y"]'));
    expect(() => new Function("pm", line)).not.toThrow();
  });

  test("assertionsAsScript", () => {
    expect(assertionsAsScript(undefined)).toBe("");
    expect(assertionsAsScript([])).toBe("");
    expect(assertionsAsScript([row("status", "eq", "200")]).split("\n")).toHaveLength(2);
  });
});
