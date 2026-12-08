import { describe, expect, test } from "bun:test";
import { BUILTIN, findScheme, schemeInk } from "./themes";

describe("schemeInk", () => {
  test("a built-in scheme gives tokens.css's ink", () => {
    expect(schemeInk("void-light")).toBe(BUILTIN["void-light"].ink);
    expect(schemeInk("void-dark")).toBe(BUILTIN["void-dark"].ink);
  });

  test("a Ghostty scheme gives its foreground", () => {
    expect(schemeInk("dracula")).toBe("#f8f8f2");
    expect(schemeInk("solarized-light")).toBe(findScheme("solarized-light")!.g.fg);
  });

  test("an unknown id falls back to the light ink", () => {
    expect(schemeInk("no-such-scheme")).toBe(BUILTIN["void-light"].ink);
  });
});
