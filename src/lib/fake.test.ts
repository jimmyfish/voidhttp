import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { fake } from "./fake";
import { FAKE_NAMES } from "./fakeNames";

// fake.ts runs on a trimmed faker locale (fake-locale.json). A generator that reaches into a
// trimmed module throws or returns junk only on some random branches, so each name runs many times.
const RUNS = 50;
const BUNDLE_RUNS = 10;

const HERE = import.meta.dir;
const BUNDLE = join(HERE, "../../src-tauri/src/script/fake.js");
const LOCALE = join(HERE, "fake-locale.json");

/** Calls gen(name) `runs` times; the error names the generator and the run that failed. */
function exercise(gen: (name: string) => unknown, name: string, runs: number) {
  for (let i = 0; i < runs; i++) {
    let out: unknown;
    try {
      out = gen(name);
    } catch (e) {
      throw new Error(`${name} threw on run ${i + 1}: ${(e as Error).message}`);
    }
    if (typeof out !== "string" || out.length === 0) {
      throw new Error(`${name} returned ${JSON.stringify(out)} on run ${i + 1}, expected a non-empty string`);
    }
  }
}

describe("fake", () => {
  test.each([...FAKE_NAMES])("%s gives a non-empty string every time", (name) => {
    exercise(fake, name, RUNS);
  });

  test("unknown names give undefined", () => {
    expect(fake("$notARealName")).toBeUndefined();
    expect(fake("")).toBeUndefined();
  });

  test("Object.prototype names are not generators", () => {
    // the lookup must be own-property only, or {{toString}} would run a function off the prototype
    for (const name of ["toString", "__proto__", "constructor", "hasOwnProperty", "valueOf"]) {
      expect(fake(name)).toBeUndefined();
    }
  });
});

describe("fake value shapes", () => {
  // faker.internet.ipv4()
  test("$randomIP is IPv4", () => {
    for (let i = 0; i < RUNS; i++) {
      const ip = fake("$randomIP")!;
      expect(ip).toMatch(/^\d{1,3}(\.\d{1,3}){3}$/);
      for (const part of ip.split(".")) expect(Number(part)).toBeLessThanOrEqual(255);
    }
  });

  // faker.internet.email() and exampleEmail()
  test("$randomEmail and $randomExampleEmail contain @", () => {
    for (let i = 0; i < RUNS; i++) {
      expect(fake("$randomEmail")).toContain("@");
      expect(fake("$randomExampleEmail")).toContain("@");
    }
  });

  // faker.datatype.boolean(), stringified by fake()
  test("$randomBoolean is true or false", () => {
    for (let i = 0; i < RUNS; i++) expect(["true", "false"]).toContain(fake("$randomBoolean")!);
  });

  // faker.color.rgb() defaults to a lowercase #rrggbb hex string
  test("$randomHexColor is #rrggbb", () => {
    for (let i = 0; i < RUNS; i++) expect(fake("$randomHexColor")).toMatch(/^#[0-9a-f]{6}$/i);
  });

  // $randomUUID is built into vars.ts, not faker; this pins that split
  test("$randomUUID is not a faker name", () => {
    expect((FAKE_NAMES as readonly string[]).includes("$randomUUID")).toBe(false);
    expect(fake("$randomUUID")).toBeUndefined();
  });
});

// The copy QuickJS runs: scripts/build-fake.mjs bundles fake.ts into an iife that sets
// globalThis.__voidFake. Evaluate it in a bare vm context so nothing leaks in from Bun.
describe("bundled fake.js", () => {
  test("the bundle exists (run `bun run fake` to generate it)", () => {
    expect(existsSync(BUNDLE)).toBe(true);
  });

  const ctx = vm.createContext({
    // image.dataUri's svg-base64 branch falls back to TextEncoder + btoa when there is no Buffer.
    // The QuickJS prelude (prelude.js) defines btoa; a bare vm context has neither.
    TextEncoder,
    btoa,
  });
  // load at collection time, but report a load failure from a test rather than crash the file
  let loadError: unknown;
  try {
    if (existsSync(BUNDLE)) vm.runInContext(readFileSync(BUNDLE, "utf8"), ctx, { filename: "fake.js" });
  } catch (e) {
    loadError = e;
  }
  const bundled = (name: string) => (ctx as { __voidFake?: (n: string) => unknown }).__voidFake!(name);

  test("evaluates and sets __voidFake", () => {
    if (loadError) throw new Error(`fake.js failed to evaluate: ${(loadError as Error).message}`);
    expect(typeof (ctx as { __voidFake?: unknown }).__voidFake).toBe("function");
  });

  test.each([...FAKE_NAMES])("bundled %s gives a non-empty string", (name) => {
    exercise(bundled, name, BUNDLE_RUNS);
  });

  test("bundled lookup is prototype-safe", () => {
    expect(bundled("$notARealName")).toBeUndefined();
    expect(bundled("toString")).toBeUndefined();
    expect(bundled("__proto__")).toBeUndefined();
  });
});

// Guards the trim: if the generator stops dropping modules, the bundle silently grows back.
describe("fake-locale.json", () => {
  test("is generated (run `bun run fake`)", () => {
    expect(existsSync(LOCALE)).toBe(true);
  });

  test("has en only, and en drops unused modules", () => {
    if (!existsSync(LOCALE)) throw new Error(`${LOCALE} is missing; run \`bun run fake\` to generate it`);
    const data = JSON.parse(readFileSync(LOCALE, "utf8")) as Record<string, Record<string, unknown>>;
    // base is not in the JSON: fake.ts takes it from faker, which ships it with the Faker class anyway
    expect(Object.keys(data)).toEqual(["en"]);
    expect(typeof data.en).toBe("object");
    for (const trimmed of ["animal", "music", "airline"]) {
      expect(Object.prototype.hasOwnProperty.call(data.en, trimmed)).toBe(false);
    }
  });
});
