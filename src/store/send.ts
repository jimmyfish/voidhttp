/** Send for HTTP and GraphQL requests: the scripts around it, the response, its history entry; a subscription hands over to its session. */
import type { HttpResponse, ProjectData, RequestDef, SavedRef, ScriptRun, Timing } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import type { VarScope } from "../lib/vars";
import { cancel, prepare, send, SendError } from "../lib/http";
import { cookieScope, cookieSettings } from "../lib/cookies";
import { checkAssertions } from "../lib/assert";
import { levelsFor, scriptChain, withInherited } from "../lib/inherit";
import { isGrpc } from "../lib/grpc";
import { gqlAsHttp } from "../lib/graphql";
import { isGqlSub } from "../lib/gqlSub";
import { isSession } from "../lib/kinds";
import { requestTab } from "../lib/tabs";
import { keepResult, loadingRun, patchTab, pushHistory, type Deps, type GetState, type SetState } from "./common";
import { release } from "./inflight";
import { prepareAndAuthorizeWithScripts } from "./scripting";
import type { ScriptContext } from "../lib/script";
import type { createSessions } from "./sessions";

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
  const { projectOf } = deps;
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
  const run: ScriptRun = { tests: [], logs: [] };
  // the Assert tab's rows: data, not script, so they run even with scripts off
  const asserts = (o.request.assertions ?? []).filter((a) => a.enabled);

  // scripts see what goes on the wire: a GraphQL request as its POST and JSON payload; history keeps the GraphQL request
  const prep = await prepareAndAuthorizeWithScripts(set, get, deps, {
    pid,
    colId,
    envId,
    ref,
    iteration: o.iteration,
    writeVars: o.writeVars,
    inflightId,
    wire: gqlAsHttp(request),
    pre,
    run,
    tabId: o.tabId,
    tokenKey: o.tokenKey,
    skipAuthorize: subscription,
    wirePhase: subscription ? "starting" : "send",
    onWireCancel: subscription ? undefined : () => void cancel(inflightId).catch(() => undefined),
    alive,
    onDrop: o.onDrop,
  });
  if (prep.kind === "dropped") return { kind: "dropped" };
  if (prep.kind === "preFailed") return { kind: "preFailed", request, run };
  if (prep.kind === "error") {
    release(inflightId, prep.held);
    const e = prep.error;
    const cancelled = e instanceof SendError && e.cancelled;
    const timing = e instanceof SendError && !e.cancelled ? e.timing : undefined;
    return { kind: "error", request, wire: prep.wire, error: String(e), cancelled, timing, run };
  }

  const toSend = prep.wire;
  let locals = prep.locals;
  try {
    let url: string | undefined;
    try {
      // a subscription goes out over a WebSocket from here: no response, so no post-response scripts or assertions
      if (subscription) {
        await o.subscribe!({ request, wire: toSend, scope: prep.scope, run });
        return { kind: "subscribed" };
      }
      const prepared = prepare(prep.authorized, prep.scope, get().settings);
      url = prepared.url;
      const response = await send(prepared, inflightId, cookies);
      o.onResponse?.(response, request, run, pre.length > 0 || post.length > 0 || asserts.length > 0);
      if (!post.length && !asserts.length) return { kind: "response", request, wire: toSend, url, response, run, checked: false };
      // every post-response script runs, even after one fails: the first failure is the one shown
      const after = await prep.scripts.post(post, toSend, { response }, locals, run);
      const done = after.run;
      locals = after.locals;
      // after the scripts: an expected `{{value}}` reads what they just set
      if (asserts.length) done.tests.push(...checkAssertions(asserts, response, prep.scopeWith(locals)));
      return { kind: "response", request, wire: toSend, url, response, run: done, checked: true };
    } catch (e) {
      const cancelled = e instanceof SendError && e.cancelled;
      // a cancelled send shows no waterfall: keep its timing off
      const timing = e instanceof SendError && !e.cancelled ? e.timing : undefined;
      return { kind: "error", request, wire: toSend, url, error: String(e), cancelled, timing, run };
    }
  } finally {
    // a subscription's session took over its entry; anything else ends with the send
    release(inflightId, prep.held);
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
        onDrop: () => applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === inflightId ? { ...t, inflightId: undefined } : t)) })),
        subscribe: ({ request, wire, scope, run }) => subscribeGql({ tabId, pid, connId: inflightId, request, wire, scope, run, ref }),
        onResponse: (response, request, run, ran) => {
          const entryId = uid();
          // a body over the size limit is left out; status and headers are kept
          const kept = keepResult(get, entryId, response.size, response, (r) => ({ ...r, body: "" }));
          pushHistory(get, deps, pid, { id: entryId, at: Date.now(), request, ref, status: response.status, elapsedMs: response.elapsedMs, size: response.size, kept }, (d) => ({
            tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response, error: undefined, fromHistory: undefined, scripts: ran ? run : undefined })),
          }));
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
        const failed = (d: ProjectData) => ({
          tabs: patchTab(d.tabs, tabId, (t) => ({
            ...t,
            inflightId: undefined,
            response: undefined,
            error: out.error,
            errorTiming: out.timing,
            fromHistory: undefined,
            scripts: out.run.logs.length ? out.run : undefined,
          })),
        });
        // a cancelled send leaves no history entry; a failed one counts, like its history entry
        if (out.cancelled) applyToProject(pid, failed);
        else pushHistory(get, deps, pid, { id: uid(), at: Date.now(), request: out.request, ref }, failed);
      }
    },
  };
}
