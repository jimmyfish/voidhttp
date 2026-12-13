import { describe, expect, test } from "bun:test";
import { BUILTIN, findScheme, isDark, schemeInk, sideCss } from "./themes";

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

describe("Slack schemes", () => {
  test("Slack Light is light and Slack Dark is dark, so each lands in its picker slot", () => {
    expect(isDark(findScheme("slack-light")!)).toBe(false);
    expect(isDark(findScheme("slack-dark")!)).toBe(true);
  });
});

describe("sideCss", () => {
  test("a scheme without a side colour adds no CSS", () => {
    expect(sideCss(undefined)).toBe("");
    expect(sideCss(findScheme("dracula"))).toBe("");
  });

  test("Slack recolours the frame and the sidebar aubergine and gives menus there the main set back", () => {
    const css = sideCss(findScheme("slack-light"));
    expect(css).toContain(":is(.app-strip, .rail, .sidebar) {");
    expect(css).toContain(".sidebar { background: #3f0e40;");
    expect(css).toContain(".sidebar .row[aria-current=\"page\"]");
    expect(css).toContain(":is(:is(.app-strip, .rail, .sidebar), .home) :is(.menu, .dialog)");
  });

  test("Home follows the frame only in Slack Dark", () => {
    expect(sideCss(findScheme("slack-dark"))).toContain(".home { --color-");
    expect(sideCss(findScheme("slack-light"))).not.toContain(".home { --color-");
  });
});
