import "./ResponseDiff.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Collection, CompareRef, Example, GrpcResult, HistoryEntry, HttpResponse, Tab } from "../types";
import { subscribing, useStore } from "../store";
import { findNode, formatBytes } from "../lib/model";
import { isGrpc } from "../lib/grpc";
import { isSocket } from "../lib/sio";
import { isKafka } from "../lib/kafka";
import { isMqtt } from "../lib/mqtt";
import { isPubsub } from "../lib/pubsub";
import { isGqlSub } from "../lib/gqlSub";
import { alignKeys, blocks, diffLines, diffPairs, tokens, wordMarks, type Block, type DiffOp, type PairDiff } from "../lib/diff";
import { isEditable, KEYS } from "../shortcuts";
import { RunsButton, useAnchoredMenu, useRuns } from "./Runs";
import { LayoutSwitch } from "./LayoutSwitch";
import { when } from "./ResponseBody";
import { Bookmark, ChevronDown, ChevronUp, ChevronsUpDown, Equal, GitCompareArrows, HistoryIcon, X, ico } from "./Icon";

type Pair = { key: string; value: string };

/** Bodies longer than this are compared whole (same or not), not line by line. */
const LINE_DIFF_LIMIT = 512 * 1024;
/** At most this many diff rows are drawn; the rest is summed up in one line. */
const MAX_ROWS = 4000;

/**
 * Only static responses compare: HTTP, GraphQL (not subscriptions) and ended unary gRPC calls.
 * Anything live (streams, sockets, Kafka, MQTT, Pub/Sub) does not, and neither does an example tab.
 */
export function canCompare(tab: Tab): boolean {
  const r = tab.request;
  if (tab.example || tab.settings) return false;
  if (isSocket(r) || isKafka(r) || isMqtt(r) || isPubsub(r) || isGqlSub(r) || subscribing(tab)) return false;
  if (isGrpc(r)) return tab.grpc?.stream === "unary" && !!tab.grpc.end;
  return true;
}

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
    ok: res.status < 400,
    elapsedMs: res.elapsedMs,
    size: res.size,
    contentType: res.headers.find((h) => h.key.toLowerCase() === "content-type")?.value ?? "",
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
    ok: end.code === 0,
    elapsedMs: end.elapsedMs,
    size: g.messages.filter((m) => m.dir === "in").reduce((n, m) => n + m.size, 0),
    contentType: "application/json",
    body,
    binary: false,
    groups: [g.headers, end.trailers],
  };
}

/** The saved examples of the tab's request. */
function examplesOf(collections: Collection[], tab: Tab): Example[] {
  const ref = tab.savedRef;
  const col = ref && collections.find((c) => c.id === ref.collectionId);
  const node = col && findNode(col.children, ref.nodeId);
  return node?.type === "request" ? (node.examples ?? []) : [];
}

const exampleSide = (ex: Example): Side | null => (ex.grpc ? grpcSide(ex.grpc) : ex.response ? httpSide(ex.response) : null);
const exampleStatus = (ex: Example) => (ex.grpc ? ex.grpc.end?.code : ex.response?.status);
const runOk = (h: HistoryEntry) => h.status !== undefined && (isGrpc(h.request) ? h.status === 0 : h.status < 400);

/** What the tab compares with: its name, and the response once loaded (null: gone or unreadable). */
function useBase(tab: Tab, ref: CompareRef): { label: string; long: string; side?: Side | null } {
  const entry = useStore((s) => (ref.kind === "run" ? s.history.find((h) => h.id === ref.id) : undefined));
  const example = useStore((s) => (ref.kind === "example" ? examplesOf(s.collections, tab).find((e) => e.id === ref.id) : undefined));
  const historyResponse = useStore((s) => s.historyResponse);
  const [loaded, setLoaded] = useState<{ id: string; side: Side | null }>();

  useEffect(() => {
    if (!entry) return;
    let live = true;
    void historyResponse(entry.id).then((r) => {
      if (!live) return;
      const dropped = entry.kept === "meta";
      const side = !r ? null : isGrpc(entry.request) ? grpcSide(r as unknown as GrpcResult, dropped) : httpSide(r, dropped);
      setLoaded({ id: entry.id, side });
    });
    return () => {
      live = false;
    };
  }, [entry, historyResponse]);

  if (ref.kind === "example") {
    if (!example) return { label: "Deleted example", long: "the example", side: null };
    return { label: example.name, long: `the example “${example.name}”`, side: exampleSide(example) };
  }
  if (!entry) return { label: "Deleted run", long: "the run", side: null };
  return { label: when(entry.at), long: `the run from ${when(entry.at)}`, side: loaded?.id === entry.id ? loaded.side : undefined };
}

/** The Compare button in the body tools, or the pill in the comparison strip: a menu of runs and examples. */
export function ComparePicker({ tab, pill }: { tab: Tab; pill?: { label: string; status?: number; ok: boolean; example: boolean } }) {
  const { runs, current } = useRuns(tab);
  const examples = useStore((s) => examplesOf(s.collections, tab));
  const setCompare = useStore((s) => s.setCompare);
  const [open, setOpen] = useState(false);
  const { btn, menu, style } = useAnchoredMenu(open, setOpen);
  const others = runs.filter((h) => h.id !== current);
  const on = tab.compare;
  const pick = (ref: CompareRef) => {
    setOpen(false);
    setCompare(tab.id, ref);
  };
  return (
    <span className={pill ? "runs-wrap" : "cmp-wrap"}>
      {pill ? (
        <button ref={btn} type="button" className="runs-btn" title="Compare with another response" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          {pill.example ? <Bookmark {...ico} /> : <HistoryIcon {...ico} />}
          <span className="cmp-pill-name">{pill.label}</span>
          {pill.status !== undefined && <span className={`rs ${pill.ok ? "ok" : "fail"}`}>{pill.status}</span>}
          <ChevronDown {...ico} className="ico chev" />
        </button>
      ) : (
        <button
          ref={btn}
          type="button"
          className="icon-btn"
          title="Compare with an earlier response"
          aria-label="Compare with an earlier response"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <GitCompareArrows {...ico} />
        </button>
      )}
      {open && (
        <div ref={menu} className="menu cmp-menu" role="menu" aria-label="Compare with" style={style} onMouseDown={(e) => e.stopPropagation()}>
          {others.length === 0 && examples.length === 0 ? (
            <div className="runs-none">
              <span className="runs-none-ico">
                <GitCompareArrows {...ico} />
              </span>
              <strong>Nothing to compare with yet</strong>
              <span>{isGrpc(tab.request) ? "Invoke the method again, or save an example." : "Send the request again, or save an example."}</span>
            </div>
          ) : (
            <>
              {others.length > 0 && (
                <div className="menu-sec" role="presentation">
                  Runs
                </div>
              )}
              {others.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={on?.kind === "run" && on.id === h.id}
                  title={h.kept === "meta" ? "The body was over the history limit: headers only" : undefined}
                  onClick={() => pick({ kind: "run", id: h.id })}
                >
                  <span className="rw">{when(h.at)}</span>
                  {h.kept === "meta" && <span className="cmp-tag">headers only</span>}
                  <span className={`rs ${runOk(h) ? "ok" : "fail"}`}>{h.status ?? "ERR"}</span>
                </button>
              ))}
              {others.length > 0 && examples.length > 0 && <hr />}
              {examples.length > 0 && (
                <div className="menu-sec" role="presentation">
                  Examples
                </div>
              )}
              {examples.map((ex) => {
                const st = exampleStatus(ex);
                const ok = st !== undefined && (ex.grpc ? st === 0 : st < 400);
                return (
                  <button key={ex.id} type="button" role="menuitemradio" aria-checked={on?.kind === "example" && on.id === ex.id} onClick={() => pick({ kind: "example", id: ex.id })}>
                    <Bookmark {...ico} />
                    <span className="rw">{ex.name}</span>
                    {st !== undefined && <span className={`rs ${ok ? "ok" : "fail"}`}>{st}</span>}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </span>
  );
}

type BodyDiff =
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

function bodyDiff(base: Side | null | undefined, cur: Side, ignoreOrder: boolean): BodyDiff {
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

/**
 * The response pane while comparing: which response this one is compared with, then Body (or Message) and the
 * header groups as tabs whose counts are changes, a unified or side-by-side line diff, and the headers that differ.
 */
export function CompareView({
  tab,
  current,
  labels,
  meta,
}: {
  tab: Tab;
  current: Side;
  /** the body tab's name and each header group's, e.g. Body + [Headers], Message + [Metadata, Trailers] */
  labels: { body: string; groups: string[] };
  /** the status line of the shown response */
  meta: React.ReactNode;
}) {
  const ref = tab.compare!;
  const base = useBase(tab, ref);
  const setCompare = useStore((s) => s.setCompare);
  const view = useStore((s) => s.settings.diffView ?? "unified");
  const ignore = useStore((s) => s.settings.diffIgnoreKeyOrder ?? true);
  const setSettings = useStore((s) => s.setSettings);
  const modalOpen = useStore((s) => !!s.modal);
  // -1 is the body; 0.. a header group
  const [sub, setSub] = useState(-1);
  const [cur, setCur] = useState(0);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const [showSame, setShowSame] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const diff = useMemo(() => bodyDiff(base.side, current, ignore), [base.side, current, ignore]);
  const ops = diff.kind === "lines" ? diff.ops : null;
  const json = diff.kind === "lines" && diff.json;
  const marks = useMemo(() => (ops ? wordMarks(ops, json) : new Map<DiffOp, Set<number>>()), [ops, json]);
  const { list, changes } = useMemo(() => (ops ? blocks(ops, open) : { list: [] as Block[], changes: 0 }), [ops, open]);
  const pairs = useMemo(() => labels.groups.map((_, i) => diffPairs(base.side?.groups[i] ?? [], current.groups[i] ?? [])), [labels.groups, base.side, current]);
  const pairsDiffer = pairs.reduce((n, p) => n + p.changed.length, 0);

  // a new body (a send, another base, the key-order switch) starts at the first change, folds closed
  useEffect(() => {
    setCur(0);
    setOpen(new Set());
  }, [ops]);
  useEffect(() => setShowSame(false), [sub, ref.id]);

  const step = (by: number) => changes && setCur((c) => (c + by + changes) % changes);

  // keep the current change in view: scroll the diff box only, not the app's panes
  useEffect(() => {
    const box = scroller.current;
    const row = box?.querySelector<HTMLElement>(`[data-chg="${cur}"]`);
    if (!box || !row) return;
    const r = row.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top + 32 || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 3;
  }, [cur, view]);

  // F7 / ⇧F7 step through changes; Escape stops comparing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || modalOpen || isEditable(e.target)) return;
      if (e.key === "F7" && sub === -1 && changes) {
        e.preventDefault();
        step(e.shiftKey ? -1 : 1);
      } else if (e.key === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setCompare(tab.id, undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const side = base.side;
  const pill = { label: base.label, status: side?.status, ok: !!side?.ok, example: ref.kind === "example" };
  const same = diff.kind === "lines" && !diff.add && !diff.del;

  return (
    <>
      <div className="res-banner cmp-bar">
        <GitCompareArrows {...ico} />
        <span>Compared with</span>
        <ComparePicker tab={tab} pill={pill} />
        {side && (
          <span className="dim">
            {side.elapsedMs !== undefined && `${side.elapsedMs} ms`}
            {side.elapsedMs !== undefined && side.size !== undefined && " · "}
            {side.size !== undefined && formatBytes(side.size)}
          </span>
        )}
        <span className="push" />
        <button type="button" className="icon-btn" title="Stop comparing" aria-label="Stop comparing" onClick={() => setCompare(tab.id, undefined)}>
          <X {...ico} />
        </button>
      </div>
      <nav className="subtabs" aria-label="Response">
        <button type="button" className="subtab" aria-pressed={sub === -1} onClick={() => setSub(-1)}>
          {labels.body}
          {diff.kind === "lines" &&
            (same ? (
              <span className="cmp-c cmp-same">same</span>
            ) : (
              <span className="cmp-c">
                <span className="cmp-add">+{diff.add}</span> <span className="cmp-del">−{diff.del}</span>
              </span>
            ))}
          {diff.kind === "whole" && <span className={`cmp-c ${diff.same ? "cmp-same" : "cmp-chg"}`}>{diff.same ? "same" : "differs"}</span>}
        </button>
        {labels.groups.map((g, i) => (
          <button key={g} type="button" className="subtab" aria-pressed={sub === i} onClick={() => setSub(i)}>
            {g}
            {side &&
              (pairs[i].changed.length ? (
                <span className="cmp-c cmp-chg" title={`${pairs[i].changed.length} differ`}>
                  {pairs[i].changed.length}
                </span>
              ) : (
                <span className="cmp-c cmp-same">same</span>
              ))}
          </button>
        ))}
        {meta}
        <RunsButton tab={tab} />
        <LayoutSwitch />
      </nav>

      {sub >= 0 ? (
        <PairsDiff rows={pairs[sub]} baseLabel={base.label} showSame={showSame} setShowSame={setShowSame} ready={!!side} noun={labels.groups[sub].toLowerCase()} />
      ) : diff.kind === "wait" ? (
        <div className="empty" role="status">
          <div className="spinner" />
          <span>Comparing…</span>
        </div>
      ) : diff.kind === "gone" ? (
        <div className="empty">
          <strong>Nothing to compare with</strong>
          <span>{base.long[0].toUpperCase() + base.long.slice(1)} is gone. Pick another response above.</span>
        </div>
      ) : diff.kind === "dropped" ? (
        <div className="empty">
          <strong>Body not kept</strong>
          <span>{diff.base ? `The body of ${base.long}` : "This response's body"} was over the history limit. Only headers compare.</span>
        </div>
      ) : diff.kind === "whole" ? (
        <div className="empty">
          {diff.same && (
            <span className="cmp-same-ico">
              <Equal {...ico} />
            </span>
          )}
          <strong>{diff.same ? "Same body" : diff.binary ? "Binary bodies differ" : "Bodies differ"}</strong>
          <span>
            {diff.binary ? "Binary bodies compare as a whole" : "Too large to compare line by line"}: {formatBytes(side!.size ?? side!.body!.length)} and {formatBytes(current.size ?? current.body!.length)}.
          </span>
        </div>
      ) : (
        <>
          <div className="res-tools">
            {!same && (
              <div className="seg" role="group" aria-label="Diff view">
                <button type="button" aria-pressed={view === "unified"} onClick={() => setSettings({ diffView: undefined })}>
                  Unified
                </button>
                <button type="button" aria-pressed={view === "split"} onClick={() => setSettings({ diffView: "split" })}>
                  Side by side
                </button>
              </div>
            )}
            {json && (
              <label className="cmp-opt" title="JSON: the earlier body's keys are put in this response's order before comparing">
                <input type="checkbox" className="switch" checked={ignore} onChange={(e) => setSettings({ diffIgnoreKeyOrder: e.target.checked ? undefined : false })} />
                Ignore key order
              </label>
            )}
            <span className="push" />
            {changes > 0 && (
              <>
                <span className="count-lbl">
                  Change {cur + 1} of {changes}
                </span>
                <span className="cmp-step">
                  <button type="button" className="icon-btn" title={`Previous change  ${KEYS.prevChange}`} aria-label="Previous change" onClick={() => step(-1)}>
                    <ChevronUp {...ico} />
                  </button>
                  <button type="button" className="icon-btn" title={`Next change  ${KEYS.nextChange}`} aria-label="Next change" onClick={() => step(1)}>
                    <ChevronDown {...ico} />
                  </button>
                </span>
              </>
            )}
          </div>
          {same ? (
            <div className="res-body">
              <div className="empty">
                <span className="cmp-same-ico">
                  <Equal {...ico} />
                </span>
                <strong>Same body</strong>
                <span>
                  Matches {base.long}
                  {json && ignore ? ", key order ignored." : "."}
                </span>
                {pairsDiffer > 0 ? (
                  <button type="button" className="link" onClick={() => setSub(pairs.findIndex((p) => p.changed.length > 0))}>
                    {labels.groups.length === 1
                      ? `${pairsDiffer} ${labels.groups[0].toLowerCase().replace(/s$/, "")}${pairsDiffer === 1 ? " differs" : "s differ"}`
                      : `${labels.groups.filter((_, i) => pairs[i].changed.length).join(" and ")} differ`}
                  </button>
                ) : (
                  <span>{labels.groups.join(" and ")} match too.</span>
                )}
              </div>
            </div>
          ) : (
            <div ref={scroller} className="res-body cmp-body" aria-label={`${labels.body} differences`}>
              <DiffRows
                list={list}
                marks={marks}
                json={json}
                split={view === "split"}
                cur={cur}
                baseHead={<HeadCell label={base.label} side={side!} />}
                curHead={<HeadCell label="This response" side={current} />}
                onOpen={(at) => setOpen((s) => new Set(s).add(at))}
              />
            </div>
          )}
        </>
      )}
    </>
  );
}

function HeadCell({ label, side }: { label: string; side: Side }) {
  return (
    <span>
      <b>{label}</b>
      <span className={`rs ${side.ok ? "ok" : "fail"}`}>{side.status}</span>
    </span>
  );
}

/** A line as coloured tokens, the changed ones marked. */
function Line({ text, json, marks }: { text: string; json: boolean; marks?: Set<number> }) {
  if (!text) return <> </>;
  return (
    <>
      {tokens(text, json).map((t, i) => {
        const el = t.c ? (
          <span key={i} className={t.c}>
            {t.s}
          </span>
        ) : (
          t.s
        );
        return marks?.has(i) && t.s.trim() ? <mark key={i}>{el}</mark> : <span key={i}>{el}</span>;
      })}
    </>
  );
}

function DiffRows({
  list,
  marks,
  json,
  split,
  cur,
  baseHead,
  curHead,
  onOpen,
}: {
  list: Block[];
  marks: Map<DiffOp, Set<number>>;
  json: boolean;
  split: boolean;
  cur: number;
  baseHead: React.ReactNode;
  curHead: React.ReactNode;
  onOpen: (at: number) => void;
}) {
  const out: React.ReactNode[] = [];
  let rows = 0;
  let left = 0;
  const skip = (b: Extract<Block, { kind: "skip" }>) => (
    <button key={`s${b.at}`} type="button" className="cmp-skip" onClick={() => onOpen(b.at)}>
      <ChevronsUpDown {...ico} />
      {b.count} unchanged line{b.count === 1 ? "" : "s"}
    </button>
  );
  const sign = (t: DiffOp["t"]) => (t === "+" ? "+" : t === "-" ? "−" : "");
  const half = (o: DiffOp | undefined, k: string) =>
    o ? (
      <>
        <span className={`n ${k}`}>{(o.t === "+" ? o.b! : o.a!) + 1}</span>
        <span className={`s ${k}`}>{sign(o.t)}</span>
        <span className={`t ${k}`}>
          <Line text={o.text} json={json} marks={marks.get(o)} />
        </span>
      </>
    ) : (
      <>
        <span className="n pad" />
        <span className="s pad" />
        <span className="t pad" />
      </>
    );

  for (const [bi, b] of list.entries()) {
    if (rows >= MAX_ROWS) {
      if (b.kind !== "skip") left += b.ops.length;
      continue;
    }
    if (b.kind === "skip") {
      out.push(skip(b));
      continue;
    }
    const chg = b.kind === "chg" ? b.id : undefined;
    const cls = chg !== undefined && chg === cur ? " cur" : "";
    if (!split) {
      for (const [i, o] of b.ops.entries()) {
        if (rows++ >= MAX_ROWS) {
          left += b.ops.length - i;
          break;
        }
        const k = o.t === "+" ? "add" : o.t === "-" ? "del" : "same";
        out.push(
          <div key={`${bi}:${i}`} className={`cmp-row ${k}${cls}`} role="row" data-chg={chg}>
            <span className="n">{o.t !== "+" ? o.a! + 1 : ""}</span>
            <span className="n">{o.t !== "-" ? o.b! + 1 : ""}</span>
            <span className="s">{sign(o.t)}</span>
            <span className="t">
              <Line text={o.text} json={json} marks={marks.get(o)} />
            </span>
          </div>,
        );
      }
    } else if (b.kind === "same") {
      for (const [i, o] of b.ops.entries()) {
        rows++;
        out.push(
          <div key={`${bi}:${i}`} className="cmp-row" role="row">
            {half(o, "")}
            {half({ ...o, t: "+" }, "")}
          </div>,
        );
      }
    } else {
      const dels = b.ops.filter((o) => o.t === "-");
      const adds = b.ops.filter((o) => o.t === "+");
      const n = Math.max(dels.length, adds.length);
      for (let i = 0; i < n; i++) {
        rows++;
        out.push(
          <div key={`${bi}:${i}`} className={`cmp-row${cls}`} role="row" data-chg={chg}>
            {half(dels[i], "del")}
            {half(adds[i], "add")}
          </div>,
        );
      }
    }
  }
  return (
    <div className={`cmp-diff${split ? " cmp-split" : ""}`} role="table">
      {split && (
        <div className="cmp-head" role="row">
          {baseHead}
          {curHead}
        </div>
      )}
      {out}
      {left > 0 && <p className="cmp-more">{left} more lines of the diff not shown</p>}
    </div>
  );
}

/** Headers (or metadata, trailers) side by side: only the ones that differ, the rest one click away. */
function PairsDiff({
  rows,
  baseLabel,
  showSame,
  setShowSame,
  ready,
  noun,
}: {
  rows: { changed: PairDiff[]; same: PairDiff[] };
  baseLabel: string;
  showSame: boolean;
  setShowSame: (v: boolean) => void;
  ready: boolean;
  noun: string;
}) {
  if (!ready)
    return (
      <div className="empty" role="status">
        <div className="spinner" />
        <span>Comparing…</span>
      </div>
    );
  const total = rows.changed.length + rows.same.length;
  if (!total)
    return (
      <div className="empty">
        <strong>No {noun}</strong>
        <span>Neither response has any.</span>
      </div>
    );
  return (
    <>
      <div className="res-tools">
        <span className="count-lbl">{rows.changed.length ? `${rows.changed.length} of ${total} ${noun} differ` : `All ${total} ${noun} match`}</span>
      </div>
      <div className="res-body cmp-hdr-wrap">
        <table className="kv cmp-hdr" aria-label={`${noun} differences`}>
          <thead>
            <tr>
              <th aria-label="Change" />
              <th>Name</th>
              <th>{baseLabel}</th>
              <th>This response</th>
            </tr>
          </thead>
          <tbody>
            {rows.changed.map((r) => {
              const k = r.was === undefined ? "add" : r.now === undefined ? "del" : "chg";
              return (
                <tr key={r.name} className={k}>
                  <td className="sg" title={k === "add" ? "Added" : k === "del" ? "Removed" : "Changed"}>
                    {k === "add" ? "+" : k === "del" ? "−" : "~"}
                  </td>
                  <td>{r.name}</td>
                  {r.was === undefined ? <td className="none">not sent</td> : <td className="was">{r.was}</td>}
                  {r.now === undefined ? <td className="none">not sent</td> : <td>{r.now}</td>}
                </tr>
              );
            })}
            {(showSame || !rows.changed.length) &&
              rows.same.map((r) => (
                <tr key={r.name} className="same">
                  <td />
                  <td>{r.name}</td>
                  <td>{r.was}</td>
                  <td>{r.now}</td>
                </tr>
              ))}
          </tbody>
        </table>
        {rows.same.length > 0 && rows.changed.length > 0 && (
          <div className="cmp-hdr-more">
            <button type="button" className="link" onClick={() => setShowSame(!showSame)}>
              {showSame ? "Hide" : "Show"} {rows.same.length} unchanged
            </button>
          </div>
        )}
      </div>
    </>
  );
}
