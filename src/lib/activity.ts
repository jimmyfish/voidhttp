/**
 * Home's activity: requests sent per local day, as activity.json keeps them (see ActivityDoc). History keeps only its
 * latest entries, so the heatmap counts from this, never from history (history only seeds it once, on first load).
 */
import type { ActivityDays, HistoryEntry } from "../types";

/** Days activity.json keeps: 53 weeks, more than the heatmap shows. */
export const ACTIVITY_KEEP_DAYS = 371;
/** Weeks the heatmap shows, ending this week. */
export const HEAT_WEEKS = 26;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** The local calendar day of `t` as YYYY-MM-DD. */
export const dayKey = (t: number | Date): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** The kind a send counts under: its `method` upper-cased (GET when empty). */
export const sendKey = (method: string | undefined): string => (method ?? "").trim().toUpperCase() || "GET";

const LABELS: Record<string, string> = { GQL: "GraphQL", GRPC: "gRPC", WS: "WebSocket", SIO: "Socket.IO", KAFKA: "Kafka", MQTT: "MQTT", PUBSUB: "Pub/Sub" };
const TOKENS = new Set(["get", "post", "put", "patch", "delete", "head", "options", "gql", "grpc", "ws", "sio", "kafka", "mqtt", "pubsub"]);

/** How a kind is named on Home: HTTP methods as they are, the other protocols by name (GRPC is gRPC). */
export const kindLabel = (key: string): string => LABELS[key] ?? key;

/** The kind's colour: its method token, `--m-other` for one without a token. */
export const kindColor = (key: string): string => {
  const k = key.toLowerCase();
  return `var(--m-${TOKENS.has(k) ? k : "other"})`;
};

/** `days` with one more send of `method` on the day of `at`. Never changes `days`. */
export function addSend(days: ActivityDays, method: string | undefined, at: number = Date.now()): ActivityDays {
  const day = dayKey(at);
  const key = sendKey(method);
  const row = days[day] ?? {};
  return { ...days, [day]: { ...row, [key]: (row[key] ?? 0) + 1 } };
}

/** Activity counted from history entries: what seeds activity.json the first time, so Home doesn't start empty. */
export function fromHistory(entries: readonly Pick<HistoryEntry, "at" | "request">[]): ActivityDays {
  const days: ActivityDays = {};
  for (const e of entries) {
    if (!e || typeof e.at !== "number" || !Number.isFinite(e.at) || !e.request) continue;
    const day = dayKey(e.at);
    const key = sendKey(e.request.method);
    const row = (days[day] ??= {});
    row[key] = (row[key] ?? 0) + 1;
  }
  return days;
}

/** The days of `days` within the last `keep` days before `now`'s day (that day included). */
export function pruneDays(days: ActivityDays, now: number = Date.now(), keep: number = ACTIVITY_KEEP_DAYS): ActivityDays {
  const d = new Date(now);
  const cutoff = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (keep - 1)));
  const out: ActivityDays = {};
  for (const [k, v] of Object.entries(days)) if (k >= cutoff) out[k] = v;
  return out;
}

/** The `days` of a loaded activity.json, checked: well-formed day keys, counts that are whole numbers above 0. Anything else is dropped. */
export function readDays(raw: unknown): ActivityDays {
  const out: ActivityDays = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [day, row] of Object.entries(raw as Record<string, unknown>)) {
    if (!DAY_RE.test(day) || !row || typeof row !== "object" || Array.isArray(row)) continue;
    const kept: Record<string, number> = {};
    for (const [k, n] of Object.entries(row as Record<string, unknown>)) {
      if (typeof n === "number" && Number.isInteger(n) && n > 0 && k.trim()) kept[sendKey(k)] = (kept[sendKey(k)] ?? 0) + n;
    }
    if (Object.keys(kept).length) out[day] = kept;
  }
  return out;
}

/** One day of the heatmap. */
export interface HeatDay {
  key: string;
  date: Date;
  /** requests sent that day */
  n: number;
  /** by kind (see sendKey) */
  by: Record<string, number>;
}

/**
 * The heatmap's days: `weeks` × 7 days ending on `today`, oldest first. `lead` is the number of blank cells before
 * the first day, so the rows run Monday to Sunday.
 */
export function heatWindow(days: ActivityDays, today: Date = new Date(), weeks: number = HEAT_WEEKS): { cells: HeatDay[]; lead: number } {
  const cells: HeatDay[] = [];
  for (let i = weeks * 7 - 1; i >= 0; i--) {
    // day arithmetic on the calendar, so a DST change never skips or repeats a day
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = dayKey(date);
    const by = days[key] ?? {};
    cells.push({ key, date, n: Object.values(by).reduce((s, k) => s + k, 0), by });
  }
  return { cells, lead: (cells[0].date.getDay() + 6) % 7 };
}

/** A cell's shade, 0 to 4: 0 for no requests, else relative to the busiest day shown (`max`). */
export const heatLevel = (n: number, max: number): number => (n <= 0 || max <= 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 4)));

/**
 * The month each week column is labelled with: the month of the column's first day, only where it changes from the
 * column before. Null for the other columns, and always for the first one.
 */
export function monthLabels(cells: readonly HeatDay[], lead: number): (number | null)[] {
  const cols = Math.ceil((lead + cells.length) / 7);
  const out: (number | null)[] = [];
  let last = -1;
  for (let w = 0; w < cols; w++) {
    const m = cells[Math.max(0, w * 7 - lead)].date.getMonth();
    out.push(w > 0 && m !== last ? m : null);
    last = m;
  }
  return out;
}

export interface HeatFacts {
  total: number;
  /** the day with the most requests, the earliest on a tie; null when nothing was sent */
  busiest: HeatDay | null;
  /** the longest run of days in a row with at least one request */
  longest: number;
  /** days in a row with a request, up to today; today still empty doesn't break it (it counts up to yesterday) */
  current: number;
  /** the kind sent most, with its share of the total in whole percent; null when nothing was sent */
  top: { key: string; n: number; share: number } | null;
}

/** The figures beside the heatmap, all from `cells`. */
export function heatFacts(cells: readonly HeatDay[]): HeatFacts {
  let total = 0;
  let busiest: HeatDay | null = null;
  let longest = 0;
  let run = 0;
  const by: Record<string, number> = {};
  for (const c of cells) {
    total += c.n;
    if (c.n > 0 && (!busiest || c.n > busiest.n)) busiest = c;
    run = c.n > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
    for (const [k, n] of Object.entries(c.by)) by[k] = (by[k] ?? 0) + n;
  }
  let i = cells.length - 1;
  if (i >= 0 && cells[i].n === 0) i--;
  let current = 0;
  for (; i >= 0 && cells[i].n > 0; i--) current++;
  // most sent first; on a tie, the kind named first alphabetically, so the pick doesn't change between renders
  const best = Object.entries(by).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const top = best && total > 0 ? { key: best[0], n: best[1], share: Math.round((best[1] / total) * 100) } : null;
  return { total, busiest, longest, current, top };
}
