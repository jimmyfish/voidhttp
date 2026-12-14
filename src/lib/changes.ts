/**
 * What an unsaved tab changed, part by part, for the dialog that asks before closing it.
 * Same rules as the unsaved dot (sameRequest in model.ts, sameInherited in store/settingsTabs.ts):
 * ids are left out, a missing field equals undefined or an empty list, and a row with no key and no value is no row.
 */
import { findNode, toRequestDef } from "./model";
import { settingsOf, tidyInherited } from "./inherit";
import type { Collection, RequestDef, Tab } from "../types";

/** One part of a tab that differs from what is saved, e.g. { label: "Headers", count: 2 }. */
export interface Change {
  label: string;
  count?: number;
}

const blankRow = (v: unknown) => !!v && typeof v === "object" && (v as { key?: unknown }).key === "" && !(v as { value?: unknown }).value;

/** Deep equality as model.ts has it for the unsaved dot. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const emptyA = a === undefined || (Array.isArray(a) && a.every(blankRow));
  const emptyB = b === undefined || (Array.isArray(b) && b.every(blankRow));
  if (emptyA && emptyB) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    const x = a.filter((v) => !blankRow(v));
    const y = b.filter((v) => !blankRow(v));
    return x.length === y.length && x.every((v, i) => same(v, y[i]));
  }
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) || Array.isArray(b)) return false;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
  for (const k of keys) if (k !== "id" && !same(ra[k], rb[k])) return false;
  return true;
}

/** A row as text with ids left out and keys sorted, so equal rows match whatever order their fields were written in. */
function rowKey(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(rowKey).join(",")}]`;
  if (v && typeof v === "object") {
    const r = v as Record<string, unknown>;
    const keys = Object.keys(r).filter((k) => k !== "id" && r[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${rowKey(r[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** How many rows changed between two lists: rows added or removed, whichever is more; 1 when only the order moved. */
function rowCount(mine: unknown[] | undefined, saved: unknown[] | undefined): number {
  const left = new Map<string, number>();
  for (const r of (saved ?? []).filter((v) => !blankRow(v))) left.set(rowKey(r), (left.get(rowKey(r)) ?? 0) + 1);
  let added = 0;
  for (const r of (mine ?? []).filter((v) => !blankRow(v))) {
    const k = rowKey(r);
    const n = left.get(k) ?? 0;
    if (n) left.set(k, n - 1);
    else added++;
  }
  let removed = 0;
  for (const n of left.values()) removed += n;
  return Math.max(added, removed, 1);
}

/** The part of a request a field belongs to, in the order the request pane shows them; `list` parts get a count. */
const PARTS: { key: keyof RequestDef; label: string; list?: boolean }[] = [
  { key: "name", label: "Name" },
  { key: "method", label: "Method" },
  { key: "url", label: "URL" },
  { key: "params", label: "Params", list: true },
  { key: "pathVars", label: "Path variables", list: true },
  { key: "headers", label: "Headers", list: true },
  { key: "body", label: "Body" },
  { key: "auth", label: "Auth" },
  { key: "grpc", label: "gRPC" },
  { key: "ws", label: "WebSocket" },
  { key: "sio", label: "Socket.IO" },
  { key: "kafka", label: "Kafka" },
  { key: "mqtt", label: "MQTT" },
  { key: "pubsub", label: "Pub/Sub" },
  { key: "gql", label: "GraphQL" },
  { key: "scripts", label: "Scripts" },
  { key: "assertions", label: "Assert", list: true },
  { key: "description", label: "Description" },
  { key: "options", label: "Settings" },
];

/** Methods whose body is a message sent on a connection or call, not a request body. */
const MESSAGE = new Set(["GRPC", "WS", "SIO", "KAFKA", "MQTT", "PUBSUB"]);

function requestChanges(mine: RequestDef, saved: RequestDef): Change[] {
  const a = toRequestDef(mine);
  const b = toRequestDef(saved);
  const out: Change[] = [];
  for (const p of PARTS) {
    if (same(a[p.key], b[p.key])) continue;
    const label = p.key === "body" && MESSAGE.has(a.method) ? "Message" : p.label;
    out.push(p.list ? { label, count: rowCount(a[p.key] as unknown[], b[p.key] as unknown[]) } : { label });
  }
  return out;
}

/** What differs between a tab and what is saved, in the order the request pane shows its parts. [] when nothing differs or the saved copy is gone. */
export function changesOf(tab: Tab, collections: Collection[]): Change[] {
  if (tab.kind === "settings") {
    const saved = settingsOf(collections, tab.settings);
    if (!saved) return [];
    const isCollection = !tab.settings.folderId;
    const a = tidyInherited(tab.draft, isCollection);
    const b = tidyInherited(saved, isCollection);
    const out: Change[] = [];
    if (!same(a.auth, b.auth)) out.push({ label: "Auth" });
    if (!same(a.headers, b.headers)) out.push({ label: "Headers", count: rowCount(a.headers, b.headers) });
    if (!same(a.scripts, b.scripts)) out.push({ label: "Scripts" });
    return out;
  }
  // a runner or mock tab saves its config as it changes
  if (tab.kind === "runner" || tab.kind === "mock" || tab.example || !tab.savedRef) return [];
  const ref = tab.savedRef;
  const col = collections.find((c) => c.id === ref.collectionId);
  const node = col && findNode(col.children, ref.nodeId);
  return node?.type === "request" ? requestChanges(tab.request, node) : [];
}
