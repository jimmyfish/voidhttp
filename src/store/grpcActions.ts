/**
 * gRPC calls: invoking one (scripts, auth, stream lookup), sending on an open client or bidi stream, ending it, clearing it.
 * createSessions composes these with the socket and broker actions.
 */
import type { GrpcResult, ScriptRun } from "../types";
import { findNode, sameRequest, uid } from "../lib/model";
import { requestTab } from "../lib/tabs";
import { tokenKeyFor } from "../lib/auth";
import { clientStreams, findMethod, grpcCancel, grpcEndSending, grpcSend, invokeGrpc, loadSchema, prepareGrpc, type GrpcEvent } from "../lib/grpc";
import { keepResult, loadingRun, patchTab, type Deps, type GetState, type SetState } from "./common";
import { release } from "./inflight";
import { prepareAndAuthorizeWithScripts } from "./scripting";
import { levelsFor, scriptChain, withInherited } from "../lib/inherit";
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
  const { applyToProject, projectOf, fakeFor, varsIn } = deps;

  /** Stores a gRPC call with its history entry; a call over the size limit keeps status and metadata only. */
  const keepGrpc = (id: string, g: GrpcResult) =>
    keepResult<GrpcResult>(get, id, g.messages.reduce((n, m) => n + m.json.length, 0), { ...g, callId: undefined, sendOpen: false }, withoutMessages);

  return {
    async callGrpc(tabId, opts) {
      const pid = get().currentProjectId;
      await fakeFor(tabId);
      const initialProj = projectOf(pid);
      const tab = requestTab(initialProj?.tabs ?? [], tabId);
      if (!tab || tab.example) return;
      if (tab.inflightId) {
        // ⌘Enter on an open client or bidi stream sends the next message
        if (tab.grpc?.sendOpen) await get().sendGrpcMessage(tabId);
        return;
      }
      let def = tab.request.grpc;
      if (!def?.service || !def.method) return get().notify("Pick a method first");
      const callId = uid();
      const settings = get().settings;
      // a pasted grpcurl command names the method but not how it streams: ask the schema once
      let source = tab.request;
      if (!def.stream) {
        if (resolvingGrpc.has(tabId)) return;
        resolvingGrpc.add(tabId);
        try {
          const levels = levelsFor(initialProj?.collections ?? [], tab.savedRef);
          const eff = withInherited(structuredClone(tab.request), levels);
          const scope = varsIn(pid, tab.savedRef?.collectionId, initialProj?.activeEnvironmentId ?? null).scope;
          const tokenKey = tokenKeyFor(levels, tab.request.auth, tab.savedRef, tabId);
          const sendable = await get().authorize(tabId, eff, { scope, tokenKey }).catch(() => eff);
          const sc = await loadSchema(prepareGrpc(sendable, scope, settings));
          const m = findMethod(sc.info, def.service, def.method);
          if (m) {
            applyToProject(pid, (d) => ({
              tabs: patchTab(d.tabs, tabId, (t) => {
                if (!t.request.grpc) return t;
                const request = { ...t.request, grpc: { ...t.request.grpc, stream: m.stream, inputType: m.inputType } };
                const col = t.savedRef && d.collections.find((c) => c.id === t.savedRef!.collectionId);
                const node = col ? findNode(col.children, t.savedRef!.nodeId) : undefined;
                const dirty = node?.type === "request" ? !sameRequest(request, node) : true;
                return { ...t, request, dirty };
              }),
            }));
          }
        } finally {
          resolvingGrpc.delete(tabId);
        }
        // read the tab again in its own project: it may have been edited, closed or sent meanwhile
        const now = requestTab(projectOf(pid)?.tabs ?? [], tabId);
        if (!now || now.inflightId || !now.request.grpc) return;
        source = now.request;
        def = now.request.grpc;
      }
      const proj = projectOf(pid);
      const levels = levelsFor(proj?.collections ?? [], tab.savedRef);
      // what the request inherits from its collection and folders goes in here; history keeps it as it went out
      const request = withInherited(structuredClone(source), levels);
      const envId = proj?.activeEnvironmentId ?? null;
      const tokenKey = tokenKeyFor(levels, source.auth, tab.savedRef, tabId);

      // scripts, as for HTTP: the collection's first, then each folder's down, then the request's own;
      // the pre-request ones once before the call opens, the post-response ones once when it ends (cancelled too)
      const scriptsOn = settings.runScripts !== false && !opts?.skipScripts;
      const pre = scriptsOn ? scriptChain(levels, source.scripts, "pre") : [];
      const post = scriptsOn ? scriptChain(levels, source.scripts, "post") : [];
      const methodPath = `${def.service}.${def.method}`;
      const run: ScriptRun = { tests: [], logs: [] };
      const mine = () => requestTab(projectOf(pid)?.tabs ?? [], tabId)?.inflightId === callId;

      // mark the tab busy before pre-scripts and OAuth sign-in so Cancel works even when pre.length === 0
      applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: callId, error: undefined })) }));
      const onDrop = () => {
        applyToProject(pid, (d) => ({ tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === callId ? { ...t, inflightId: undefined } : t)) }));
        get().cancelOAuth(tokenKey);
      };

      const prep = await prepareAndAuthorizeWithScripts(set, get, deps, {
        pid,
        colId: tab.savedRef?.collectionId,
        envId,
        ref: tab.savedRef?.nodeId,
        inflightId: callId,
        wire: request,
        pre,
        run,
        extra: { grpc: { methodPath } },
        tabId,
        tokenKey,
        wirePhase: "starting",
        alive: mine,
        onDrop,
      });
      if (prep.kind === "dropped") return;
      if (prep.kind === "preFailed") {
        // nothing is called: the error stands in for the reply
        applyToProject(pid, (d) => ({
          tabs: patchTab(d.tabs, tabId, (t) => ({ ...t, inflightId: undefined, response: undefined, grpc: undefined, error: undefined, fromHistory: undefined, scripts: run })),
        }));
        return;
      }

      const giveBack = () => {
        applyToProject(pid, (d) => ({
          tabs: patchTab(d.tabs, tabId, (t) => (t.inflightId === callId ? { ...t, inflightId: undefined, ...(pre.length && { scripts: run }) } : t)),
        }));
      };
      if (prep.kind === "error") {
        release(callId, prep.held);
        giveBack();
        return get().notify((prep.error as Error).message);
      }

      const { wire, locals, scripts } = prep;
      let call: ReturnType<typeof prepareGrpc>;
      try {
        call = prepareGrpc(prep.authorized, prep.scope, settings);
      } catch (e) {
        release(callId, prep.held);
        giveBack();
        return get().notify((e as Error).message);
      }
      try {
        if (!mine()) return;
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
      } finally {
        release(callId, prep.held);
      }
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
