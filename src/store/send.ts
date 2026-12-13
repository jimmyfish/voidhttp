/** Send for HTTP and GraphQL requests: the scripts around it, the response, its history entry; a subscription hands over to its session. */
import { invoke } from "@tauri-apps/api/core";
import type { HistoryEntry, HttpResponse, RequestDef, SavedRef, ScriptRun, Settings, Timing } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { fakeReady, type VarScope } from "../lib/vars";
import { cancel, prepare, send, SendError } from "../lib/http";
import { cookieScope, cookieSettings } from "../lib/cookies";
import { checkAssertions } from "../lib/assert";
import { levelsFor, scriptChain, withInherited } from "../lib/inherit";
import { isGrpc } from "../lib/grpc";
import { gqlAsHttp } from "../lib/graphql";
import { isGqlSub } from "../lib/gqlSub";
import { isSession } from "../lib/kinds";
import { requestTab } from "../lib/tabs";
import { HISTORY_LIMIT, loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";
import { release, track } from "./inflight";
import { scriptHost } from "./scripting";
import type { ScriptContext } from "../lib/script";
import type { createSessions } from "./sessions";

/**
 * Stores the response of history entry `id` as received (never masked), when the setting allows.
 * A body over the size limit is left out; status and headers are kept.
 */
function keepResponse(id: string, response: HttpResponse, settings: Settings, notify: (msg: string) => void): HistoryEntry["kept"] {
  if (settings.keepResponses === false) return undefined;
  const over = response.size > (settings.keepResponseMaxMb ?? 1) * 1024 * 1024;
  const data = over ? { ...response, body: "" } : response;
  invoke("save_response", { id, data }).catch((e) => notify(`Could not keep the response: ${e}`));
  return over ? "meta" : "full";
}

/** One HTTP or GraphQL send, with or without a request tab: what Send does and what a runner does for each request. */
export interface CoreSend {
  /** the project the send belongs to: its variables are read and written there even if another one is open meanwhile */
  pid: string | null;
  /** the request as written; what it inherits from `savedRef`'s collection and folders is added here */
  request: RequestDef;
  savedRef?: SavedRef;
  /** the environment active at Send */
  envId: string | null;
  inflightId: string;
  scriptsOn: boolean;
  /** a runner's data row: its values beat the environment, pm.variables beat them */
  iteration?: ScriptContext["iteration"];
  /** authorize reads this tab's OAuth token key, unless `tokenKey` names one (a runner has no request tab) */
  tabId?: string;
  tokenKey?: string;
  /** false once the send was cancelled or its tab moved on: what comes back is dropped */
  alive(): boolean;
  /** false: what scripts set is dropped instead of saved */
  writeVars?: boolean;
  /** stopped while a pre-request script ran (or a subscription started): nothing to cancel on the wire yet */
  onDrop?(): void;
  /** the response is in, before any post-response script runs: Send shows it at once. `ran`: any script or assertion ran */
  onResponse?(response: HttpResponse, request: RequestDef, run: ScriptRun, ran: boolean): void;
  /** a GraphQL subscription goes out over a WebSocket from here (Send's session); without it, it is sent as plain HTTP */
  subscribe?(o: { request: RequestDef; wire: RequestDef; scope: VarScope; run: ScriptRun }): Promise<void>;
}

/** How a send ended. `request` is what it inherited applied (what history keeps), `wire` what the scripts sent. */
export type CoreResult =
  | { kind: "dropped" }
  | { kind: "preFailed"; request: RequestDef; run: ScriptRun }
  | { kind: "subscribed" }
  /** `checked`: post-response scripts or assertions ran, and `run` has their tests */
  | { kind: "response"; request: RequestDef; wire: RequestDef; url: string; response: HttpResponse; run: ScriptRun; checked: boolean }
  /** `timing` only for a send that failed on its own, not a cancelled one */
  | { kind: "error"; request: RequestDef; wire: RequestDef; url?: string; error: string; cancelled: boolean; timing?: Timing; run: ScriptRun };

/**
 * Sends `o.request` the way Send does: inherited auth, headers and scripts, the pre-request chain, variables,
 * sign-in, the wire, the post-response chain and the assertions. Touches no tab and keeps no history:
 * the caller does that with the result (and `onResponse`).
 */
export async function sendCore(set: SetState, get: GetState, deps: Deps, o: CoreSend): Promise<CoreResult> {
  const { projectOf, varsIn } = deps;
  const { pid, inflightId, alive } = o;
  const subscription = !!o.subscribe && isGqlSub(o.request);
  // the send's own project: a runner keeps going after another project is opened
  const collections = projectOf(pid)?.collections ?? [];
  const levels = levelsFor(collections, o.savedRef);
  // what the request inherits from its collection and folders goes in here; history keeps it as it went out
  const request = withInherited(structuredClone(o.request), levels);
  const ref = o.savedRef?.nodeId;

  // scripts read and write the environment active at Send and the collection the request is saved in;
  // the collection's run first, then each folder's down, then the request's own
  const pre = o.scriptsOn ? scriptChain(levels, o.request.scripts, "pre") : [];
  const post = o.scriptsOn ? scriptChain(levels, o.request.scripts, "post") : [];
  const envId = o.envId;
  const colId = o.savedRef?.collectionId;
  // the collection's own jar, with its switches; a request outside any collection uses the default jar
  const cookies = cookieScope(colId, cookieSettings(collections.find((c) => c.id === colId)));
  const scripts = scriptHost(set, get, deps, { pid, colId, envId, ref, iteration: o.iteration, writeVars: o.writeVars });
  const run: ScriptRun = { tests: [], logs: [] };
  // the Assert tab's rows: data, not script, so they run even with scripts off
  const asserts = (o.request.assertions ?? []).filter((a) => a.enabled);
  // the variables as they are now: a data row over the environment, pm.variables over both
  const scopeWith = (locals: Record<string, string>) => {
    const scope = varsIn(pid, colId, envId).scope;
    for (const [k, v] of Object.entries(o.iteration?.data ?? {})) scope.set(k, v);
    for (const [k, v] of Object.entries(locals)) scope.set(k, v);
    return scope;
  };

  // a pre-request script has no request to cancel yet: the send just stops waiting for it
  // a subscription still signing in (OAuth) has no socket yet either
  const drop = () => {
    release(inflightId, held);
    o.onDrop?.();
  };
  // signing in or on the wire: the engine cancels it
  const onWire = () => void cancel(inflightId).catch(() => undefined);
  let held = subscription ? track(inflightId, "starting", drop) : pre.length ? track(inflightId, "script", drop) : track(inflightId, "send", onWire);
  try {
    // scripts see what goes on the wire: a GraphQL request as its POST and JSON payload; history keeps the GraphQL request
    let toSend = gqlAsHttp(request);
    const before = await scripts.pre(pre, toSend, run, alive);
    if (before === "dropped") return { kind: "dropped" };
    // nothing goes on the wire: the error stands in for the response
    if (before === "failed") return { kind: "preFailed", request, run };
    toSend = before.wire;
    let locals = before.locals;
    if (!subscription && pre.length) held = track(inflightId, "send", onWire);

    let url: string | undefined;
    try {
      const scope = scopeWith(locals);
      await fakeReady(toSend, scope);
      // a subscription goes out over a WebSocket from here: no response, so no post-response scripts or assertions
      if (subscription) {
        await o.subscribe!({ request, wire: toSend, scope, run });
        return { kind: "subscribed" };
      }
      const prepared = prepare(await get().authorize(o.tabId ?? "", toSend, { scope, tokenKey: o.tokenKey }), scope, get().settings);
      url = prepared.url;
      const response = await send(prepared, inflightId, cookies);
      o.onResponse?.(response, request, run, pre.length > 0 || post.length > 0 || asserts.length > 0);
      if (!post.length && !asserts.length) return { kind: "response", request, wire: toSend, url, response, run, checked: false };
      // every post-response script runs, even after one fails: the first failure is the one shown
      const after = await scripts.post(post, toSend, { response }, locals, run);
      const done = after.run;
      locals = after.locals;
      // after the scripts: an expected `{{value}}` reads what they just set
      if (asserts.length) done.tests.push(...checkAssertions(asserts, response, scopeWith(locals)));
      return { kind: "response", request, wire: toSend, url, response, run: done, checked: true };
    } catch (e) {
      const cancelled = e instanceof SendError && e.cancelled;
      // a cancelled send shows no waterfall: keep its timing off
      const timing = e instanceof SendError && !e.cancelled ? e.timing : undefined;
      return { kind: "error", request, wire: toSend, url, error: String(e), cancelled, timing, run };
    }
  } finally {
    // a subscription's session took over its entry; anything else ends with the send
    release(inflightId, held);
  }
}

export function createSend(set: SetState, get: GetState, deps: Deps, subscribeGql: ReturnType<typeof createSessions>["subscribeGql"]): Pick<State, "sendTab"> {
  const { applyToProject, projectOf } = deps;
  return {
    async sendTab(tabId, opts) {
      // a settings tab has nothing to send
      const tab = requestTab(get().tabs, tabId);
      if (tab && isGrpc(tab.request)) return get().callGrpc(tabId, opts);
      // ⌘Enter on a WebSocket or Socket.IO tab: Connect, or send (emit) once it is open
      if (tab && isSession(tab.request)) return tab.inflightId ? get().sendSocketMessage(tabId) : get().openSocket(tabId);
      if (!tab || tab.inflightId || tab.example) return;
      // the response lands in this project even if another one is open by the time it arrives
      const pid = get().currentProjectId;
      const inflightId = uid();
      loadingRun.delete(tabId);
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId, error: undefined, scripts: undefined })) }));
      const ref = tab.savedRef?.nodeId;

      const out = await sendCore(set, get, deps, {
        pid,
        request: tab.request,
        savedRef: tab.savedRef,
        envId: get().activeEnvironmentId,
        inflightId,
        scriptsOn: get().settings.runScripts !== false && !opts?.skipScripts,
        tabId,
        alive: () => requestTab(projectOf(pid)?.tabs ?? [], tabId)?.inflightId === inflightId,
        onDrop: () => set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: undefined })) })),
        subscribe: ({ request, wire, scope, run }) => subscribeGql({ tabId, pid, connId: inflightId, request, wire, scope, run, ref }),
        onResponse: (response, request, run, ran) => {
          const entryId = uid();
          const kept = keepResponse(entryId, response, get().settings, (msg) => get().notify(msg));
          applyToProject(pid, (d) => ({
            tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response, error: undefined, fromHistory: undefined, scripts: ran ? run : undefined })),
            history: [
              { id: entryId, at: Date.now(), request, ref, status: response.status, elapsedMs: response.elapsedMs, size: response.size, kept },
              ...d.history,
            ].slice(0, HISTORY_LIMIT),
          }));
          // counted with its history entry, so activity.json and a history-seeded start agree
          get().countSend(request.method);
        },
      });

      if (out.kind === "preFailed") {
        applyToProject(pid, (d) => ({
          tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response: undefined, error: undefined, fromHistory: undefined, scripts: out.run })),
        }));
      } else if (out.kind === "response" && out.checked) {
        // only onto this send's response: a newer send replaced it
        applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.response === out.response ? { ...t, scripts: out.run } : t)) }));
      } else if (out.kind === "error") {
        applyToProject(pid, (d) => ({
          tabs: patchTab(d.tabs, tabId, (t) => ({
            ...t,
            inflightId: undefined,
            response: undefined,
            error: out.error,
            errorTiming: out.timing,
            fromHistory: undefined,
            scripts: out.run.logs.length ? out.run : undefined,
          })),
          // a cancelled send leaves no history entry
          history: out.cancelled ? d.history : [{ id: uid(), at: Date.now(), request: out.request, ref }, ...d.history].slice(0, HISTORY_LIMIT),
        }));
        // a failed send counts, like its history entry; a cancelled one doesn't
        if (!out.cancelled) get().countSend(out.request.method);
      }
    },
  };
}
