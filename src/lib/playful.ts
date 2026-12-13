/** Home's two playful cards: Status of the day (a code and a line about it) and Ping the void (a game of chance, no network). */
import type { VoidScore } from "../types";

/** The tone a status code is drawn in: 2xx ok, 3xx redir, 4xx warn, 5xx err, and 418 its own. */
export type Tone = "ok" | "redir" | "warn" | "err" | "tea";
export const tone = (code: number): Tone => (code === 418 ? "tea" : code < 300 ? "ok" : code < 400 ? "redir" : code < 500 ? "warn" : "err");

/** The codes Status of the day picks from, each with one line about it. The everyday ones (200, 201, 400, 403) are left out on purpose. */
export const STATUSES: readonly (readonly [code: number, name: string, note: string])[] = [
  [100, "Continue", "Go on, the server is listening. Sent before a big body, so you don't upload it for nothing."],
  [202, "Accepted", "Got it. No promises about when, or whether."],
  [204, "No Content", "It worked, and the server has nothing more to say."],
  [206, "Partial Content", "Here's the slice you asked for with Range. The rest is still there."],
  [301, "Moved Permanently", "It lives somewhere else now. Update your bookmarks."],
  [304, "Not Modified", "You already have it. Your cache was right all along."],
  [308, "Permanent Redirect", "Like 301, but the method and body must survive the move."],
  [401, "Unauthorized", "Really means unauthenticated. The name has been wrong since the 1990s."],
  [402, "Payment Required", "Reserved for future use since 1997. The future is still pending."],
  [404, "Not Found", "The story about a room 404 at CERN is a myth. The page is still missing."],
  [405, "Method Not Allowed", "Right URL, wrong verb. The Allow header lists the ones it takes."],
  [409, "Conflict", "Someone changed it first. Fetch again and retry."],
  [410, "Gone", "Not found, and not coming back."],
  [413, "Content Too Large", "Called Payload Too Large until RFC 9110 renamed it in 2022."],
  [418, "I'm a teapot", "From RFC 2324, the 1998 April Fools' coffee pot protocol. It refuses to brew coffee."],
  [425, "Too Early", "The server won't risk replaying a request sent in TLS early data."],
  [429, "Too Many Requests", "Slow down. Retry-After says how long."],
  [451, "Unavailable For Legal Reasons", "Its number is a nod to Fahrenheit 451."],
  [500, "Internal Server Error", "Something broke, and the server won't say what."],
  [502, "Bad Gateway", "The proxy asked upstream and got nonsense back."],
  [503, "Service Unavailable", "Down for now. Maybe maintenance, maybe a bad day."],
  [504, "Gateway Timeout", "The proxy waited for upstream and gave up first."],
  [508, "Loop Detected", "A WebDAV server noticed it was going in circles."],
];

/** Days since 1970 by the local calendar: the same number all day, a new one at local midnight. */
export const localDayNo = (d: Date = new Date()): number => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

/** Today's pick, an index into STATUSES: a hash of the day number, so it is the same all day and on every machine. */
export const statusOfDay = (dayNo: number): number => (Math.imul(dayNo, 2654435761) >>> 0) % STATUSES.length;

/** Another: a random index into STATUSES other than `current`. */
export function anotherStatus(current: number, rand: () => number = Math.random): number {
  const k = Math.floor(rand() * (STATUSES.length - 1));
  return k >= current ? k + 1 : k;
}

/** The methods a ping goes out as: only the pill's look, the outcome doesn't depend on it. */
export const PING_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

/** What the void can answer, with weights (they add up to 98): about 65% 2xx, 8% 3xx, 14% 4xx, 10% 5xx, 2% 418. */
export const OUTCOMES: readonly (readonly [code: number, name: string, weight: number])[] = [
  [200, "OK", 40],
  [201, "Created", 14],
  [204, "No Content", 10],
  [301, "Moved Permanently", 4],
  [304, "Not Modified", 4],
  [404, "Not Found", 9],
  [429, "Too Many Requests", 5],
  [500, "Internal Server Error", 5],
  [503, "Service Unavailable", 5],
  [418, "I'm a teapot", 2],
];

/** One weighted draw from OUTCOMES; `rand` returns [0, 1). */
export function pickOutcome(rand: () => number = Math.random): readonly [code: number, name: string] {
  let r = rand() * OUTCOMES.reduce((s, o) => s + o[2], 0);
  for (const o of OUTCOMES) {
    if ((r -= o[2]) < 0) return [o[0], o[1]];
  }
  return [OUTCOMES[0][0], OUTCOMES[0][1]];
}

/** The game between two pings: the score kept in activity.json plus the streak, which lasts only while Home is open. */
export interface VoidRound extends VoidScore {
  streak: number;
}

/**
 * The round after the void answered `code`: 2xx adds to the streak, 3xx keeps it, 418 keeps it and finds a teapot,
 * 4xx and 5xx end it. `best` follows the streak up. `msg` is the line under the void.
 */
export function landOutcome(r: VoidRound, code: number): VoidRound & { msg: string } {
  const lost = r.streak;
  let streak = r.streak;
  let teapots = r.teapots;
  let msg: string;
  if (code === 418) {
    teapots++;
    msg = "The void is a teapot today. Streak kept, teapot found.";
  } else if (code < 300) {
    streak++;
    msg = streak > r.best ? `New best: ${streak} in a row.` : streak >= 5 ? `${streak} in a row. The void likes you.` : "The void answered.";
  } else if (code < 400) {
    msg = "The void moved. Streak kept.";
  } else {
    streak = 0;
    if (code === 429) msg = lost ? `Rate limited. Streak lost at ${lost}.` : "Rate limited. The void needs a minute.";
    else if (code < 500) msg = lost ? `Not found. Streak lost at ${lost}.` : "Nothing there. It is a void, after all.";
    else msg = lost ? `The void broke. Streak lost at ${lost}.` : "The void is having a bad day.";
  }
  return { streak, best: Math.max(r.best, streak), teapots, msg };
}

/** Lines for clicking the void itself, by the number of clicks; other clicks send a ping. */
export const POKE_LINES: Readonly<Record<number, string>> = {
  10: "You stared into the void. The void stares back.",
  25: "It's still empty. That's the whole point.",
};
