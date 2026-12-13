import { describe, expect, test } from "bun:test";
import type { HttpResponse, RunResult, RunState } from "../types";
import { exportFileName, runToHtml, runToJson, runToJUnit } from "./runnerExport";

const BODY_MARK = "BODY-MARK-7f3a";

const response = (body: string): HttpResponse => ({
  status: 200,
  statusText: "OK",
  httpVersion: "HTTP/1.1",
  url: "https://api.test/x",
  headers: [{ key: "content-type", value: "text/html" }],
  body,
  bodyEncoding: "utf8",
  size: body.length,
  elapsedMs: 10,
});

const result = (iteration: number, nodeId: string, partial: Partial<RunResult> = {}): RunResult => ({
  iteration,
  nodeId,
  name: nodeId,
  method: "GET",
  folder: "",
  url: `https://api.test/${nodeId}`,
  status: 200,
  statusText: "OK",
  elapsedMs: 10,
  size: 20,
  tests: [],
  logs: [],
  passed: true,
  ...partial,
});

const NASTY_NAME = `Pay <b>&</b> "quoted" 'single'`;
const FAIL_MSG = `AssertionError: expected 'EUR' <to> deeply equal & "IDR"`;

/**
 * Two iterations of two requests:
 *   it 1: nasty-named request passes (test with a nasty name), "Users" fails one test
 *   it 2: nasty-named request errors, "Users" passes
 * Every result keeps a body holding BODY_MARK and a <script> tag.
 */
function fixture(): RunState {
  const body = `<html><script>alert("${BODY_MARK}")</script></html>`;
  const results = [
    result(1, "pay", { name: NASTY_NAME, folder: "Money & <Co>", tests: [{ name: `status <200> & "ok"`, passed: true }], response: response(body) }),
    result(1, "users", { name: "Users", tests: [{ name: "currency", passed: false, error: FAIL_MSG }], passed: false, response: response(body) }),
    result(2, "pay", { name: NASTY_NAME, status: undefined, statusText: undefined, error: "Connection refused <ECONNREFUSED>", passed: false }),
    result(2, "users", { name: "Users", tests: [{ name: "currency", passed: true }], response: response(body) }),
  ];
  return {
    id: "run1",
    status: "done",
    startedAt: Date.UTC(2026, 11, 13, 9, 0, 0),
    endedAt: Date.UTC(2026, 11, 13, 9, 0, 1),
    plan: results.map((r) => ({ iteration: r.iteration, nodeId: r.nodeId })),
    iterations: 2,
    envName: "Dev",
    keepBodies: true,
    results,
  };
}

/** XML text with its entities read back. */
const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/**
 * A tiny well-formedness check: tags nest and close in order, attribute values are quoted,
 * and every & starts an entity. CDATA, comments, the prolog and a doctype are skipped.
 * Returns the problem, or null when the text is well formed.
 */
function xmlProblem(xml: string): string | null {
  let s = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(s)) return "bare &";
  const stack: string[] = [];
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(s))) {
    // text between two tags must hold no stray < (a bare > is legal XML)
    const text = s.slice(last, m.index);
    if (/</.test(text)) return `stray markup in text: ${JSON.stringify(text.slice(0, 40))}`;
    last = tag.lastIndex;
    const [, close, name, , selfClose] = m;
    if (close) {
      if (stack.pop() !== name) return `unbalanced </${name}>`;
    } else if (!selfClose) stack.push(name);
  }
  if (/</.test(s.slice(last))) return "stray markup after the last tag";
  if (stack.length) return `unclosed <${stack.join("> <")}>`;
  s = s.trim();
  return s.length ? null : "empty";
}

/** Each element named `name`, with its attributes. */
function elements(xml: string, name: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const re = new RegExp(`<${name}((?:\\s+[\\w:.-]+\\s*=\\s*(?:"[^"]*"|'[^']*'))*)\\s*/?>`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = a[2] ?? a[3];
    out.push(attrs);
  }
  return out;
}

describe("xmlProblem (the test's own checker)", () => {
  test("catches what it should", () => {
    expect(xmlProblem('<?xml version="1.0"?><a x="1"><b/>t &amp; u</a>')).toBeNull();
    expect(xmlProblem("<a><b></a></b>")).not.toBeNull();
    expect(xmlProblem("<a>x & y</a>")).not.toBeNull();
    expect(xmlProblem("<a>x < y</a>")).not.toBeNull();
    expect(xmlProblem("<a><![CDATA[x < & y]]></a>")).toBeNull();
  });
});

describe("runToJUnit", () => {
  const xml = runToJUnit(fixture(), "trx-service");

  test("is well formed", () => {
    expect(xmlProblem(xml)).toBeNull();
  });

  test("one testsuite per iteration, inside testsuites", () => {
    expect(elements(xml, "testsuites")).toHaveLength(1);
    expect(elements(xml, "testsuite")).toHaveLength(2);
  });

  test("tests and failures add up across the suites", () => {
    const suites = elements(xml, "testsuite");
    const sum = (k: string) => suites.reduce((n, s) => n + Number(s[k] ?? 0), 0);
    // contract: one testcase per result; a send error may count as an error rather than a failure
    expect(sum("tests")).toBe(4);
    expect(sum("failures") + sum("errors")).toBe(2);
    expect(elements(xml, "testcase")).toHaveLength(4);
    expect(elements(xml, "failure").length + elements(xml, "error").length).toBeGreaterThanOrEqual(2);
  });

  test("names and messages are escaped", () => {
    expect(xml).not.toContain(NASTY_NAME);
    expect(xml).toContain("Pay &lt;b");
    expect(xml).not.toContain("<to>");
    expect(xml).not.toContain("<ECONNREFUSED>");
    // a message may sit in an attribute or text (escaped) or in CDATA (as is): either way it reads back whole
    expect(decodeXml(xml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))).toContain(FAIL_MSG);
  });

  test("a testcase's name decodes back to the request's name", () => {
    const names = elements(xml, "testcase").map((t) => decodeXml(t.name));
    expect(names.some((n) => n.includes(NASTY_NAME))).toBe(true);
    expect(names.some((n) => n.includes("Users"))).toBe(true);
  });

  test("a run with no results is still well formed", () => {
    const empty = runToJUnit({ ...fixture(), results: [], plan: [], iterations: 1 }, "Shop & <Co>");
    expect(xmlProblem(empty)).toBeNull();
    expect(empty).not.toContain("Shop & <Co>");
  });
});

describe("runToHtml", () => {
  const html = runToHtml(fixture(), `trx <script>alert(1)</script>`);

  test("holds no script tag, even with <script> in names, target and bodies", () => {
    expect(/<script/i.test(html)).toBe(false);
  });

  test("escapes what it shows", () => {
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain(NASTY_NAME);
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("<to>");
    expect(html).not.toContain("<ECONNREFUSED>");
  });

  test("is a self-contained page: inline style, nothing loaded from elsewhere", () => {
    expect(html).toMatch(/^\s*<!doctype html>/i);
    expect(html).toContain("<style");
    expect(/<link[^>]+stylesheet/i.test(html)).toBe(false);
    expect(/\ssrc\s*=\s*["']?https?:/i.test(html)).toBe(false);
    // no inline event handlers either
    expect(/<[^>]+\son[a-z]+\s*=/i.test(html)).toBe(false);
  });

  test("names every request; a folder name is never shown raw", () => {
    expect(html).toContain("Users");
    expect(html).not.toContain("Money & <Co>");
  });
});

describe("runToJson", () => {
  const text = runToJson(fixture(), "trx-service");
  const parsed = JSON.parse(text);

  test("is pretty JSON", () => {
    expect(text).toContain("\n  ");
  });

  test("leaves the response bodies out", () => {
    expect(text).not.toContain(BODY_MARK);
  });

  test("keeps every result and a summary", () => {
    expect(text).toContain(NASTY_NAME.replace(/"/g, '\\"'));
    expect(text).toContain("Connection refused <ECONNREFUSED>");
    // contract: the summary sits under `summary` with runSummary's fields; results stay a list under `results`
    expect(parsed.summary).toMatchObject({ passed: 2, failed: 2, notSent: 0 });
    expect(parsed.results).toHaveLength(4);
    expect(parsed.results.map((r: RunResult) => [r.iteration, r.nodeId])).toEqual([
      [1, "pay"],
      [1, "users"],
      [2, "pay"],
      [2, "users"],
    ]);
  });
});

describe("exportFileName", () => {
  // noon local time: the date is the same whichever zone the test runs in
  const at = new Date(2026, 11, 13, 12, 0, 0);

  test("<target>-run-<yyyy-mm-dd>.<ext>", () => {
    expect(exportFileName("trx-service", "xml", at)).toBe("trx-service-run-2026-12-13.xml");
    expect(exportFileName("trx-service", "html", at)).toBe("trx-service-run-2026-12-13.html");
    expect(exportFileName("trx-service", "json", at)).toBe("trx-service-run-2026-12-13.json");
  });

  test("a slash in the target becomes a dash", () => {
    expect(exportFileName("shop/users", "json", at)).toBe("shop-users-run-2026-12-13.json");
    expect(exportFileName("a/b/c", "xml", at)).not.toContain("/");
  });

  test("single-digit months and days are padded", () => {
    expect(exportFileName("x", "xml", new Date(2027, 0, 5, 12))).toBe("x-run-2027-01-05.xml");
  });

  test("without a date it uses today", () => {
    expect(exportFileName("x", "json")).toMatch(/^x-run-\d{4}-\d{2}-\d{2}\.json$/);
  });
});
