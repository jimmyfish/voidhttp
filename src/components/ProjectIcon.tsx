import "./ProjectIcon.css";
import type { CSSProperties } from "react";
import { PhIcon, type IconProps, type IconType } from "./Icon";
import type { PhName } from "./phosphor";

/**
 * The icons a project can wear, in picker order, grouped for the picker's sections. Keys are Lucide names and are
 * stored in workspace.json: never rename or drop one. The drawings are Phosphor duotone, from phosphor.ts.
 */
const GROUPS: { id: string; label: string; icons: PhName[] }[] = [
  {
    id: "finance",
    label: "Money",
    icons: [
      "landmark", "wallet", "credit-card", "banknote", "coins", "piggy-bank", "receipt", "hand-coins",
      "circle-dollar-sign", "badge-percent", "bitcoin", "calculator", "chart-line", "chart-pie",
      "chart-column", "trending-up", "scale", "gem",
    ],
  },
  {
    id: "commerce",
    label: "Commerce",
    icons: [
      "shopping-cart", "shopping-bag", "store", "tag", "ticket", "gift", "package", "boxes", "warehouse",
      "truck", "barcode", "qr-code", "container", "forklift",
    ],
  },
  {
    id: "work",
    label: "Work & people",
    icons: [
      "building-2", "building", "factory", "briefcase", "user-round", "users", "contact", "id-card",
      "handshake", "crown", "school", "library", "clipboard-list", "calendar",
    ],
  },
  {
    id: "dev",
    label: "Code",
    icons: [
      "code-xml", "terminal", "braces", "git-branch", "git-pull-request", "bug", "flask-conical", "test-tube",
      "rocket", "puzzle", "workflow", "webhook", "bot", "brain", "sparkles", "cpu", "blocks", "wrench",
    ],
  },
  {
    id: "infra",
    label: "Infra & data",
    icons: [
      "server", "database", "cloud", "hard-drive", "network", "router", "layers", "cable", "plug",
      "satellite", "radio-tower", "wifi", "gauge", "activity", "chart-network", "waypoints", "hourglass",
      "cog",
    ],
  },
  {
    id: "security",
    label: "Security",
    icons: [
      "shield-check", "shield", "lock", "key-round", "fingerprint-pattern", "scan-face", "eye", "badge-check",
      "siren", "vault",
    ],
  },
  {
    id: "comms",
    label: "Messaging",
    icons: [
      "bell", "mail", "inbox", "send", "message-circle", "message-square", "phone", "megaphone", "at-sign",
      "rss", "video", "radio",
    ],
  },
  {
    id: "places",
    label: "Places & travel",
    icons: [
      "globe", "earth", "map-pin", "map", "compass", "navigation", "plane", "car", "bus", "train-front",
      "ship", "bike", "house", "hotel", "mountain", "tree-pine", "tent", "anchor",
    ],
  },
  {
    id: "life",
    label: "Health & life",
    icons: [
      "heart-pulse", "heart", "stethoscope", "pill", "hospital", "apple", "utensils", "coffee", "pizza",
      "dumbbell", "baby", "paw-print", "leaf", "flower-2", "sun", "moon", "flame", "droplet",
    ],
  },
  {
    id: "media",
    label: "Media & play",
    icons: [
      "camera", "image", "film", "music", "headphones", "mic", "tv", "palette", "pen-tool", "book-open",
      "newspaper", "graduation-cap", "gamepad-2", "dice-5", "trophy", "medal", "party-popper", "clapperboard",
    ],
  },
  {
    id: "misc",
    label: "Shapes & marks",
    icons: [
      "zap", "star", "flag", "bookmark", "target", "atom", "infinity", "hexagon", "diamond", "triangle",
      "circle", "square", "box", "clock", "lightbulb", "smile", "ghost", "cat", "dog", "bird", "fish",
      "rabbit", "snowflake", "umbrella",
    ],
  },
];

/** One stable component per key, built once here so renders never make a new component type. */
const component = (name: PhName): IconType => {
  const C = (p: IconProps) => <PhIcon {...p} name={name} />;
  C.displayName = `ProjectIcon(${name})`;
  return C;
};

export const PROJECT_ICON_GROUPS: { id: string; label: string; icons: [string, IconType][] }[] = GROUPS.map((g) => ({
  ...g,
  icons: g.icons.map((name): [string, IconType] => [name, component(name)]),
}));

export const PROJECT_ICONS: Record<string, IconType> = Object.fromEntries(PROJECT_ICON_GROUPS.flatMap((g) => g.icons));

/** Words people search for that are not in the icon's own name. */
export const PROJECT_ICON_WORDS: Record<string, string> = {
  landmark: "bank government finance",
  wallet: "money pay ewallet",
  "credit-card": "card payment debit visa",
  banknote: "cash money bill",
  coins: "money cash",
  "piggy-bank": "savings deposit",
  receipt: "invoice bill transaction",
  "hand-coins": "loan lending donate",
  "circle-dollar-sign": "money price usd",
  "badge-percent": "discount promo interest",
  bitcoin: "crypto btc",
  calculator: "accounting math",
  "chart-line": "analytics stats graph",
  "chart-pie": "analytics report",
  "chart-column": "analytics bar report",
  "trending-up": "growth stocks invest",
  scale: "legal law balance compliance",
  gem: "premium jewel",
  "shopping-cart": "shop ecommerce basket",
  "shopping-bag": "shop retail",
  store: "shop merchant retail",
  tag: "price label",
  ticket: "event booking",
  gift: "reward voucher",
  package: "parcel order delivery",
  boxes: "inventory stock",
  warehouse: "logistics storage",
  truck: "delivery shipping logistics",
  barcode: "scan sku",
  "qr-code": "scan qris pay",
  container: "docker shipping",
  forklift: "logistics",
  "building-2": "company office",
  building: "office company",
  factory: "manufacturing industry",
  briefcase: "work business job",
  "user-round": "person profile account",
  users: "team group people",
  contact: "address book crm",
  "id-card": "identity kyc ktp",
  handshake: "partner deal agreement",
  crown: "vip admin",
  school: "education",
  library: "books",
  "clipboard-list": "tasks todo",
  calendar: "date schedule",
  "code-xml": "html api dev",
  terminal: "cli shell console",
  braces: "json object",
  "git-branch": "version control",
  "git-pull-request": "pr review",
  bug: "debug issue",
  "flask-conical": "lab test experiment",
  "test-tube": "lab qa",
  rocket: "launch deploy startup",
  puzzle: "plugin extension",
  workflow: "pipeline automation",
  webhook: "callback event",
  bot: "ai robot chatbot",
  brain: "ai ml",
  sparkles: "ai magic new",
  cpu: "chip hardware",
  blocks: "modules components",
  wrench: "tools settings maintenance",
  server: "backend host",
  database: "db sql storage",
  cloud: "aws gcp azure",
  "hard-drive": "disk storage",
  network: "topology",
  router: "network",
  layers: "stack",
  cable: "connection",
  plug: "integration connect",
  satellite: "space",
  "radio-tower": "broadcast signal",
  wifi: "internet wireless",
  gauge: "performance speed",
  activity: "monitoring health pulse",
  "chart-network": "graph nodes",
  waypoints: "route gateway",
  hourglass: "time cron queue",
  cog: "settings config",
  "shield-check": "security safe verified",
  shield: "security protection",
  lock: "auth private",
  "key-round": "auth api key token",
  "fingerprint-pattern": "biometric identity auth",
  "scan-face": "biometric face id kyc",
  eye: "monitor view watch",
  "badge-check": "verified approved",
  siren: "alert incident fraud",
  vault: "safe secrets",
  bell: "notification alert",
  mail: "email",
  inbox: "email queue",
  send: "message",
  "message-circle": "chat",
  "message-square": "chat sms",
  phone: "call telephony mobile",
  megaphone: "marketing announce",
  "at-sign": "email mention",
  rss: "feed",
  video: "call meeting",
  radio: "broadcast",
  globe: "web internet world",
  earth: "world global",
  "map-pin": "location place",
  map: "location maps",
  compass: "explore direction",
  navigation: "gps",
  plane: "travel flight airline",
  car: "ride auto",
  bus: "transport",
  "train-front": "rail transport",
  ship: "boat sea",
  bike: "ride",
  house: "home property",
  hotel: "travel stay",
  mountain: "outdoor",
  "tree-pine": "nature",
  tent: "camping",
  anchor: "port marine",
  "heart-pulse": "health medical",
  heart: "love favourite",
  stethoscope: "doctor medical",
  pill: "pharmacy medicine",
  hospital: "health clinic",
  apple: "food",
  utensils: "food restaurant",
  coffee: "cafe",
  pizza: "food",
  dumbbell: "gym fitness",
  baby: "kids",
  "paw-print": "pet animal",
  leaf: "eco green",
  "flower-2": "nature",
  sun: "day weather",
  moon: "night",
  flame: "hot fire",
  droplet: "water",
  camera: "photo",
  image: "photo picture",
  film: "movie",
  music: "audio song",
  headphones: "audio",
  mic: "audio voice podcast",
  tv: "television screen",
  palette: "design art colour",
  "pen-tool": "design vector",
  "book-open": "docs read",
  newspaper: "news blog",
  "graduation-cap": "education school",
  "gamepad-2": "games play",
  "dice-5": "games random",
  trophy: "win award",
  medal: "award",
  "party-popper": "celebrate",
  clapperboard: "film video",
  zap: "fast power lightning",
  star: "favourite",
  flag: "report country",
  bookmark: "save",
  target: "goal",
  atom: "science react",
  infinity: "loop",
  clock: "time",
  lightbulb: "idea",
  smile: "happy",
  ghost: "void",
  cat: "pet",
  dog: "pet",
  bird: "animal",
  fish: "animal",
  rabbit: "animal",
  snowflake: "cold winter",
  umbrella: "insurance weather",
};

/** Fallback for a project created before icons existed (the migrated "My project"). */
const FALLBACK = PROJECT_ICONS.layers;

export const PROJECT_COLORS: { id: number; name: string }[] = [
  { id: 1, name: "Blue" },
  { id: 2, name: "Green" },
  { id: 3, name: "Orange" },
  { id: 4, name: "Purple" },
  { id: 5, name: "Teal" },
  { id: 6, name: "Pink" },
];

export const tileStyle = (color: number) =>
  ({ "--fg": `var(--proj-${color}-fg)`, "--bg": `var(--proj-${color}-bg)` }) as CSSProperties;

export function ProjectTile({ icon, color, small }: { icon: string; color: number; small?: boolean }) {
  const I = PROJECT_ICONS[icon] ?? FALLBACK;
  return (
    <span className={`proj-tile${small ? " proj-tile--sm" : ""}`} style={tileStyle(color)}>
      <I className="ico" size={small ? 13 : 22} aria-hidden="true" />
    </span>
  );
}

/** A random icon and colour for a new project, so new projects don't all start the same. `not` skips the current pick. */
export function randomMark(not?: { icon: string; color: number }) {
  const icons = Object.keys(PROJECT_ICONS).filter((k) => k !== not?.icon);
  const colors = PROJECT_COLORS.map((c) => c.id).filter((c) => c !== not?.color);
  return { icon: icons[Math.floor(Math.random() * icons.length)], color: colors[Math.floor(Math.random() * colors.length)] };
}
