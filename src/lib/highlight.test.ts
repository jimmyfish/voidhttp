import { describe, expect, test } from "bun:test";
import { esc, highlightEnv, highlightGraphql, highlightJson, highlightLines, prettyJson, prettyOrSelf } from "./highlight";

/** The only markup the highlighters add: spans with a class, and the <i> around {{ }}. */
const TAG = /<span class="[\w -]+">|<\/span>|<\/?i>/g;
const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Output with our own tags removed must hold no raw < or >, and every & must start an entity esc() writes. */
function expectSafe(html: string) {
  const text = html.replace(TAG, "");
  expect(text).not.toMatch(/[<>]/);
  expect(text.replace(/&(amp|lt|gt);/g, "")).not.toContain("&");
}

/** The characters the output shows, once our tags are taken out and entities decoded. */
const textOf = (html: string) => unesc(html.replace(TAG, ""));

// deterministic pseudo-random strings over characters that matter to the tokenizers
function* fuzz(n: number, seed = 1): Generator<string> {
  const parts = ["<", ">", "&", "&amp;", "&lt;", '"', "'", "`", "/", "//", "/*", "*/", "\\", "{", "}", "{{", "}}", "[", "]", ":", ",", "=", "\n", " ", "  ", "a", "x1", "true", "null", "42", "-1.5e3", "</span>", "<script>", "<!--", "-->", "<![CDATA[", "]]>", "<a href=\"", "?>", "#", "$v", "...", "Type", "ENUM", "query", "return", "&#x41;"];
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), s / 0x7fffffff);
  for (let k = 0; k < n; k++) {
    let out = "";
    const len = 1 + Math.floor(rnd() * 30);
    for (let i = 0; i < len; i++) out += parts[Math.floor(rnd() * parts.length)];
    yield out;
  }
}

describe("esc", () => {
  test("escapes &, < and >, & first", () => {
    expect(esc("<a & b>")).toBe("&lt;a &amp; b&gt;");
    expect(esc("&lt;")).toBe("&amp;lt;");
  });
});

describe("escaping: < > & never reach the HTML raw", () => {
  const hostile = ['{"<img src=x onerror=alert(1)>": "</span><script>alert(1)</script>"}', "// <b>&amp;</b>", "/* <x> */ 1", '"unterminated <', "<!-- <script> -->", "{{<b>}}", "a & b < c > d"];

  test("highlightJson", () => {
    for (const s of [...hostile, ...fuzz(400, 7)]) {
      const html = highlightJson(s);
      expectSafe(html);
      expect(textOf(html)).toBe(s);
    }
  });

  test("highlightGraphql", () => {
    for (const s of [...hostile, ...fuzz(400, 11)]) {
      const html = highlightGraphql(s);
      expectSafe(html);
      expect(textOf(html)).toBe(s);
    }
  });

  test("highlightEnv", () => {
    for (const s of [...hostile, "KEY=<v>&", "export A=<b>", "# <c>", ...fuzz(200, 13)].flatMap((x) => x.split("\n"))) {
      const html = highlightEnv(s);
      expectSafe(html);
      expect(textOf(html)).toBe(s);
    }
  });

  for (const lang of [true, false, "json", "js", "graphql", "xml", "env"] as const) {
    test(`highlightLines ${String(lang)}, with and without {{var}} marking`, () => {
      for (const s of [...hostile, ...fuzz(300, 17)]) {
        for (const known of [undefined, (n: string) => n.length % 2 === 0]) {
          const html = highlightLines(s, lang, 2, known);
          expectSafe(html);
          // markup only, never characters: one .l line per source line, same text
          expect((html.match(/<span class="l( err-line)?">/g) ?? []).length).toBe(s.split("\n").length);
          expect(textOf(html)).toBe(s.replace(/\n/g, ""));
        }
      }
    });
  }
});

describe("highlightJson", () => {
  test("classes keys, strings, numbers, booleans, null and comments", () => {
    expect(highlightJson('{"a": "b", "n": -1.5e3, "t": true, "z": null} // c')).toBe(
      '{<span class="j-key">"a"</span>: <span class="j-str">"b"</span>, <span class="j-key">"n"</span>: <span class="j-num">-1.5e3</span>, <span class="j-key">"t"</span>: <span class="j-bool">true</span>, <span class="j-key">"z"</span>: <span class="j-null">null</span>} <span class="j-com">// c</span>',
    );
  });

  test("an escaped quote stays inside its string", () => {
    expect(highlightJson('"a\\"b"')).toBe('<span class="j-str">"a\\"b"</span>');
  });
});

describe("highlightLines", () => {
  test("wraps leading spaces in .ind and flags the marked line", () => {
    const html = highlightLines('{\n  "a": 1\n}', "json", 2);
    expect(html).toBe(
      '<span class="l">{</span><span class="l err-line"><span class="ind">  </span><span class="j-key">"a"</span>: <span class="j-num">1</span></span><span class="l">}</span>',
    );
  });

  test("JavaScript: keywords, pm, strings, comments and regex literals", () => {
    const html = highlightLines('const re = /a\\/b/g; pm.test("x"); // done', "js");
    expect(html).toContain('<span class="j-kw">const</span>');
    expect(html).toContain('<span class="j-re">/a\\/b/g</span>');
    expect(html).toContain('<span class="j-pm">pm</span>');
    expect(html).toContain('<span class="j-str">"x"</span>');
    expect(html).toContain('<span class="j-com">// done</span>');
  });

  test("JavaScript: a / after a value is division, not a regex", () => {
    const html = highlightLines("a / b / c", "js");
    expect(html).not.toContain("j-re");
  });

  test("JavaScript: a block comment spanning lines is cut per line", () => {
    const html = highlightLines("/* a\nb */ x", "js");
    expect(html).toBe('<span class="l"><span class="j-com">/* a</span></span><span class="l"><span class="j-com">b */</span> x</span>');
  });

  test("XML: tag, attribute and entity", () => {
    const html = highlightLines('<a href="x">&amp;</a>', "xml");
    expect(html).toContain('<span class="j-kw">a</span>');
    expect(html).toContain('<span class="j-key">href</span>');
    expect(html).toContain('<span class="j-str">"x"</span>');
    expect(html).toContain('<span class="j-num">&amp;amp;</span>');
  });

  test("{{vars}} are marked, missing ones flagged; not in comments, and in JS only inside strings", () => {
    const known = (n: string) => n === "host";
    expect(highlightLines('{"u": "{{host}}/{{ id }}"}', "json", undefined, known)).toContain('<span class="ca-var"><i>{{</i>host<i>}}</i></span>/<span class="ca-var is-missing"><i>{{</i> id <i>}}</i></span>');
    expect(highlightLines('// "{{host}}"', "json", undefined, known)).not.toContain("ca-var");
    const js = highlightLines('const a = "{{host}}"; {{host}}', "js", undefined, known);
    expect((js.match(/ca-var/g) ?? []).length).toBe(1);
  });

  test("without `known`, {{vars}} are plain text", () => {
    expect(highlightLines("{{host}}", false)).toBe('<span class="l">{{host}}</span>');
  });
});

describe("highlightGraphql / highlightEnv", () => {
  test("graphql token classes", () => {
    const html = highlightGraphql("query Q($id: ID!) { user(id: $id) { ...F status(is: ACTIVE) } } # c");
    expect(html).toContain('<span class="j-kw">query</span>');
    expect(html).toContain('<span class="g-type">Q</span>');
    expect(html).toContain('<span class="g-var">$id</span>');
    expect(html).toContain('<span class="g-type">ID</span>');
    expect(html).toContain('<span class="g-arg">id</span>');
    expect(html).toContain('<span class="j-p">...</span>');
    expect(html).toContain('<span class="g-enum">ACTIVE</span>');
    expect(html).toContain('<span class="j-com"># c</span>');
  });

  test("env lines", () => {
    expect(highlightEnv("# OFF=1")).toBe('<span class="j-com"># OFF=1</span>');
    expect(highlightEnv("export A = b")).toBe('<span class="j-kw">export </span><span class="j-key">A</span><span class="j-p"> = </span><span class="j-str">b</span>');
    expect(highlightEnv("EMPTY=")).toBe('<span class="j-key">EMPTY</span><span class="j-p">=</span>');
    expect(highlightEnv("not a pair")).toBe("not a pair");
  });
});

describe("prettyJson / prettyOrSelf", () => {
  test("prettyJson re-indents objects and arrays only", () => {
    expect(prettyJson('{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(prettyJson("  [1]")).toBe("[\n  1\n]");
    expect(prettyJson("42")).toBeNull();
    expect(prettyJson('"s"')).toBeNull();
    expect(prettyJson("{bad")).toBeNull();
  });

  test("prettyOrSelf keeps text that does not parse", () => {
    expect(prettyOrSelf("1")).toBe("1");
    expect(prettyOrSelf("{bad")).toBe("{bad");
    expect(prettyOrSelf('{"a":1}')).toBe('{\n  "a": 1\n}');
  });
});
