/**
 * Collection and folder settings that requests inherit: auth, headers and scripts.
 * Resolved at send time (and for Copy as cURL): the request keeps "Inherit from parent", never a copy.
 *
 * - Auth: a request or folder set to "inherit" takes the nearest level above that sets one; nothing above = no auth.
 * - Headers: collection, then each folder down, then the request; a row of the same name (any case) lower down wins.
 * - Scripts: collection, folders, then the request's own, for pre-request and for post-response alike.
 * Kafka, MQTT and Pub/Sub have auth of their own kind and headers that mean something else: they take nothing.
 */
import { assertionsAsScript } from "./assert";
import { kindOf } from "./kinds";
import type { Auth, Collection, FolderNode, Inherited, KV, RequestDef, ScriptLevel, SettingsRef, TreeNode } from "../types";

/** One level a request sits under: its collection first, then each folder down to its own. */
export interface Level extends Inherited {
  kind: "collection" | "folder";
  /** the collection's or folder's id */
  id: string;
  collectionId: string;
  name: string;
}

/** Whether a request of this method takes auth and headers from above. */
export const inherits = (method: string) => kindOf(method).inherits;

/** Methods whose connection can only carry auth as a header or param. */
export const headerOnly = (method: string) => kindOf(method).headerOnly;
/** Auth types only the HTTP engine applies (Digest, NTLM, AWS Signature): every other type becomes a header or param. */
export const ENGINE_ONLY: ReadonlySet<Auth["type"]> = new Set<Auth["type"]>(["digest", "ntlm", "awsv4"]);

/**
 * Whether a request of this method can send this auth type. Digest, NTLM and AWS Signature are HTTP (and GraphQL) only.
 * Types that become a header or query param are all that gRPC, WebSocket and Socket.IO can send: every type but ENGINE_ONLY.
 */
export const sendsAuth = (method: string, type: Auth["type"]) => !headerOnly(method) || !ENGINE_ONLY.has(type);

/** Whether the request's scripts (and so the ones above) run around its send: HTTP and GraphQL. */
export const runsScripts = (method: string) => kindOf(method).runsScripts;

/** The folders from the collection root down to the one holding `id` (empty at the root), or null when `id` is not there. */
export function foldersTo(nodes: TreeNode[], id: string, trail: FolderNode[] = []): FolderNode[] | null {
  for (const n of nodes) {
    if (n.id === id) return trail;
    if (n.type === "folder") {
      const hit = foldersTo(n.children, id, [...trail, n]);
      if (hit) return hit;
    }
  }
  return null;
}

const collectionLevel = (c: Collection): Level => ({ kind: "collection", id: c.id, collectionId: c.id, name: c.name, auth: c.auth, headers: c.headers, scripts: c.scripts });
const folderLevel = (c: Collection, f: FolderNode): Level => ({ kind: "folder", id: f.id, collectionId: c.id, name: f.name, auth: f.auth, headers: f.headers, scripts: f.scripts });

/** The levels above a saved request (or a folder): collection first. Empty for a request saved nowhere. */
export function levelsFor(collections: Collection[], ref: { collectionId: string; nodeId: string } | undefined): Level[] {
  const col = ref && collections.find((c) => c.id === ref.collectionId);
  if (!col) return [];
  if (ref.nodeId === col.id) return [];
  const folders = foldersTo(col.children, ref.nodeId);
  if (!folders) return [];
  return [collectionLevel(col), ...folders.map((f) => folderLevel(col, f))];
}

/** The levels above what a settings tab edits: none for a collection, the collection and outer folders for a folder. */
export function levelsAbove(collections: Collection[], ref: SettingsRef): Level[] {
  return ref.folderId ? levelsFor(collections, { collectionId: ref.collectionId, nodeId: ref.folderId }) : [];
}

const setsAuth = (a: Auth | undefined): a is Exclude<Auth, { type: "inherit" }> => !!a && a.type !== "inherit";

/** The auth that goes out, and the level it came from (missing when the request sets its own, or nothing above does). */
export function resolveAuth(levels: Level[], own: Auth): { auth: Exclude<Auth, { type: "inherit" }>; from?: Level } {
  if (setsAuth(own)) return { auth: own };
  for (let i = levels.length - 1; i >= 0; i--) {
    const a = levels[i].auth;
    if (setsAuth(a)) return { auth: a, from: levels[i] };
  }
  return { auth: { type: "none" } };
}

/** 1 when the request sends auth, its own or inherited: the count beside the Auth tab. */
export const authCount = (levels: Level[], auth: Auth, method?: string) => {
  const t = resolveAuth(levels, auth).auth.type;
  return t !== "none" && (!method || sendsAuth(method, t)) ? 1 : 0;
};

const live = (rows: KV[] | undefined) => (rows ?? []).filter((h) => h.enabled && h.key.trim());
const nameOf = (h: KV) => h.key.trim().toLowerCase();

/** One header from above, nearest level first, as the Headers tab lists it. */
export interface InheritedHeader {
  row: KV;
  from: Level;
  /** a row lower down (a folder below, or the request) has the same name: this one is not sent */
  over: boolean;
  /** what replaced it: the request itself, or the folder below that has the same name */
  overBy?: Level;
}

/** Every enabled header from above, nearest level first, each marked when something lower replaces it. */
export function inheritedHeaders(levels: Level[], own: KV[]): InheritedHeader[] {
  const out: InheritedHeader[] = [];
  const mine = new Set(live(own).map(nameOf));
  // walking up from the nearest level: the first level to name a header is the one that is sent
  const taken = new Map<string, Level>();
  for (let i = levels.length - 1; i >= 0; i--) {
    for (const row of live(levels[i].headers)) {
      const k = nameOf(row);
      const below = taken.get(k);
      out.push({ row, from: levels[i], over: mine.has(k) || !!below, overBy: mine.has(k) ? undefined : below });
      if (!below) taken.set(k, levels[i]);
    }
  }
  return out;
}

/** The headers that go out from above, collection first, in the order each level lists them. */
function sentHeaders(levels: Level[], own: KV[]): KV[] {
  const byName = new Map<string, KV>();
  for (const l of levels) for (const row of live(l.headers)) {
    const k = nameOf(row);
    byName.delete(k); // a lower level's row takes the place in the order too
    byName.set(k, row);
  }
  for (const row of live(own)) byName.delete(nameOf(row));
  return [...byName.values()];
}

/**
 * The request as it is sent: inherited auth resolved, headers from above ahead of its own.
 * Anything left on "inherit" with nothing above (an unsaved tab) goes out with no auth.
 */
export function withInherited(req: RequestDef, levels: Level[]): RequestDef {
  if (!inherits(req.method)) return req.auth.type === "inherit" ? { ...req, auth: { type: "none" } } : req;
  const { auth: resolved } = resolveAuth(levels, req.auth);
  // Digest, NTLM and AWS Signature need the HTTP engine: inherited onto gRPC, WebSocket or Socket.IO they send nothing
  const auth = headerOnly(req.method) && ENGINE_ONLY.has(resolved.type) ? ({ type: "none" } as const) : resolved;
  const above = sentHeaders(levels, req.headers);
  return { ...req, auth, headers: above.length ? [...above.map((h) => ({ ...h })), ...req.headers] : req.headers };
}

/** One script to run around a send: a level's, then the request's own (no `from`). */
export interface ChainedScript {
  code: string;
  from?: ScriptLevel;
}

const scriptLevel = (l: Level): ScriptLevel => ({ collectionId: l.collectionId, ...(l.kind === "folder" && { folderId: l.id }), name: l.name });

/** The scripts of one phase in the order they run: collection, folders, the request. Empty ones are left out. */
export function scriptChain(levels: Level[], own: RequestDef["scripts"], phase: "pre" | "post"): ChainedScript[] {
  const out: ChainedScript[] = [];
  for (const l of levels) {
    const code = l.scripts?.[phase];
    if (code?.trim()) out.push({ code, from: scriptLevel(l) });
  }
  const mine = own?.[phase];
  if (mine?.trim()) out.push({ code: mine });
  return out;
}

/** Where a level's settings open: its collection, and its folder when it is one (a folder's id is the level's `id`). */
export const settingsRefOfLevel = (l: Level): SettingsRef => ({ collectionId: l.collectionId, ...(l.kind === "folder" && { folderId: l.id }) });

/** Where a script level's settings open: its collection, and its folder when it is one. */
export const settingsRefOfScript = (l: ScriptLevel): SettingsRef => ({ collectionId: l.collectionId, ...(l.folderId && { folderId: l.folderId }) });

/** The settings a collection or folder holds now, as a settings tab edits them. */
export function settingsOf(collections: Collection[], ref: SettingsRef): (Inherited & { name: string }) | undefined {
  const col = collections.find((c) => c.id === ref.collectionId);
  if (!col) return undefined;
  if (!ref.folderId) return { name: col.name, auth: col.auth, headers: col.headers, scripts: col.scripts };
  const f = findFolder(col.children, ref.folderId);
  return f && { name: f.name, auth: f.auth, headers: f.headers, scripts: f.scripts };
}

function findFolder(nodes: TreeNode[], id: string): FolderNode | undefined {
  for (const n of nodes) {
    if (n.type !== "folder") continue;
    if (n.id === id) return n;
    const hit = findFolder(n.children, id);
    if (hit) return hit;
  }
  return undefined;
}

/** Inherited settings with empty parts dropped, so a folder nobody set stays as plain as before. */
export function tidyInherited(v: Inherited, isCollection: boolean): Inherited {
  const headers = (v.headers ?? []).filter((h) => h.key.trim() || h.value.trim());
  const pre = v.scripts?.pre?.trim() ? v.scripts.pre : undefined;
  const post = v.scripts?.post?.trim() ? v.scripts.post : undefined;
  const auth = !v.auth || v.auth.type === "inherit" || (isCollection && v.auth.type === "none") ? undefined : v.auth;
  return { ...(auth && { auth }), ...(headers.length && { headers }), ...((pre || post) && { scripts: { ...(pre && { pre }), ...(post && { post }) } }) };
}

/**
 * The collection with every request carrying what it inherits, and nothing left on the collection or its folders:
 * for formats with no place for folder settings, so each request still sends the same. A level's scripts join the
 * request's own, in the order they run, each under a comment naming where it came from. Assert tab rows become
 * `pm.test` lines at the end of the post-response script, unless `keepAssertions` (a format with asserts of its own).
 */
export function flattenInherited(c: Collection, opts?: { keepAssertions?: boolean }): Collection {
  const walk = (nodes: TreeNode[], levels: Level[]): TreeNode[] =>
    nodes.map((n): TreeNode => {
      if (n.type === "folder") {
        const { auth: _a, headers: _h, scripts: _s, ...rest } = n;
        return { ...rest, children: walk(n.children, [...levels, folderLevel(c, n)]) };
      }
      const req = withInherited(n, levels);
      if (!runsScripts(n.method)) return { ...n, ...req };
      const joined = (phase: "pre" | "post") => {
        const list = scriptChain(levels, n.scripts, phase);
        if (!list.some((x) => x.from)) return n.scripts?.[phase];
        return list.map((x) => (x.from ? `// from ${x.from.folderId ? "folder" : "collection"} “${x.from.name}”\n${x.code}` : x.code)).join("\n\n");
      };
      const pre = joined("pre");
      const checks = opts?.keepAssertions ? "" : assertionsAsScript(n.assertions);
      const post = [joined("post"), checks].filter(Boolean).join("\n\n");
      const out = { ...n, ...req, scripts: pre || post ? { ...(pre && { pre }), ...(post && { post }) } : undefined };
      if (checks) delete out.assertions;
      return out;
    });
  const { auth: _a, headers: _h, scripts: _s, ...rest } = c;
  return { ...rest, children: walk(c.children, [collectionLevel(c)]) };
}
