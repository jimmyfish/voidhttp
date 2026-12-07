import { describe, expect, test } from "bun:test";
import { alignKeys, blocks, diffLines, diffPairs, type DiffOp, tokens, wordMarks } from "./diff";

const L = (s: string) => (s ? s.split("") : []);
const sideA = (ops: DiffOp[]) => ops.filter((o) => o.t !== "+").map((o) => o.text);
const sideB = (ops: DiffOp[]) => ops.filter((o) => o.t !== "-").map((o) => o.text);
const edits = (ops: DiffOp[]) => ops.filter((o) => o.t !== "=").length;
const compact = (ops: DiffOp[]) => ops.map((o) => `${o.t}${o.text}`).join(" ");

/** Shortest edit script length by LCS: n + m - 2·LCS. */
function minEdits(a: string[], b: string[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  return a.length + b.length - 2 * dp[0][0];
}

/** A small deterministic PRNG so failures reproduce. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("diffLines", () => {
  test("equal inputs are all context", () => {
    const ops = diffLines(["a", "b"], ["a", "b"]);
    expect(ops).toEqual([
      { t: "=", text: "a", a: 0, b: 0 },
      { t: "=", text: "b", a: 1, b: 1 },
    ]);
  });

  test("empty sides", () => {
    expect(diffLines([], [])).toEqual([]);
    expect(diffLines([], ["x", "y"])).toEqual([
      { t: "+", text: "x", b: 0 },
      { t: "+", text: "y", b: 1 },
    ]);
    expect(diffLines(["x"], [])).toEqual([{ t: "-", text: "x", a: 0 }]);
  });

  test("a changed line in the middle keeps the head and tail as context", () => {
    const ops = diffLines(["a", "b", "c"], ["a", "x", "c"]);
    expect(ops[0]).toEqual({ t: "=", text: "a", a: 0, b: 0 });
    expect(ops[ops.length - 1]).toEqual({ t: "=", text: "c", a: 2, b: 2 });
    expect(ops.slice(1, -1).map((o) => o.t).sort()).toEqual(["+", "-"]);
    expect(ops.find((o) => o.t === "-")).toEqual({ t: "-", text: "b", a: 1 });
    expect(ops.find((o) => o.t === "+")).toEqual({ t: "+", text: "x", b: 1 });
  });

  test("an insertion and a deletion", () => {
    expect(compact(diffLines(L("abc"), L("abxc")))).toBe("=a =b +x =c");
    expect(compact(diffLines(L("abxc"), L("abc")))).toBe("=a =b -x =c");
  });

  test("the classic Myers example finds a 5-edit script", () => {
    const ops = diffLines(L("ABCABBA"), L("CBABAC"));
    expect(edits(ops)).toBe(5);
    expect(sideA(ops).join("")).toBe("ABCABBA");
    expect(sideB(ops).join("")).toBe("CBABAC");
  });

  test("random inputs: both sides rebuild, indexes count up, and the script is minimal", () => {
    const r = rng(42);
    for (let n = 0; n < 300; n++) {
      const a = Array.from({ length: Math.floor(r() * 12) }, () => "abc"[Math.floor(r() * 3)]);
      const b = Array.from({ length: Math.floor(r() * 12) }, () => "abc"[Math.floor(r() * 3)]);
      const ops = diffLines(a, b);
      expect(sideA(ops)).toEqual(a);
      expect(sideB(ops)).toEqual(b);
      expect(ops.filter((o) => o.t !== "+").map((o) => o.a)).toEqual(a.map((_, i) => i));
      expect(ops.filter((o) => o.t !== "-").map((o) => o.b)).toEqual(b.map((_, i) => i));
      expect(edits(ops)).toBe(minEdits(a, b));
    }
  });

  test("past 2000 differing lines both sides show as wholly replaced", () => {
    const a = Array.from({ length: 1100 }, (_, i) => `a${i}`);
    const b = Array.from({ length: 1100 }, (_, i) => `b${i}`);
    const ops = diffLines(["same", ...a, "end"], ["same", ...b, "end"]);
    expect(ops[0]).toEqual({ t: "=", text: "same", a: 0, b: 0 });
    expect(ops[ops.length - 1]).toEqual({ t: "=", text: "end", a: 1101, b: 1101 });
    const mid = ops.slice(1, -1);
    expect(mid.slice(0, 1100).every((o) => o.t === "-")).toBe(true);
    expect(mid.slice(1100).every((o) => o.t === "+")).toBe(true);
    expect(mid[0]).toEqual({ t: "-", text: "a0", a: 1 });
    expect(mid[1100]).toEqual({ t: "+", text: "b0", b: 1 });
  });
});

describe("alignKeys", () => {
  const keys = (v: unknown) => JSON.stringify(v);

  test("puts a's keys in b's order at every level", () => {
    const a = { z: 1, y: { q: 1, p: 2 }, x: [{ n: 1, m: 2 }] };
    const b = { x: [{ m: 0, n: 0 }], y: { p: 0, q: 0 }, z: 0 };
    expect(keys(alignKeys(a, b))).toBe(keys({ x: [{ m: 2, n: 1 }], y: { p: 2, q: 1 }, z: 1 }));
  });

  test("a key only a has stays right after the key it followed", () => {
    const a = { b: 1, a: 2, c: 3 };
    expect(Object.keys(alignKeys(a, { a: 0, b: 0 }) as object)).toEqual(["a", "c", "b"]);
    expect(Object.keys(alignKeys({ only: 1, a: 2 }, { a: 0 }) as object)).toEqual(["only", "a"]);
  });

  test("values are kept, only order changes", () => {
    const a = { b: [1, { d: 2, c: 3 }], a: null };
    const out = alignKeys(a, { a: 1, b: [0, { c: 0, d: 0 }] });
    expect(out).toEqual(a);
    expect(keys(out)).toBe('{"a":null,"b":[1,{"c":3,"d":2}]}');
  });

  test("mismatched shapes leave a as it is", () => {
    expect(alignKeys([1, 2], { a: 1 })).toEqual([1, 2]);
    expect(alignKeys({ b: 1, a: 2 }, [1])).toEqual({ b: 1, a: 2 });
    expect(alignKeys("x", { a: 1 })).toBe("x");
    expect(alignKeys(null, null)).toBe(null);
  });
});

describe("tokens", () => {
  test("joined, the tokens give the line back", () => {
    for (const line of ['  "key": "va\\"lue",', "  [1, -2.5e3, true, false, null]", "plain words, and marks!", '"\\u00e9": {}', ""]) {
      expect(tokens(line, true).map((t) => t.s).join("")).toBe(line);
      expect(tokens(line, false).map((t) => t.s).join("")).toBe(line);
    }
  });

  test("JSON classes", () => {
    const t = tokens('"k": "v", 1.5, true, null', true).filter((x) => x.s.trim());
    expect(t.map((x) => [x.s, x.c])).toEqual([
      ['"k"', "j-key"],
      [":", "j-p"],
      ['"v"', "j-str"],
      [",", "j-p"],
      ["1.5", "j-num"],
      [",", "j-p"],
      ["true", "j-bool"],
      [",", "j-p"],
      ["null", "j-null"],
    ]);
  });

  test("an escaped quote stays inside its string", () => {
    expect(tokens('"a\\"b"', true)).toEqual([{ s: '"a\\"b"', c: "j-str" }]);
  });

  test("plain text splits into words, spaces and single marks", () => {
    expect(tokens("foo_1 bar-baz", false).map((t) => t.s)).toEqual(["foo_1", " ", "bar", "-", "baz"]);
    expect(tokens("x", false)).toEqual([{ s: "x", c: "" }]);
  });
});

describe("wordMarks", () => {
  test("pairs the k-th removed line with the k-th added one and marks the differing tokens", () => {
    const ops = diffLines(['"a": 1,', '"b": 2'], ['"a": 9,', '"b": 2']);
    const marks = wordMarks(ops, true);
    const del = ops.find((o) => o.t === "-")!;
    const add = ops.find((o) => o.t === "+")!;
    const tDel = tokens(del.text, true);
    const tAdd = tokens(add.text, true);
    expect([...marks.get(del)!].map((i) => tDel[i].s)).toEqual(["1"]);
    expect([...marks.get(add)!].map((i) => tAdd[i].s)).toEqual(["9"]);
    expect(marks.size).toBe(2);
  });

  test("unpaired lines get no entry", () => {
    const ops = diffLines(["a"], ["b", "c", "d"]);
    const marks = wordMarks(ops, false);
    expect(marks.size).toBe(2);
    const adds = ops.filter((o) => o.t === "+");
    expect(adds.filter((o) => marks.has(o)).length).toBe(1);
  });

  test("plain text marks whole words", () => {
    const ops: DiffOp[] = [
      { t: "-", text: "the quick fox", a: 0 },
      { t: "+", text: "the slow fox", b: 0 },
    ];
    const marks = wordMarks(ops, false);
    expect([...marks.get(ops[0])!]).toEqual([2]);
    expect([...marks.get(ops[1])!]).toEqual([2]);
  });

  test("nothing changed, nothing marked", () => {
    expect(wordMarks(diffLines(["a"], ["a"]), false).size).toBe(0);
  });
});

describe("blocks", () => {
  const same = (n: number, from = 0): DiffOp[] => Array.from({ length: n }, (_, i) => ({ t: "=", text: `s${from + i}`, a: from + i, b: from + i }));
  const del = (text: string): DiffOp => ({ t: "-", text, a: 0 });

  test("folds a long unchanged run between changes, keeping 3 lines of context each side", () => {
    const ops = [del("x"), ...same(10, 1), del("y")];
    const { list, changes } = blocks(ops, new Set());
    expect(changes).toBe(2);
    expect(list.map((b) => b.kind)).toEqual(["chg", "same", "skip", "same", "chg"]);
    expect(list[1]).toEqual({ kind: "same", ops: ops.slice(1, 4) });
    expect(list[2]).toEqual({ kind: "skip", count: 4, at: 1 });
    expect(list[3]).toEqual({ kind: "same", ops: ops.slice(8, 11) });
    expect(list[0]).toEqual({ kind: "chg", ops: [ops[0]], id: 0 });
    expect(list[4]).toEqual({ kind: "chg", ops: [ops[11]], id: 1 });
  });

  test("a leading or trailing run needs no context on its outer side", () => {
    const ops = [...same(10), del("x"), ...same(10, 11)];
    const { list } = blocks(ops, new Set());
    expect(list.map((b) => b.kind)).toEqual(["skip", "same", "chg", "same", "skip"]);
    expect(list[0]).toEqual({ kind: "skip", count: 7, at: 0 });
    // `at` is the run's start, the key `open` takes
    expect(list[4]).toEqual({ kind: "skip", count: 7, at: 11 });
  });

  test("a run no longer than the context plus one is shown whole", () => {
    const ops = [del("x"), ...same(7, 1), del("y")];
    expect(blocks(ops, new Set()).list.map((b) => b.kind)).toEqual(["chg", "same", "chg"]);
    const ops2 = [del("x"), ...same(8, 1), del("y")];
    expect(blocks(ops2, new Set()).list.map((b) => b.kind)).toEqual(["chg", "same", "skip", "same", "chg"]);
  });

  test("a run whose start index is open is not folded", () => {
    const ops = [del("x"), ...same(20, 1), del("y")];
    expect(blocks(ops, new Set([1])).list.map((b) => b.kind)).toEqual(["chg", "same", "chg"]);
  });

  test("context size is adjustable", () => {
    const ops = [del("x"), ...same(5, 1), del("y")];
    const { list } = blocks(ops, new Set(), 1);
    expect(list.map((b) => b.kind)).toEqual(["chg", "same", "skip", "same", "chg"]);
    expect(list[2]).toEqual({ kind: "skip", count: 3, at: 1 });
  });

  test("identical bodies fold entirely, with no changes", () => {
    const { list, changes } = blocks(same(10), new Set());
    expect(changes).toBe(0);
    expect(list).toEqual([{ kind: "skip", count: 10, at: 0 }]);
    expect(blocks([], new Set())).toEqual({ list: [], changes: 0 });
  });
});

describe("diffPairs", () => {
  test("compares by lower-cased name, joins repeats, sorts by name", () => {
    const a = [
      { key: "Content-Type", value: "text/plain" },
      { key: "Set-Cookie", value: "a=1" },
      { key: "set-cookie", value: "b=2" },
      { key: "X-Gone", value: "1" },
      { key: "Date", value: "Mon" },
    ];
    const b = [
      { key: "content-type", value: "application/json" },
      { key: "Set-Cookie", value: "a=1, b=2" },
      { key: "X-New", value: "2" },
      { key: "DATE", value: "Mon" },
    ];
    expect(diffPairs(a, b)).toEqual({
      changed: [
        { name: "content-type", was: "text/plain", now: "application/json" },
        { name: "x-gone", was: "1", now: undefined },
        { name: "x-new", was: undefined, now: "2" },
      ],
      same: [
        { name: "date", was: "Mon", now: "Mon" },
        { name: "set-cookie", was: "a=1, b=2", now: "a=1, b=2" },
      ],
    });
  });

  test("empty lists", () => {
    expect(diffPairs([], [])).toEqual({ changed: [], same: [] });
  });
});
