/** Cookie jars: one per collection (id = collection id), kept by the engine (src-tauri/src/cookies.rs). */
import { invoke } from "@tauri-apps/api/core";
import type { Collection, CookieSettings } from "../types";

/** a collection that never touched its switches: cookies go out and come back, in memory only */
export const COOKIE_DEFAULTS: CookieSettings = { send: true, store: true, persist: false };

/** a collection's switches with the defaults filled in */
export function cookieSettings(c?: Pick<Collection, "cookies">): CookieSettings {
  return { ...COOKIE_DEFAULTS, ...c?.cookies };
}

/** one cookie as the dialog shows it */
export interface CookieRow {
  /** ".shopfront.test" for a domain cookie (sent to subdomains too), "api.shopfront.test" for a host-only one */
  domain: string;
  name: string;
  value: string;
  path: string;
  /** unix ms; null = session cookie */
  expires: number | null;
  secure: boolean;
  httpOnly: boolean;
  sameSite: "Lax" | "Strict" | "None" | null;
}

/** what tells one cookie from another in a jar (domain in CookieRow notation) */
export interface CookieKey {
  domain: string;
  path: string;
  name: string;
}

/** the jar a request reads and fills, and what it may do with it */
export interface CookieScope {
  jar: string;
  send: boolean;
  store: boolean;
  persist: boolean;
}

/** no collection: the default jar "", which is never saved and has no dialog, so its switches stay the defaults */
export function cookieScope(collectionId: string | undefined, s: CookieSettings): CookieScope {
  return collectionId ? { jar: collectionId, ...s } : { jar: "", ...COOKIE_DEFAULTS };
}

export const keyOf = (c: CookieRow): CookieKey => ({ domain: c.domain, path: c.path, name: c.name });

// `persist` on every call: a jar saved on disk is loaded the first time it is touched

/** the jar's unexpired cookies */
export function listCookies(jar: string, persist: boolean): Promise<CookieRow[]> {
  return invoke<CookieRow[]>("cookies_list", { jar, persist });
}

/**
 * Puts the Set-Cookie `line` in the jar for `domain` (a Domain attribute in the line wins); `replace` is the cookie
 * being edited. Rejects with the message to show as is, and then nothing changed.
 */
export function setCookie(jar: string, persist: boolean, domain: string, line: string, replace?: CookieKey): Promise<CookieRow> {
  return invoke<CookieRow>("cookies_set", { jar, persist, domain, line, replace: replace ?? null });
}

export function deleteCookies(jar: string, persist: boolean, keys: CookieKey[]): Promise<void> {
  return invoke("cookies_delete", { jar, persist, keys });
}

/** every cookie of `domain`, or the whole jar without one */
export function clearCookies(jar: string, persist: boolean, domain?: string): Promise<void> {
  return invoke("cookies_clear", { jar, persist, domain: domain ?? null });
}

/** on: write the jar's file now; off: delete the file, the cookies in memory stay */
export function persistCookies(jar: string, on: boolean): Promise<void> {
  return invoke("cookies_persist", { jar, on });
}

/** drops the jar and its file: its collection was deleted */
export function forgetCookies(jar: string): Promise<void> {
  return invoke("cookies_forget", { jar });
}

/** the Set-Cookie line the editor starts from: name=value; Path=…; Expires=<toUTCString>; Secure; HttpOnly; SameSite=… */
export function toLine(c: CookieRow): string {
  return [
    `${c.name}=${c.value}`,
    `Path=${c.path}`,
    ...(c.expires ? [`Expires=${new Date(c.expires).toUTCString()}`] : []),
    ...(c.secure ? ["Secure"] : []),
    ...(c.httpOnly ? ["HttpOnly"] : []),
    ...(c.sameSite ? [`SameSite=${c.sameSite}`] : []),
  ].join("; ");
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** "in 5 min", "in 6 h", "in 1 day", "in 14 days", "in 3 months", "in 1 year" (as the preview's rel()) */
export function relExpiry(at: number, now: number = Date.now()): string {
  const m = (at - now) / 60e3;
  if (m < 60) return `in ${plural(Math.max(1, Math.round(m)), "min", "min")}`;
  if (m < 60 * 24) return `in ${Math.round(m / 60)} h`;
  const days = m / 60 / 24;
  if (days < 60) return `in ${plural(Math.round(days), "day")}`;
  if (days < 365) return `in ${plural(Math.round(days / 30), "month")}`;
  return `in ${plural(Math.round(days / 365), "year")}`;
}
