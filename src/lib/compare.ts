// Comparing two responses: each read as a Side, then their bodies diffed line by line (src/lib/diff.ts does the diff).

import type { Collection, Example, GrpcResult, HistoryEntry, HttpResponse, RequestTab } from "../types";
import { findNode } from "./model";
import { headerOf } from "./headerNames";
import { isGrpc } from "./grpc";
import { alignKeys, diffLines, type DiffOp } from "./diff";

type Pair = { key: string; value: string };

/** Bodies longer than this are compared whole (same or not), not line by line. */
const LINE_DIFF_LIMIT = 512 * 1024;

/** A status reads OK: gRPC code 0, or HTTP under 400. */
export const statusOk = (status: number, grpc: boolean) => (grpc ? status === 0 : status < 400);

/** One side of a comparison, read from an HTTP response or an ended unary gRPC call. */
export interface Side {
  status: number;
  statusText: string;
  ok: boolean;
  elapsedMs?: number;
  size?: number;
  contentType: string;
  /** undefined: the body was over the history limit and was not kept */
  body?: string;
  binary: boolean;
  /** HTTP: [headers]; gRPC: [metadata, trailers] */
  groups: Pair[][];
}

export function httpSide(res: HttpResponse, dropped = false): Side {
  return {
    status: res.status,
    statusText: res.statusText,
    ok: statusOk(res.status, false),
    elapsedMs: res.elapsedMs,
    size: res.size,
    contentType: headerOf(res.headers, "content-type") ?? "",
    body: dropped ? undefined : res.body,
    binary: res.bodyEncoding === "base64",
    groups: [res.headers],
  };
}

/** A unary call's reply, or its error status as JSON (as the pane shows it); null for a stream or a call still running. */
export function grpcSide(g: GrpcResult, dropped = false): Side | null {
  const end = g.end;
  if (!end || g.stream !== "unary") return null;
  const reply = [...g.messages].reverse().find((m) => m.dir === "in");
  let details: unknown;
  try {
    details = end.details ? JSON.parse(end.details) : undefined;
  } catch {
    details = end.details;
  }
  const body =
    end.code !== 0
      ? JSON.stringify({ code: end.code, status: end.status, message: end.message, ...(details !== undefined && { details }) })
      : reply
        ? reply.json
        : dropped
          ? undefined
          : "";
  return {
    status: end.code,
    statusText: end.status,
    ok: statusOk(end.code, true),
    elapsedMs: end.elapsedMs,
    size: g.messages.filter((m) => m.dir === "in").reduce((n, m) => n + m.size, 0),
    contentType: "application/json",
    body,
    binary: false,
    groups: [g.headers, end.trailers],
  };
}

/** The saved examples of the tab's request. */
/** One shared empty list: store selectors must return the same reference when nothing changed. */
const NO_EXAMPLES: Example[] = [];

export function examplesOf(collections: Collection[], tab: RequestTab): Example[] {
  const ref = tab.savedRef;
  const col = ref && collections.find((c) => c.id === ref.collectionId);
  const node = col && findNode(col.children, ref.nodeId);
  return (node?.type === "request" && node.examples) || NO_EXAMPLES;
}

export const exampleSide = (ex: Example): Side | null => (ex.grpc ? grpcSide(ex.grpc) : ex.response ? httpSide(ex.response) : null);
export const exampleStatus = (ex: Example) => (ex.grpc ? ex.grpc.end?.code : ex.response?.status);
export const runOk = (h: HistoryEntry) => h.status !== undefined && statusOk(h.status, isGrpc(h.request));

export type BodyDiff =
  | { kind: "wait" }
  | { kind: "gone" }
  | { kind: "dropped"; base: boolean }
  | { kind: "whole"; same: boolean; binary: boolean }
  | { kind: "lines"; ops: DiffOp[]; json: boolean; add: number; del: number };

const parseJson = (body: string, contentType: string): { value: unknown } | null => {
  if (!/json/i.test(contentType) && !/^\s*[[{]/.test(body)) return null;
  try {
    return { value: JSON.parse(body) };
  } catch {
    return null;
  }
};

export function bodyDiff(base: Side | null | undefined, cur: Side, ignoreOrder: boolean): BodyDiff {
  if (base === undefined) return { kind: "wait" };
  if (base === null) return { kind: "gone" };
  if (base.body === undefined || cur.body === undefined) return { kind: "dropped", base: base.body === undefined };
  if (base.binary || cur.binary) return { kind: "whole", same: base.binary === cur.binary && base.body === cur.body, binary: true };
  if (base.body.length > LINE_DIFF_LIMIT || cur.body.length > LINE_DIFF_LIMIT) return { kind: "whole", same: base.body === cur.body, binary: false };
  const a = parseJson(base.body, base.contentType);
  const b = parseJson(cur.body, cur.contentType);
  const json = !!a && !!b;
  const lines = (s: string) => s.replace(/\r\n?/g, "\n").split("\n");
  const ops =
    a && b
      ? diffLines(JSON.stringify(ignoreOrder ? alignKeys(a.value, b.value) : a.value, null, 2).split("\n"), JSON.stringify(b.value, null, 2).split("\n"))
      : diffLines(base.body ? lines(base.body) : [], cur.body ? lines(cur.body) : []);
  return { kind: "lines", ops, json, add: ops.filter((o) => o.t === "+").length, del: ops.filter((o) => o.t === "-").length };
}
