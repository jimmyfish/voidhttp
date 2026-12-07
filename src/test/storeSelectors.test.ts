import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * zustand 5 compares a selector's result with Object.is and re-renders when it changed. A selector that
 * builds a new array or object on every call never settles: React stops with "Maximum update depth
 * exceeded" and the whole window goes blank. Selectors must return something already in the store,
 * a primitive, or a shared constant; build derived values with useMemo, or wrap the selector in useShallow.
 */

const SRC = join(import.meta.dir, "..");

/** Patterns that make a new array or object each time the selector runs. */
const FRESH: [RegExp, string][] = [
  [/\?\?\s*\[\s*\]/, "?? []"],
  [/\|\|\s*\[\s*\]/, "|| []"],
  [/\?\?\s*\{\s*\}/, "?? {}"],
  [/\|\|\s*\{\s*\}/, "|| {}"],
  [/=>\s*\(\s*\{/, "returns an object literal"],
  [/=>\s*\[/, "returns an array literal"],
  [/\.(filter|map|slice|concat|flatMap|toSorted|toReversed)\(/, "array method that copies"],
  [/\bObject\.(keys|values|entries|fromEntries|assign)\(/, "Object helper that copies"],
  [/\[\s*\.\.\./, "array spread"],
  [/\{\s*\.\.\./, "object spread"],
];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "test" ? [] : sources(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

/** The selector passed to each `useStore(...)` call: the text up to its matching close paren. */
function selectors(code: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  for (const m of code.matchAll(/\buseStore\(/g)) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    while (i < code.length && depth > 0) {
      const c = code[i];
      if (c === "(") depth++;
      else if (c === ")") depth--;
      i++;
    }
    const text = code.slice(start, i - 1);
    // useShallow compares item by item: a fresh list with the same items is fine there
    if (!text.trim() || /^\s*useShallow\(/.test(text)) continue;
    out.push({ line: code.slice(0, m.index).split("\n").length, text });
  }
  return out;
}

describe("useStore selectors", () => {
  test("finds the selectors it checks", () => {
    expect(sources(SRC).flatMap((f) => selectors(readFileSync(f, "utf8"))).length).toBeGreaterThan(20);
  });

  test("none builds a new array or object on each call", () => {
    const bad: string[] = [];
    for (const file of sources(SRC)) {
      for (const { line, text } of selectors(readFileSync(file, "utf8"))) {
        const hit = FRESH.find(([re]) => re.test(text));
        if (hit) bad.push(`${relative(SRC, file)}:${line} ${hit[1]}: ${text.replace(/\s+/g, " ").trim()}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test("catches the pattern that blanked the window", () => {
    const old = "const examples = useStore((s) => s.node?.examples ?? []);";
    expect(selectors(old).some(({ text }) => FRESH.some(([re]) => re.test(text)))).toBe(true);
  });
});
