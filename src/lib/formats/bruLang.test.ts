import { describe, expect, test } from "bun:test";
import { dictBlock, oneLine, parseBru, textBlock, type BruEntry } from "./bruLang";

describe("parseBru", () => {
  test("reads dictionary blocks, with `~` marking a disabled entry", () => {
    const blocks = parseBru("meta {\n  name: Get user\n  seq: 2\n}\n\nheaders {\n  Accept: application/json\n  ~X-Debug: 1\n}\n");
    expect(blocks.map((b) => b.name)).toEqual(["meta", "headers"]);
    expect(blocks[0].entries).toEqual([
      { key: "name", value: "Get user", enabled: true },
      { key: "seq", value: "2", enabled: true },
    ]);
    expect(blocks[1].entries).toEqual([
      { key: "Accept", value: "application/json", enabled: true },
      { key: "X-Debug", value: "1", enabled: false },
    ]);
  });

  test("a value keeps everything after the first colon", () => {
    const [b] = parseBru("get {\n  url: http://localhost:3000/a?b=c:d\n}");
    expect(b.entries[0]).toEqual({ key: "url", value: "http://localhost:3000/a?b=c:d", enabled: true });
  });

  test("reads quoted keys, escapes included", () => {
    const [b] = parseBru('headers {\n  "a:b": 1\n  "say \\"hi\\"": 2\n  ~"~x": 3\n}');
    expect(b.entries).toEqual([
      { key: "a:b", value: "1", enabled: true },
      { key: 'say "hi"', value: "2", enabled: true },
      { key: "~x", value: "3", enabled: false },
    ]);
  });

  test("reads a value over several lines between `'''` markers, dedented", () => {
    const [b] = parseBru("vars {\n  note: '''\n    line one\n      indented\n\n    line three\n  '''\n  after: x\n}");
    expect(b.entries).toEqual([
      { key: "note", value: "line one\n  indented\n\nline three", enabled: true },
      { key: "after", value: "x", enabled: true },
    ]);
  });

  test("reads list blocks, trailing commas dropped", () => {
    const [b] = parseBru("vars:secret [\n  token,\n  ~apiKey\n]");
    expect(b.name).toBe("vars:secret");
    expect(b.entries).toEqual([
      { key: "token", value: "", enabled: true },
      { key: "apiKey", value: "", enabled: false },
    ]);
  });

  test("reads empty blocks written on one line", () => {
    expect(parseBru("headers {}\nvars:secret []\n")).toEqual([
      { name: "headers", text: "", entries: [] },
      { name: "vars:secret", text: "", entries: [] },
    ]);
  });

  test("a text block ends only at a `}` at the start of a line", () => {
    const [b] = parseBru('body:json {\n  {\n    "a": { "b": 1 }\n  }\n}\n\nmeta {\n  name: x\n}');
    expect(b.text).toBe('{\n  "a": { "b": 1 }\n}');
    expect(parseBru('body:json {\n  {\n    "a": { "b": 1 }\n  }\n}\n\nmeta {\n  name: x\n}')[1].entries[0].value).toBe("x");
  });

  test("drops a byte-order mark and reads CRLF line ends", () => {
    const blocks = parseBru("﻿meta {\r\n  name: Win\r\n}\r\n");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].entries).toEqual([{ key: "name", value: "Win", enabled: true }]);
  });

  test("skips lines outside blocks and text with no blocks", () => {
    expect(parseBru("")).toEqual([]);
    expect(parseBru("just some text\nnot: a block")).toEqual([]);
  });

  test("a block with no closing brace takes the rest of the file", () => {
    const [b] = parseBru("headers {\n  a: 1\n  b: 2");
    expect(b.entries.map((e) => e.key)).toEqual(["a", "b"]);
  });

  test("a key with no colon has an empty value", () => {
    const [b] = parseBru("vars {\n  lonely\n}");
    expect(b.entries).toEqual([{ key: "lonely", value: "", enabled: true }]);
  });
});

describe("dictBlock", () => {
  test("writes rows, disabled ones with `~`, and leaves out rows with no key and no value", () => {
    const rows: BruEntry[] = [
      { key: "a", value: "1", enabled: true },
      { key: "", value: "", enabled: true },
      { key: "b", value: "2", enabled: false },
    ];
    expect(dictBlock("headers", rows)).toBe("headers {\n  a: 1\n  ~b: 2\n}");
  });

  test("quotes keys that would not read back as written", () => {
    const out = dictBlock("headers", [
      { key: "a:b", value: "1", enabled: true },
      { key: "~tilde", value: "2", enabled: true },
      { key: '"q', value: "3", enabled: true },
      { key: " padded ", value: "4", enabled: true },
      { key: "", value: "5", enabled: true },
    ]);
    expect(out).toBe('headers {\n  "a:b": 1\n  "~tilde": 2\n  "\\"q": 3\n  " padded ": 4\n  "": 5\n}');
  });

  test("round-trips through parseBru, multi-line values and odd keys included", () => {
    const rows: BruEntry[] = [
      { key: "plain", value: "v", enabled: true },
      { key: "off", value: "x", enabled: false },
      { key: "url", value: "http://h:1/p?q=1", enabled: true },
      { key: "a:b", value: "colon key", enabled: true },
      { key: "~t", value: "tilde key", enabled: false },
      { key: 'with "quotes"', value: "q", enabled: true },
      { key: "multi", value: "line 1\n  line 2\n\nline 4", enabled: true },
      { key: "empty", value: "", enabled: true },
    ];
    const [b] = parseBru(dictBlock("vars", rows));
    expect(b.entries).toEqual(rows);
  });
});

describe("textBlock", () => {
  test("indents each non-blank line by two spaces", () => {
    expect(textBlock("docs", "a\n\nb")).toBe("docs {\n  a\n\n  b\n}");
  });

  test("round-trips through parseBru, a closing brace at column 0 inside the text included", () => {
    const text = '{\n  "a": [1, 2],\n  "b": {}\n}\n\n}\nend';
    const [b] = parseBru(textBlock("body:json", text) + "\n\nmeta {\n  name: n\n}");
    expect(b.text).toBe(text);
  });
});

test("oneLine turns line breaks into spaces", () => {
  expect(oneLine("a\nb\r\nc")).toBe("a b c");
});
