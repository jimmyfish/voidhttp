/**
 * Runner tabs: a collection or folder sent request by request, once per iteration (or data file row),
 * with each result landing on the tab as it comes in.
 */
import type { KV, RunnerTab, RunResult, RunState, Tab } from "../types";
import type { State } from "../store";
import { findNode, toRequestDef, uid } from "../lib/model";
import { envOf } from "../lib/vars";
import { levelsFor } from "../lib/inherit";
import { tokenKeyFor } from "../lib/auth";
import { cancel } from "../lib/http";
import { baseName } from "../lib/files";
import { readDataFile, resultPassed, runnableIds, runnerConfigOf, runnerItems, runnerName, withDefaults, type DataFile } from "../lib/runner";
import { patchRunnerTab, type Deps, type GetState, type SetState } from "./common";
import { pinIn, pristine } from "./tabs";
import { sendCore } from "./send";

export type RunnerActions = Pick<State, "openRunner" | "updateRunnerConfig" | "startRun" | "stopRun">;

/** What Stop reaches in a run going on: the request on the wire and the wait between two sends. */
interface Control {
  pid: string | null;
  runId: string;
  stopped: boolean;
  inflightId?: string;
  wake?: () => void;
}

/** Runs going on, by runner tab id. Keyed by tab so Stop still reaches a run whose tab just closed. */
const controls = new Map<string, Control>();

const isRunner = (t: Tab, ref: { collectionId: string; folderId?: string }): t is RunnerTab =>
  t.kind === "runner" && t.runner.collectionId === ref.collectionId && t.runner.folderId === ref.folderId;

/** Waits `ms`, or less when Stop comes first. */
function wait(ms: number, ctl: Control): Promise<void> {
  return new Promise((done) => {
    const timer = setTimeout(() => {
      ctl.wake = undefined;
      done();
    }, ms);
    ctl.wake = () => {
      clearTimeout(timer);
      ctl.wake = undefined;
      done();
    };
  });
}

export function createRunner(set: SetState, get: GetState, deps: Deps): RunnerActions {
  const { applyToProject, projectOf } = deps;

  /** The run on tab `tabId` of project `pid`, wherever that project is now. */
  const runOf = (pid: string | null, tabId: string) => {
    const t = projectOf(pid)?.tabs.find((x) => x.id === tabId);
    return t?.kind === "runner" ? t.run : undefined;
  };
  const patchRun = (pid: string | null, tabId: string, runId: string, fn: (r: RunState) => RunState) =>
    applyToProject(pid, (d) => ({ tabs: patchRunnerTab(d.tabs, tabId, (t) => (t.run?.id === runId ? { ...t, run: fn(t.run) } : t)) }));
  /** Ends a run still going; a run Stop already ended keeps its reason. */
  const finish = (pid: string | null, tabId: string, runId: string, end: Pick<RunState, "status" | "stopReason" | "stopMessage">) =>
    patchRun(pid, tabId, runId, (r) => (r.status === "running" ? { ...r, ...end, endedAt: Date.now() } : r));

  /**
   * What "keep variable changes" off puts back when the run ends: the environment active at the start
   * (a project's own or one every project shares), the collection's variables and the project's globals.
   */
  function snapshotVars(pid: string | null, colId: string, envId: string | null) {
    const d = projectOf(pid);
    const appEnv = get().appEnvironments.find((e) => e.id === envId);
    const env = appEnv ? undefined : d?.environments.find((e) => e.id === envId);
    const col = d?.collections.find((c) => c.id === colId);
    const kept = { appEnv: appEnv?.variables, env: env?.variables, col: col?.variables, globals: d?.globals };
    return () => {
      if (kept.appEnv) set((s) => ({ appEnvironments: s.appEnvironments.map((e) => (e.id === envId ? { ...e, variables: kept.appEnv! } : e)) }));
      applyToProject(pid, (p) => ({
        ...(kept.globals && { globals: kept.globals }),
        ...(kept.env && { environments: p.environments.map((e) => (e.id === envId ? { ...e, variables: kept.env as KV[] } : e)) }),
        ...(kept.col && { collections: p.collections.map((c) => (c.id === colId ? { ...c, variables: kept.col as KV[] } : c)) }),
      }));
    };
  }

  return {
    openRunner(ref, opts) {
      set((s) => {
        let tabs = s.tabs;
        let id = s.tabs.find((t) => isRunner(t, ref))?.id;
        if (!id) {
          const name = runnerName(s.collections, ref);
          if (name === undefined) return {};
          const tab: RunnerTab = { kind: "runner", id: uid(), name, runner: { ...ref }, dirty: false };
          const active = s.tabs.find((t) => t.id === s.activeTabId);
          // like opening a saved request: a blank scratch tab gives its place
          tabs = active && pristine(active) ? s.tabs.map((t) => (t.id === active.id ? { ...tab, pinned: active.pinned } : t)) : [...s.tabs, tab];
          id = tab.id;
        }
        // reopened with ⇧⌘T: a tab closed while pinned comes back pinned
        if (opts?.pinned) tabs = pinIn(tabs, id, true);
        return { tabs, activeTabId: id };
      });
    },

    updateRunnerConfig(ref, patch) {
      const key = ref.folderId ?? "";
      set((s) => {
        if (runnerName(s.collections, ref) === undefined) return {};
        return {
          collections: s.collections.map((c) => {
            if (c.id !== ref.collectionId) return c;
            // a key set to undefined goes back to its default
            const merged = Object.fromEntries(Object.entries({ ...c.runners?.[key], ...patch }).filter(([, v]) => v !== undefined));
            return { ...c, runners: { ...c.runners, [key]: merged } };
          }),
        };
      });
    },

    async startRun(tabId) {
      const s = get();
      const tab = s.tabs.find((t) => t.id === tabId);
      // one run per tab: a stopped run still finishing its last send holds the tab too
      if (tab?.kind !== "runner" || tab.run?.status === "running" || controls.has(tabId)) return;
      const pid = s.currentProjectId;
      const ref = tab.runner;
      const config = runnerConfigOf(s.collections, ref);
      const c = withDefaults(config);
      const items = runnerItems(s.collections, ref, config);
      const ids = runnableIds(items, config);
      if (!ids.length) return;
      const folders = new Map(items.map((i) => [i.nodeId, i.folder]));

      const runId = uid();
      const ctl: Control = { pid, runId, stopped: false };
      controls.set(tabId, ctl);
      try {
        let data: DataFile | undefined;
        if (config.dataFile) {
          try {
            data = await readDataFile(config.dataFile);
          } catch (e) {
            get().notify(e instanceof Error ? e.message : String(e));
            return;
          }
          if (!data.rows.length) {
            get().notify(`${baseName(config.dataFile)} has no rows to run`);
            return;
          }
        }
        // the tab went away, or Stop came, while the file was read
        if (ctl.stopped || !projectOf(pid)?.tabs.some((t) => t.id === tabId)) return;

        const iterations = data ? data.rows.length : c.iterations;
        const plan: RunState["plan"] = [];
        for (let i = 1; i <= iterations; i++) for (const nodeId of ids) plan.push({ iteration: i, nodeId });
        // the environment active now, for every send of the run, even if another one is picked meanwhile
        const envId = s.activeEnvironmentId;
        const run: RunState = {
          id: runId,
          status: "running",
          startedAt: Date.now(),
          plan,
          iterations,
          envName: envOf({ environments: projectOf(pid)?.environments ?? [], appEnvironments: s.appEnvironments }, envId)?.name,
          ...(data && config.dataFile && { data: { file: config.dataFile, columns: data.columns, rows: data.rows } }),
          keepBodies: c.keepBodies,
          results: [],
        };
        applyToProject(pid, (d) => ({ tabs: patchRunnerTab(d.tabs, tabId, (t) => ({ ...t, run })) }));
        const restore = c.keepVariables ? undefined : snapshotVars(pid, ref.collectionId, envId);

        // false once Stop came, the tab closed, its project went away, or a newer run replaced this one
        const alive = () => !ctl.stopped && runOf(pid, tabId)?.id === runId && runOf(pid, tabId)?.status === "running";
        try {
          for (let k = 0; k < plan.length; k++) {
            const step = plan[k];
            // between two sends, not after the last
            if (k > 0 && c.delayMs > 0) await wait(c.delayMs, ctl);
            if (!alive()) break;
            // the request as it is now: an edit made during the run goes out with the next send
            const col = projectOf(pid)?.collections.find((x) => x.id === ref.collectionId);
            const node = col && findNode(col.children, step.nodeId);
            if (node?.type !== "request") continue;
            const request = toRequestDef(node);
            const savedRef = { collectionId: ref.collectionId, nodeId: node.id };
            const inflightId = uid();
            ctl.inflightId = inflightId;
            const out = await sendCore(set, get, deps, {
              pid,
              request,
              savedRef,
              envId,
              inflightId,
              scriptsOn: get().settings.runScripts !== false,
              iteration: { data: data?.rows[step.iteration - 1] ?? {}, index: step.iteration - 1, count: iterations },
              tabId,
              // the token is kept where Send from the request's own tab keeps it
              tokenKey: tokenKeyFor(levelsFor(projectOf(pid)?.collections ?? [], savedRef), request.auth, savedRef, tabId),
              alive,
            });
            ctl.inflightId = undefined;
            // a send cancelled by Stop is no result: it counts as not sent
            if (out.kind === "dropped" || out.kind === "subscribed" || !alive()) break;

            const base = { iteration: step.iteration, nodeId: node.id, name: request.name, method: request.method, folder: folders.get(node.id) ?? "" };
            let result: Omit<RunResult, "passed">;
            if (out.kind === "preFailed") {
              const f = out.run.failed;
              result = { ...base, error: f ? `${f.name}: ${f.message}` : "The pre-request script failed", tests: out.run.tests, logs: out.run.logs, scriptError: f };
            } else if (out.kind === "error") {
              result = { ...base, url: out.url, error: out.error, tests: out.run.tests, logs: out.run.logs, scriptError: out.run.failed };
            } else {
              const r = out.response;
              result = {
                ...base,
                url: out.url,
                status: r.status,
                statusText: r.statusText,
                elapsedMs: r.elapsedMs,
                size: r.size,
                tests: out.run.tests,
                logs: out.run.logs,
                scriptError: out.run.failed,
                ...(c.keepBodies && { response: r }),
              };
            }
            const passed = resultPassed(result);
            patchRun(pid, tabId, runId, (r) => ({ ...r, results: [...r.results, { ...result, passed }] }));
            if (!passed && c.stopOnFailure) {
              finish(pid, tabId, runId, { status: "stopped", stopReason: "failure" });
              break;
            }
          }
          finish(pid, tabId, runId, { status: "done" });
        } catch (e) {
          finish(pid, tabId, runId, { status: "stopped", stopReason: "error", stopMessage: e instanceof Error ? e.message : String(e) });
        } finally {
          // done or stopped, what the scripts set goes back
          restore?.();
        }
      } finally {
        if (controls.get(tabId) === ctl) controls.delete(tabId);
      }
    },

    stopRun(tabId) {
      const ctl = controls.get(tabId);
      if (!ctl) return;
      ctl.stopped = true;
      if (ctl.inflightId) void cancel(ctl.inflightId).catch(() => undefined);
      ctl.wake?.();
      finish(ctl.pid, tabId, ctl.runId, { status: "stopped", stopReason: "user" });
    },
  };
}
