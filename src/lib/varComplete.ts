/**
 * Autocomplete for {{variables}}: typing `{{` in a body or message editor (or inside a string in a script) offers the
 * variables the tab can reach, highest-precedence layer first, then the dynamic `$` names. In a script, the first
 * argument of `pm.environment.get("`, `pm.collectionVariables.get("`, `pm.globals.get("` or `pm.variables.get("`
 * (and has / set / unset) offers the names that scope holds, without braces.
 * Pure: it reads the text around the caret and hands back what to offer; CodeArea draws the list.
 */
import { isSecretKey } from "./mask";
import type { Completion, CompletionItem } from "./pmComplete";
import { DYNAMIC, type VarLayer } from "./vars";

const BUILT_IN: Record<string, { detail: string; doc: string }> = {
  $guid: { detail: "UUID v4", doc: "A new UUID v4 on every use, e.g. 3f2b8c1e-9d4a-4c7b-a1e2-5f60d8b9c214" },
  $randomUUID: { detail: "UUID v4", doc: "A new UUID v4 on every use, e.g. 7a1d0c55-2b8e-4f19-9c3d-0e4f6a7b8c90" },
  $timestamp: { detail: "Unix seconds", doc: "The current time in Unix seconds, e.g. 1796371200" },
  $isoTimestamp: { detail: "ISO 8601 time", doc: "The current time in ISO 8601, UTC, e.g. 2026-12-04T10:00:00.000Z" },
  $randomInt: { detail: "0 to 1000", doc: "A random whole number from 0 to 1000" },
};

/** `$randomBankAccountIban` → "bank account iban"; a run of capitals stays one word (`MACAddress` → "MAC address") */
function words(name: string): string {
  return name
    .replace(/^\$random/, "")
    .replace(/([a-z\d])([A-Z])|([A-Z])([A-Z][a-z])/g, "$1$3 $2$4")
    .split(" ")
    .map((w) => (/^[A-Z]{2,}/.test(w) ? w : w.toLowerCase()))
    .join(" ");
}

const DOC_MAX = 200;

/** Where `q` sits in `name` (case ignored), or -1; a name matches anywhere, so `{{email` finds `$randomEmail`. */
const find = (name: string, q: string) => (q ? name.toLowerCase().indexOf(q) : 0);

/** Matches whose name starts with `q` (past a leading `$`) before ones that only contain it; otherwise as given. */
function rank(items: CompletionItem[], q: string): CompletionItem[] {
  if (!q) return items;
  const head = (it: CompletionItem) => it.match![0] === 0 || (it.match![0] === 1 && it.label[0] === "$");
  return [...items.filter(head), ...items.filter((it) => !head(it))];
}

/** The enabled variables in `layers`, the one that wins first (the last layer overrides), each name once. */
function variables(layers: VarLayer[], q: string, braces: boolean): CompletionItem[] {
  const seen = new Set<string>();
  const out: CompletionItem[] = [];
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    for (const v of layer.vars ?? []) {
      if (!v.enabled || !v.key || seen.has(v.key)) continue;
      seen.add(v.key);
      const at = find(v.key, q);
      if (at < 0) continue;
      const secret = isSecretKey(v.key);
      out.push({
        label: v.key,
        insert: braces ? `${v.key}}}` : v.key,
        literal: true,
        detail: layer.source,
        doc: secret ? "•••••••• hidden" : v.value ? (v.value.length > DOC_MAX ? `${v.value.slice(0, DOC_MAX)}…` : v.value) : "(empty)",
        type: "var",
        match: [at, at + q.length],
        color: layer.role === "environment" ? layer.color : undefined,
        secret,
      });
    }
  }
  return out;
}

function dynamics(q: string): CompletionItem[] {
  const out: CompletionItem[] = [];
  for (const name of DYNAMIC) {
    const at = find(name, q);
    if (at < 0) continue;
    const known = BUILT_IN[name];
    out.push({
      label: name,
      insert: `${name}}}`,
      literal: true,
      detail: known?.detail ?? "faker",
      doc: known?.doc ?? `A random ${words(name)}, new on every use`,
      type: "dyn",
      match: [at, at + q.length],
    });
  }
  return out;
}

/** The quote a JavaScript line ends inside, or null outside a string or after a `//` comment starts. */
function openQuote(line: string): string | null {
  let q: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === "\\") i++;
      else if (c === q) q = null;
    } else if (c === "/" && line[i + 1] === "/") return null;
    else if (c === '"' || c === "'" || c === "`") q = c;
  }
  return q;
}

/** Whether a JSON (JSONC) line has a `//` comment started outside a string before its end. */
function jsonComment(line: string): boolean {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === "\\") i++;
      else if (c === '"') q = false;
    } else if (c === '"') q = true;
    else if (c === "/" && (line[i + 1] === "/" || line[i + 1] === "*")) return true;
  }
  return false;
}

/** `pm.<scope>.<get|has|set|unset>("` with the name typed so far; the scope picks which layers it reads. */
const NAME_ARG = /\bpm\s*\.\s*(environment|collectionVariables|globals|variables)\s*\.\s*(?:get|has|set|unset)\s*\(\s*(["'`])([\w$.-]*)$/;
const SCOPE_ROLES: Record<string, VarLayer["role"][]> = {
  environment: ["environment"],
  collectionVariables: ["collection"],
  globals: ["globals"],
  variables: ["appGlobals", "globals", "collection", "environment"],
};

/**
 * What to offer at `caret`, or null. `mode` "js": the text is a script, so `{{` counts only inside a string, and the
 * name argument of a `pm` variable call is offered too; "json": not after a `//` or `/*` comment starts. A pick replaces the partial name and, after it, the rest of
 * a name already there along with its `}}`, so picking inside `{{cus}}` gives `{{customerId}}`, not `{{customerId}}}}`.
 */
export function varCompletionsAt(text: string, caret: number, layers: VarLayer[], mode: "js" | "json" | "text" = "text"): Completion | null {
  const script = mode === "js";
  const before = text.slice(0, caret);
  const line = before.slice(before.lastIndexOf("\n") + 1);
  const after = text.slice(caret);

  if (script) {
    const g = NAME_ARG.exec(line);
    if (g) {
      const partial = g[3];
      const roles = SCOPE_ROLES[g[1]];
      const items = rank(variables(layers.filter((l) => roles.includes(l.role)), partial.toLowerCase(), false), partial.toLowerCase());
      const rest = /^[\w$.-]*/.exec(after)![0];
      return items.length ? { from: caret - partial.length, to: caret + rest.length, items } : null;
    }
    if (!openQuote(line)) return null;
  }
  if (mode === "json" && jsonComment(line)) return null;

  const m = /\{\{\s*([^{}\s"'`]*)$/.exec(line);
  if (!m) return null;
  const partial = m[1];
  const q = partial.toLowerCase();
  const items = [...rank(variables(layers, q, true), q), ...rank(dynamics(q), q)];
  if (!items.length) return null;
  // the rest of the name and its `}}` are replaced with the pick; no `}}` after means the pick brings its own
  const tail = /^[^{}\s"'`]*\}\}/.exec(after)?.[0] ?? "";
  return { from: caret - partial.length, to: caret + tail.length, items };
}
