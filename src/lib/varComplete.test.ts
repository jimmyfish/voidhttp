import { describe, expect, test } from "bun:test";
import type { KV } from "../types";
import { varCompletionsAt } from "./varComplete";
import type { VarLayer } from "./vars";

const row = (key: string, value: string, enabled = true): KV => ({ id: key, key, value, enabled });
const LAYERS: VarLayer[] = [
  { source: "Globals", role: "globals", vars: [row("region", "eu")] },
  { source: "Collection", role: "collection", vars: [row("baseUrl", "https://col.test"), row("keyId", "k1"), row("off", "x", false)] },
  { source: "Staging", role: "environment", vars: [row("baseUrl", "https://stg.test"), row("apiKey", "s3cr3t"), row("", "no name")] },
];
const at = (text: string, mode?: "js" | "json" | "text") => varCompletionsAt(text, text.length, LAYERS, mode);
const labels = (text: string, mode?: "js" | "json" | "text") => at(text, mode)?.items.map((i) => i.label);
const varLabels = (text: string, mode?: "js" | "json" | "text") => at(text, mode)?.items.filter((i) => i.type === "var").map((i) => i.label);

describe("varCompletionsAt", () => {
  test("`{{` offers every enabled variable once, the winning layer first, then the dynamic names", () => {
    const c = at("{{")!;
    const vars = c.items.filter((i) => i.type === "var");
    expect(vars.map((i) => i.label)).toEqual(["baseUrl", "apiKey", "keyId", "region"]);
    // the environment's baseUrl wins, so its source and value are the ones shown
    expect(vars[0]).toMatchObject({ detail: "Staging", doc: "https://stg.test", insert: "baseUrl}}" });
    expect(c.items[c.items.length - 1].type).toBe("dyn");
    expect(c.items.some((i) => i.label === "$guid")).toBe(true);
    expect(c).toMatchObject({ from: 2, to: 2 });
  });

  test("the partial name narrows the list; names that start with it come first", () => {
    expect(varLabels("{{key")).toEqual(["keyId", "apiKey"]);
    const c = at("GET {{ba")!;
    expect(c).toMatchObject({ from: 6, to: 8 });
    expect(c.items[0]).toMatchObject({ label: "baseUrl", match: [0, 2] });
  });

  test("a name matches anywhere, so `{{email` finds the faker name", () => {
    expect(labels("{{email")).toContain("$randomEmail");
  });

  test("a space after `{{` is allowed", () => {
    expect(at("{{ ba")).toMatchObject({ from: 3, to: 5 });
  });

  test("the rest of a name and its `}}` after the caret are part of what a pick replaces", () => {
    const text = "{{bas}}/users";
    expect(varCompletionsAt(text, 5, LAYERS, "text")).toMatchObject({ from: 2, to: 7 });
    // no `}}` after the name: the pick brings its own, and the text after the caret stays
    expect(varCompletionsAt("{{bas/users", 5, LAYERS, "text")).toMatchObject({ from: 2, to: 5 });
  });

  test("nothing is offered outside `{{` or when nothing matches", () => {
    expect(at("https://api.test/")).toBeNull();
    expect(at("{{}}")).toBeNull();
    expect(at("{{zzzz")).toBeNull();
    expect(at("{{a}} b")).toBeNull();
  });

  test("a secret's value is hidden and a long value is cut", () => {
    const layers: VarLayer[] = [{ source: "Env", role: "environment", vars: [row("password", "hunter2"), row("long", "x".repeat(300))] }];
    const items = varCompletionsAt("{{", 2, layers)!.items;
    const pw = items.find((i) => i.label === "password")!;
    expect(pw.secret).toBe(true);
    expect(pw.doc).not.toContain("hunter2");
    expect(items.find((i) => i.label === "long")!.doc).toBe(`${"x".repeat(200)}…`);
  });

  test("an environment's colour goes on its variables only", () => {
    const layers: VarLayer[] = [
      { source: "Col", role: "collection", vars: [row("a", "1")], color: "alizarin" },
      { source: "Env", role: "environment", vars: [row("b", "2")], color: "emerald" },
    ];
    const items = varCompletionsAt("{{", 2, layers)!.items;
    expect(items.find((i) => i.label === "a")!.color).toBeUndefined();
    expect(items.find((i) => i.label === "b")!.color).toBe("emerald");
  });

  test("JSON: not after a comment starts on the line", () => {
    expect(labels('{"url": "{{ba', "json")).toContain("baseUrl");
    expect(at('// {{ba', "json")).toBeNull();
    expect(at('"a": 1 /* {{ba', "json")).toBeNull();
    // a `//` inside a string is not a comment
    expect(labels('"https://{{ba', "json")).toContain("baseUrl");
  });

  test("scripts: `{{` counts only inside a string, and not after a comment", () => {
    expect(at("const x = {{ba", "js")).toBeNull();
    expect(labels('const x = "{{ba', "js")).toContain("baseUrl");
    expect(labels("const x = `{{ba", "js")).toContain("baseUrl");
    expect(at('// "{{ba', "js")).toBeNull();
    expect(at('const x = "done" + {{ba', "js")).toBeNull();
  });

  test("scripts: a pm variable call offers that scope's names, without braces", () => {
    const env = at('pm.environment.get("ap', "js")!;
    expect(env.items.map((i) => i.label)).toEqual(["apiKey"]);
    expect(env.items[0].insert).toBe("apiKey");
    expect(env).toMatchObject({ from: 20, to: 22 });

    expect(labels("pm.collectionVariables.set('", "js")).toEqual(["baseUrl", "keyId"]);
    expect(labels("pm.globals.has(`", "js")).toEqual(["region"]);
    // pm.variables reads every layer, the winning one first, and no dynamic names
    expect(labels('pm.variables.get("', "js")).toEqual(["baseUrl", "apiKey", "keyId", "region"]);
    // the rest of a name after the caret is replaced too
    expect(varCompletionsAt('pm.environment.get("apKey")', 21, LAYERS, "js")).toMatchObject({ from: 20, to: 25 });
  });

  test("scripts: a pm call with no match offers nothing", () => {
    expect(at('pm.environment.get("zz', "js")).toBeNull();
  });
});
