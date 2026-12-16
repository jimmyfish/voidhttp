import { describe, expect, test } from "bun:test";
import { assertFromBruno } from "./brunoAssert";

describe("assertFromBruno", () => {
  test("a check word that names a prototype key has no row", () => {
    for (const op of ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"]) {
      expect(assertFromBruno("res.status", `${op} 1`, true)).toBeNull();
    }
  });

  test("eq still maps to the eq rule", () => {
    const row = assertFromBruno("res.status", "eq 200", true);
    expect(row).not.toBeNull();
    expect(row?.rule).toBe("eq");
    expect(row?.target).toBe("status");
    expect(row?.value).toBe("200");
    expect(row?.enabled).toBe(true);
  });

  test("a disabled line gives a disabled row", () => {
    expect(assertFromBruno("res.status", "eq 200", false)?.enabled).toBe(false);
  });
});
