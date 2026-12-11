// Builds phosphor-map.js for icons.html: every icon voidHTTP draws, Lucide beside the Phosphor duotone drawing
// it would become, done the way ypacapy did it (2026-12-11, ypacapy .hallmark/build/icon-packs.mjs):
//   1. A name ypacapy already draws takes ypacapy's finished drawing (its DATA.ph): its Lucide-to-Phosphor pick
//      (MAP.ph), its own x, + and check (a 16-wide line, no tinted square), its recentring (NUDGE.ph).
//   2. A line glyph whose Phosphor duotone puts the same tinted square behind it is ours, drawn in ypacapy's
//      line (OWN below).
//   3. Anything else is Phosphor duotone from @phosphor-icons/core, picked in VOID below; icons.html centres
//      it on the 256 grid the way ypacapy's NUDGE does (vertical, steps of 4, only when 4 or more off).
// Usage: node .hallmark/preview/phosphor.mjs <@phosphor-icons/core/assets> [<ypacapy>/.hallmark/build/icon-packs.mjs]
// (npm pack @phosphor-icons/core, untar, pass package/assets). Phosphor Icons: MIT. Lucide: ISC.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const assets = process.argv[2];
const ypaPath = process.argv[3] ?? join(homedir(), "Playgrounds/rea/ypacapy/.hallmark/build/icon-packs.mjs");
if (!assets || !existsSync(join(assets, "duotone")) || !existsSync(ypaPath)) {
  console.error("usage: node phosphor.mjs <@phosphor-icons/core/assets> [<ypacapy icon-packs.mjs>]");
  process.exit(1);
}
const ypa = await import(pathToFileURL(ypaPath).href);
const YPA = ypa.DATA.ph.icons; // Lucide name -> finished body on the 256 grid
const YPA_PICK = ypa.MAP.ph; // Lucide name -> Phosphor name, where they differ
const YPA_OWN = new Set(Object.keys(ypa.OWN.ph));
const YPA_NUDGE = ypa.NUDGE.ph;

// ours, in ypacapy's line (16 wide on the 256 grid, round ends): Phosphor's duotone puts a tinted square behind these
const LINE = `fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"`;
const OWN = {
  // two ticks, Lucide's check-check on the 256 grid
  "check-check": `<path ${LINE} d="M184 72L76 180l-48-48M228 112l-72 72l-16-16"/>`,
  equal: `<path ${LINE} d="M56 100h144M56 156h144"/>`,
  // three lines, each shorter: Lucide's list-filter
  "list-filter": `<path ${LINE} d="M36 72h184M72 128h112M104 184h48"/>`,
  menu: `<path ${LINE} d="M40 72h176M40 128h176M40 184h176"/>`,
};

/** Lucide name -> Phosphor name, for names ypacapy doesn't draw. A name missing here is the same name in Phosphor. */
const VOID = {
  "arrow-down-wide-narrow": "sort-descending",
  "arrow-up-narrow-wide": "sort-ascending",
  ban: "prohibit",
  "bookmark-plus": "bookmarks-simple",
  bug: "bug",
  "check-check": "checks",
  "circle-help": "question",
  "circle-dashed": "circle-dashed",
  code: "code-simple",
  "corner-down-left": "arrow-elbow-down-left",
  "corner-down-right": "arrow-elbow-down-right",
  cloud: "cloud",
  upload: "upload-simple",
  equal: "equals",
  file: "file",
  "file-badge": "certificate",
  "file-json": "file-js",
  "file-key": "file-lock",
  "file-input": "file-arrow-down",
  "file-output": "export",
  "file-pen-line": "note-pencil",
  "file-text": "file-text",
  "file-up": "file-arrow-up",
  "file-x": "file-x",
  filter: "funnel",
  "git-compare-arrows": "git-diff",
  globe: "globe",
  import: "tray-arrow-down",
  keyboard: "keyboard",
  "library-big": "books",
  "list-filter": "funnel-simple",
  "list-x": "list-dashes",
  menu: "list",
  "panel-bottom": "square-half-bottom",
  "panel-left-open": "sidebar",
  "panel-right": "square-half",
  pause: "pause",
  plug: "plug",
  paperclip: "paperclip",
  scale: "scales",
  send: "paper-plane-tilt",
  "send-horizontal": "paper-plane-right",
  "shield-alert": "shield-warning",
  shuffle: "shuffle",
  settings: "gear",
  settings2: "gear-six",
  "sun-moon": "circle-half",
  table2: "table",
  trash: "trash",
  "trash-2": "trash",
  trash2: "trash",
  undo2: "arrow-u-up-left",
  wand: "magic-wand",
  "wrap-text": "arrow-u-down-left",
  "text-wrap": "arrow-u-down-left",
  wrap: "arrow-u-down-left",
  "sort-down": "sort-descending",
  "sort-up": "sort-ascending",
  "trending-down": "trend-down",
  hammer: "hammer",
  "arrow-up-right": "arrow-up-right",
  landmark: "bank",
  wallet: "wallet",
  "credit-card": "credit-card",
  banknote: "money",
  coins: "coins",
  "piggy-bank": "piggy-bank",
  receipt: "receipt",
  "hand-coins": "hand-coins",
  "circle-dollar-sign": "currency-circle-dollar",
  "badge-percent": "seal-percent",
  bitcoin: "currency-btc",
  calculator: "calculator",
  "chart-line": "chart-line",
  "chart-pie": "chart-pie",
  "chart-column": "chart-bar",
  "trending-up": "trend-up",
  gem: "diamonds-four",
  "shopping-cart": "shopping-cart",
  "shopping-bag": "shopping-bag",
  store: "storefront",
  tag: "tag",
  ticket: "ticket",
  gift: "gift",
  boxes: "stack-simple",
  warehouse: "warehouse",
  truck: "truck",
  barcode: "barcode",
  "qr-code": "qr-code",
  container: "shipping-container",
  forklift: "truck-trailer",
  "building-2": "buildings",
  building: "building",
  factory: "factory",
  briefcase: "briefcase",
  "user-round": "user",
  users: "users",
  contact: "address-book",
  handshake: "handshake",
  crown: "crown",
  school: "chalkboard-teacher",
  library: "books",
  "clipboard-list": "clipboard-text",
  calendar: "calendar-blank",
  "git-branch": "git-branch",
  "git-pull-request": "git-pull-request",
  "flask-conical": "flask",
  "test-tube": "test-tube",
  rocket: "rocket",
  puzzle: "puzzle-piece",
  workflow: "flow-arrow",
  webhook: "webhooks-logo",
  bot: "robot",
  brain: "brain",
  sparkles: "sparkle",
  cpu: "cpu",
  blocks: "squares-four",
  wrench: "wrench",
  router: "network",
  cable: "plugs-connected",
  satellite: "planet",
  "radio-tower": "cell-tower",
  wifi: "wifi-high",
  gauge: "gauge",
  "chart-network": "graph",
  waypoints: "path",
  hourglass: "hourglass",
  cog: "gear-fine",
  "fingerprint-pattern": "fingerprint",
  "scan-face": "scan-smiley",
  "badge-check": "seal-check",
  siren: "siren",
  vault: "vault",
  bell: "bell",
  mail: "envelope",
  "message-circle": "chat-circle",
  "message-square": "chat",
  phone: "phone",
  megaphone: "megaphone",
  "at-sign": "at",
  rss: "rss",
  video: "video-camera",
  earth: "globe-hemisphere-west",
  "map-pin": "map-pin",
  map: "map-trifold",
  compass: "compass",
  navigation: "navigation-arrow",
  plane: "airplane",
  car: "car",
  bus: "bus",
  "train-front": "train",
  ship: "boat",
  bike: "bicycle",
  hotel: "bed",
  mountain: "mountains",
  "tree-pine": "tree-evergreen",
  tent: "tent",
  anchor: "anchor",
  "heart-pulse": "heartbeat",
  heart: "heart",
  stethoscope: "stethoscope",
  pill: "pill",
  hospital: "hospital",
  apple: "orange",
  utensils: "fork-knife",
  coffee: "coffee",
  pizza: "pizza",
  dumbbell: "barbell",
  baby: "baby",
  "paw-print": "paw-print",
  "flower-2": "flower",
  sun: "sun",
  moon: "moon",
  flame: "flame",
  droplet: "drop",
  film: "film-strip",
  music: "music-note",
  headphones: "headphones",
  mic: "microphone",
  tv: "television",
  palette: "palette",
  "pen-tool": "pen-nib",
  newspaper: "newspaper",
  "graduation-cap": "graduation-cap",
  "gamepad-2": "game-controller",
  "dice-5": "dice-five",
  trophy: "trophy",
  medal: "medal",
  "party-popper": "confetti",
  clapperboard: "film-slate",
  zap: "lightning",
  star: "star",
  flag: "flag",
  target: "target",
  atom: "atom",
  infinity: "infinity",
  hexagon: "hexagon",
  diamond: "diamond",
  triangle: "triangle",
  circle: "circle",
  square: "square",
  box: "cube",
  lightbulb: "lightbulb",
  smile: "smiley",
  ghost: "ghost",
  cat: "cat",
  dog: "dog",
  bird: "bird",
  fish: "fish",
  rabbit: "rabbit",
  snowflake: "snowflake",
  umbrella: "umbrella",
};

// The app's own icon lists, read from src so the sheet stays in step with the code.
const root = join(here, "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const kebab = (s) => s.replace(/Icon$/, "").replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([a-zA-Z])(\d)/g, "$1-$2").toLowerCase();

const iconTsx = read("src/components/Icon.tsx");
const srcFiles = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? srcFiles(join(dir, e.name)) : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : [],
  );
const allSrc = srcFiles("src").map(read).join("\n");
const usedBy = (jsx) => (allSrc.match(new RegExp(`<${jsx}\\b`, "g")) || []).length;
// Icon.tsx either re-exports lucide-react (before the swap) or draws each export with PhIcon (after it)
const lucideBlock = iconTsx.match(/export \{([\s\S]*?)\} from "lucide-react"/);
const ui = lucideBlock
  ? lucideBlock[1]
      .replace(/\/\/.*$/gm, "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [from, as] = s.split(/\s+as\s+/);
        return { lucide: kebab(from), jsx: as || from, used: usedBy(as || from) };
      })
  : [...iconTsx.matchAll(/export const (\w+): IconType = \(p\) => <PhIcon \{\.\.\.p\} name="([a-z0-9-]+)"/g)].map((m) => ({ lucide: m[2], jsx: m[1], used: usedBy(m[1]) }));
if (!ui.some((u) => u.lucide === "github")) ui.push({ lucide: "github", jsx: "Github", used: usedBy("Github") });
ui.sort((a, b) => a.lucide.localeCompare(b.lucide));

const projTsx = read("src/components/ProjectIcon.tsx");
const groupRe = projTsx.includes('from "lucide-react"')
  ? /id: "([a-z]+)",\s*label: "([^"]+)",\s*icons: \[([\s\S]*?)\n {4}\],/g
  : /id: "([a-z]+)",\s*label: "([^"]+)",\s*icons: \[([^\]]*)\]/g;
const projects = [...projTsx.matchAll(groupRe)].map((m) => ({
  id: m[1],
  label: m[2],
  // ["landmark", LandmarkIcon] before the swap, "landmark" after it
  icons: [...m[3].matchAll(/"([a-z0-9-]+)"/g)].map((x) => x[1]),
}));

// Lucide path data: lucide-react's own icon modules first, the preview sprites for anything 1.x dropped (GitHub).
const lucide = {};
const lucideDir = join(root, "node_modules/lucide-react/dist/esm/icons");
const toSvg = (node) => node.map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
const pages = [];
const inline = new Set(); // <svg class="lucide lucide-x"> drawn whole in a preview page
for (const f of readdirSync(here).filter((f) => f.endsWith(".html") && f !== "icons.html").sort()) {
  const html = readFileSync(join(here, f), "utf8");
  for (const m of html.matchAll(/<symbol id="i-([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/symbol>/g)) lucide[m[1]] ??= m[2];
  for (const m of html.matchAll(/class="lucide lucide-([a-z0-9-]+)/g)) inline.add(m[1]);
  const title = (html.match(/<title>voidHTTP ([^<]*)<\/title>/) || [, f])[1].replace(/ preview$/, "");
  pages.push([f, title[0].toUpperCase() + title.slice(1)]);
}
for (const name of new Set([...ui.map((u) => u.lucide), ...projects.flatMap((g) => g.icons)])) {
  let p = join(lucideDir, `${name}.mjs`);
  if (!existsSync(p)) continue;
  // an alias module only re-exports its icon: follow it
  for (let alias; (alias = readFileSync(p, "utf8").match(/^export \{ default \} from '\.\/([a-z0-9-]+\.mjs)'/)); ) p = join(lucideDir, alias[1]);
  const data = readFileSync(p, "utf8").match(/const __iconData = (\{[\s\S]*?\});\n/)[1];
  lucide[name] = toSvg(new Function(`return ${data}`)().node);
}
// Every name a page or the app draws gets a body: ypacapy's, ours, or Phosphor duotone.
const inner = (svg) => svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const names = new Set([...ui.map((u) => u.lucide), ...projects.flatMap((g) => g.icons), ...Object.keys(lucide), ...inline]);
const body = {}; // Lucide name -> drawing on the 256 grid
const pick = {}; // Lucide name -> [Phosphor name or "ours", source: "ypacapy" | "ypacapy-own" | "own" | "core", ypacapy's nudge]
const missing = [];
for (const n of names) {
  if (YPA[n]) {
    body[n] = YPA[n];
    pick[n] = [YPA_OWN.has(n) ? "ours" : (YPA_PICK[n] ?? n), YPA_OWN.has(n) ? "ypacapy-own" : "ypacapy", YPA_NUDGE[n] ?? null];
  } else if (OWN[n]) {
    body[n] = OWN[n];
    pick[n] = ["ours", "own", null];
  } else {
    const ph = VOID[n] ?? n;
    const f = join(assets, "duotone", `${ph}-duotone.svg`);
    if (!existsSync(f)) { missing.push(`${n} (${ph})`); continue; }
    body[n] = `<g fill="currentColor">${inner(readFileSync(f, "utf8"))}</g>`;
    pick[n] = [ph, "core", null];
  }
}

// Centring, as ypacapy's NUDGE: Phosphor sits some drawings off the middle of its 256 grid, Lucide centres every one,
// and the layouts put icons beside text on that centre. Each Phosphor-core drawing is rendered (rsvg-convert), its ink
// box trimmed (ImageMagick), and it moves vertically in steps of 4 when 4 or more off. On ypacapy's own picks this
// gives its WebKit-measured NUDGE for 118 of 120 (the two it left alone on purpose). ypacapy's drawings come centred.
// Not the spinner: it turns on its centre.
function inkBox(drawing) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256"><g fill="none" stroke="none" color="#000">${drawing}</g></svg>`;
  const png = execFileSync("rsvg-convert", ["-f", "png"], { input: svg });
  const [w, h, x, y] = execFileSync("magick", ["png:-", "-alpha", "extract", "-threshold", "10%", "-trim", "-format", "%w %h %X %Y", "info:"], { input: png })
    .toString()
    .trim()
    .split(" ")
    .map((v) => parseInt(v, 10) / 4);
  return { x, y, w, h };
}
for (const [n, p] of Object.entries(pick)) {
  if (p[1] !== "core" || n === "loader-circle") continue;
  const b = inkBox(body[n]);
  const dy = Math.round((128 - (b.y + b.h / 2)) / 4) * 4;
  if (Math.abs(dy) >= 4) p[2] = [0, dy];
}

const appNames = [...ui.map((u) => u.lucide), ...projects.flatMap((g) => g.icons)];
const broken = [...missing, ...appNames.filter((n) => !lucide[n]).map((n) => `${n} (no Lucide path)`)];
if (broken.some((b) => appNames.includes(b.split(" ")[0]))) {
  console.error("app icons with no drawing:", broken.join(", "));
  process.exit(1);
}
if (missing.length) console.warn("preview-only names left in Lucide:", missing.join(", "));

const out = `/* Generated by phosphor.mjs from ypacapy's Phosphor pack, @phosphor-icons/core (MIT) and lucide-react (ISC). Do not edit by hand: change VOID or OWN there and rerun. */
window.PHOSPHOR = ${JSON.stringify({ body, pick, lucide, pages, ui, projects })};
`;
writeFileSync(join(here, "phosphor-map.js"), out);
const by = (src) => Object.values(pick).filter((p) => p[1] === src).length;
console.log(`phosphor-map.js: ${Object.keys(body).length} names (ypacapy ${by("ypacapy") + by("ypacapy-own")}, ours ${by("own")}, Phosphor core ${by("core")}), ${pages.length} pages, ${(out.length / 1024).toFixed(0)} KB`);

// src/components/phosphor.ts: the drawings the app ships, for every name Icon.tsx and ProjectIcon.tsx draw. Bodies
// carry their centring (ypacapy's come centred; core ones take the translate measured above).
const shipped = [...new Set(appNames)].sort();
const centred = (n) => (pick[n][1] === "core" && pick[n][2] ? `<g transform="translate(${pick[n][2][0]} ${pick[n][2][1]})">${body[n]}</g>` : body[n]);
const MIT = `/*! @license Phosphor Icons (https://phosphoricons.com), used by voidHTTP's UI and project icons.
 * MIT License
 *
 * Copyright (c) 2023 Phosphor Icons
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */`;
const ts = `${MIT}
// Generated by .hallmark/preview/phosphor.mjs from Phosphor Icons 2.1.1, duotone weight: ypacapy's picks and drawings
// where it has them, @phosphor-icons/core for the rest. Do not edit by hand: change VOID or OWN there and rerun.
// Each value is the inside of a 256 x 256 <svg>. Keys are the Lucide names voidHTTP used before, so Icon.tsx kept its
// export names and the project icon keys stored in workspace.json still resolve. Nine are line drawings in Phosphor's
// style without the 20% square its duotone puts behind them: x, plus, check and the two sidebar toggles (ypacapy's),
// check-check, equal, list-filter and menu (voidHTTP's). Some sit in a <g transform="translate(…)"> that centres them
// on the grid (Phosphor leaves shields, locks and chevrons off the middle).
export const PH = {
${shipped.map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(centred(n))},`).join("\n")}
} as const;

export type PhName = keyof typeof PH;
`;
writeFileSync(join(root, "src/components/phosphor.ts"), ts);
console.log(`src/components/phosphor.ts: ${shipped.length} drawings, ${(ts.length / 1024).toFixed(0)} KB`);
