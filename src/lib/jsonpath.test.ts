import { describe, expect, test } from "bun:test";
import { compile, JsonPathError, query } from "./jsonpath";

// Goessner's bookstore, the example every JSONPath dialect documents itself against
const store = {
  store: {
    book: [
      { category: "reference", author: "Nigel Rees", title: "Sayings of the Century", price: 8.95 },
      { category: "fiction", author: "Evelyn Waugh", title: "Sword of Honour", price: 12.99 },
      { category: "fiction", author: "Herman Melville", title: "Moby Dick", isbn: "0-553-21311-3", price: 8.99 },
      { category: "fiction", author: "J. R. R. Tolkien", title: "The Lord of the Rings", isbn: "0-395-19395-8", price: 22.99 },
    ],
    bicycle: { color: "red", price: 19.95 },
  },
  expensive: 10,
};

const q = (path: string, root: unknown = store) => query(root, compile(path));

describe("compile", () => {
  test("a path of names, indexes and script indexes is singular", () => {
    expect(compile("$.store.book[0].title").singular).toBe(true);
    expect(compile("$['store']['bicycle']").singular).toBe(true);
    expect(compile("$.store.book[(@.length-1)]").singular).toBe(true);
    expect(compile("$").singular).toBe(true);
  });

  test("wildcards, descendants, unions, slices and filters are not singular", () => {
    expect(compile("$.store.book[*]").singular).toBe(false);
    expect(compile("$..author").singular).toBe(false);
    expect(compile("$.store.book[0,1]").singular).toBe(false);
    expect(compile("$.store.book[0:2]").singular).toBe(false);
    expect(compile("$.store.book[?(@.price < 10)]").singular).toBe(false);
  });

  test("errors name what was expected and where", () => {
    expect(() => compile("store")).toThrow(new JsonPathError("Expected $ at 1"));
    expect(() => compile("$.")).toThrow(new JsonPathError("Incomplete: expected a property name"));
    expect(() => compile("$['a")).toThrow(new JsonPathError("Incomplete: expected closing '"));
    expect(() => compile("$[")).toThrow(JsonPathError);
    expect(() => compile("$.a b")).toThrow(new JsonPathError("Expected . or [ at 5"));
    expect(() => compile("$[?(@.a =~ /[/)]")).toThrow(JsonPathError);
    expect(() => compile("$[?(@.a =~ /x)]")).toThrow(JsonPathError);
  });

  test("whitespace around tokens is allowed", () => {
    expect(q(" $ .store .bicycle .color ")).toEqual(["red"]);
    expect(q("$[ 'store' ][ 'bicycle' ]")).toEqual([store.store.bicycle]);
  });
});

describe("query", () => {
  test("$ selects the root", () => {
    expect(q("$")).toEqual([store]);
  });

  test("dot and bracket names", () => {
    expect(q("$.store.bicycle.color")).toEqual(["red"]);
    expect(q("$['store']['bicycle']['color']")).toEqual(["red"]);
    expect(q('$["store"]["bicycle"]["color"]')).toEqual(["red"]);
  });

  test("bracket names take keys a dot can't: spaces, dots, escapes", () => {
    const doc = { "a b": 1, "x.y": 2, "it's": 3, "line\nbreak": 4, "é": 5 };
    expect(q("$['a b']", doc)).toEqual([1]);
    expect(q("$['x.y']", doc)).toEqual([2]);
    expect(q("$['it\\'s']", doc)).toEqual([3]);
    expect(q("$['line\\nbreak']", doc)).toEqual([4]);
    expect(q("$['\\u00e9']", doc)).toEqual([5]);
  });

  test("dot names take hyphens, $ and non-ASCII", () => {
    expect(q("$.content-type", { "content-type": "json" })).toEqual(["json"]);
    expect(q("$.$ref", { $ref: "#/x" })).toEqual(["#/x"]);
    expect(q("$.名前", { 名前: "x" })).toEqual(["x"]);
  });

  test("a missing key selects nothing, not undefined", () => {
    expect(q("$.store.nope")).toEqual([]);
    expect(q("$.store.bicycle.color.deeper")).toEqual([]);
  });

  test("inherited properties are not keys", () => {
    expect(q("$.toString", {})).toEqual([]);
    expect(q("$.constructor", { a: 1 })).toEqual([]);
  });

  test("indexes, negative indexes and out of range", () => {
    expect(q("$.store.book[0].author")).toEqual(["Nigel Rees"]);
    expect(q("$.store.book[-1].author")).toEqual(["J. R. R. Tolkien"]);
    expect(q("$.store.book[4]")).toEqual([]);
    expect(q("$.store.book[-5]")).toEqual([]);
  });

  test("an index on an object selects nothing", () => {
    expect(q("$.store[0]")).toEqual([]);
  });

  test("wildcard over arrays and objects", () => {
    expect(q("$.store.book[*].author")).toEqual(["Nigel Rees", "Evelyn Waugh", "Herman Melville", "J. R. R. Tolkien"]);
    expect(q("$.store.bicycle.*")).toEqual(["red", 19.95]);
    expect(q("$.store.bicycle.color[*]")).toEqual([]);
  });

  test("unions keep the order they are written in", () => {
    expect(q("$.store.book[2,0].author")).toEqual(["Herman Melville", "Nigel Rees"]);
    expect(q("$.store.bicycle['price','color']")).toEqual([19.95, "red"]);
  });

  test("slices", () => {
    const a = [0, 1, 2, 3, 4, 5];
    expect(q("$[1:3]", a)).toEqual([1, 2]);
    expect(q("$[:2]", a)).toEqual([0, 1]);
    expect(q("$[4:]", a)).toEqual([4, 5]);
    expect(q("$[-2:]", a)).toEqual([4, 5]);
    expect(q("$[::2]", a)).toEqual([0, 2, 4]);
    expect(q("$[::-1]", a)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(q("$[4:1:-1]", a)).toEqual([4, 3, 2]);
    expect(q("$[::0]", a)).toEqual([]);
    expect(q("$[10:20]", a)).toEqual([]);
    expect(q("$[-100:2]", a)).toEqual([0, 1]);
    expect(q("$[0:2]", { a: 1 })).toEqual([]);
  });

  test("recursive descent finds keys at every depth, in document order", () => {
    expect(q("$..author")).toEqual(["Nigel Rees", "Evelyn Waugh", "Herman Melville", "J. R. R. Tolkien"]);
    expect(q("$.store..price")).toEqual([8.95, 12.99, 8.99, 22.99, 19.95]);
    expect(q("$..book[2].title")).toEqual(["Moby Dick"]);
    expect(q("$..book[-1:].title")).toEqual(["The Lord of the Rings"]);
  });

  test("$..* selects every member below the root", () => {
    const doc = { a: { b: 1 }, c: [2] };
    expect(q("$..*", doc)).toEqual([{ b: 1 }, [2], 1, 2]);
  });

  test(".length on arrays and strings", () => {
    expect(q("$.store.book.length")).toEqual([4]);
    expect(q("$.store.bicycle.color.length")).toEqual([3]);
    expect(q("$.store.bicycle.length")).toEqual([]);
    expect(q("$.length", { length: "own" })).toEqual(["own"]);
  });

  test("script index", () => {
    expect(q("$.store.book[(@.length-1)].title")).toEqual(["The Lord of the Rings"]);
    expect(q("$.store.book[(@.length - 2)].title")).toEqual(["Moby Dick"]);
    expect(q("$.store[('bi' + 'cycle')].color")).toEqual(["red"]);
  });

  describe("filters", () => {
    test("comparison with a number", () => {
      expect(q("$.store.book[?(@.price < 10)].title")).toEqual(["Sayings of the Century", "Moby Dick"]);
      expect(q("$.store.book[?(@.price >= 22.99)].title")).toEqual(["The Lord of the Rings"]);
      expect(q("$.store.book[?(@.price > -1)]").length).toBe(4);
    });

    test("comparison against the root", () => {
      expect(q("$.store.book[?(@.price > $.expensive)].title")).toEqual(["Sword of Honour", "The Lord of the Rings"]);
    });

    test("a bare path tests that the member exists, even when falsy", () => {
      expect(q("$.store.book[?(@.isbn)].title")).toEqual(["Moby Dick", "The Lord of the Rings"]);
      const accounts = [{ balance: 0 }, { name: "x" }, { balance: 5 }];
      expect(q("$[?(@.balance)]", accounts)).toEqual([{ balance: 0 }, { balance: 5 }]);
    });

    test("negation of a path is truthiness, not existence", () => {
      expect(q("$.store.book[?(!@.isbn)].title")).toEqual(["Sayings of the Century", "Sword of Honour"]);
    });

    test("== and === are strict, and compare objects by value", () => {
      expect(q("$.store.book[?(@.category == 'reference')].author")).toEqual(["Nigel Rees"]);
      expect(q("$.store.book[?(@.category === \"reference\")].author")).toEqual(["Nigel Rees"]);
      expect(q("$[?(@.v == 1)]", [{ v: 1 }, { v: "1" }])).toEqual([{ v: 1 }]);
      expect(q("$[?(@.v != 1)]", [{ v: 1 }, { v: "1" }])).toEqual([{ v: "1" }]);
      expect(q("$.rows[?(@.a == $.want)]", { rows: [{ a: [1, 2] }, { a: [2] }], want: [1, 2] })).toEqual([{ a: [1, 2] }]);
    });

    test("true, false, null and undefined literals", () => {
      const rows = [{ on: true }, { on: false }, { on: null }, {}];
      expect(q("$[?(@.on == true)]", rows)).toEqual([{ on: true }]);
      expect(q("$[?(@.on === false)]", rows)).toEqual([{ on: false }]);
      expect(q("$[?(@.on == null)]", rows)).toEqual([{ on: null }]);
      expect(q("$[?(@.on == undefined)]", rows)).toEqual([{}]);
    });

    test("=~ with a /regex/ and flags, or a quoted pattern", () => {
      expect(q("$.store.book[?(@.author =~ /^j\\./i)].title")).toEqual(["The Lord of the Rings"]);
      expect(q("$.store.book[?(@.title =~ /[/]|Dick/)].title")).toEqual(["Moby Dick"]);
      expect(q("$.store.book[?(@.title =~ 'Sword')].title")).toEqual(["Sword of Honour"]);
      // a non-string never matches
      expect(q("$.store.book[?(@.price =~ /8/)]")).toEqual([]);
    });

    test("the g flag is dropped, so test() has no lastIndex state across members", () => {
      const rows = [{ s: "aa" }, { s: "aa" }, { s: "aa" }];
      expect(q("$[?(@.s =~ /a/g)]", rows).length).toBe(3);
    });

    test("&& and || with parentheses", () => {
      expect(q("$.store.book[?(@.category == 'fiction' && @.price < 10)].title")).toEqual(["Moby Dick"]);
      expect(q("$.store.book[?(@.price < 9 || @.price > 20)].title")).toEqual(["Sayings of the Century", "Moby Dick", "The Lord of the Rings"]);
      expect(q("$.store.book[?(!(@.price < 10))].title")).toEqual(["Sword of Honour", "The Lord of the Rings"]);
    });

    test("ordering compares only numbers with numbers and strings with strings", () => {
      const rows = [{ v: 5 }, { v: "5" }, { v: "b" }, { v: null }];
      expect(q("$[?(@.v > 1)]", rows)).toEqual([{ v: 5 }]);
      expect(q("$[?(@.v > 'a')]", rows)).toEqual([{ v: "b" }]);
    });

    test("arithmetic", () => {
      const rows = [{ a: 2, b: 3 }, { a: 4, b: 4 }];
      expect(q("$[?(@.a * 2 == @.b + 1)]", rows)).toEqual([{ a: 2, b: 3 }]);
      expect(q("$[?(@.b % 2 == 0)]", rows)).toEqual([{ a: 4, b: 4 }]);
      expect(q("$[?(@.a / 2 == 1)]", rows)).toEqual([{ a: 2, b: 3 }]);
      expect(q("$[?(-@.a == -4)]", rows)).toEqual([{ a: 4, b: 4 }]);
    });

    test("bracketed and computed steps inside an expression", () => {
      const rows = [{ "a b": 1, list: [7, 8] }, { "a b": 2, list: [9] }];
      expect(q("$[?(@['a b'] == 2)]", rows)).toEqual([rows[1]]);
      expect(q("$[?(@.list[0] == 7)]", rows)).toEqual([rows[0]]);
      expect(q("$[?(@.list[@.list.length - 1] == 9)]", rows)).toEqual([rows[1]]);
      expect(q("$[?(@.list.length > 1)]", rows)).toEqual([rows[0]]);
    });

    test("a filter over an object tests its values", () => {
      expect(q("$.store[?(@.color)]")).toEqual([store.store.bicycle]);
    });

    test("a filter on a scalar selects nothing", () => {
      expect(q("$.expensive[?(@ > 1)]")).toEqual([]);
    });
  });

  test("descendant filter", () => {
    expect(q("$..[?(@.price > 20)].title")).toEqual(["The Lord of the Rings"]);
  });

  test("null and scalar roots", () => {
    expect(q("$.a", null)).toEqual([]);
    expect(q("$", null)).toEqual([null]);
    expect(q("$..a", 5)).toEqual([]);
  });
});
