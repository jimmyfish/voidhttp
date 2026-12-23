import type { KV } from "../types";

export const uid = (): string =>
  crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);

export const kv = (key = "", value = "", enabled = true): KV => ({ id: uid(), key, value, enabled });
