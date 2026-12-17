/**
 * gRPC calls: invoking one (scripts, auth, stream lookup), sending on an open client or bidi stream, ending it, clearing it.
 * createSessions composes these with the socket and broker actions.
 */
import type { GrpcResult, ScriptRun } from "../types";
import { uid } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { fakeReady } from "../lib/vars";
import { clientStreams, findMethod, grpcCancel, grpcEndSending, grpcSend, invokeGrpc, loadSchema, prepareGrpc, type GrpcEvent } from "../lib/grpc";
import { keepResult, loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";
import { release, track } from "./inflight";
import { scriptHost } from "./scripting";
import { scriptChain } from "../lib/inherit";
import { GRPC_SLOT, session } from "./runSession";
import { reduceGrpc, withoutMessages } from "./sessionReducers";
import type { SessionActions } from "./sessions";

/** A gRPC stream keeps this many messages on screen; older ones are counted, not kept. */
const GRPC_MESSAGE_LIMIT = 2000;

/** gRPC tabs looking up how their method streams before the first call; a second Invoke waits it out. */
// keyed by tab and before any inflight id exists, so not part of the inflight registry: nothing to stop yet
const resolvingGrpc = new Set<string>();

export type GrpcActions = Pick<SessionActions, "callGrpc" | "sendGrpcMessage" | "endGrpcSending" | "clearGrpcMessages">;

export function createGrpcActions(set: SetState, get: GetState, deps: Deps): GrpcActions {
  const { applyToProject, projectOf, fakeFor } = deps;

  /** Stores a gRPC call with its history entry; a call over the size limit keeps status and metadata only. */
  const keepGrpc = (id: string, g: GrpcResult) =>
    keepResult<GrpcResult>(get, id, g.messages.reduce((n, m) => n + m.json.length, 0), { ...g, callId: undefined, sendOpen: false }, withoutMessages);

  return {
    async callGrpc(tabId, opts) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab || tab.example) return;
      if (tab.inflightId) {
        // ⌘Enter on an open client or bidi stream sends the next message
        if (tab.grpc?.sendOpen) await get().sendGrpcMessage(tabId);
        return;
      }
      let def = tab.request.grpc;
      if (!def?.service || !def.method) return get().notify("Pick a method first");
      const pid = get().currentProjectId;
      const callId = uid();
      const settings = get().settings;
      // a pasted grpcurl command names the method but not how it streams: ask the schema once
      let source = tab.request;
      if (!def.stream) {
        if (resolvingGrpc.has(tabId)) return;
        resolvingGrpc.add(tabId);
        try {
          const eff = get().effectiveRequest(tabId);
          const sendable = await get().authorize(tabId, eff).catch(() => eff);
          const sc = await loadSchema(prepareGrpc(sendable, get().scopeFor(tabId), settings));
          const m = findMethod(sc.info, def.service, def.method);
          if (m) get().updateRequest(tabId, { grpc: { ...def, stream: m.stream, inputType: m.inputType } });
        } finally {
          resolvingGrpc.delete(tabId);
        }
        // read the tab again: it may have been edited, closed or sent meanwhile
        const now = requestTab(get().tabs, tabId);
        if (!now || now.inflightId || !now.request.grpc) return;
        source = now.request;
        def = now.request.grpc;
      }
      // what the request inherits from its collection and folders goes in here; history keeps it as it went out
      const request = get().effectiveRequest(tabId, structuredClone(source));

      // scripts, as for HTTP: the collection's first, then each folder's down, then the request's own;
      // the pre-request ones once before the call opens, the post-response ones once when it ends (cancelled too)
      const scriptsOn = settings.runScripts !== false && !opts?.skipScripts;
      const levels = get().levelsOfTab(tabId);
      const pre = scriptsOn ? scriptChain(levels, source.scripts, "pre") : [];
      const post = scriptsOn ? scriptChain(levels, source.scripts, "post") : [];
      const scripts = scriptHost(set, get, deps, { pid, colId: tab.savedRef?.collectionId, envId: get().activeEnvironmentId, ref: tab.savedRef?.nodeId });
      const methodPath = `${def.service}.${def.method}`;
      const run: ScriptRun = { tests: [], logs: [] };
      const mine = () => requestTab(projectOf(pid)?.tabs ?? [], tabId)?.inflightId === callId;
      let wire = request;
      let locals: Record<string, string> = {};
      if (pre.length) {
        // the tab is busy while they run: Cancel just stops waiting for them
        const drop = () => {
          release(callId, held);
          applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === callId ? { ...t, inflightId: undefined } : t)) }));
        };
        set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => ({ ...t, inflightId: callId, error: undefined })) }));
        const held = track(callId, "script", drop);
        let before: Awaited<ReturnType<typeof scripts.pre>>;
        try {
          before = await scripts.pre(pre, wire, run, mine, { grpc: { methodPath } });
        } finally {
          release(callId, held);
        }
        if (before === "dropped") return;
        if (before === "failed") {
          // nothing is called: the error stands in for the reply
          applyToProject(pid, (d) => ({
            tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response: undefined, grpc: undefined, error: undefined, fromHistory: undefined, scripts: run })),
          }));
          return;
        }
        wire = before.wire;
        locals = before.locals;
      }

      let call: ReturnType<typeof prepareGrpc>;
      // the tab was held for the scripts: give it back when the call cannot start
      const giveBack = () => {
        if (pre.length) applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === callId ? { ...t, inflightId: undefined, scripts: run } : t)) }));
      };
      try {
        const scope = get().scopeFor(tabId);
        // pm.variables the pre-request scripts set resolve {{name}} in this call
        for (const [k, v] of Object.entries(locals)) scope.set(k, v);
        await fakeReady(wire, scope);
        call = prepareGrpc(await get().authorize(tabId, wire, { scope }), scope, settings);
      } catch (e) {
        giveBack();
        return get().notify((e as Error).message);
      }
      // sent meanwhile (a sign-in can take a while): the other call stands; cancelled after the scripts: nothing to call
      if (pre.length ? !mine() : requestTab(get().tabs, tabId)?.inflightId) return;
      const stream = def.stream ?? "unary";
      const tls = /^https:\/\//i.test(call.target.address) || (!/^http:\/\//i.test(call.target.address) && call.target.tls);
      loadingRun.delete(tabId);
      const fresh: GrpcResult = { callId, startedAt: Date.now(), stream, tls, headers: [], messages: [], sendOpen: clientStreams(stream) };
      const ran = pre.length > 0 || post.length > 0;
      // into the project the call started in, should another one be open by now
      applyToProject(pid, (d) => ({
        tabs: patchTab(d.tabs, tabId, (t) => ({
          ...t,
          inflightId: callId,
          error: undefined,
          errorTiming: undefined,
          response: undefined,
          fromHistory: undefined,
          grpc: fresh,
          scripts: ran ? run : undefined,
        })),
      }));

      await session<GrpcResult, GrpcEvent>(
        {
          pid,
          tabId,
          id: callId,
          request,
          ref: tab.savedRef?.nodeId,
          slot: GRPC_SLOT,
          fresh,
          limit: GRPC_MESSAGE_LIMIT,
          reduce: reduceGrpc,
          // timing lands at once: on a failed connect it is the last event before the rejection
          urgent: (e) => e.type === "end" || e.type === "timing",
          // the end event comes first; should it ever not, close the call rather than spin forever
          lost: (elapsedMs) => ({ type: "end", code: 2, status: "UNKNOWN", message: "The call ended without a status", trailers: [], elapsedMs }),
          summary: (g) => ({ status: g.end?.code, elapsedMs: g.end?.elapsedMs }),
          keepResult: keepGrpc,
          recordsFailure: () => true,
          failTiming: (g) => g.timing,
          // the call ended (or was cancelled): the post-response scripts read it as it ended
          onEnd: post.length
            ? async (g) => {
                const after = await scripts.post(post, wire, { grpc: { methodPath, result: g } }, locals, run);
                // only onto this call's result: a newer call replaced it
                applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.grpc?.callId === callId ? { ...t, scripts: after.run } : t)) }));
              }
            : undefined,
        },
        deps,
        get,
      ).run((onEvent) => invokeGrpc(callId, call, settings.timeoutMs, onEvent), { stop: () => void grpcCancel(callId).catch(() => undefined) });
    },

    async sendGrpcMessage(tabId) {
      await fakeFor(tabId);
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.grpc?.sendOpen) return;
      try {
        const { message } = prepareGrpc(tab.request, get().scopeFor(tabId), get().settings);
        await grpcSend(tab.inflightId, message);
      } catch (e) {
        get().notify(String(e));
      }
    },

    endGrpcSending(tabId) {
      const tab = requestTab(get().tabs, tabId);
      if (!tab?.inflightId || !tab.grpc) return;
      grpcEndSending(tab.inflightId).catch((e) => get().notify(String(e)));
      set((s) => ({ tabs: patchTab(s.tabs, tabId, (t) => (t.grpc ? { ...t, grpc: { ...t.grpc, sendOpen: false } } : t)) }));
    },

    clearGrpcMessages(tabId) {
      set((s) => ({
        tabs: patchTab(s.tabs, tabId, (t) => (t.grpc ? { ...t, grpc: { ...t.grpc, messages: [], dropped: 0 } } : t)),
      }));
    },
  };
}
