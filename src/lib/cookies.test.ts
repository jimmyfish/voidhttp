import { describe, expect, test } from "bun:test";
import type { CookieSettings } from "../types";
import { COOKIE_DEFAULTS, type CookieRow, cookieScope, cookieSettings, keyOf, relExpiry, toLine } from "./cookies";

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** a fixed "now" so every expiry text is reproducible */
const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
/** 2099-10-21T07:28:00Z */
const FAR = Date.UTC(2099, 9, 21, 7, 28, 0);

const row = (over: Partial<CookieRow> = {}): CookieRow => ({
  domain: "api.shopfront.test",
  name: "sid",
  value: "abc123",
  path: "/",
  expires: null,
  secure: false,
  httpOnly: false,
  sameSite: null,
  ...over,
});

describe("COOKIE_DEFAULTS", () => {
  test("send and store are on, persist is off", () => {
    expect(COOKIE_DEFAULTS).toEqual({ send: true, store: true, persist: false });
  });
});

describe("cookieSettings", () => {
  test("no collection means the defaults", () => {
    expect(cookieSettings()).toEqual(COOKIE_DEFAULTS);
  });

  test("a collection without cookie settings gets the defaults", () => {
    expect(cookieSettings({})).toEqual(COOKIE_DEFAULTS);
  });

  test("saved switches win, the missing ones are filled in", () => {
    expect(cookieSettings({ cookies: { persist: true } as CookieSettings })).toEqual({ send: true, store: true, persist: true });
    expect(cookieSettings({ cookies: { send: false, store: false } as CookieSettings })).toEqual({ send: false, store: false, persist: false });
  });

  test("a full set of switches comes back as saved", () => {
    const s: CookieSettings = { send: false, store: true, persist: true };
    expect(cookieSettings({ cookies: s })).toEqual(s);
  });

  test("the defaults object is not handed out to be changed", () => {
    const s = cookieSettings();
    s.persist = true;
    expect(COOKIE_DEFAULTS.persist).toBe(false);
  });
});

describe("cookieScope", () => {
  test("no collection: the default jar with the default switches", () => {
    expect(cookieScope(undefined, COOKIE_DEFAULTS)).toEqual({ jar: "", send: true, store: true, persist: false });
  });

  test("no collection ignores the switches it is given", () => {
    expect(cookieScope(undefined, { send: false, store: false, persist: true })).toEqual({ jar: "", ...COOKIE_DEFAULTS });
  });

  test("a collection: its id is the jar, its switches are the scope", () => {
    expect(cookieScope("col_1", { send: false, store: true, persist: true })).toEqual({ jar: "col_1", send: false, store: true, persist: true });
  });
});

describe("keyOf", () => {
  test("domain, path and name, nothing else", () => {
    expect(keyOf(row({ domain: ".shopfront.test", path: "/v1", name: "theme", value: "dark", secure: true }))).toEqual({
      domain: ".shopfront.test",
      path: "/v1",
      name: "theme",
    });
  });
});

describe("toLine", () => {
  test("a bare session cookie is name=value and its path", () => {
    expect(toLine(row())).toBe("sid=abc123; Path=/");
  });

  test("every part, in order", () => {
    const c = row({ path: "/v1", expires: FAR, secure: true, httpOnly: true, sameSite: "Lax" });
    expect(toLine(c)).toBe(`sid=abc123; Path=/v1; Expires=${new Date(FAR).toUTCString()}; Secure; HttpOnly; SameSite=Lax`);
    expect(toLine(c)).toBe("sid=abc123; Path=/v1; Expires=Wed, 21 Oct 2099 07:28:00 GMT; Secure; HttpOnly; SameSite=Lax");
  });

  test("absent parts are left out, the rest keep their order", () => {
    expect(toLine(row({ httpOnly: true }))).toBe("sid=abc123; Path=/; HttpOnly");
    expect(toLine(row({ secure: true, sameSite: "None" }))).toBe("sid=abc123; Path=/; Secure; SameSite=None");
    expect(toLine(row({ expires: FAR, sameSite: "Strict" }))).toBe(`sid=abc123; Path=/; Expires=${new Date(FAR).toUTCString()}; SameSite=Strict`);
  });

  test("the domain is not part of the line", () => {
    expect(toLine(row({ domain: ".shopfront.test" }))).not.toContain("Domain");
  });
});

describe("relExpiry", () => {
  const rel = (ms: number) => relExpiry(NOW + ms, NOW);

  test("under a minute rounds up to 1 min", () => {
    expect(rel(30 * SEC)).toBe("in 1 min");
  });

  test("minutes", () => {
    expect(rel(5 * MIN)).toBe("in 5 min");
    expect(rel(59 * MIN)).toBe("in 59 min");
  });

  test("hours from 60 minutes on", () => {
    expect(rel(60 * MIN)).toBe("in 1 h");
    expect(rel(6 * HOUR)).toBe("in 6 h");
  });

  test("days from 24 hours on, singular for one", () => {
    expect(rel(DAY)).toBe("in 1 day");
    expect(rel(14 * DAY)).toBe("in 14 days");
    expect(rel(59 * DAY)).toBe("in 59 days");
  });

  test("months from 60 days on", () => {
    expect(rel(60 * DAY)).toBe("in 2 months");
    expect(rel(90 * DAY)).toBe("in 3 months");
  });

  test("years from 365 days on", () => {
    expect(rel(365 * DAY)).toBe("in 1 year");
    expect(rel(730 * DAY)).toBe("in 2 years");
  });

  test("now defaults to the clock", () => {
    expect(relExpiry(Date.now() + 6 * HOUR)).toBe("in 6 h");
  });
});
