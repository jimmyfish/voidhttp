/**
 * Test-only stand-in for `@tauri-apps/api/core`. Importing this module swaps the Rust bridge out for the whole
 * `bun test` run: `invoke` records each call and answers through the handler a test sets with `onInvoke`, and
 * `Channel` is a plain object whose `onmessage` a handler can call to play engine events.
 * Every test file that needs the bridge imports this one module, so they all share a single mock.
 */
import { mock } from "bun:test";
import * as core from "@tauri-apps/api/core";

export interface Call {
  cmd: string;
  args: any;
}

type Handler = (cmd: string, args: any) => unknown;

export const calls: Call[] = [];
let handler: Handler = () => undefined;

/** Answers every `invoke` with `h` (return a value, a promise, or throw) and forgets earlier calls. */
export function onInvoke(h: Handler) {
  handler = h;
  calls.length = 0;
}

/** The arguments of every call to `cmd`, in order. */
export const callsTo = (cmd: string) => calls.filter((c) => c.cmd === cmd).map((c) => c.args);

export class FakeChannel<T> {
  onmessage: (m: T) => void = () => undefined;
}

const real = { ...core };
mock.module("@tauri-apps/api/core", () => ({
  ...real,
  Channel: FakeChannel,
  invoke: async (cmd: string, args: unknown) => {
    calls.push({ cmd, args });
    return handler(cmd, args);
  },
}));
