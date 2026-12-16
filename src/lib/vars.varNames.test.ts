import { describe, expect, test } from "bun:test";
import { VAR_RE, varNamesIn } from "./vars";

describe("varNamesIn", () => {
  test("names in the order they first appear, each once", () => {
    expect(varNamesIn("{{base}}/users/{{id}}?q={{base}}&t={{token}}")).toEqual(["base", "id", "token"]);
  });

  test("names are trimmed, and a spaced copy is the same name", () => {
    expect(varNamesIn("{{ host }}:{{port}}/{{host}}")).toEqual(["host", "port"]);
  });

  test("dynamic and dotted names come through as written", () => {
    expect(varNamesIn("{{$guid}} {{user.id}}")).toEqual(["$guid", "user.id"]);
  });

  test("no references, no names", () => {
    expect(varNamesIn("")).toEqual([]);
    expect(varNamesIn("https://api.test/plain")).toEqual([]);
    expect(varNamesIn("{single} {{open")).toEqual([]);
  });

  test("repeat calls do not leak the global regex's position", () => {
    const s = "{{a}} {{b}}";
    expect(varNamesIn(s)).toEqual(["a", "b"]);
    expect(varNamesIn(s)).toEqual(["a", "b"]);
    expect(varNamesIn("{{c}}")).toEqual(["c"]);
  });

  test("a stale lastIndex on VAR_RE does not skip names", () => {
    VAR_RE.lastIndex = 5;
    expect(varNamesIn("{{a}} {{b}}")).toEqual(["a", "b"]);
    VAR_RE.lastIndex = 0;
  });
});

describe("VAR_RE", () => {
  test("is global and captures the name between the braces", () => {
    expect(VAR_RE.global).toBe(true);
    expect([..."x {{ a }} y {{b}}".matchAll(VAR_RE)].map((m) => m[1])).toEqual([" a ", "b"]);
  });
});
