import { describe, expect, test } from "bun:test";
import { HEADER_NAMES, headerValues, nameCompletions } from "./headerNames";

const labels = (text: string, all?: boolean) => nameCompletions(text, HEADER_NAMES, all)?.items.map((i) => i.label);

describe("nameCompletions", () => {
  test("a prefix offers the names that start with it, case ignored", () => {
    expect(labels("Cont")?.slice(0, 4)).toEqual(["Content-Disposition", "Content-Encoding", "Content-Length", "Content-Type"]);
    expect(labels("auth")).toEqual(["Authorization"]);
  });

  test("names that only contain the text come after those that start with it", () => {
    expect(labels("type")).toEqual(["Content-Type"]);
    expect(labels("cont")).toEqual(["Content-Disposition", "Content-Encoding", "Content-Length", "Content-Type", "Cache-Control"]);
    expect(labels("acc")).toEqual(["Accept", "Accept-Encoding", "Accept-Language"]);
  });

  test("the pick replaces the whole field and the typed part is marked", () => {
    const c = nameCompletions("Cont", HEADER_NAMES)!;
    expect(c).toMatchObject({ from: 0, to: 4 });
    expect(c.items[0]).toMatchObject({ insert: "Content-Disposition", match: [0, 4] });
  });

  test("nothing for an empty field unless asked, a full name, a {{variable}} or no match", () => {
    expect(nameCompletions("", HEADER_NAMES)).toBeNull();
    expect(labels("", true)).toEqual(HEADER_NAMES);
    expect(nameCompletions("content-type", HEADER_NAMES)).toBeNull();
    expect(nameCompletions("{{h", HEADER_NAMES)).toBeNull();
    expect(nameCompletions("zzz", HEADER_NAMES)).toBeNull();
  });

  test("header values: a fixed set for the static headers, case of the name ignored, none for free-form ones", () => {
    expect(headerValues("Content-Type")).toContain("application/json");
    expect(headerValues(" content-type ")).toContain("application/xml");
    expect(headerValues("Authorization")).toEqual(["Bearer ", "Basic "]);
    expect(headerValues("X-Request-ID")).toBeUndefined();
    expect(headerValues("")).toBeUndefined();
    const vals = headerValues("Content-Type")!;
    expect(nameCompletions("json", vals)?.items.map((i) => i.label)).toEqual(["application/json"]);
    expect(nameCompletions("", vals, true)?.items.length).toBe(vals.length);
  });
});
