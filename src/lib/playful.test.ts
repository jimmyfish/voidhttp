import { describe, expect, test } from "bun:test";
import { OUTCOMES, PING_METHODS, POKE_LINES, STATUSES, anotherStatus, landOutcome, localDayNo, pickOutcome, statusOfDay, tone } from "./playful";

describe("tone", () => {
  test("2xx ok, 3xx redir, 4xx warn, 5xx err, 418 its own", () => {
    expect(tone(200)).toBe("ok");
    expect(tone(204)).toBe("ok");
    expect(tone(301)).toBe("redir");
    expect(tone(399)).toBe("redir");
    expect(tone(400)).toBe("warn");
    expect(tone(404)).toBe("warn");
    expect(tone(429)).toBe("warn");
    expect(tone(417)).toBe("warn");
    expect(tone(418)).toBe("tea");
    expect(tone(419)).toBe("warn");
    expect(tone(500)).toBe("err");
    expect(tone(508)).toBe("err");
  });
});

describe("STATUSES", () => {
  test("each code once, and none of the everyday ones", () => {
    const codes = STATUSES.map((s) => s[0]);
    expect(new Set(codes).size).toBe(codes.length);
    for (const everyday of [200, 201, 400, 403]) expect(codes).not.toContain(everyday);
  });

  test("every entry has a name and a note", () => {
    for (const [code, name, note] of STATUSES) {
      expect(Number.isInteger(code)).toBe(true);
      expect(name.length).toBeGreaterThan(0);
      expect(note.length).toBeGreaterThan(0);
    }
  });
});

describe("localDayNo", () => {
  test("the same number all local day, one more the next day", () => {
    const start = localDayNo(new Date(2026, 11, 13, 0, 0, 0));
    expect(localDayNo(new Date(2026, 11, 13, 23, 59, 59))).toBe(start);
    expect(localDayNo(new Date(2026, 11, 14, 0, 0, 0))).toBe(start + 1);
    // across a month, a year and a DST change
    expect(localDayNo(new Date(2027, 0, 1))).toBe(localDayNo(new Date(2026, 11, 31)) + 1);
    expect(localDayNo(new Date(2026, 2, 30))).toBe(localDayNo(new Date(2026, 2, 29)) + 1);
    expect(localDayNo(new Date(2026, 9, 26))).toBe(localDayNo(new Date(2026, 9, 25)) + 1);
  });

  test("counts from 1970-01-01 by the local calendar", () => {
    expect(localDayNo(new Date(1970, 0, 1, 18))).toBe(0);
    expect(localDayNo(new Date(1970, 0, 2, 1))).toBe(1);
  });
});

describe("statusOfDay", () => {
  test("stable for a day, in range, and the same pick as the original formula", () => {
    for (let dayNo = 20000; dayNo <= 21000; dayNo++) {
      const i = statusOfDay(dayNo);
      expect(statusOfDay(dayNo)).toBe(i);
      expect(Number.isInteger(i)).toBe(true);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(STATUSES.length);
      expect(i).toBe(((dayNo * 2654435761) >>> 0) % STATUSES.length);
    }
  });

  test("today's number picks a status", () => {
    expect(STATUSES[statusOfDay(localDayNo(new Date(2026, 11, 13)))]).toBeDefined();
  });
});

describe("anotherStatus", () => {
  test("never the current one, and every other one can come up", () => {
    for (let current = 0; current < STATUSES.length; current++) {
      const seen = new Set<number>();
      for (let i = 0; i < 1000; i++) {
        const k = anotherStatus(current, () => i / 1000);
        expect(k).not.toBe(current);
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThan(STATUSES.length);
        seen.add(k);
      }
      expect(seen.size).toBe(STATUSES.length - 1);
    }
  });
});

describe("OUTCOMES and pickOutcome", () => {
  test("the weights add up to 98", () => {
    expect(OUTCOMES.reduce((s, o) => s + o[2], 0)).toBe(98);
  });

  test("the ends of [0, 1) land on the first and the last outcome", () => {
    expect(pickOutcome(() => 0)).toEqual([200, "OK"]);
    expect(pickOutcome(() => 0.9999)).toEqual([418, "I'm a teapot"]);
  });

  test("the boundary between two outcomes falls where their weights say", () => {
    expect(pickOutcome(() => 39.9 / 98)[0]).toBe(200);
    expect(pickOutcome(() => 40.1 / 98)[0]).toBe(201);
    expect(pickOutcome(() => 53.9 / 98)[0]).toBe(201);
    expect(pickOutcome(() => 54.1 / 98)[0]).toBe(204);
  });

  test("an even sweep draws each outcome as often as its weight", () => {
    const counts: Record<number, number> = {};
    for (let k = 0; k < 98; k++) {
      const [code] = pickOutcome(() => (k + 0.5) / 98);
      counts[code] = (counts[code] ?? 0) + 1;
    }
    expect(counts).toEqual(Object.fromEntries(OUTCOMES.map((o) => [o[0], o[2]])));
  });

  test("a ping goes out as one of five methods", () => {
    expect([...PING_METHODS]).toEqual(["GET", "POST", "PUT", "PATCH", "DELETE"]);
  });
});

describe("landOutcome", () => {
  test("2xx adds to the streak and raises best when it passes it", () => {
    expect(landOutcome({ streak: 0, best: 0, teapots: 0 }, 200)).toEqual({ streak: 1, best: 1, teapots: 0, msg: "New best: 1 in a row." });
    expect(landOutcome({ streak: 2, best: 5, teapots: 1 }, 204)).toEqual({ streak: 3, best: 5, teapots: 1, msg: "The void answered." });
    expect(landOutcome({ streak: 5, best: 9, teapots: 0 }, 201)).toEqual({ streak: 6, best: 9, teapots: 0, msg: "6 in a row. The void likes you." });
    expect(landOutcome({ streak: 9, best: 9, teapots: 0 }, 200)).toMatchObject({ streak: 10, best: 10, msg: "New best: 10 in a row." });
  });

  test("3xx keeps the streak", () => {
    expect(landOutcome({ streak: 4, best: 6, teapots: 0 }, 301)).toEqual({ streak: 4, best: 6, teapots: 0, msg: "The void moved. Streak kept." });
    expect(landOutcome({ streak: 4, best: 6, teapots: 0 }, 304).streak).toBe(4);
  });

  test("418 keeps the streak and finds a teapot", () => {
    expect(landOutcome({ streak: 3, best: 7, teapots: 2 }, 418)).toEqual({
      streak: 3,
      best: 7,
      teapots: 3,
      msg: "The void is a teapot today. Streak kept, teapot found.",
    });
  });

  test("404, 429 and 5xx end the streak; best stays; the line says where it was lost", () => {
    expect(landOutcome({ streak: 4, best: 6, teapots: 1 }, 404)).toEqual({ streak: 0, best: 6, teapots: 1, msg: "Not found. Streak lost at 4." });
    expect(landOutcome({ streak: 3, best: 3, teapots: 0 }, 429)).toEqual({ streak: 0, best: 3, teapots: 0, msg: "Rate limited. Streak lost at 3." });
    expect(landOutcome({ streak: 2, best: 8, teapots: 0 }, 500)).toEqual({ streak: 0, best: 8, teapots: 0, msg: "The void broke. Streak lost at 2." });
    expect(landOutcome({ streak: 1, best: 8, teapots: 0 }, 503).msg).toBe("The void broke. Streak lost at 1.");
  });

  test("with no streak to lose the line doesn't mention one", () => {
    const zero = { streak: 0, best: 5, teapots: 0 };
    expect(landOutcome(zero, 404).msg).toBe("Nothing there. It is a void, after all.");
    expect(landOutcome(zero, 429).msg).toBe("Rate limited. The void needs a minute.");
    expect(landOutcome(zero, 500).msg).toBe("The void is having a bad day.");
    for (const code of [404, 429, 500, 503]) {
      const r = landOutcome(zero, code);
      expect(r.msg).not.toContain("lost");
      expect(r).toMatchObject({ streak: 0, best: 5, teapots: 0 });
    }
  });

  test("never changes the round it is given", () => {
    const r = Object.freeze({ streak: 2, best: 4, teapots: 1 });
    landOutcome(r, 200);
    landOutcome(r, 418);
    landOutcome(r, 500);
    expect(r).toEqual({ streak: 2, best: 4, teapots: 1 });
  });
});

describe("POKE_LINES", () => {
  test("lines for the 10th and 25th click on the void", () => {
    expect(Object.keys(POKE_LINES).map(Number)).toEqual([10, 25]);
  });
});
