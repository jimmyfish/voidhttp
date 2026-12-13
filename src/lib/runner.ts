/**
 * The collection runner's pure parts: which requests a collection or folder runs and in what order, its settings
 * with their defaults, the data file (CSV or JSON, one iteration per row), and what a run adds up to.
 * The run itself (sending, scripts, variables) lives in src/store/runner.ts.
 */
import { baseName, readTextFile } from "./files";
import { settingsOf } from "./inherit";
import { isGqlSubscription } from "./kinds";
import type { Collection, RequestDef, RequestNode, RunnerConfig, RunnerRef, RunResult, RunState, TreeNode } from "../types";

/** What a runner does when its config leaves a setting out. */
export const RUNNER_DEFAULTS = { iterations: 1, delayMs: 0, stopOnFailure: false, keepVariables: true, keepBodies: true } as const;

/** The saved config of a collection or folder runner; {} when it has none yet. */
export function runnerConfigOf(collections: Collection[], ref: RunnerRef): RunnerConfig {
  const col = collections.find((c) => c.id === ref.collectionId);
  return col?.runners?.[ref.folderId ?? ""] ?? {};
}

/** A config with every setting filled in; order, skip and the data file stay as they are. */
export function withDefaults(c: RunnerConfig): Required<Omit<RunnerConfig, "order" | "skip" | "dataFile">> & Pick<RunnerConfig, "order" | "skip" | "dataFile"> {
  return {
    iterations: c.iterations ?? RUNNER_DEFAULTS.iterations,
    delayMs: c.delayMs ?? RUNNER_DEFAULTS.delayMs,
    stopOnFailure: c.stopOnFailure ?? RUNNER_DEFAULTS.stopOnFailure,
    keepVariables: c.keepVariables ?? RUNNER_DEFAULTS.keepVariables,
    keepBodies: c.keepBodies ?? RUNNER_DEFAULTS.keepBodies,
    ...(c.order && { order: c.order }),
    ...(c.skip && { skip: c.skip }),
    ...(c.dataFile !== undefined && { dataFile: c.dataFile }),
  };
}

/** The collection's or folder's name; undefined once it is gone. */
export function runnerName(collections: Collection[], ref: RunnerRef): string | undefined {
  return settingsOf(collections, ref)?.name;
}

/** One request in a runner's list. */
export interface RunnerItem {
  nodeId: string;
  request: RequestNode;
  /** folders between the runner's collection or folder and the request, " / " between them; "" right under it */
  folder: string;
  /** HTTP or a GraphQL query or mutation; everything else is listed greyed and never sent */
  runnable: boolean;
  /** what it is when it can't run, e.g. "WebSocket" */
  kind?: string;
}

/** The nodes a runner covers: the whole collection, or one folder's children. Null when the ref is gone. */
function rootNodes(collections: Collection[], ref: RunnerRef): TreeNode[] | null {
  const col = collections.find((c) => c.id === ref.collectionId);
  if (!col) return null;
  if (!ref.folderId) return col.children;
  const find = (nodes: TreeNode[]): TreeNode[] | null => {
    for (const n of nodes) {
      if (n.type !== "folder") continue;
      if (n.id === ref.folderId) return n.children;
      const hit = find(n.children);
      if (hit) return hit;
    }
    return null;
  };
  return find(col.children);
}

/** Every request under the collection or folder: the config's order first, the rest after in tree order. */
export function runnerItems(collections: Collection[], ref: RunnerRef, config: RunnerConfig): RunnerItem[] {
  const tree: RunnerItem[] = [];
  const walk = (nodes: TreeNode[], path: string[]) => {
    for (const n of nodes) {
      if (n.type === "folder") walk(n.children, [...path, n.name]);
      else {
        const kind = notRunKind(n);
        tree.push({ nodeId: n.id, request: n, folder: path.join(" / "), runnable: !kind, ...(kind && { kind }) });
      }
    }
  };
  walk(rootNodes(collections, ref) ?? [], []);
  if (!config.order?.length) return tree;
  const byId = new Map(tree.map((i) => [i.nodeId, i]));
  const first: RunnerItem[] = [];
  const seen = new Set<string>();
  for (const id of config.order) {
    const item = byId.get(id);
    // an id no longer in the tree, or listed twice, is ignored
    if (!item || seen.has(id)) continue;
    seen.add(id);
    first.push(item);
  }
  return [...first, ...tree.filter((i) => !seen.has(i.nodeId))];
}

/** The ids a run sends each iteration: runnable and checked, in list order. */
export function runnableIds(items: RunnerItem[], config: RunnerConfig): string[] {
  const skip = new Set(config.skip ?? []);
  return items.filter((i) => i.runnable && !skip.has(i.nodeId)).map((i) => i.nodeId);
}

// a Map, not an object: a typed-in method like "constructor" must not find a prototype key
const NOT_RUN = new Map<string, string>([
  ["WS", "WebSocket"],
  ["SIO", "Socket.IO"],
  ["GRPC", "gRPC"],
  ["KAFKA", "Kafka"],
  ["MQTT", "MQTT"],
  ["PUBSUB", "Pub/Sub"],
]);

/** What a request is when a runner can't send it (a connection that stays open, or gRPC); undefined when it can. */
export function notRunKind(r: RequestDef): string | undefined {
  const kind = NOT_RUN.get(r.method);
  if (kind) return kind;
  if (isGqlSubscription(r)) return "GraphQL subscription";
  return undefined;
}

/** Whether a runner sends this request: HTTP, or a GraphQL query or mutation. */
export const isRunnable = (r: RequestDef): boolean => !notRunKind(r);

/** A data file read: its column names and one row per iteration, every value a string. */
export interface DataFile {
  columns: string[];
  rows: Record<string, string>[];
}

/** Reads a .csv (first row = column names) or .json (array of objects) data file. Throws an Error that says what is wrong. */
export function parseDataFile(text: string, path: string): DataFile {
  const name = baseName(path);
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (!name.includes(".") || (ext !== "csv" && ext !== "json")) throw new Error("Pick a .csv or .json file");
  // a UTF-8 BOM (Excel writes one) is not part of the first column name
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (!body.trim()) throw new Error(`${name} is empty`);
  return ext === "csv" ? parseCsv(body, name) : parseJson(body, name);
}

/** readTextFile, then parseDataFile. */
export async function readDataFile(path: string): Promise<DataFile> {
  let text: string;
  try {
    text = await readTextFile(path);
  } catch (e) {
    throw new Error(`Couldn't read ${baseName(path)}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return parseDataFile(text, path);
}

/** RFC 4180 records, each with the line it starts on. */
function csvRecords(text: string, name: string): { line: number; values: string[] }[] {
  const out: { line: number; values: string[] }[] = [];
  let values: string[] = [];
  let value = "";
  let line = 1;
  let start = 1;
  let i = 0;
  // whether the record under way has anything in it yet, a quoted "" included
  let open = false;
  const endRecord = () => {
    values.push(value);
    out.push({ line: start, values });
    values = [];
    value = "";
    open = false;
  };
  while (i < text.length) {
    const ch = text[i];
    if (ch !== "\r" && ch !== "\n") open = true;
    if (ch === '"' && value === "") {
      // a quoted value: "" is a quote, commas and line breaks are part of it
      const opened = line;
      i++;
      for (;;) {
        if (i >= text.length) throw new Error(`${name} line ${opened}: a quoted value never ends`);
        const c = text[i];
        if (c === '"') {
          if (text[i + 1] === '"') {
            value += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        if (c === "\n") line++;
        value += c;
        i++;
      }
      // anything between the closing quote and the next comma or line break is kept as typed
      continue;
    }
    if (ch === ",") {
      values.push(value);
      value = "";
      i++;
    } else if (ch === "\r" || ch === "\n") {
      i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1;
      endRecord();
      line++;
      start = line;
    } else {
      value += ch;
      i++;
    }
  }
  // the last line has no line break after it
  if (open) endRecord();
  return out;
}

function parseCsv(text: string, name: string): DataFile {
  const records = csvRecords(text, name);
  const blank = (r: { values: string[] }) => r.values.length === 1 && r.values[0] === "";
  while (records.length && blank(records[records.length - 1])) records.pop();
  const [head, ...rest] = records;
  if (!head) throw new Error(`${name} is empty`);
  const columns = head.values.map((c) => c.trim());
  columns.forEach((c, i) => {
    if (!c) throw new Error(`${name}: column ${i + 1} has no name`);
    if (columns.indexOf(c) !== i) throw new Error(`${name}: column "${c}" appears twice`);
  });
  if (!rest.length) throw new Error(`${name} has no rows`);
  const rows = rest.map(({ line, values }) => {
    if (values.length > columns.length) throw new Error(`${name} line ${line} has ${values.length} values, but there are ${columns.length} columns`);
    const row: Record<string, string> = {};
    columns.forEach((c, i) => (row[c] = values[i] ?? ""));
    return row;
  });
  return { columns, rows };
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function parseJson(text: string, name: string): DataFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`${name} is not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!Array.isArray(data)) throw new Error(`${name} must hold an array of objects`);
  if (!data.length) throw new Error(`${name} has no rows`);
  const columns: string[] = [];
  const seen = new Set<string>();
  data.forEach((item, i) => {
    if (!isPlainObject(item)) throw new Error(`${name}: item ${i + 1} is not an object`);
    for (const k of Object.keys(item)) {
      if (!seen.has(k)) {
        seen.add(k);
        columns.push(k);
      }
    }
  });
  const rows = (data as Record<string, unknown>[]).map((item) => {
    const row: Record<string, string> = {};
    for (const c of columns) row[c] = cell(Object.prototype.hasOwnProperty.call(item, c) ? item[c] : undefined);
    return row;
  });
  return { columns, rows };
}

/** A JSON value as the string a variable holds. */
function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

const VAR_RE = /\{\{([^{}]*)\}\}/g;
const DATA_RE = /pm\.iterationData\.get\(\s*(["'])((?:(?!\1)[^\\]|\\.)*)\1\s*\)/g;
// tree and display fields: a {{name}} in them is never resolved
const SKIP_KEYS = new Set(["id", "name", "description", "examples", "type"]);

/** Every string a request sends or runs: URL, params, headers, body, auth, protocol fields and scripts. */
function strings(v: unknown, out: string[], top = false): void {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!(top && SKIP_KEYS.has(k))) strings(x, out);
}

/** For each variable a data file could fill ({{name}} or pm.iterationData.get("name")), how many requests use it. */
export function variablesUsed(requests: RequestDef[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of requests) {
    const found = new Set<string>();
    const texts: string[] = [];
    strings(r, texts, true);
    for (const t of texts) {
      if (t.includes("{{")) {
        for (const m of t.matchAll(VAR_RE)) {
          const n = m[1].trim();
          // {{$guid}} and the other dynamic variables are made up at send, never read from a data file
          if (n && !n.startsWith("$")) found.add(n);
        }
      }
      if (t.includes("iterationData")) {
        for (const m of t.matchAll(DATA_RE)) if (m[2]) found.add(m[2]);
      }
    }
    for (const n of found) counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  return counts;
}

/** A send passes when it went out, no script threw, and no test failed (skipped tests don't count). */
export function resultPassed(r: Pick<RunResult, "error" | "scriptError" | "tests">): boolean {
  return !r.error && !r.scriptError && !r.tests.some((t) => t.passed === false && !t.skipped);
}

/** What a run adds up to. notSent counts the sends a stopped run never made. */
export function runSummary(run: RunState): { passed: number; failed: number; notSent: number; totalMs: number } {
  let passed = 0;
  let totalMs = 0;
  for (const r of run.results) {
    if (r.passed) passed++;
    totalMs += r.elapsedMs ?? 0;
  }
  return {
    passed,
    failed: run.results.length - passed,
    notSent: run.status === "stopped" ? Math.max(0, run.plan.length - run.results.length) : 0,
    totalMs,
  };
}
