/**
 * What a send's scripts share, HTTP and gRPC alike: the variables they read and write, and the pre-request and
 * post-response chains (collection first, then each folder down, then the request's own).
 */
import type { RequestDef, ScriptRun } from "../types";
import type { ChainedScript } from "../lib/inherit";
import { applyVarOps, runScript, withScriptRequest, type ScriptContext, type VarOp } from "../lib/script";
import { fakeReady, type VarScope } from "../lib/vars";
import type { Deps, GetState, SetState } from "./common";
import { release, track, type Inflight } from "./inflight";

/**
 * What the scripts of one send read and write: the environment active at Send and the collection the request is saved in.
 * `iteration` is a runner's data row for this send; `writeVars: false` drops what the scripts set instead of saving it.
 */
export function scriptHost(
  set: SetState,
  get: GetState,
  deps: Deps,
  o: { pid: string | null; colId?: string; envId: string | null; ref?: string; iteration?: ScriptContext["iteration"]; writeVars?: boolean },
) {
  const { applyToProject, projectOf, varsIn } = deps;
  const { pid, colId, envId, ref, iteration } = o;

  const ctx = () => {
    const { col, env } = varsIn(pid, colId, envId);
    return {
      environment: env,
      collectionVariables: col?.variables,
      globals: projectOf(pid)?.globals,
      appGlobals: get().appGlobals,
      inCollection: !!col,
      requestId: ref,
      ...(iteration && { iteration }),
    };
  };

  const saveVars = (ops: VarOp[]) => {
    if (o.writeVars === false) return;
    const env = ops.filter((v) => v.scope === "environment");
    const col = ops.filter((v) => v.scope === "collectionVariables");
    const glob = ops.filter((v) => v.scope === "globals");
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

  /**
   * Runs the pre-request chain on `wire`, logging into `run`. Hands back the request as the scripts left it and the
   * pm.variables they set; `failed` when one threw (set on `run`), `dropped` when the send was cancelled meanwhile.
   */
  async function pre(
    chain: ChainedScript[],
    wire: RequestDef,
    run: ScriptRun,
    alive: () => boolean,
    extra?: Pick<ScriptContext, "grpc">,
  ): Promise<{ wire: RequestDef; locals: Record<string, string> } | "failed" | "dropped"> {
    let locals: Record<string, string> = {};
    for (const sc of chain) {
      // pm.variables set by an earlier script in the chain are there for the next one
      const out = await runScript("pre", sc.code, { request: wire, locals, ...extra, ...ctx() });
      if (!alive()) return "dropped"; // cancelled while the script ran: its variable changes are dropped too
      saveVars(out.vars);
      run.logs.push(...out.logs.map((l) => ({ ...l, src: "pre" as const, ...(sc.from && { from: sc.from.name }) })));
      if (out.error) {
        run.failed = { src: "pre", ...out.error, ...(sc.from && { from: sc.from }) };
        return "failed";
      }
      wire = withScriptRequest(wire, out.request);
      locals = { ...locals, ...out.locals };
    }
    return { wire, locals };
  }

  /** Runs every post-response script, even after one fails (the first failure is the one shown), onto a copy of `run`. */
  async function post(
    chain: ChainedScript[],
    wire: RequestDef,
    response: Pick<ScriptContext, "response" | "grpc">,
    locals: Record<string, string>,
    run: ScriptRun,
  ): Promise<{ run: ScriptRun; locals: Record<string, string> }> {
    const done: ScriptRun = { tests: [], logs: [...run.logs] };
    for (const sc of chain) {
      const out = await runScript("post", sc.code, { request: wire, ...response, locals, ...ctx() });
      saveVars(out.vars);
      locals = { ...locals, ...out.locals };
      done.tests.push(...out.tests.map((t) => ({ ...t, ...(sc.from && { from: sc.from.name }) })));
      done.logs.push(...out.logs.map((l) => ({ ...l, src: "post" as const, ...(sc.from && { from: sc.from.name }) })));
      if (out.error && !done.failed) done.failed = { src: "post", ...out.error, ...(sc.from && { from: sc.from }) };
    }
    return { run: done, locals };
  }

  return { ctx, saveVars, pre, post };
}

export interface PrepareWithScriptsOpts {
  pid: string | null;
  colId?: string;
  envId: string | null;
  ref?: string;
  iteration?: ScriptContext["iteration"];
  writeVars?: boolean;
  inflightId: string;
  /** initial wire request (HTTP: gqlAsHttp(request); gRPC: request) */
  wire: RequestDef;
  pre: ChainedScript[];
  run: ScriptRun;
  extra?: Pick<ScriptContext, "grpc">;
  tabId?: string;
  tokenKey?: string;
  /** when true, skips authorize() (caller handles it, e.g. GraphQL subscription) */
  skipAuthorize?: boolean;
  /** inflight phase after pre-scripts (or from the start when `pre` is empty) */
  wirePhase: "send" | "starting";
  /** cancel handler for `wirePhase`; defaults to `drop` */
  onWireCancel?: () => void;
  alive(): boolean;
  onDrop?(): void;
}

export type PrepareWithScriptsResult =
  | { kind: "dropped" }
  | { kind: "preFailed"; run: ScriptRun }
  | {
      kind: "ready";
      wire: RequestDef;
      authorized: RequestDef;
      scope: VarScope;
      locals: Record<string, string>;
      held: Inflight;
      scripts: ReturnType<typeof scriptHost>;
      scopeWith(locals: Record<string, string>): VarScope;
    }
  | { kind: "error"; wire: RequestDef; error: unknown; run: ScriptRun; held: Inflight };

/**
 * Shared pre-request script + variable scope + faker + OAuth/JWT authorize pipeline for HTTP/GraphQL (`sendCore`)
 * and gRPC (`callGrpc`). Tracks the inflight phase across pre-scripts and sign-in so Cancel always works.
 * When returning `"ready"` or `"error"`, the caller owns releasing `held` via `release(inflightId, held)`.
 */
export async function prepareAndAuthorizeWithScripts(
  set: SetState,
  get: GetState,
  deps: Deps,
  o: PrepareWithScriptsOpts,
): Promise<PrepareWithScriptsResult> {
  const { pid, colId, envId, ref, inflightId, alive } = o;
  const scripts = scriptHost(set, get, deps, { pid, colId, envId, ref, iteration: o.iteration, writeVars: o.writeVars });
  const scopeWith = (locals: Record<string, string>) => {
    const scope = deps.varsIn(pid, colId, envId).scope;
    for (const [k, v] of Object.entries(o.iteration?.data ?? {})) scope.set(k, v);
    for (const [k, v] of Object.entries(locals)) scope.set(k, v);
    return scope;
  };

  let held: Inflight;
  const drop = () => {
    release(inflightId, held);
    o.onDrop?.();
  };
  const wireCancel = o.onWireCancel ?? drop;
  held = o.pre.length ? track(inflightId, o.wirePhase === "starting" ? "starting" : "script", drop) : track(inflightId, o.wirePhase, wireCancel);

  let wire = o.wire;
  let locals: Record<string, string> = {};
  if (o.pre.length) {
    const before = await scripts.pre(o.pre, wire, o.run, alive, o.extra);
    if (before === "dropped") {
      release(inflightId, held);
      return { kind: "dropped" };
    }
    if (before === "failed") {
      release(inflightId, held);
      return { kind: "preFailed", run: o.run };
    }
    wire = before.wire;
    locals = before.locals;
    if (o.wirePhase === "send") held = track(inflightId, "send", wireCancel);
  }

  try {
    const scope = scopeWith(locals);
    await fakeReady(wire, scope);
    if (!alive()) {
      release(inflightId, held);
      return { kind: "dropped" };
    }
    const authorized = o.skipAuthorize ? wire : await get().authorize(o.tabId ?? "", wire, { scope, tokenKey: o.tokenKey });
    if (!alive()) {
      release(inflightId, held);
      return { kind: "dropped" };
    }
    return { kind: "ready", wire, authorized, scope, locals, held, scripts, scopeWith };
  } catch (error) {
    if (!alive()) {
      release(inflightId, held);
      return { kind: "dropped" };
    }
    return { kind: "error", wire, error, run: o.run, held };
  }
}
