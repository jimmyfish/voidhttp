import { describe, expect, test } from "bun:test";
import type { OAuth2Grant } from "../types";
import { grantUses } from "./auth";

describe("grantUses", () => {
  const cases: [OAuth2Grant, { browser: boolean; tokenEndpoint: boolean; password: boolean }][] = [
    ["authorization_code", { browser: true, tokenEndpoint: true, password: false }],
    ["implicit", { browser: true, tokenEndpoint: false, password: false }],
    ["client_credentials", { browser: false, tokenEndpoint: true, password: false }],
    ["password", { browser: false, tokenEndpoint: true, password: true }],
  ];

  for (const [grant, uses] of cases) {
    test(grant, () => {
      expect(grantUses(grant)).toEqual(uses);
    });
  }
});
