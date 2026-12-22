import type { Collection, Environment, KV } from "../types";
import type { TagColor } from "./tags";
import { uid } from "./model";
import { FAKE_NAMES } from "./fakeNames";

// one run of non-brace characters, trimmed by the callers: `\s*([^{}]+?)\s*` backtracked in cubic time on `{{` + spaces
export const VAR_RE = /\{\{([^{}]*)\}\}/g;

/** The names of the {{variables}} in a text: trimmed, empty ones skipped, each once in the order they first appear. */
export const varNamesIn = (s: string): string[] => [...new Set([...s.matchAll(new RegExp(VAR_RE))].map((m) => m[1].trim()).filter(Boolean))];

export type VarScope = Map<string, string>;

/** The Variables dialog's id for the project's globals (environments and collections have uid ids). */
export const GLOBALS_ID = "globals";
/** The Variables dialog's id for the globals every project shares. */
export const APP_GLOBALS_ID = "app-globals";

/** Collection vars first, environment overrides (Postman precedence). */
export function buildScope(...layers: (KV[] | undefined)[]): VarScope {
  const scope: VarScope = new Map();
  for (const layer of layers) {
    for (const v of layer ?? []) if (v.enabled && v.key) scope.set(v.key, v.value);
  }
  return scope;
}

/** Where a request's variables come from: the project's own and the ones every project shares. */
export interface VarSources {
  appGlobals: KV[];
  appEnvironments: Environment[];
  globals: KV[];
  environments: Environment[];
  collections: Collection[];
}

/** The environment `id` names: one of the project's own, or one every project shares. */
export const envOf = (src: Pick<VarSources, "environments" | "appEnvironments">, id: string | null | undefined): Environment | undefined =>
  id ? (src.environments.find((e) => e.id === id) ?? src.appEnvironments.find((e) => e.id === id)) : undefined;

/** One layer of variables, named as the address bar's tooltip says where a value came from. */
export interface VarLayer {
  source: string;
  vars: KV[] | undefined;
  /** which scope it is: what `pm.environment`, `pm.collectionVariables` and `pm.globals` read in a script */
  role: "appGlobals" | "globals" | "collection" | "environment";
  /** the environment's tag colour, for its dot in the {{ autocomplete list */
  color?: TagColor;
  /** the Variables dialog's id for it and its plain name ("Add to …"); unset when there is no such collection or environment */
  id?: string;
  name?: string;
}

/** A tab's variables: the collection and environment they come from, the layers lowest first, and the scope they make. */
export interface VarContext {
  col?: Collection;
  env?: Environment;
  layers: VarLayer[];
  scope: VarScope;
}

/**
 * The variables of collection `colId` under environment `envId`, lowest first: the globals every project shares,
 * the project's globals, the collection's, the environment's. Each overrides the ones before it.
 */
export function varContext(src: VarSources, colId: string | undefined, envId: string | null | undefined): VarContext {
  const col = colId ? src.collections.find((c) => c.id === colId) : undefined;
  const env = envOf(src, envId);
  const layers: VarLayer[] = [
    { source: "Globals · All projects", vars: src.appGlobals, role: "appGlobals", id: APP_GLOBALS_ID, name: "Globals · All projects" },
    { source: "Globals", vars: src.globals, role: "globals", id: GLOBALS_ID, name: "Globals" },
    { source: `Collection · ${col?.name}`, vars: col?.variables, role: "collection", id: col?.id, name: col?.name },
    { source: env?.name ?? "", vars: env?.variables, role: "environment", color: env?.color, id: env?.id, name: env?.name },
  ];
  return { col, env, layers, scope: buildScope(...layers.map((l) => l.vars)) };
}

/** The layer that gives `name` its value (the last one that has it on) and its row there; the row is the first with that name. */
export function sourceOf(name: string, layers: VarLayer[]): { layer: VarLayer; v: KV } | undefined {
  for (let i = layers.length - 1; i >= 0; i--) {
    const v = layers[i].vars?.find((x) => x.enabled && x.key === name);
    if (v) return { layer: layers[i], v };
  }
  return undefined;
}

export const DYNAMIC: readonly string[] = ["$guid", "$randomUUID", "$timestamp", "$isoTimestamp", "$randomInt", ...FAKE_NAMES];
const FAKE = new Set<string>(FAKE_NAMES);

// faker (English) is its own chunk, fetched the first time a {{$random…}} name turns up
let fakeMod: typeof import("./fake") | undefined;
let fakeLoad: Promise<void> | undefined;
function loadFake(): Promise<void> {
  return (fakeLoad ??= import("./fake").then(
    (m) => void (fakeMod = m),
    (e) => {
      fakeLoad = undefined; // a failed fetch is tried again next time
      throw e;
    },
  ));
}

/** Recursively checks if any string inside `v` mentions `$random` without serializing large bodies. */
function hasFakeVar(v: unknown): boolean {
  if (typeof v === "string") return v.includes("$random");
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) if (hasFakeVar(v[i])) return true;
    return false;
  }
  if (v && typeof v === "object") {
    for (const val of Object.values(v)) if (hasFakeVar(val)) return true;
  }
  return false;
}

/**
 * Before a send: loads faker when the request or a variable it can reach mentions {{$random…}}, so the
 * synchronous `resolve` that follows fills it in. A no-op once loaded, and for requests that never use one.
 */
export async function fakeReady(request: unknown, scope: VarScope): Promise<void> {
  if (fakeMod) return;
  if (!hasFakeVar(request)) {
    let found = false;
    for (const v of scope.values()) {
      if (v.includes("$random")) {
        found = true;
        break;
      }
    }
    if (!found) return;
  }
  await loadFake().catch(() => undefined); // offline chunk failure: the names stay as written
}

function dynamic(name: string): string | undefined {
  switch (name) {
    case "$guid":
    case "$randomUUID":
      return uid();
    case "$timestamp":
      return String(Math.floor(Date.now() / 1000));
    case "$isoTimestamp":
      return new Date().toISOString();
    case "$randomInt":
      return String(Math.floor(Math.random() * 1001));
    default:
      if (!FAKE.has(name)) return undefined;
      if (fakeMod) return fakeMod.fake(name);
      // not loaded yet: left as written this time (a render); a send waits for it through fakeReady
      void loadFake().catch(() => undefined);
      return undefined;
  }
}

/**
 * How much {{var}} substitution may add to a value: a variable that holds itself many times would grow without end.
 * Sending allows a large file-sized value; what runs on every render (`unresolved`) gets far less.
 */
const MAX_GROWTH = 64 << 20;
export const RENDER_GROWTH = 1 << 20;

/** What {{var}} substitution may still spend; one object can be shared by many fields (a whole render). */
export type Budget = { left: number };

/** Replaces {{var}} recursively (max depth 5 to stop cycles, and at most MAX_GROWTH characters added). */
export function resolve(input: string, scope: VarScope, depth = 0, budget = MAX_GROWTH): string {
  return resolveWithin(input, scope, { left: budget }, depth);
}

/**
 * Materialized auth values (OAuth 2.0 / JWT) that contain `{{`: kept out of `resolveWithin`
 * so a literal token or prefix is never re-interpolated as a variable. Bounded to prevent unbounded growth.
 */
const literalValues = new Set<string>();
const MAX_LITERALS = 64;

export function markLiteral(value: string): string {
  if (value.includes("{{")) {
    if (literalValues.size >= MAX_LITERALS) {
      const first = literalValues.values().next().value;
      if (first !== undefined) literalValues.delete(first);
    }
    literalValues.add(value);
  }
  return value;
}

/**
 * `resolve` against a budget object: growth is charged, and so is each pass after the first (a chain of
 * same-length hops would otherwise rescan a large value for free). When it runs out, the rest stays as written.
 */
export function resolveWithin(input: string, scope: VarScope, budget: Budget, depth = 0): string {
  if (depth > 5 || !input.includes("{{") || literalValues.has(input) || budget.left <= 0) return input;
  if (depth > 0) budget.left -= input.length;
  const out = input.replace(VAR_RE, (m, raw: string) => {
    const name = raw.trim();
    if (!name) return m;
    const v = scope.get(name) ?? dynamic(name);
    if (v === undefined || v.length - m.length > budget.left) return m;
    budget.left -= Math.max(0, v.length - m.length);
    return v;
  });
  return out === input ? out : resolveWithin(out, scope, budget, depth + 1);
}

/** A value that is only a variable reference carries no secret. */
export const isVarRef = (v: string) => /^\s*\{\{[^}]+\}\}\s*$/.test(v);

export function unresolved(input: string, scope: VarScope): string[] {
  // a {{$random…}} still waiting on faker is not missing
  return varNamesIn(resolve(input, scope, 0, RENDER_GROWTH)).filter((name) => !FAKE.has(name));
}
