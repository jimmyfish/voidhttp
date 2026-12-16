/**
 * Header names the Headers table offers as you type a key: the ordinary request headers, nothing exotic.
 * Only names: values are left to the user.
 */
import type { Completion } from "./pmComplete";

export const HEADER_NAMES = [
  "Accept",
  "Accept-Encoding",
  "Accept-Language",
  "Authorization",
  "Cache-Control",
  "Connection",
  "Content-Disposition",
  "Content-Encoding",
  "Content-Length",
  "Content-Type",
  "Cookie",
  "Host",
  "If-Match",
  "If-Modified-Since",
  "If-None-Match",
  "Origin",
  "Pragma",
  "Range",
  "Referer",
  "User-Agent",
  "X-Api-Key",
  "X-Forwarded-For",
  "X-Request-ID",
  "X-Requested-With",
];

/**
 * Values offered for the headers whose values come from a small fixed set, by lowercase name. Authorization offers
 * only the scheme and its space: the token is the user's.
 */
const HEADER_VALUES: Record<string, string[]> = {
  accept: ["application/json", "application/xml", "text/plain", "text/html", "*/*"],
  "accept-encoding": ["gzip, deflate, br", "gzip", "deflate", "br", "identity"],
  "accept-language": ["en-US", "en"],
  authorization: ["Bearer ", "Basic "],
  "cache-control": ["no-cache", "no-store", "max-age=0", "must-revalidate"],
  connection: ["keep-alive", "close"],
  "content-disposition": ["inline", "attachment", "form-data"],
  "content-encoding": ["gzip", "deflate", "br"],
  "content-type": [
    "application/json",
    "application/xml",
    "application/x-www-form-urlencoded",
    "multipart/form-data",
    "text/plain",
    "text/html",
    "text/xml",
    "application/octet-stream",
    "application/graphql",
  ],
  pragma: ["no-cache"],
  "x-requested-with": ["XMLHttpRequest"],
};

/** The value of a header row named `name` (case ignored): the first one not switched off. */
export function headerOf(rows: readonly { key: string; value: string; enabled?: boolean }[], name: string): string | undefined {
  const n = name.toLowerCase();
  return rows.find((h) => h.enabled !== false && h.key.toLowerCase() === n)?.value;
}

/** The values to offer for a header, or none when its value is free-form. */
export const headerValues = (name: string): string[] | undefined => HEADER_VALUES[name.trim().toLowerCase()];

/**
 * The names matching the whole field's text, case-insensitively: those that start with it first, then those that
 * contain it. `all` (⌃Space) lists every name for an empty field; typing needs at least one character.
 * Nothing when the text holds a {{variable}} or already is one of the names.
 */
export function nameCompletions(text: string, names: string[], all = false): Completion | null {
  const q = text.trim().toLowerCase();
  if (text.includes("{{") || (!q && !all)) return null;
  if (names.some((n) => n.trim().toLowerCase() === q)) return null;
  const starts: string[] = [];
  const has: string[] = [];
  for (const n of names) {
    const i = n.toLowerCase().indexOf(q);
    if (i === 0) starts.push(n);
    else if (i > 0) has.push(n);
  }
  const items = [...starts, ...has].map((n) => {
    const i = n.toLowerCase().indexOf(q);
    return { label: n, insert: n, literal: true, detail: "", doc: "", type: "prop" as const, match: [i, i + q.length] as [number, number] };
  });
  return items.length ? { from: 0, to: text.length, items } : null;
}
