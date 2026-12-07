import { describe, expect, test } from "bun:test";
import type { Collection, Environment, KV } from "../types";
import { APP_GLOBALS_ID, buildScope, envOf, fakeReady, GLOBALS_ID, isVarRef, resolve, resolveWithin, sourceOf, unresolved, varContext, type VarSources } from "./vars";

const row = (key: string, value: string, enabled = true): KV => ({ id: `${key}-${value}`, key, value, enabled });
const scopeOf = (o: Record<string, string>) => new Map(Object.entries(o));

describe("buildScope", () => {
  test("later layers override earlier ones", () => {
    const s = buildScope([row("a", "1"), row("b", "1")], [row("b", "2")]);
    expect(s.get("a")).toBe("1");
    expect(s.get("b")).toBe("2");
  });

  test("skips disabled rows, rows with no key, and missing layers", () => {
    const s = buildScope(undefined, [row("a", "1", false), row("", "x")], undefined);
    expect(s.size).toBe(0);
  });

  test("a disabled row in a later layer does not hide an earlier value", () => {
    const s = buildScope([row("a", "1")], [row("a", "2", false)]);
    expect(s.get("a")).toBe("1");
  });
});

describe("resolve", () => {
  test("substitutes known names and trims spaces inside the braces", () => {
    expect(resolve("{{host}}/x/{{ id }}", scopeOf({ host: "https://api", id: "7" }))).toBe("https://api/x/7");
  });

  test("leaves unknown names, empty braces and blank names as written", () => {
    const s = scopeOf({ a: "1" });
    expect(resolve("{{nope}} {{}} {{  }} {{a}}", s)).toBe("{{nope}} {{}} {{  }} 1");
  });

  test("text without {{ passes through unchanged", () => {
    expect(resolve("plain { text }", scopeOf({}))).toBe("plain { text }");
  });

  test("resolves nested references", () => {
    expect(resolve("{{url}}", scopeOf({ url: "{{scheme}}://{{host}}", scheme: "https", host: "{{name}}.io", name: "void" }))).toBe("https://void.io");
  });

  test("a self-referencing variable stops after the depth limit instead of looping", () => {
    expect(resolve("{{a}}", scopeOf({ a: "{{a}}" }))).toBe("{{a}}");
  });

  test("two variables that point at each other stop too", () => {
    const out = resolve("{{a}}", scopeOf({ a: "{{b}}", b: "{{a}}" }));
    expect(["{{a}}", "{{b}}"]).toContain(out);
  });

  test("growth is capped by the budget: a value that doubles itself does not blow up", () => {
    const out = resolve("{{a}}", scopeOf({ a: "{{a}}{{a}}" }), 0, 1000);
    expect(out.length).toBeLessThan(2000);
  });

  test("a value larger than the budget is left as written", () => {
    expect(resolve("{{big}}", scopeOf({ big: "x".repeat(100) }), 0, 10)).toBe("{{big}}");
  });

  test("resolveWithin charges a shared budget across calls", () => {
    const budget = { left: 12 };
    const s = scopeOf({ v: "0123456789" });
    expect(resolveWithin("{{v}}", s, budget)).toBe("0123456789");
    expect(budget.left).toBe(7);
    expect(resolveWithin("{{v}}", s, budget)).toBe("0123456789");
    expect(budget.left).toBe(2);
    // not enough left for another 5 characters of growth
    expect(resolveWithin("{{v}}", s, budget)).toBe("{{v}}");
  });

  test("a spent budget leaves the input as written", () => {
    expect(resolveWithin("{{v}}", scopeOf({ v: "x" }), { left: 0 })).toBe("{{v}}");
  });

  test("scope values win over dynamic names", () => {
    expect(resolve("{{$timestamp}}", scopeOf({ $timestamp: "fixed" }))).toBe("fixed");
  });

  test("$timestamp, $isoTimestamp, $guid and $randomInt are filled in", () => {
    const s = scopeOf({});
    const ts = Number(resolve("{{$timestamp}}", s));
    expect(Math.abs(ts - Date.now() / 1000)).toBeLessThan(5);
    expect(Number.isNaN(Date.parse(resolve("{{$isoTimestamp}}", s)))).toBe(false);
    expect(resolve("{{$guid}}", s)).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolve("{{$randomUUID}}", s)).not.toBe(resolve("{{$randomUUID}}", s));
    for (let i = 0; i < 50; i++) {
      const n = Number(resolve("{{$randomInt}}", s));
      expect(Number.isInteger(n) && n >= 0 && n <= 1000).toBe(true);
    }
  });

  test("{{ followed by many spaces does not hang", () => {
    const input = `{{${" ".repeat(50_000)}`;
    const t = performance.now();
    expect(resolve(input, scopeOf({}))).toBe(input);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});

describe("faker names", () => {
  test("after fakeReady, a {{$random…}} name resolves", async () => {
    const req = { url: "https://x/{{$randomFirstName}}" };
    await fakeReady(req, scopeOf({}));
    const out = resolve(req.url, scopeOf({}));
    expect(out.startsWith("https://x/")).toBe(true);
    expect(out).not.toContain("{{");
  });
});

describe("unresolved", () => {
  test("lists missing names once each", () => {
    expect(unresolved("{{a}} {{b}} {{a}} {{ok}}", scopeOf({ ok: "1" })).sort()).toEqual(["a", "b"]);
  });

  test("follows nested references to find what is missing underneath", () => {
    expect(unresolved("{{url}}", scopeOf({ url: "{{host}}/x" }))).toEqual(["host"]);
  });

  test("dynamic and faker names are not missing", () => {
    expect(unresolved("{{$timestamp}} {{$randomFirstName}}", scopeOf({}))).toEqual([]);
  });

  test("blank braces are not a name", () => {
    expect(unresolved("{{}} {{ }}", scopeOf({}))).toEqual([]);
  });
});

describe("isVarRef", () => {
  test("only a lone reference counts", () => {
    expect(isVarRef("{{token}}")).toBe(true);
    expect(isVarRef("  {{ token }} ")).toBe(true);
    expect(isVarRef("Bearer {{token}}")).toBe(false);
    expect(isVarRef("{{a}}{{b}}")).toBe(false);
    expect(isVarRef("secret")).toBe(false);
    expect(isVarRef("{{}}")).toBe(false);
  });
});

describe("varContext / sourceOf / envOf", () => {
  const env = (id: string, vars: KV[]): Environment => ({ id, name: `Env ${id}`, variables: vars });
  const col: Collection = { id: "c1", name: "Shop", children: [], variables: [row("host", "col"), row("only", "col")] };
  const src: VarSources = {
    appGlobals: [row("host", "app"), row("app", "1")],
    appEnvironments: [env("shared", [row("host", "shared")])],
    globals: [row("host", "glob")],
    environments: [env("e1", [row("host", "env")])],
    collections: [col],
  };

  test("environment beats collection beats globals beats app globals", () => {
    const ctx = varContext(src, "c1", "e1");
    expect(ctx.scope.get("host")).toBe("env");
    expect(ctx.scope.get("only")).toBe("col");
    expect(ctx.scope.get("app")).toBe("1");
    expect(ctx.col).toBe(col);
    expect(ctx.env?.id).toBe("e1");
    expect(ctx.layers.map((l) => l.role)).toEqual(["appGlobals", "globals", "collection", "environment"]);
    expect(ctx.layers[0].id).toBe(APP_GLOBALS_ID);
    expect(ctx.layers[1].id).toBe(GLOBALS_ID);
  });

  test("no collection and no environment: only the globals", () => {
    const ctx = varContext(src, undefined, null);
    expect(ctx.scope.get("host")).toBe("glob");
    expect(ctx.col).toBeUndefined();
    expect(ctx.env).toBeUndefined();
  });

  test("envOf falls back to the shared environments", () => {
    expect(envOf(src, "shared")?.name).toBe("Env shared");
    expect(envOf(src, "e1")?.name).toBe("Env e1");
    expect(envOf(src, "missing")).toBeUndefined();
    expect(envOf(src, null)).toBeUndefined();
  });

  test("sourceOf names the last layer that sets a name, skipping disabled rows", () => {
    const ctx = varContext(src, "c1", "e1");
    expect(sourceOf("host", ctx.layers)?.layer.role).toBe("environment");
    expect(sourceOf("only", ctx.layers)?.layer.role).toBe("collection");
    expect(sourceOf("nope", ctx.layers)).toBeUndefined();
    const layers = [{ source: "A", role: "globals" as const, vars: [row("x", "1")] }, { source: "B", role: "environment" as const, vars: [row("x", "2", false)] }];
    expect(sourceOf("x", layers)?.v.value).toBe("1");
  });
});
