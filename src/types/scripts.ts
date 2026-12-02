/** Pre-request and post-response scripts, the Assert tab, and what a run of them reports. */
// type-only: nothing of assert.ts loads at runtime
import type { RULES, TARGETS } from "../lib/assert";
import type { SettingsRef } from "../types";

export interface RequestScripts {
  pre?: string;
  post?: string;
}

/** What an assertion reads from the response. */
export type AssertTarget = (typeof TARGETS)[number]["id"];

/** How an assertion compares what it read with `value`. */
export type AssertRule = (typeof RULES)[number]["id"];

/** One row of the Assert tab: a check on the response with no script, e.g. `body $.id matches ^cus_`. */
export interface Assertion {
  id: string;
  enabled: boolean;
  target: AssertTarget;
  /** the header name for `header`; a JSONPath for `body` (empty = the whole body); unused otherwise */
  path: string;
  rule: AssertRule;
  /** what to compare with: JSON (`200`, `"ok"`, `[1, 2]`) or plain text; `{{variables}}` resolve at send */
  value: string;
}

/** One line of a script's console: console.* output, a variable it changed ("var"), or the error that stopped it. */
export interface ScriptLog {
  level: "log" | "info" | "warn" | "error" | "var";
  text: string;
  /** ms since that script started */
  at: number;
  src: "pre" | "post";
  /** set when a collection's or folder's script wrote the line */
  from?: string;
}

export interface ScriptTest {
  name: string;
  passed: boolean;
  skipped?: boolean;
  /** why it failed, e.g. "AssertionError: expected 'EUR' to deeply equal 'IDR'" */
  error?: string;
  /** the line of the post-response script it failed on */
  line?: number;
  /** set when a collection's or folder's script ran the test: its name */
  from?: string;
  /** set when a row of the Assert tab ran the check: that row's id */
  assert?: string;
  /** an assertion's view of what the response had, e.g. `"EUR"` or `184 ms` */
  actual?: string;
}

/** What the scripts of the last send left: tests, console lines, and the error that stopped one of them. */
export interface ScriptRun {
  tests: ScriptTest[];
  logs: ScriptLog[];
  failed?: { src: "pre" | "post"; name: string; message: string; line?: number; from?: ScriptLevel };
}

/** A collection's or folder's script that ran around the request's own; missing means the request's own. */
export type ScriptLevel = SettingsRef & { name: string };
