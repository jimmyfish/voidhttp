import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PH } from "./phosphor";

/**
 * The UI icons: Icon.tsx and ProjectIcon.tsx draw Phosphor duotone pictures from phosphor.ts on its 256 grid.
 * A few line drawings (x, plus, check and friends) are our own. Icon.tsx and ProjectIcon.tsx are read as
 * text, so the test needs neither JSX nor their CSS imports.
 */

const HERE = import.meta.dir;
const SRC = join(HERE, "..");
const read = (file: string) => readFileSync(join(HERE, file), "utf8");
const drawing = (name: string): string | undefined => (PH as Record<string, string>)[name];

const iconTsx = read("Icon.tsx");
const used = [...iconTsx.matchAll(/<PhIcon \{\.\.\.p\} name="([a-z0-9-]+)"/g)].map((m) => m[1]);

/** Our own drawings: a plain line, no tinted square behind it. */
// Phosphor's 20% tinted layer: opacity=".2" from ypacapy's pack, opacity="0.2" from @phosphor-icons/core
const TINT = /opacity="0?\.2"/;
const LINES = ["x", "plus", "check", "panel-left-close", "panel-left-open", "check-check", "equal", "list-filter", "menu"];

/**
 * Every project icon key ever offered in the icon picker. These keys are stored in workspace.json, so a key
 * must never disappear: a project saved with it would lose its icon. Frozen from ProjectIcon.tsx before the
 * Phosphor swap, in file order. Add new keys freely; never remove one.
 */
const PROJECT_ICON_KEYS = [
  "landmark", "wallet", "credit-card", "banknote", "coins", "piggy-bank", "receipt", "hand-coins",
  "circle-dollar-sign", "badge-percent", "bitcoin", "calculator", "chart-line", "chart-pie", "chart-column",
  "trending-up", "scale", "gem", "shopping-cart", "shopping-bag", "store", "tag", "ticket", "gift", "package",
  "boxes", "warehouse", "truck", "barcode", "qr-code", "container", "forklift", "building-2", "building",
  "factory", "briefcase", "user-round", "users", "contact", "id-card", "handshake", "crown", "school",
  "library", "clipboard-list", "calendar", "code-xml", "terminal", "braces", "git-branch", "git-pull-request",
  "bug", "flask-conical", "test-tube", "rocket", "puzzle", "workflow", "webhook", "bot", "brain", "sparkles",
  "cpu", "blocks", "wrench", "server", "database", "cloud", "hard-drive", "network", "router", "layers",
  "cable", "plug", "satellite", "radio-tower", "wifi", "gauge", "activity", "chart-network", "waypoints",
  "hourglass", "cog", "shield-check", "shield", "lock", "key-round", "fingerprint-pattern", "scan-face", "eye",
  "badge-check", "siren", "vault", "bell", "mail", "inbox", "send", "message-circle", "message-square",
  "phone", "megaphone", "at-sign", "rss", "video", "radio", "globe", "earth", "map-pin", "map", "compass",
  "navigation", "plane", "car", "bus", "train-front", "ship", "bike", "house", "hotel", "mountain",
  "tree-pine", "tent", "anchor", "heart-pulse", "heart", "stethoscope", "pill", "hospital", "apple",
  "utensils", "coffee", "pizza", "dumbbell", "baby", "paw-print", "leaf", "flower-2", "sun", "moon", "flame",
  "droplet", "camera", "image", "film", "music", "headphones", "mic", "tv", "palette", "pen-tool", "book-open",
  "newspaper", "graduation-cap", "gamepad-2", "dice-5", "trophy", "medal", "party-popper", "clapperboard",
  "zap", "star", "flag", "bookmark", "target", "atom", "infinity", "hexagon", "diamond", "triangle", "circle",
  "square", "box", "clock", "lightbulb", "smile", "ghost", "cat", "dog", "bird", "fish", "rabbit", "snowflake",
  "umbrella",
];

/** Every .ts and .tsx file under src/, this test file left out. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    if (!/\.tsx?$/.test(e.name) || p === import.meta.path) return [];
    return [p];
  });
}

describe("icons", () => {
  test("every icon Icon.tsx draws has a drawing", () => {
    expect(used.length).toBeGreaterThan(100);
    const missing = used.filter((name) => !drawing(name));
    expect(missing).toEqual([]);
  });

  test("every project icon a user may have stored still has a drawing", () => {
    expect(PROJECT_ICON_KEYS.length).toBe(182);
    expect(new Set(PROJECT_ICON_KEYS).size).toBe(182);
    const missing = PROJECT_ICON_KEYS.filter((key) => !drawing(key));
    expect(missing).toEqual([]);
  });

  test("every drawing is only SVG shapes, nothing that runs or loads", () => {
    for (const [name, body] of Object.entries(PH) as [string, string][]) {
      const where = `${name}: ${body.slice(0, 60)}`;
      expect(body.startsWith("<"), where).toBe(true);
      expect(body, where).not.toMatch(/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i);
      // A link may point inside the drawing (#id), never to a file or URL outside it.
      expect(body, where).not.toMatch(/(?:xlink:)?href\s*=\s*["'](?!#)/i);
    }
  });

  test("the line drawings are lines, with no tinted square behind them", () => {
    for (const name of LINES) {
      const body = drawing(name);
      expect(body, name).toBeDefined();
      expect(body, name).toContain('stroke="currentColor"');
      expect(body, name).not.toMatch(TINT);
    }
  });

  test("the other drawings are Phosphor duotone", () => {
    const duotone = Object.entries(PH).filter(([name]) => !LINES.includes(name)) as [string, string][];
    // filled, not stroked: most sit in a <g fill="currentColor">, a few (activity) put the fill on the path
    for (const [name, body] of duotone) expect(body, name).toContain('fill="currentColor"');
    // Nearly all carry the tinted layer; a few Phosphor pictures have none, so this is not checked one by one.
    const tinted = duotone.filter(([, body]) => TINT.test(body)).length;
    expect(tinted / duotone.length).toBeGreaterThan(0.9);
  });

  test("the MIT notice ships with the drawings", () => {
    const src = read("phosphor.ts");
    expect(src.startsWith("/*! @license Phosphor Icons")).toBe(true);
    expect(src).toContain("Copyright (c) 2023 Phosphor Icons");
  });

  test("no source file imports lucide-react", () => {
    const importer = /from\s*["']lucide-react["']|import\s*\(\s*["']lucide-react["']|require\(\s*["']lucide-react["']/;
    const offenders = sources(SRC).filter((file) => importer.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  test("ico and icoLg carry no strokeWidth", () => {
    const objects = [...iconTsx.matchAll(/export const (ico|icoLg)\b[^=]*=\s*\{[^}]*\}/g)];
    expect(objects.map((m) => m[1]).sort()).toEqual(["ico", "icoLg"]);
    for (const m of objects) expect(m[0], m[1]).not.toContain("strokeWidth");
  });
});
