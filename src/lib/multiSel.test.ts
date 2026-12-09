import { describe, expect, test } from "bun:test";
import { deleteEdit, editAll, matchesOf, mergeSels, nextMatch, wordAt, wordDeleteEdit, wordEdge, type Sel, type SelEdit } from "./multiSel";

const type = (key: string) => (_t: string, from: number, to: number): SelEdit => ({ from, to, text: key, caret: from + key.length });
const backspace = (t: string, from: number, to: number) => deleteEdit(t, from, to, true);

describe("wordAt", () => {
  test("the word the caret is in, or touches on either side", () => {
    expect(wordAt("let foo = 1", 5)).toEqual([4, 7]);
    expect(wordAt("let foo = 1", 4)).toEqual([4, 7]);
    expect(wordAt("let foo = 1", 7)).toEqual([4, 7]);
  });
  test("$ and _ belong to a word", () => {
    expect(wordAt("pm.$x_y()", 5)).toEqual([3, 7]);
  });
  test("between two non-word characters: nothing", () => {
    expect(wordAt("a = b", 2)).toBeNull();
    expect(wordAt("", 0)).toBeNull();
  });
});

describe("nextMatch", () => {
  test("the next match after the given place, then from the top", () => {
    expect(nextMatch("id id id", "id", 2, [[0, 2]], false)).toEqual([3, 5]);
    expect(nextMatch("id id id", "id", 8, [[3, 5], [6, 8]], false)).toEqual([0, 2]);
  });
  test("skips matches already selected; none left is null", () => {
    expect(nextMatch("id id", "id", 5, [[0, 2], [3, 5]], false)).toBeNull();
  });
  test("whole words only when asked", () => {
    expect(nextMatch("id idx id", "id", 2, [[0, 2]], true)).toEqual([7, 9]);
    expect(nextMatch("id idx id", "id", 2, [[0, 2]], false)).toEqual([3, 5]);
  });
  test("case ignored", () => {
    expect(nextMatch("Id ID id", "id", 2, [[0, 2]], true)).toEqual([3, 5]);
    expect(nextMatch("userId", "ID", 0, [], false)).toEqual([4, 6]);
  });
  test("regex characters in the needle are plain text", () => {
    expect(nextMatch("a.b axb a.b", "a.b", 3, [[0, 3]], false)).toEqual([8, 11]);
  });
  test("an empty needle finds nothing", () => {
    expect(nextMatch("abc", "", 0, [], false)).toBeNull();
  });
});

describe("editAll", () => {
  test("types over every selection as one stretch of the old text", () => {
    const sels: Sel[] = [
      [0, 2],
      [6, 8],
    ];
    const r = editAll("id x  id y", sels, type("key"))!;
    expect(r.text).toBe("key x  key y");
    expect([r.from, r.to]).toEqual([0, 8]);
    expect("id x  id y".slice(0, r.from) + r.insert + "id x  id y".slice(r.to)).toBe(r.text);
    expect(r.sels).toEqual([
      [3, 3],
      [10, 10],
    ]);
  });
  test("keeps each selection's own order, whatever order they were made in", () => {
    const r = editAll("a b a", [[4, 5], [0, 1]], type("zz"))!;
    expect(r.text).toBe("zz b zz");
    expect(r.sels).toEqual([
      [7, 7],
      [2, 2],
    ]);
  });
  test("backspace at carets; one at the very start does nothing there", () => {
    const r = editAll("ab\ncd", [[0, 0], [2, 2], [5, 5]], backspace)!;
    expect(r.text).toBe("a\nc");
    expect(r.sels).toEqual([
      [0, 0],
      [1, 1],
      [3, 3],
    ]);
  });
  test("an edit with an anchor leaves a selection", () => {
    const wrap = (t: string, from: number, to: number): SelEdit => ({ from, to, text: `"${t.slice(from, to)}"`, anchor: from + 1, caret: to + 1 });
    const r = editAll("x y x", [[0, 1], [4, 5]], wrap)!;
    expect(r.text).toBe('"x" y "x"');
    expect(r.sels).toEqual([
      [1, 2],
      [7, 8],
    ]);
  });
  test("no edit anywhere: null", () => {
    expect(editAll("abc", [[0, 0]], backspace)).toBeNull();
  });
});

describe("mergeSels", () => {
  test("carets that met become one; the kept one is followed", () => {
    expect(mergeSels([[2, 2], [2, 2], [5, 5]], 1)).toEqual({ sels: [[2, 2], [5, 5]], keep: 0 });
    expect(mergeSels([[5, 5], [1, 1]], 0)).toEqual({ sels: [[1, 1], [5, 5]], keep: 1 });
  });
  test("selections side by side stay apart", () => {
    expect(mergeSels([[0, 3], [3, 6]], 1).sels).toEqual([
      [0, 3],
      [3, 6],
    ]);
  });
});

describe("deleteEdit", () => {
  test("a selection goes; a caret takes the character before (Backspace) or after (Delete)", () => {
    expect(deleteEdit("abc", 1, 2, true)).toEqual({ from: 1, to: 2, text: "", caret: 1 });
    expect(deleteEdit("abc", 1, 1, true)).toEqual({ from: 0, to: 1, text: "", caret: 0 });
    expect(deleteEdit("abc", 1, 1, false)).toEqual({ from: 1, to: 2, text: "", caret: 1 });
  });
  test("nothing to take at the edges", () => {
    expect(deleteEdit("abc", 0, 0, true)).toBeNull();
    expect(deleteEdit("abc", 3, 3, false)).toBeNull();
  });
});

describe("matchesOf", () => {
  test("every match in order, case ignored, whole words when asked", () => {
    expect([...matchesOf("Foo foo fooBar FOO", "foo", false)]).toEqual([
      [0, 3],
      [4, 7],
      [8, 11],
      [15, 18],
    ]);
    expect([...matchesOf("Foo foo fooBar FOO", "foo", true)]).toEqual([
      [0, 3],
      [4, 7],
      [15, 18],
    ]);
  });
});

describe("wordEdge", () => {
  const t = '"sarigandum.looking.have"';
  test("⌥⌫ stops at a dot", () => {
    expect(wordEdge(t, 24, true)).toBe(20);
    expect(wordEdge(t, 20, true)).toBe(19);
    expect(wordEdge(t, 19, true)).toBe(12);
  });
  test("⌥⌦ stops at a dot", () => {
    expect(wordEdge(t, 1, false)).toBe(11);
    expect(wordEdge(t, 11, false)).toBe(12);
  });
  test("a run of marks goes together, after the blanks next to the caret", () => {
    expect(wordEdge('a: "x"},  ', 10, true)).toBe(5);
    expect(wordEdge("foo   bar", 6, true)).toBe(0);
  });
  test("a line break goes alone", () => {
    expect(wordEdge("ab\ncd", 3, true)).toBe(2);
    expect(wordEdge("cd  \n  ", 7, true)).toBe(5);
    expect(wordEdge("ab\ncd", 2, false)).toBe(3);
  });
  test("the text's ends", () => {
    expect(wordEdge("abc", 0, true)).toBe(0);
    expect(wordEdge("abc", 3, false)).toBe(3);
  });
});

describe("wordDeleteEdit", () => {
  test("deletes back to the dot", () => {
    expect(wordDeleteEdit("a.have", 6, 6, true)).toEqual({ from: 2, to: 6, text: "", caret: 2 });
  });
  test("a selection goes whole", () => {
    expect(wordDeleteEdit("a.have", 1, 4, true)).toEqual({ from: 1, to: 4, text: "", caret: 1 });
  });
  test("nothing at the start", () => {
    expect(wordDeleteEdit("abc", 0, 0, true)).toBeNull();
  });
});
