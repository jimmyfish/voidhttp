import type { GrpcResult, HistoryEntry, RequestDef, RequestTab, Timing, WsResult } from "../types";
import { uid } from "../lib/model";
import { patchTab, pushHistory, type Deps, type GetState } from "./common";
import { release, track, type Inflight } from "./inflight";

/** What every live result keeps: when it started, the messages on screen, and how many older ones were left out. */
export interface Received {
  startedAt: number;
  messages: { dir: "in" | "out"; size: number }[];
  dropped?: number;
}

/** Where a result sits on its tab, and the id that ties events to it: events of an older call or connection are ignored. */
export interface Slot<R> {
  of(t: RequestTab): R | undefined;
  idOf(r: R): string | undefined;
  put(t: RequestTab, r: R | undefined): RequestTab;
}

export const WS_SLOT: Slot<WsResult> = { of: (t) => t.ws, idOf: (w) => w.connId, put: (t, ws) => ({ ...t, ws }) };
export const GRPC_SLOT: Slot<GrpcResult> = { of: (t) => t.grpc, idOf: (g) => g.callId, put: (t, grpc) => ({ ...t, grpc }) };

/** One batch folded into a result: the messages it brought are trimmed onto the list by the runner. */
export interface Reduced<R extends Received> {
  next: R;
  incoming: R["messages"];
  /** the batch ended the session (closed, failed, refused, the call's status) */
  ended: boolean;
}

export interface SessionSpec<R extends Received, E> {
  pid: string | null;
  tabId: string;
  /** the call or connection id: the tab's inflight id while it runs, and the engine's handle */
  id: string;
  /** the request as it went out: the history entry keeps it */
  request: RequestDef;
  ref?: string;
  slot: Slot<R>;
  /** the result the tab already shows */
  fresh: R;
  /** how many messages stay on screen; older ones are counted, not kept */
  limit: number;
  /** folds a batch into a copy of the result; `notices` become toasts once the batch has landed */
  reduce(prev: R, batch: E[], notices: string[]): Reduced<R>;
  /** events that land at once rather than with the next frame */
  urgent(e: E): boolean;
  /** stands in for the end or close event when the engine is done without one */
  lost(elapsedMs: number): E;
  /** the history entry's status and time, read off the ended result */
  summary(r: R): Pick<HistoryEntry, "status" | "elapsedMs">;
  /** stores the ended result with its history entry (keepResult) */
  keepResult(entryId: string, r: R): HistoryEntry["kept"];
  /** whether a connect that failed leaves a history entry */
  recordsFailure(error: string): boolean;
  /** on a failed connect, the timing the engine sent before failing */
  failTiming?(r: R): Timing | undefined;
  /** once the session has ended (the end or close event, or its stand-in), with the result as it ended */
  onEnd?(r: R): void | Promise<void>;
}

/**
 * The part every live session shares: gRPC calls, WebSocket and Socket.IO, GraphQL subscriptions, Kafka, MQTT, Pub/Sub.
 * The caller has already put `fresh` on the tab (with the inflight id); `run` connects and lasts until the engine is done.
 * Events land in batches, the result is trimmed to `limit`, one history entry is written when it ends.
 */
export function session<R extends Received, E>(spec: SessionSpec<R, E>, deps: Deps, get: GetState) {
  const { pid, tabId, id, request, ref, slot } = spec;
  const { applyToProject } = deps;
  let queue: E[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lostTimer: ReturnType<typeof setTimeout> | undefined;
  let latest = spec.fresh;
  let finished = false;
  let held: Inflight | undefined;
  const done = () => {
    clearTimeout(lostTimer);
    lostTimer = undefined;
    if (held) release(id, held);
  };

  const record = (entry: Omit<HistoryEntry, "id" | "at" | "request">, kept?: (entryId: string) => HistoryEntry["kept"]) => {
    const entryId = uid();
    // one count per history entry, as for a plain send
    pushHistory(get, deps, pid, { id: entryId, at: Date.now(), request, ref, ...entry, kept: kept?.(entryId) });
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    done();
    const size = latest.messages.reduce((n, m) => n + (m.dir === "in" ? m.size : 0), 0);
    record({ ...spec.summary(latest), size }, (entryId) => spec.keepResult(entryId, latest));
    // after the batch has landed: it runs outside the state update that ended the session
    const ended = latest;
    if (spec.onEnd) queueMicrotask(() => void Promise.resolve(spec.onEnd!(ended)).catch((e) => get().notify(String(e))));
  };
  /** the tab's result, when it is still this session's */
  const mine = (t: RequestTab) => {
    const r = slot.of(t);
    return r && slot.idOf(r) === id ? r : undefined;
  };
  const flush = () => {
    timer = undefined;
    const batch = queue;
    queue = [];
    if (!batch.length) return;
    let ended = false;
    const notices: string[] = [];
    let applied = false;
    const step = (prev: R) => {
      const out = spec.reduce(prev, batch, notices);
      const w = out.next;
      if (out.incoming.length) {
        const all = [...w.messages, ...out.incoming];
        const over = Math.max(0, all.length - spec.limit);
        w.messages = over ? all.slice(over) : all;
        if (over) w.dropped = (w.dropped ?? 0) + over;
      }
      ended = out.ended;
      latest = w;
      return w;
    };
    applyToProject(pid, (d) => ({
      tabs: patchTab(d.tabs, tabId, (t) => {
        const prev = mine(t);
        if (!prev) return t;
        applied = true;
        const w = step(prev);
        return ended ? { ...slot.put(t, w), inflightId: undefined } : slot.put(t, w);
      }),
    }));
    // tab was closed or moved on: still fold the batch into `latest` so `ended` and `finish()` (history + onEnd) never drop
    if (!applied) step(latest);
    for (const n of notices) get().notify(n);
    if (ended) finish();
  };

  return {
    /** what a protocol learned outside the batches lands at once, ahead of the batched messages */
    patch(fn: (r: R) => R) {
      let applied = false;
      applyToProject(pid, (d) => ({
        tabs: patchTab(d.tabs, tabId, (t) => {
          const prev = mine(t);
          if (!prev) return t;
          applied = true;
          latest = fn(prev);
          return slot.put(t, latest);
        }),
      }));
      if (!applied) latest = fn(latest);
    },

    /**
     * Connects and waits for the engine. `stop` is what Cancel (or closing the tab) does while it runs;
     * `tap` sees every event before it is queued, the stand-in end included.
     */
    async run(connect: (onEvent: (e: E) => void) => Promise<void>, how: { stop: () => void; tap?: (e: E) => void }) {
      held = track(id, "live", how.stop);
      // events land in batches: one state update per frame, however fast the server sends
      const onEvent = (e: E) => {
        how.tap?.(e);
        queue.push(e);
        if (spec.urgent(e)) {
          clearTimeout(timer);
          flush();
        } else if (!timer) timer = setTimeout(flush, 16);
      };

      try {
        await connect(onEvent);
        // the end (or close) event comes first; should it ever not, end the session rather than spin forever
        if (!finished) {
          lostTimer = setTimeout(() => {
            lostTimer = undefined;
            flush();
            if (!finished) onEvent(spec.lost(Date.now() - spec.fresh.startedAt));
            // the engine is done: nothing is left to stop, even when the tab was gone and nothing finished
            done();
          }, 1500);
        }
      } catch (e) {
        clearTimeout(timer);
        flush();
        done();
        if (finished) return;
        finished = true;
        const error = String(e);
        // read before the patch below drops the result
        const errorTiming = spec.failTiming?.(latest);
        applyToProject(pid, (d) => ({
          tabs: patchTab(d.tabs, tabId, (t) => (mine(t) ? { ...slot.put(t, undefined), inflightId: undefined, error, errorTiming } : t)),
        }));
        if (spec.recordsFailure(error)) record({});
      }
    },
  };
}
