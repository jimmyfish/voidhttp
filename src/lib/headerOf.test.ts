import { describe, expect, test } from "bun:test";
import { headerOf } from "./headerNames";

describe("headerOf", () => {
  test("the name matches whatever its case", () => {
    const rows = [{ key: "Content-Type", value: "application/json", enabled: true }];
    expect(headerOf(rows, "content-type")).toBe("application/json");
    expect(headerOf(rows, "CONTENT-TYPE")).toBe("application/json");
  });

  test("the first enabled match wins", () => {
    const rows = [
      { key: "x-trace", value: "one", enabled: true },
      { key: "X-Trace", value: "two", enabled: true },
    ];
    expect(headerOf(rows, "X-Trace")).toBe("one");
  });

  test("disabled rows are passed over", () => {
    const rows = [
      { key: "Accept", value: "text/plain", enabled: false },
      { key: "accept", value: "application/json", enabled: true },
    ];
    expect(headerOf(rows, "Accept")).toBe("application/json");
    expect(headerOf([{ key: "Accept", value: "x", enabled: false }], "Accept")).toBeUndefined();
  });

  test("a row with no enabled flag counts as enabled", () => {
    expect(headerOf([{ key: "Location", value: "/next" }], "location")).toBe("/next");
  });

  test("a missing header is undefined", () => {
    expect(headerOf([], "Accept")).toBeUndefined();
    expect(headerOf([{ key: "Accept", value: "x" }], "Accept-Encoding")).toBeUndefined();
  });

  test("an empty value is still a value", () => {
    expect(headerOf([{ key: "X-Empty", value: "" }], "x-empty")).toBe("");
  });
});
