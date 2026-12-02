/** Pieces of a request that importers build the same way, whatever format the file is in. */
import type { Example, Inherited, KV, RequestNode, RequestScripts } from "../../types";
import { kv, paramsFromUrl, parseQuery, uid, urlWithParams } from "../model";
import type { Rewrite } from "./scripts";
import type { ImportTally } from "./common";

/** Query params as a request keeps them: the enabled ones join the URL, the disabled ones stay as rows. */
export function mergeQuery(url: string, rows: KV[]): { url: string; params: KV[] } {
  const on = rows.filter((p) => p.enabled);
  const joined = on.length ? urlWithParams(url, [...parseQuery(url).map((p) => kv(p.key, p.value)), ...on]) : url;
  return { url: joined, params: [...paramsFromUrl(joined, []), ...rows.filter((p) => !p.enabled)] };
}

/** A saved response, read from the file. */
export interface SavedResponse {
  name: string;
  status: number;
  statusText: string;
  headers: { key: string; value: string }[];
  body: string;
  elapsedMs: number;
}

/** A saved response as an example of `req`, which it keeps a copy of as sent. */
export function exampleFrom(req: RequestNode, r: SavedResponse): Example {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { type, examples, ...plain } = req;
  return {
    id: uid(),
    name: r.name,
    savedAt: Date.now(),
    request: structuredClone(plain),
    response: {
      status: r.status,
      statusText: r.statusText,
      httpVersion: "HTTP/1.1",
      url: req.url,
      headers: r.headers,
      body: r.body,
      bodyEncoding: "utf8",
      size: new TextEncoder().encode(r.body).length,
      elapsedMs: r.elapsedMs,
    },
    masked: [],
  };
}

/**
 * Request variables as `pm.variables.set` lines in a script, since voidHTTP has none; a disabled one comes in
 * commented out. `js` writes a value as JavaScript: as a string by default.
 */
export function reqVarLines(rows: Pick<KV, "key" | "value" | "enabled">[], js: (value: string) => string = (v) => JSON.stringify(v)): string {
  return rows
    .filter((r) => r.key)
    .map((r) => {
      const line = `pm.variables.set(${JSON.stringify(r.key)}, ${js(r.value)});`;
      return r.enabled ? line : `// ${line}`;
    })
    .join("\n");
}

/** A request's or level's scripts, each kept only when it has code; none when neither has. */
export const scriptsOf = (pre: string, post: string): RequestScripts | undefined => (pre || post ? { ...(pre && { pre }), ...(post && { post }) } : undefined);

/** The word beside a request with scripts in the review. */
export const scriptTag = (pre: string, post: string) => (pre && post ? "scripts" : pre ? "pre-request script" : post ? "post-response script" : "");

/** Another client's script as a `pm` one, each rewrite counted for the report; blank code is none. */
export const rewriter =
  (convert: (code: string) => Rewrite, tally: ImportTally) =>
  (code: string): string => {
    if (!code.trim()) return "";
    const rw = convert(code);
    tally.rewrites.add(rw);
    return rw.code;
  };

/** Folder variables join the collection's, since voidHTTP has none on folders; the first one of a name wins. */
export function hoistVars(into: KV[], vars: KV[]) {
  for (const v of vars) if (!into.some((x) => x.key === v.key)) into.push(v);
}

/** A collection's own settings: "No auth" there is the same as none set. */
export function collectionLevel(l: Inherited): Inherited {
  if (l.auth?.type !== "none") return l;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { auth, ...rest } = l;
  return rest;
}
