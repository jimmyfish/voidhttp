import { describe, expect, test } from "bun:test";
import { pairEdit } from "./indent";

describe("pairEdit", () => {
  test("an opener at the end puts its closer after the caret", () => {
    expect(pairEdit("", 0, 0, "{", "json")).toEqual({ from: 0, to: 0, text: "{}", caret: 1 });
    expect(pairEdit("a = ", 4, 4, "[", "js")).toEqual({ from: 4, to: 4, text: "[]", caret: 5 });
    expect(pairEdit("query ", 6, 6, "(", "graphql")).toEqual({ from: 6, to: 6, text: "()", caret: 7 });
  });

  test("an opener pairs before whitespace, a closer or `,;:`, and not before other text", () => {
    expect(pairEdit(" x", 0, 0, "(", "js")).not.toBeNull();
    expect(pairEdit("]", 0, 0, "(", "js")).not.toBeNull();
    for (const next of [",", ";", ":"]) expect(pairEdit(next, 0, 0, "(", "js")).not.toBeNull();
    expect(pairEdit("x", 0, 0, "(", "js")).toBeNull();
  });

  test("a bracket over a selection types normally, so the selection is replaced", () => {
    for (const key of ["(", "[", "{", ")", "]", "}"]) expect(pairEdit("abc", 0, 3, key, "js")).toBeNull();
    expect(pairEdit('{"a": 1}', 1, 4, "{", "json")).toBeNull();
  });

  test("a quote over a selection wraps it, caret after the closing quote's text", () => {
    expect(pairEdit("abc", 0, 3, '"', "json")).toEqual({ from: 0, to: 3, text: '"abc"', caret: 4 });
    expect(pairEdit("x abc y", 2, 5, "'", "js")).toEqual({ from: 2, to: 5, text: "'abc'", caret: 6 });
    expect(pairEdit("abc", 0, 3, "`", "js")).toEqual({ from: 0, to: 3, text: "`abc`", caret: 4 });
  });

  test("JSON and GraphQL pair only double quotes", () => {
    expect(pairEdit("abc", 0, 3, "'", "json")).toBeNull();
    expect(pairEdit("", 0, 0, "'", "json")).toBeNull();
    expect(pairEdit("", 0, 0, "`", "graphql")).toBeNull();
    expect(pairEdit("", 0, 0, '"', "graphql")).toEqual({ from: 0, to: 0, text: '""', caret: 1 });
  });

  test("typing the closer or quote already next steps over it", () => {
    expect(pairEdit("()", 1, 1, ")", "js")).toEqual({ from: 1, to: 1, text: "", caret: 2 });
    expect(pairEdit('""', 1, 1, '"', "json")).toEqual({ from: 1, to: 1, text: "", caret: 2 });
  });

  test("a closer with nothing to step over types normally", () => {
    expect(pairEdit("(", 1, 1, ")", "js")).toBeNull();
  });

  test("a quote right after a letter, a backslash or the same quote does not pair", () => {
    expect(pairEdit("don", 3, 3, "'", "js")).toBeNull();
    expect(pairEdit("\\", 1, 1, '"', "json")).toBeNull();
    expect(pairEdit("''", 2, 2, "'", "js")).toBeNull();
  });

  test("other languages and other keys are left alone", () => {
    expect(pairEdit("", 0, 0, "{", "xml")).toBeNull();
    expect(pairEdit("", 0, 0, "(", "plain")).toBeNull();
    expect(pairEdit("", 0, 0, "a", "js")).toBeNull();
    expect(pairEdit("", 0, 0, "<", "js")).toBeNull();
  });
});
