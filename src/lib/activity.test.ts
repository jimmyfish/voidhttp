import { describe, expect, test } from "bun:test";
import type { ActivityDays, HistoryEntry } from "../types";
import { newRequest } from "./model";
import {
  ACTIVITY_KEEP_DAYS,
  HEAT_WEEKS,
  addSend,
  dayKey,
  fromHistory,
  heatFacts,
  heatLevel,
  heatWindow,
  kindColor,
  kindLabel,
  monthLabels,
  pruneDays,
  readDays,
  sendKey,
} from "./activity";

/** Local noon of a calendar day, so no time zone can move it to another day. */
const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const entry = (at: number, method: string): Pick<HistoryEntry, "at" | "request"> => ({ at, request: newRequest({ method }) });

describe("dayKey", () => {
  test("is the local calendar day, zero-padded", () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 0, 5, 0, 0, 0))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 0, 5, 23, 59, 59))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });

  test("takes a timestamp as well as a Date", () => {
    expect(dayKey(new Date(2026, 8, 9, 0, 30).getTime())).toBe("2026-09-09");
  });
});

describe("sendKey", () => {
  test("upper-cases and trims the method", () => {
    expect(sendKey("post")).toBe("POST");
    expect(sendKey("  patch ")).toBe("PATCH");
    expect(sendKey("grpc")).toBe("GRPC");
  });

  test("an empty or missing method counts as GET", () => {
    expect(sendKey(undefined)).toBe("GET");
    expect(sendKey("")).toBe("GET");
    expect(sendKey("   ")).toBe("GET");
  });
});

describe("kindLabel and kindColor", () => {
  test("other protocols are named, HTTP methods stay as they are", () => {
    expect(kindLabel("GRPC")).toBe("gRPC");
    expect(kindLabel("GQL")).toBe("GraphQL");
    expect(kindLabel("WS")).toBe("WebSocket");
    expect(kindLabel("SIO")).toBe("Socket.IO");
    expect(kindLabel("PUBSUB")).toBe("Pub/Sub");
    expect(kindLabel("KAFKA")).toBe("Kafka");
    expect(kindLabel("MQTT")).toBe("MQTT");
    expect(kindLabel("GET")).toBe("GET");
    expect(kindLabel("TRACE")).toBe("TRACE");
  });

  test("a kind with a method token uses it, any other kind uses --m-other", () => {
    expect(kindColor("GRPC")).toBe("var(--m-grpc)");
    expect(kindColor("GET")).toBe("var(--m-get)");
    expect(kindColor("PUBSUB")).toBe("var(--m-pubsub)");
    expect(kindColor("TRACE")).toBe("var(--m-other)");
    expect(kindColor("")).toBe("var(--m-other)");
  });
});

describe("addSend", () => {
  test("counts one send on the day of `at`, under its kind", () => {
    const at = noon(2026, 11, 13);
    let days = addSend({}, "get", at);
    days = addSend(days, "GET", at);
    days = addSend(days, "post", at);
    days = addSend(days, undefined, noon(2026, 11, 12));
    expect(days).toEqual({ "2026-12-13": { GET: 2, POST: 1 }, "2026-12-12": { GET: 1 } });
  });

  test("never changes the days it is given", () => {
    const before: ActivityDays = { "2026-12-13": { GET: 1 } };
    const frozen = Object.freeze({ "2026-12-13": Object.freeze({ GET: 1 }) }) as ActivityDays;
    const after = addSend(frozen, "GET", noon(2026, 11, 13));
    expect(frozen).toEqual(before);
    expect(after).not.toBe(frozen);
    expect(after["2026-12-13"]).not.toBe(frozen["2026-12-13"]);
    expect(after["2026-12-13"].GET).toBe(2);
  });

  test("counts on today when no time is given", () => {
    const days = addSend({}, "PUT");
    expect(days[dayKey(Date.now())]).toEqual({ PUT: 1 });
  });
});

describe("fromHistory", () => {
  test("counts every entry by local day and kind", () => {
    const days = fromHistory([entry(noon(2026, 11, 13), "GET"), entry(noon(2026, 11, 13), "post"), entry(noon(2026, 11, 13), "GET"), entry(noon(2026, 10, 1), "GRPC")]);
    expect(days).toEqual({ "2026-12-13": { GET: 2, POST: 1 }, "2026-11-01": { GRPC: 1 } });
  });

  test("skips entries without a finite time or a request", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bad: any[] = [null, undefined, { at: NaN, request: newRequest() }, { at: Infinity, request: newRequest() }, { at: "1", request: newRequest() }, { at: noon(2026, 11, 13) }];
    expect(fromHistory([...bad, entry(noon(2026, 11, 13), "GET")])).toEqual({ "2026-12-13": { GET: 1 } });
    expect(fromHistory([])).toEqual({});
  });
});

describe("pruneDays", () => {
  test("keeps exactly `keep` days, today included", () => {
    const days: ActivityDays = { "2026-12-10": { GET: 1 }, "2026-12-11": { GET: 2 }, "2026-12-12": { GET: 3 }, "2026-12-13": { GET: 4 } };
    expect(pruneDays(days, new Date(2026, 11, 13, 23, 59).getTime(), 3)).toEqual({ "2026-12-11": { GET: 2 }, "2026-12-12": { GET: 3 }, "2026-12-13": { GET: 4 } });
    expect(pruneDays(days, new Date(2026, 11, 13, 0, 0).getTime(), 1)).toEqual({ "2026-12-13": { GET: 4 } });
  });

  test("the default keeps 371 days across a month and year boundary", () => {
    const now = noon(2026, 11, 13);
    const first = dayKey(new Date(2026, 11, 13 - (ACTIVITY_KEEP_DAYS - 1)));
    const before = dayKey(new Date(2026, 11, 13 - ACTIVITY_KEEP_DAYS));
    const out = pruneDays({ [first]: { GET: 1 }, [before]: { GET: 1 } }, now);
    expect(Object.keys(out)).toEqual([first]);
  });
});

describe("readDays", () => {
  test("keeps well-formed days and whole counts above 0, merging case variants", () => {
    const raw = {
      "2026-12-01": { get: 2, GET: 3, " post ": 1, PUT: 0, PATCH: -1, DELETE: 1.5, HEAD: "2", OPTIONS: NaN, "": 4, "  ": 4 },
      "2026-1-01": { GET: 1 },
      "2026-12-1": { GET: 1 },
      nope: { GET: 1 },
      "2026-12-02": [1, 2],
      "2026-12-03": { GET: 0 },
      "2026-12-04": null,
      "2026-12-05": 7,
    };
    expect(readDays(raw)).toEqual({ "2026-12-01": { GET: 5, POST: 1 } });
  });

  test("anything but an object reads as no days", () => {
    expect(readDays(undefined)).toEqual({});
    expect(readDays(null)).toEqual({});
    expect(readDays("x")).toEqual({});
    expect(readDays([{ GET: 1 }])).toEqual({});
  });
});

describe("heatWindow", () => {
  test("weeks × 7 days, oldest first, ending today, with each day's counts", () => {
    const today = new Date(2026, 11, 13, 15, 30);
    const { cells } = heatWindow({ "2026-12-13": { GET: 2, POST: 1 }, "2026-12-01": { GRPC: 4 } }, today);
    expect(cells).toHaveLength(HEAT_WEEKS * 7);
    expect(cells[cells.length - 1].key).toBe("2026-12-13");
    expect(cells[cells.length - 1].n).toBe(3);
    expect(cells[cells.length - 1].by).toEqual({ GET: 2, POST: 1 });
    expect(cells.find((c) => c.key === "2026-12-01")?.n).toBe(4);
    expect(cells[0].key).toBe(dayKey(new Date(2026, 11, 13 - (HEAT_WEEKS * 7 - 1))));
    expect(cells.filter((c) => c.n === 0)).toHaveLength(HEAT_WEEKS * 7 - 2);
    expect(cells[0].by).toEqual({});
  });

  test("`lead` puts the first day in its weekday row, so every column starts on Monday", () => {
    // Sunday 2026-12-13: 26 weeks start on Monday 2026-06-15, no blank cells
    const sun = heatWindow({}, new Date(2026, 11, 13));
    expect(sun.cells[0].key).toBe("2026-06-15");
    expect(sun.lead).toBe(0);
    // Wednesday 2026-12-16: the window starts on Thursday 2026-06-18, three blanks (Mon, Tue, Wed)
    const wed = heatWindow({}, new Date(2026, 11, 16));
    expect(wed.cells[0].key).toBe("2026-06-18");
    expect(wed.lead).toBe(3);
    for (const { cells, lead } of [sun, wed]) {
      expect(lead).toBeGreaterThanOrEqual(0);
      expect(lead).toBeLessThan(7);
      cells.forEach((c, i) => expect((lead + i) % 7).toBe((c.date.getDay() + 6) % 7));
    }
  });

  test("a DST change neither skips nor repeats a day", () => {
    // both windows cross a DST change in the zones that have one (March and October/November)
    for (const today of [new Date(2026, 3, 15), new Date(2026, 11, 13), new Date(2027, 2, 31)]) {
      const { cells } = heatWindow({}, today, 30);
      expect(cells).toHaveLength(210);
      expect(new Set(cells.map((c) => c.key)).size).toBe(210);
      cells.forEach((c, i) => expect(c.key).toBe(dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (209 - i)))));
      expect(cells[cells.length - 1].key).toBe(dayKey(today));
    }
  });

  test("the number of weeks can be chosen", () => {
    expect(heatWindow({}, new Date(2026, 11, 13), 1).cells.map((c) => c.key)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });
});

describe("heatLevel", () => {
  test("0 for no requests, else 1 to 4 relative to the busiest day", () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(-1, 10)).toBe(0);
    expect(heatLevel(5, 0)).toBe(0);
    expect(heatLevel(1, 10)).toBe(1);
    expect(heatLevel(3, 10)).toBe(2);
    expect(heatLevel(5, 10)).toBe(3);
    expect(heatLevel(7, 10)).toBe(3);
    expect(heatLevel(8, 10)).toBe(4);
    expect(heatLevel(10, 10)).toBe(4);
    expect(heatLevel(1, 1)).toBe(4);
  });

  test("never above 4 or below 1 for a day with requests", () => {
    for (let n = 1; n <= 37; n++) {
      const l = heatLevel(n, 37);
      expect(l).toBeGreaterThanOrEqual(1);
      expect(l).toBeLessThanOrEqual(4);
    }
  });
});

describe("monthLabels", () => {
  test("a column is labelled with its first day's month only where the month changes; never the first column", () => {
    const { cells, lead } = heatWindow({}, new Date(2026, 11, 13));
    const labels = monthLabels(cells, lead);
    expect(labels).toHaveLength(26);
    const want: (number | null)[] = Array(26).fill(null);
    Object.assign(want, { 3: 6, 7: 7, 12: 8, 16: 9, 20: 10, 25: 11 });
    expect(labels).toEqual(want);
  });

  test("with blank cells the first column is still null and later columns read from their Monday", () => {
    const { cells, lead } = heatWindow({}, new Date(2026, 11, 16));
    const labels = monthLabels(cells, lead);
    expect(labels).toHaveLength(Math.ceil((lead + cells.length) / 7));
    expect(labels[0]).toBeNull();
    // the window starts on Thursday 2026-06-18; July starts in the column of Monday 2026-07-06
    expect(labels.indexOf(6)).toBe(3);
    expect(labels.filter((m) => m !== null)).toEqual([6, 7, 8, 9, 10, 11]);
  });
});

describe("heatFacts", () => {
  /** Monday 2026-12-07 to Sunday 2026-12-13 (today). */
  const week = (days: ActivityDays) => heatWindow(days, new Date(2026, 11, 13), 1).cells;

  test("total, busiest (earliest on a tie), longest and current streaks, top kind", () => {
    const f = heatFacts(
      week({
        "2026-12-07": { GET: 2 },
        "2026-12-08": { POST: 3 },
        "2026-12-10": { GET: 1 },
        "2026-12-11": { GET: 3 },
        "2026-12-12": { GRPC: 1 },
      }),
    );
    expect(f.total).toBe(10);
    expect(f.busiest?.key).toBe("2026-12-08");
    expect(f.longest).toBe(3);
    // today is still empty, so the streak counts up to yesterday
    expect(f.current).toBe(3);
    expect(f.top).toEqual({ key: "GET", n: 6, share: 60 });
  });

  test("the current streak includes today when today has requests", () => {
    const f = heatFacts(week({ "2026-12-11": { GET: 1 }, "2026-12-12": { GET: 1 }, "2026-12-13": { GET: 1 } }));
    expect(f.current).toBe(3);
    expect(f.longest).toBe(3);
  });

  test("the current streak is 0 when yesterday and today are both empty", () => {
    const f = heatFacts(week({ "2026-12-07": { GET: 1 }, "2026-12-08": { GET: 1 }, "2026-12-09": { GET: 1 }, "2026-12-10": { GET: 1 }, "2026-12-11": { GET: 1 } }));
    expect(f.current).toBe(0);
    expect(f.longest).toBe(5);
  });

  test("nothing sent: no busiest day, no top kind", () => {
    expect(heatFacts(week({}))).toEqual({ total: 0, busiest: null, longest: 0, current: 0, top: null });
    expect(heatFacts([])).toEqual({ total: 0, busiest: null, longest: 0, current: 0, top: null });
  });

  test("the top kind's share is a whole percent; a tie goes to the kind named first alphabetically", () => {
    expect(heatFacts(week({ "2026-12-09": { POST: 2, GET: 2 } })).top).toEqual({ key: "GET", n: 2, share: 50 });
    expect(heatFacts(week({ "2026-12-09": { PUT: 1, DELETE: 1, PATCH: 1 } })).top).toEqual({ key: "DELETE", n: 1, share: 33 });
    expect(heatFacts(week({ "2026-12-09": { POST: 2 }, "2026-12-10": { GET: 1 } })).top).toEqual({ key: "POST", n: 2, share: 67 });
  });

  test("gRPC (or any other protocol) can be the top kind", () => {
    const f = heatFacts(week({ "2026-12-08": { GRPC: 3, GET: 1 }, "2026-12-09": { GRPC: 2 } }));
    expect(f.top).toEqual({ key: "GRPC", n: 5, share: 83 });
    expect(kindLabel(f.top!.key)).toBe("gRPC");
  });
});
