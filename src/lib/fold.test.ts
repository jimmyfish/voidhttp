import { describe, expect, test } from "bun:test";
import { foldRanges, foldView, mapEdit, shiftFolds, shownFolds, toReal, toView } from "./fold";

const SRC = JSON.stringify({ a: 1, b: { c: 2, d: [1, 2] }, e: 3 }, null, 2);
const lines = SRC.split("\n");
// 0 {  1 "a": 1,  2 "b": {  3 "c": 2,  4 "d": [  5 1,  6 2  7 ]  8 },  9 "e": 3  10 }

describe("foldRanges", () => {
  test("finds each multi-line object and array, labelled by what it holds", () => {
    const r = foldRanges(lines, true);
    expect([...r.keys()]).toEqual([0, 2, 4]);
    expect(r.get(0)).toEqual({ start: 0, end: 10, label: "3 keys" });
    expect(r.get(2)).toEqual({ start: 2, end: 8, label: "2 keys" });
    expect(r.get(4)).toEqual({ start: 4, end: 7, label: "2 items" });
  });

  test("an array of objects counts the objects, not their closers", () => {
    const l = JSON.stringify([{ x: 1 }, { y: 2 }], null, 2).split("\n");
    expect(foldRanges(l, true).get(0)?.label).toBe("2 items");
  });

  test("skips commented-out blocks and labels code by lines", () => {
    const l = ["// {", '//   "a": 1', "// }", "function f() {", "  a();", "  b();", "}"];
    const r = foldRanges(l, false);
    expect([...r.keys()]).toEqual([3]);
    expect(r.get(3)?.label).toBe("2 lines");
  });
});

describe("folded text", () => {
  const ranges = foldRanges(lines, true);
  const v = foldView(SRC, shownFolds(ranges, [2]));

  test("the closed block reads as one line: opening, label, closer", () => {
    expect(v.text.split("\n")).toEqual(["{", '  "a": 1,', '  "b": { 2 keys },', '  "e": 3', "}"]);
  });

  test("a block inside a closed one is left out", () => {
    expect(shownFolds(ranges, [4, 2]).map((f) => f.start)).toEqual([2]);
  });

  test("places map both ways around the label", () => {
    const after = v.text.indexOf('"e"');
    expect(SRC.slice(toReal(v.segs, after)!, toReal(v.segs, after)! + 3)).toBe('"e"');
    expect(toView(v.segs, SRC.indexOf('"e"'))).toBe(after);
    expect(toReal(v.segs, v.text.indexOf("2 keys"))).toBeNull();
  });

  test("an edit outside the label lands on the real text", () => {
    const next = v.text.replace('"e": 3', '"e": 4');
    const m = mapEdit(v.segs, v.text, next);
    if ("open" in m) throw new Error("opened");
    expect(SRC.slice(0, m.from) + m.text + SRC.slice(m.to)).toBe(SRC.replace('"e": 3', '"e": 4'));
  });

  test("an edit into the label opens the block instead", () => {
    const at = v.text.indexOf("keys");
    expect(mapEdit(v.segs, v.text, v.text.slice(0, at) + "x" + v.text.slice(at))).toEqual({ open: [2] });
  });

  test("deleting the whole closed block takes its inside with it", () => {
    const from = v.text.indexOf('  "b"');
    const to = v.text.indexOf('  "e"');
    const m = mapEdit(v.segs, v.text, v.text.slice(0, from) + v.text.slice(to));
    if ("open" in m) throw new Error("opened");
    expect(JSON.parse(SRC.slice(0, m.from) + m.text + SRC.slice(m.to))).toEqual({ a: 1, e: 3 });
  });
});

describe("shiftFolds", () => {
  test("a line added above moves a closed block down; one inside its bracket drops it", () => {
    const at = SRC.indexOf('  "a"');
    expect(shiftFolds(SRC, [2], at, at, '  "z": 0,\n')).toEqual([3]);
    const br = SRC.indexOf("{", SRC.indexOf('"b"'));
    expect(shiftFolds(SRC, [2], br, br + 1, "")).toEqual([]);
  });
});
