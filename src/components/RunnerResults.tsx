import "./RunnerResults.css";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { HttpResponse, RunnerTab, RunResult, RunState, ScriptTest } from "../types";
import { useStore } from "../store";
import { formatBytes, methodLabel } from "../lib/model";
import { plural } from "../lib/text";
import { runnableIds, runnerConfigOf, runnerItems, runSummary, variablesUsed, type RunnerItem } from "../lib/runner";
import { exportFileName, runToHtml, runToJson, runToJUnit } from "../lib/runnerExport";
import { baseName, pickSavePath, writeTextFile } from "../lib/files";
import { useDismiss } from "./useDismiss";
import { ChevronRight, CircleCheck, CircleX, Download, FileCode, FileJson, FileText, LoaderCircle, ico } from "./Icon";

// The runner tab's results: a tick per planned send, then one row per request sent, each opening its checks and
// response below it; the Console lists what every request's scripts logged, in run order.

type Filter = "all" | "passed" | "failed";

/** The pane under (or beside) the runner: what the last run sent and how each one did. */
export function RunnerResults({ tab, grow }: { tab: RunnerTab; grow: number }) {
  const [sub, setSub] = useState<"results" | "console">("results");
  const collections = useStore((s) => s.collections);
  const run = tab.run;
  // the requests under the runner, for the next send's row and the data columns they use
  const items = useMemo(() => runnerItems(collections, tab.runner, runnerConfigOf(collections, tab.runner)), [collections, tab.runner]);
  const failed = useMemo(() => run?.results.filter((r) => !r.passed).length ?? 0, [run?.results]);
  const logCount = useMemo(() => run?.results.reduce((n, r) => n + r.logs.length, 0) ?? 0, [run?.results]);
  const logErrors = useMemo(() => !!run?.results.some((r) => r.logs.some((l) => l.level === "error")), [run?.results]);

  const subtabs = (meta?: ReactNode) => (
    <nav className="subtabs" aria-label="Results">
      <button type="button" className="subtab" aria-pressed={sub === "results"} onClick={() => setSub("results")}>
        Results
        {failed > 0 && <span className="n fail">{failed}</span>}
      </button>
      <button type="button" className="subtab" aria-pressed={sub === "console"} onClick={() => setSub("console")}>
        Console
        {logCount > 0 && <span className={`n${logErrors ? " fail" : ""}`}>{logCount}</span>}
      </button>
      {meta}
    </nav>
  );

  if (!run)
    return (
      <section className="response run-res" style={{ flexGrow: grow }} aria-label="Results">
        {subtabs()}
        {sub === "console" ? <RunConsole run={run} /> : <NotRun tab={tab} />}
      </section>
    );

  return (
    <section className="response run-res" style={{ flexGrow: grow }} aria-label="Results">
      {subtabs(<RunMeta run={run} />)}
      {sub === "console" ? <RunConsole run={run} /> : <RunList key={run.id} tab={tab} run={run} items={items} />}
    </section>
  );
}

/** Before the first run: what Run will do. */
function NotRun({ tab }: { tab: RunnerTab }) {
  const collections = useStore((s) => s.collections);
  const n = useMemo(() => {
    const config = runnerConfigOf(collections, tab.runner);
    return runnableIds(runnerItems(collections, tab.runner, config), config).length;
  }, [collections, tab.runner]);
  return (
    <div className="empty">
      <strong>Not run yet</strong>
      <span className="why">
        {n
          ? `Run sends the ${plural(n, "checked request")} in order and lists each one's status, time and checks here.`
          : "Check the requests to run in the Requests tab, then Run lists each one's status, time and checks here."}
      </span>
    </div>
  );
}

/** Right of the subtabs: progress while running, the tally after. */
function RunMeta({ run }: { run: RunState }) {
  const sum = useMemo(() => runSummary(run), [run]);
  const k = run.results.length;
  if (run.status === "running") {
    const cur = run.plan[Math.min(k, run.plan.length - 1)];
    return (
      <span className="push meta">
        <span className="run-of">
          Iteration {cur?.iteration ?? 1} of {run.iterations}
        </span>
        <span className="dim">
          {k} of {run.plan.length} sent
        </span>
      </span>
    );
  }
  return (
    <span className="push meta">
      {sum.failed > 0 && <span className="fail">{sum.failed} failed</span>}
      <span className={sum.failed ? "dim" : "ok"}>{sum.passed} passed</span>
      {run.status === "stopped" && <span className="dim">{sum.notSent} not sent</span>}
      <span className="dim">{(sum.totalMs / 1000).toFixed(2)} s</span>
    </span>
  );
}

/** The Results subtab of a run. Keyed by the run's id, so a new run starts on All with every row closed and following. */
function RunList({ tab, run, items }: { tab: RunnerTab; run: RunState; items: RunnerItem[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const [menu, setMenu] = useState(false);
  const menuRef = useDismiss(menu, () => setMenu(false));
  const notify = useStore((s) => s.notify);
  const outRef = useRef<HTMLDivElement>(null);
  // the list stops following the newest row once you scroll up (or open a row)
  const follow = useRef(true);

  const { results, plan } = run;
  const k = results.length;
  const running = run.status === "running";
  const byId = useMemo(() => new Map(items.map((i) => [i.nodeId, i])), [items]);
  const passedN = useMemo(() => results.filter((r) => r.passed).length, [results]);
  // the data file's columns the requests read, shown on each iteration's header
  const cols = useMemo(() => {
    if (!run.data) return [];
    const used = variablesUsed(items.filter((i) => i.runnable).map((i) => i.request));
    return run.data.columns.filter((c) => (used.get(c) ?? 0) > 0);
  }, [run.data, items]);
  // each iteration's tally, for its header
  const perIter = useMemo(() => {
    const m = new Map<number, { failed: number; passed: number }>();
    for (const r of results) {
      const t = m.get(r.iteration) ?? { failed: 0, passed: 0 };
      if (r.passed) t.passed++;
      else t.failed++;
      m.set(r.iteration, t);
    }
    return m;
  }, [results]);
  // the plan cut by iteration, for the track
  const iters = useMemo(() => {
    const out: { iteration: number; from: number; nodes: string[] }[] = [];
    plan.forEach((p, i) => {
      const last = out[out.length - 1];
      if (last?.iteration === p.iteration) last.nodes.push(p.nodeId);
      else out.push({ iteration: p.iteration, from: i, nodes: [p.nodeId] });
    });
    return out;
  }, [plan]);
  const shown = useMemo(
    () => results.map((r, i) => [r, i] as const).filter(([r]) => filter === "all" || (filter === "passed") === r.passed),
    [results, filter],
  );

  useLayoutEffect(() => {
    const o = outRef.current;
    if (o && running && follow.current) o.scrollTop = o.scrollHeight;
  }, [k, running]);
  const onScroll = () => {
    const o = outRef.current;
    if (o) follow.current = o.scrollHeight - o.scrollTop - o.clientHeight < 40;
  };
  const toggle = (i: number) => {
    follow.current = false;
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  };

  const nameOf = (nodeId: string) => byId.get(nodeId)?.request.name ?? "Request";
  const multi = run.iterations > 1;
  const iterHead = (i: number, tally: boolean) => {
    const row = run.data?.rows[i - 1];
    const t = perIter.get(i);
    return (
      <div key={`it-${i}`} className="run-iter">
        <b>Iteration {i}</b>
        {row && cols.length > 0 && (
          <span className="vals">
            {cols.map((c, j) => (
              <span key={c}>
                {j > 0 && " · "}
                {c} <em>{row[c] ?? ""}</em>
              </span>
            ))}
          </span>
        )}
        {tally && t && (
          <span className="sum">
            {t.failed > 0 && (
              <>
                <span className="fail">{t.failed} failed</span>
                {" · "}
              </>
            )}
            {t.passed} passed
          </span>
        )}
      </div>
    );
  };

  const rows: ReactNode[] = [];
  let last = 0;
  for (const [r, i] of shown) {
    if (r.iteration !== last && multi) rows.push(iterHead(r.iteration, true));
    last = r.iteration;
    rows.push(<ResultRow key={i} r={r} open={open.has(i)} onToggle={() => toggle(i)} />);
    if (open.has(i)) rows.push(<ResultDetail key={`d-${i}`} r={r} tab={tab} kept={run.keepBodies} />);
  }
  const cur = running && filter === "all" ? plan[k] : undefined;
  if (cur) {
    if (cur.iteration !== last && multi) rows.push(iterHead(cur.iteration, false));
    const item = byId.get(cur.nodeId);
    const method = item?.request.method ?? "";
    rows.push(
      <div key="now" className="run-row now" aria-busy="true">
        <LoaderCircle {...ico} />
        <span className={`m m-${method}`}>{methodLabel(method)}</span>
        <span className="nm">
          <b>{item?.request.name ?? "Request"}</b>
          <span>{item?.folder}</span>
        </span>
        <span className="st">…</span>
        <span className="ms" />
        <span className="ck" />
        <span />
      </div>,
    );
  }

  const exportAs = async (ext: "xml" | "html" | "json") => {
    setMenu(false);
    const [text, label] =
      ext === "xml" ? [runToJUnit(run, tab.name), "JUnit XML"] : ext === "html" ? [runToHtml(run, tab.name), "HTML report"] : [runToJson(run, tab.name), "JSON"];
    try {
      const path = await pickSavePath(exportFileName(tab.name, ext), ext, label);
      if (!path) return;
      await writeTextFile(path, text);
      notify(`Saved ${baseName(path)}`);
    } catch (e) {
      notify(`Export failed: ${e}`);
    }
  };

  return (
    <>
      <div className="run-track" aria-hidden="true">
        {iters.map((it) => (
          <span key={it.from} className="it">
            {it.nodes.map((nodeId, j) => {
              const idx = it.from + j;
              const x = results[idx];
              const cls = x ? (x.passed ? "ok" : "fail") : running && idx === k ? "now" : run.status === "stopped" ? "skip" : "";
              const status = x ? ` · ${x.status ?? "error"}` : "";
              return <i key={idx} className={cls} title={`Iteration ${it.iteration} · ${x?.name ?? nameOf(nodeId)}${status}`} />;
            })}
          </span>
        ))}
      </div>
      <div className="res-tools">
        <div className="seg" role="group" aria-label="Show">
          {(
            [
              ["all", "All", k],
              ["passed", "Passed", passedN],
              ["failed", "Failed", k - passedN],
            ] as const
          ).map(([f, label, n]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {label}
              <span className="c">{n}</span>
            </button>
          ))}
        </div>
        <span className="push" />
        <div ref={menuRef}>
          <button
            type="button"
            className="icon-btn"
            title={running ? "Export when the run ends" : "Export results"}
            aria-label="Export results"
            aria-haspopup="menu"
            aria-expanded={menu}
            disabled={running}
            onClick={() => setMenu(!menu)}
          >
            <Download {...ico} />
          </button>
          {menu && !running && (
            <div className="menu row-menu" role="menu" aria-label="Export results">
              <button type="button" role="menuitem" onClick={() => void exportAs("xml")}>
                <FileCode {...ico} />
                JUnit XML
              </button>
              <button type="button" role="menuitem" onClick={() => void exportAs("html")}>
                <FileText {...ico} />
                HTML report
              </button>
              <button type="button" role="menuitem" onClick={() => void exportAs("json")}>
                <FileJson {...ico} />
                JSON
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="run-out" ref={outRef} onScroll={onScroll}>
        {rows}
        {run.status === "stopped" && <Stopped run={run} />}
        {!shown.length && !cur && <p className="tests-none">No {filter === "all" ? "" : `${filter} `}requests.</p>}
      </div>
    </>
  );
}

/** One request sent: status, time, checks; opens its detail. */
function ResultRow({ r, open, onToggle }: { r: RunResult; open: boolean; onToggle: () => void }) {
  const passed = r.tests.filter((t) => t.passed).length;
  const anyFail = r.tests.some(testFailed);
  return (
    <button type="button" className={`run-row ${r.passed ? "pass" : "fail"}`} aria-expanded={open} onClick={onToggle}>
      {r.passed ? <CircleCheck {...ico} /> : <CircleX {...ico} />}
      <span className={`m m-${r.method}`}>{methodLabel(r.method)}</span>
      <span className="nm">
        <b>{r.name}</b>
        {r.folder && <span>{r.folder}</span>}
      </span>
      {r.error || r.status === undefined ? (
        <span className="st fail" title={r.error}>
          —
        </span>
      ) : (
        <span className={`st ${r.status < 400 ? "ok" : "fail"}`}>{r.status}</span>
      )}
      <span className="ms">{r.elapsedMs !== undefined ? `${r.elapsedMs} ms` : ""}</span>
      <span className={`ck${anyFail ? " fail" : ""}`} title="Checks passed">
        {r.tests.length ? `${passed}/${r.tests.length}` : "—"}
      </span>
      <ChevronRight {...ico} className="ico caret" />
    </button>
  );
}

/** A row opened: the URL as sent, what failed and passed, the response, and a way to the request. */
function ResultDetail({ r, tab, kept }: { r: RunResult; tab: RunnerTab; kept: boolean }) {
  const [showing, setShowing] = useState(false);
  const openSaved = useStore((s) => s.openSaved);
  const failedTests = r.tests.filter(testFailed);
  const passedTests = r.tests.filter((t) => !testFailed(t));
  const f = r.scriptError;
  const any = !!r.error || !!f || r.tests.length > 0;
  return (
    <div className="run-detail">
      <div className="run-url">
        <span className={`m m-${r.method}`}>{methodLabel(r.method)}</span>
        <span title={r.url}>{r.url ?? ""}</span>
      </div>
      {any ? (
        <div className="tests">
          {r.error && (
            <div className="trow fail">
              <CircleX {...ico} />
              <span className="name">Could not get a response</span>
              <span className="where" />
              <span className="why">{r.error}</span>
            </div>
          )}
          {f && (
            <div className="trow fail">
              <CircleX {...ico} />
              <span className="name">
                <span className="src">{f.from?.name ?? "Script"}</span>
                {f.src === "pre" ? "Pre-request script failed" : "Post-response script failed"}
              </span>
              <span className="where">{f.line ? `line ${f.line}` : ""}</span>
              <span className="why">
                {f.name}: {f.message}
              </span>
            </div>
          )}
          {failedTests.map((t, i) => (
            <TestRow key={`f${i}`} t={t} />
          ))}
          {passedTests.map((t, i) => (
            <TestRow key={`p${i}`} t={t} />
          ))}
        </div>
      ) : (
        <p className="run-note">No checks on this request.</p>
      )}
      {showing && r.response && <BodyView res={r.response} />}
      <div className="run-acts">
        {r.response ? (
          <button type="button" className="link" onClick={() => setShowing(!showing)}>
            {showing ? "Hide response" : "Show response"}
          </button>
        ) : (
          !r.error && !kept && <span className="run-note">Response body not kept</span>
        )}
        <button type="button" className="link" onClick={() => openSaved(tab.runner.collectionId, r.nodeId)}>
          Open request
        </button>
      </div>
    </div>
  );
}

/** A skipped test doesn't fail the request (resultPassed). */
const testFailed = (t: ScriptTest) => t.passed === false && !t.skipped;

function TestRow({ t }: { t: ScriptTest }) {
  const failed = testFailed(t);
  return (
    <div className={`trow ${failed ? "fail" : "pass"}`}>
      {failed ? <CircleX {...ico} /> : <CircleCheck {...ico} />}
      <span className="name">
        <span className="src">{t.assert ? "Assert" : (t.from ?? "Test")}</span>
        {t.assert ? withCode(t.name) : t.name}
      </span>
      <span className="where">{t.skipped ? "skipped" : failed && t.line ? `line ${t.line}` : ""}</span>
      {failed && t.error && <span className="why">{t.error}</span>}
    </div>
  );
}

/** An assertion's name, its `backticked` parts as code (as the Tests tab shows it). */
function withCode(name: string) {
  return name.split("`").map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));
}

/** Past this much of a body, the rest is left out: a long run keeps many responses and the view stays quick. */
const BODY_CAP = 200 * 1024;

/** A kept response's body: pretty JSON when it parses, the text otherwise, a note for binary. */
function BodyView({ res }: { res: HttpResponse }) {
  const view = useMemo(() => {
    if (res.bodyEncoding === "base64") return null;
    let text = res.body;
    if (text.length <= BODY_CAP * 2 && /^\s*[[{]/.test(text)) {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // not JSON after all: shown as it came
      }
    }
    return { text: text.slice(0, BODY_CAP), cut: text.length > BODY_CAP };
  }, [res]);
  if (!view) return <p className="run-note">Binary body, {formatBytes(res.size)}</p>;
  return (
    <>
      <pre className="code">{view.text || <span className="run-note">No body</span>}</pre>
      {view.cut && <p className="run-note">Showing the first 200 KB of {formatBytes(res.size)}.</p>}
    </>
  );
}

/** Why the run ended early, and what it left unsent. */
function Stopped({ run }: { run: RunState }) {
  const n = run.plan.length - run.results.length;
  const last = run.results[run.results.length - 1];
  const left = `${plural(n, "request")} not sent.`;
  // the run itself could not go on: its own words say why
  if (run.stopReason === "error")
    return (
      <p className="run-stopped">
        <b>Stopped:</b> {(run.stopMessage ?? "the run could not go on").replace(/\.?$/, ".")} {left}
      </p>
    );
  const why = run.stopReason === "failure" && last ? `at ${last.name} in iteration ${last.iteration}: “Stop on first failure” is on.` : "by you.";
  return (
    <p className="run-stopped">
      <b>Stopped</b> {why} {left}
    </p>
  );
}

/** The Console subtab: every send's script lines in run order, each chip naming the request that logged it. */
function RunConsole({ run }: { run?: RunState }) {
  const lines = useMemo(() => {
    if (!run) return [];
    const multi = run.iterations > 1;
    return run.results.flatMap((r) =>
      r.logs.map((l) => ({ l, chip: multi ? `Iteration ${r.iteration} · ${r.name}` : r.name })),
    );
  }, [run]);
  return (
    <div className="res-body">
      {lines.length ? (
        <div className="console" role="log">
          {lines.map(({ l, chip }, i) => (
            <div key={i} className={`crow ${l.level}`}>
              <span className="src" title={`${chip} · ${l.src === "pre" ? "Pre-request" : "Post-response"} script${l.from ? ` of ${l.from}` : ""}`}>
                {chip}
              </span>
              <span className="msg">{l.text}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="tests-none">
          Nothing logged. <code>console.log</code> output and variable changes show here.
        </p>
      )}
    </div>
  );
}
