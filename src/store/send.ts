/** Send for HTTP and GraphQL requests: the scripts around it, the response, its history entry; a subscription hands over to its session. */
import { invoke } from "@tauri-apps/api/core";
import type { HistoryEntry, HttpResponse, ScriptRun, Settings } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { fakeReady } from "../lib/vars";
import { cancel, prepare, send, SendError } from "../lib/http";
import { applyVarOps, runScript, withScriptRequest, type VarOp } from "../lib/script";
import { checkAssertions } from "../lib/assert";
import { levelsFor, scriptChain, withInherited } from "../lib/inherit";
import { isGrpc } from "../lib/grpc";
import { gqlAsHttp } from "../lib/graphql";
import { isGqlSub } from "../lib/gqlSub";
import { isSession } from "../lib/kinds";
import { requestTab } from "../lib/tabs";
import { HISTORY_LIMIT, loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";
import { release, track } from "./inflight";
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

export function createSend(set: SetState, get: GetState, deps: Deps, subscribeGql: ReturnType<typeof createSessions>["subscribeGql"]): Pick<State, "sendTab"> {
  const { applyToProject, projectOf, varsIn } = deps;
  return {
    async sendTab(tabId, opts) {
      // a settings tab has nothing to send
      const tab = requestTab(get().tabs, tabId);
      if (tab && isGrpc(tab.request)) return get().callGrpc(tabId);
      // ⌘Enter on a WebSocket or Socket.IO tab: Connect, or send (emit) once it is open
      if (tab && isSession(tab.request)) return tab.inflightId ? get().sendSocketMessage(tabId) : get().openSocket(tabId);
      if (!tab || tab.inflightId || tab.example) return;
      const subscription = isGqlSub(tab.request);
      // the response lands in this project even if another one is open by the time it arrives
      const pid = get().currentProjectId;
      const inflightId = uid();
      loadingRun.delete(tabId);
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId, error: undefined, scripts: undefined })) }));
      const levels = levelsFor(get().collections, tab.savedRef);
      // what the request inherits from its collection and folders goes in here; history keeps it as it went out
      const request = withInherited(structuredClone(tab.request), levels);
      const ref = tab.savedRef?.nodeId;

      // scripts read and write the environment active at Send and the collection the request is saved in;
      // the collection's run first, then each folder's down, then the request's own
      const scriptsOn = get().settings.runScripts !== false && !opts?.skipScripts;
      const pre = scriptsOn ? scriptChain(levels, tab.request.scripts, "pre") : [];
      const post = scriptsOn ? scriptChain(levels, tab.request.scripts, "post") : [];
      const envId = get().activeEnvironmentId;
      const colId = tab.savedRef?.collectionId;
      const scriptCtx = () => {
        const { col, env } = varsIn(pid, colId, envId);
        return { environment: env, collectionVariables: col?.variables, globals: projectOf(pid)?.globals, appGlobals: get().appGlobals, inCollection: !!col, requestId: ref };
      };
      const saveVars = (ops: VarOp[]) => {
        const env = ops.filter((o) => o.scope === "environment");
        const col = ops.filter((o) => o.scope === "collectionVariables");
        const glob = ops.filter((o) => o.scope === "globals");
        if (!env.length && !col.length && !glob.length) return;
        // pm.environment writes to the environment picked at Send, a project's own or one every project shares
        if (env.length && get().appEnvironments.some((e) => e.id === envId))
          set((st) => ({ appEnvironments: st.appEnvironments.map((e) => (e.id === envId ? { ...e, variables: applyVarOps(e.variables, env) } : e)) }));
        applyToProject(pid, (d) => ({
          ...(glob.length && { globals: applyVarOps(d.globals, glob) }),
          ...(env.length && { environments: d.environments.map((e) => (e.id === envId ? { ...e, variables: applyVarOps(e.variables, env) } : e)) }),
          ...(col.length && { collections: d.collections.map((c) => (c.id === colId ? { ...c, variables: applyVarOps(c.variables, col) } : c)) }),
        }));
      };
      const stillSending = () => requestTab(projectOf(pid)?.tabs ?? [], tabId)?.inflightId === inflightId;
      const run: ScriptRun = { tests: [], logs: [] };
      // the Assert tab's rows: data, not script, so they run even with scripts off
      const asserts = (tab.request.assertions ?? []).filter((a) => a.enabled);

      // a pre-request script has no request to cancel yet: the send just stops waiting for it
      // a subscription still signing in (OAuth) has no socket yet either
      const drop = () => {
        release(inflightId, held);
        set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: undefined })) }));
      };
      // signing in or on the wire: the engine cancels it
      const onWire = () => void cancel(inflightId).catch(() => undefined);
      let held = subscription ? track(inflightId, "starting", drop) : pre.length ? track(inflightId, "script", drop) : track(inflightId, "send", onWire);
      try {
        // scripts see what goes on the wire: a GraphQL request as its POST and JSON payload; history keeps the GraphQL request
        let toSend = gqlAsHttp(request);
        let locals: Record<string, string> = {};
        for (const sc of pre) {
          // pm.variables set by an earlier script in the chain are there for the next one
          const out = await runScript("pre", sc.code, { request: toSend, locals, ...scriptCtx() });
          if (!stillSending()) return; // cancelled while the script ran: its variable changes are dropped too
          saveVars(out.vars);
          run.logs.push(...out.logs.map((l) => ({ ...l, src: "pre" as const, ...(sc.from && { from: sc.from.name }) })));
          if (out.error) {
            // nothing goes on the wire: the error stands in for the response
            run.failed = { src: "pre", ...out.error, ...(sc.from && { from: sc.from }) };
            applyToProject(pid, (d) => ({
              tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response: undefined, error: undefined, fromHistory: undefined, scripts: run })),
            }));
            return;
          }
          toSend = withScriptRequest(toSend, out.request);
          locals = { ...locals, ...out.locals };
        }
        if (!subscription && pre.length) held = track(inflightId, "send", onWire);

        try {
          const scope = varsIn(pid, colId, envId).scope;
          for (const [k, v] of Object.entries(locals)) scope.set(k, v);
          await fakeReady(toSend, scope);
          // a subscription goes out over a WebSocket from here: no response, so no post-response scripts or assertions
          if (subscription) return await subscribeGql({ tabId, pid, connId: inflightId, request, wire: toSend, scope, run, ref });
          const prepared = prepare(await get().authorize(tabId, toSend, { scope }), scope, get().settings);
          const response = await send(prepared, inflightId);
          const entryId = uid();
          const kept = keepResponse(entryId, response, get().settings, (msg) => get().notify(msg));
          const ran = pre.length > 0 || post.length > 0 || asserts.length > 0;
          applyToProject(pid, (d) => ({
            tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response, error: undefined, fromHistory: undefined, scripts: ran ? run : undefined })),
            history: [
              { id: entryId, at: Date.now(), request, ref, status: response.status, elapsedMs: response.elapsedMs, size: response.size, kept },
              ...d.history,
            ].slice(0, HISTORY_LIMIT),
          }));
          if (post.length || asserts.length) {
            // every post-response script runs, even after one fails: the first failure is the one shown
            const done: ScriptRun = { tests: [], logs: [...run.logs] };
            for (const sc of post) {
              const out = await runScript("post", sc.code, { request: toSend, response, locals, ...scriptCtx() });
              saveVars(out.vars);
              locals = { ...locals, ...out.locals };
              done.tests.push(...out.tests.map((t) => ({ ...t, ...(sc.from && { from: sc.from.name }) })));
              done.logs.push(...out.logs.map((l) => ({ ...l, src: "post" as const, ...(sc.from && { from: sc.from.name }) })));
              if (out.error && !done.failed) done.failed = { src: "post", ...out.error, ...(sc.from && { from: sc.from }) };
            }
            if (asserts.length) {
              // after the scripts: an expected `{{value}}` reads what they just set
              const scope = varsIn(pid, colId, envId).scope;
              for (const [k, v] of Object.entries(locals)) scope.set(k, v);
              done.tests.push(...checkAssertions(asserts, response, scope));
            }
            // only onto this send's response: a newer send replaced it
            applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.response === response ? { ...t, scripts: done } : t)) }));
          }
        } catch (e) {
          const error = String(e);
          // a cancelled send shows no waterfall: keep its timing off the tab
          const errorTiming = e instanceof SendError && !e.cancelled ? e.timing : undefined;
          applyToProject(pid, (d) => ({
            tabs: patchTab(d.tabs, tabId, (t) => ({
              ...t,
              inflightId: undefined,
              response: undefined,
              error,
              errorTiming,
              fromHistory: undefined,
              scripts: run.logs.length ? run : undefined,
            })),
            // a cancelled send leaves no history entry
            history:
              e instanceof SendError && e.cancelled
                ? d.history
                : [{ id: uid(), at: Date.now(), request, ref }, ...d.history].slice(0, HISTORY_LIMIT),
          }));
        }
      } finally {
        // a subscription's session took over its entry; anything else ends with the send
        release(inflightId, held);
      }
    },
  };
}
