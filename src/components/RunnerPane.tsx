import "./RunnerPane.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { envOf, useStore } from "../store";
import type { RunnerConfig, RunnerTab } from "../types";
import { keyLabel, basename, dirname, tildeHome } from "../lib/platform";
import { methodLabel } from "../lib/model";
import { hasScript } from "../lib/script";
import { addDropTarget } from "../lib/dropTarget";
import { readDataFile, runnableIds, runnerConfigOf, runnerItems, variablesUsed, withDefaults, type DataFile, type RunnerItem } from "../lib/runner";
import { KEYS } from "../shortcuts";
import { CircleStop, FileUp, FileX, Play, X, ico } from "./Icon";

type Sub = "requests" | "data" | "settings";

/** What the data file holds now: read when its path changes and when the window comes back (it may have been edited meanwhile). */
interface DataState {
  path: string;
  data?: DataFile;
  error?: string;
}

/** The file types a run takes, shown on the empty panel. */
const TYPES: [string, string][] = [
  [".csv", "first row = names"],
  [".json", "array of objects"],
];

const extOf = (path: string) => {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The data file of a runner, read again whenever its path changes or the window regains focus. */
function useDataFile(path: string | undefined): DataState | null {
  const [state, setState] = useState<DataState | null>(null);
  useEffect(() => {
    setState(null);
    if (!path) return;
    let live = true;
    const read = () =>
      readDataFile(path).then(
        (data) => live && setState({ path, data }),
        (e) => live && setState({ path, error: e instanceof Error ? e.message : String(e) }),
      );
    void read();
    window.addEventListener("focus", read);
    return () => {
      live = false;
      window.removeEventListener("focus", read);
    };
  }, [path]);
  return state && state.path === path ? state : null;
}

/**
 * A collection's or folder's runner in a tab: which requests run and in what order, the data file and how the run behaves.
 * Every change is saved at once with the collection (Collection.runners); the run itself lives on the tab and shows in RunnerResults.
 */
export function RunnerPane({ tab, grow }: { tab: RunnerTab; grow: number }) {
  const collections = useStore((s) => s.collections);
  const envName = useStore((s) => envOf(s, s.activeEnvironmentId)?.name);
  const st = useStore.getState(); // actions only
  const ref = tab.runner;
  const [sub, setSub] = useState<Sub>("requests");

  const raw = useMemo(() => runnerConfigOf(collections, ref), [collections, ref]);
  const config = withDefaults(raw);
  const items = useMemo(() => runnerItems(collections, ref, raw), [collections, ref, raw]);
  const treeOrder = useMemo(() => runnerItems(collections, ref, { ...raw, order: undefined }).map((i) => i.nodeId), [collections, ref, raw]);
  const seq = useMemo(() => runnableIds(items, raw), [items, raw]);
  const file = useDataFile(config.dataFile);

  const busy = tab.run?.status === "running";
  const set = (patch: Partial<RunnerConfig>) => st.updateRunnerConfig(ref, patch);
  const name = tab.name;
  const fileName = config.dataFile ? basename(config.dataFile) : "";
  const iterations = config.dataFile ? file?.data?.rows.length : config.iterations;
  const n = seq.length;

  const times =
    iterations === undefined ? (
      <b>once per row</b>
    ) : (
      <b>{iterations === 1 ? "once" : `${iterations} times`}</b>
    );

  return (
    <div className="req-pane inh-pane" style={{ flexGrow: grow }}>
      <div className="inh-head run-head">
        <Play {...ico} />
        <h2>{name}</h2>
        <span className="path">Runner</span>
        {busy ? (
          <button type="button" className="btn ws-disconnect" onClick={() => st.stopRun(tab.id)}>
            <CircleStop {...ico} />
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn--primary run-go" title={`Run  ${keyLabel(KEYS.send)}`} disabled={!n} onClick={() => void st.startRun(tab.id)}>
            <Play {...ico} />
            {tab.run ? "Run again" : "Run"}
          </button>
        )}
      </div>
      <p className="inh-sub run-sub">
        {n ? (
          <>
            Sends <b>{`${n} of ${plural(items.length, "request")}`}</b> in this order, {times}
            {config.dataFile && iterations !== undefined && ` (one per row of ${fileName})`}
            {config.dataFile && iterations === undefined && ` of ${fileName}`}, {envName ? `with ${envName}` : "with no environment"}.
          </>
        ) : (
          <>
            <b>Nothing checked.</b> Pick at least one request.
          </>
        )}{" "}
        Scripts and assertions run as they do on Send.
      </p>

      <nav className="subtabs" aria-label="Runner">
        <button type="button" className="subtab" aria-pressed={sub === "requests"} onClick={() => setSub("requests")}>
          Requests{n > 0 && <span className="n">{n}</span>}
        </button>
        <button type="button" className="subtab" aria-pressed={sub === "data"} onClick={() => setSub("data")}>
          Data{!!file?.data?.rows.length && <span className="n">{file.data.rows.length}</span>}
        </button>
        <button type="button" className="subtab" aria-pressed={sub === "settings"} onClick={() => setSub("settings")}>
          Settings
        </button>
      </nav>

      <div className="section">
        {sub === "requests" && (
          <RequestList items={items} seq={seq} skip={config.skip} moved={items.map((i) => i.nodeId).join() !== treeOrder.join()} locked={busy} set={set} />
        )}
        {sub === "data" && <DataPanel path={config.dataFile} file={file} items={items} seq={seq} locked={busy} set={set} />}
        {sub === "settings" && <RunSettings tab={tab} config={config} fileName={fileName} rows={file?.data?.rows.length} envName={envName} locked={busy} set={set} />}
      </div>
    </div>
  );
}

/** A checkbox that can show "some" (indeterminate), which React has no attribute for. */
function AllCheck({ state, disabled, onChange }: { state: "on" | "off" | "some"; disabled: boolean; onChange: (on: boolean) => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = state === "some";
  }, [state]);
  return <input ref={box} type="checkbox" aria-label="Select all" checked={state === "on"} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
}

/** Where a dragged row would land: above or below the row under the pointer. */
interface DropAt {
  id: string;
  below: boolean;
}

/** The run order: check what runs, drag to reorder. Locked while a run goes. */
function RequestList({
  items,
  seq,
  skip,
  moved,
  locked,
  set,
}: {
  items: RunnerItem[];
  seq: string[];
  skip: string[] | undefined;
  /** the order differs from the tree's */
  moved: boolean;
  locked: boolean;
  set: (patch: Partial<RunnerConfig>) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<DropAt | null>(null);
  const can = items.filter((i) => i.runnable);
  const skipped = new Set(skip ?? []);
  const state = seq.length === can.length && can.length ? "on" : seq.length ? "some" : "off";

  const toggle = (id: string, on: boolean) => {
    const next = on ? [...skipped].filter((x) => x !== id) : [...skipped, id];
    set({ skip: next.length ? next : undefined });
  };
  const all = (on: boolean) => set({ skip: on ? undefined : can.map((i) => i.nodeId) });

  /** Pointer-driven drag, as the sidebar tree does it (HTML5 drag and drop is unreliable inside the Tauri webview). */
  const startDrag = (e: React.MouseEvent, id: string) => {
    if (e.button !== 0 || locked || (e.target as HTMLElement).closest("input, button")) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let active = false;
    let cur: DropAt | null = null;
    const move = (ev: MouseEvent) => {
      if (!active) {
        if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) return;
        active = true;
        setDragId(id);
        document.body.classList.add("run-dragging");
      }
      let next: DropAt | null = null;
      for (const row of list.current?.querySelectorAll<HTMLElement>(".run-item") ?? []) {
        const r = row.getBoundingClientRect();
        if (ev.clientY < r.top || ev.clientY > r.bottom) continue;
        const over = row.dataset.id!;
        if (over !== id) next = { id: over, below: ev.clientY >= r.top + r.height / 2 };
        break;
      }
      if (next?.id !== cur?.id || next?.below !== cur?.below) setDropAt((cur = next));
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      if (!active) return;
      document.body.classList.remove("run-dragging");
      if (cur) {
        const order = items.map((i) => i.nodeId).filter((x) => x !== id);
        order.splice(order.indexOf(cur.id) + (cur.below ? 1 : 0), 0, id);
        set({ order });
      }
      setDragId(null);
      setDropAt(null);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  return (
    <div className="run-pick">
      <div className="run-tools">
        <label>
          <AllCheck state={state} disabled={locked || !can.length} onChange={all} />
          {seq.length} of {can.length} selected
        </label>
        <span className="push" />
        {moved && (
          <button type="button" className="link" disabled={locked} onClick={() => set({ order: undefined })}>
            Reset order
          </button>
        )}
      </div>
      <div className={`run-list${locked ? " is-locked" : ""}`} ref={list}>
        {items.map((it) => {
          const r = it.request;
          const on = it.runnable && !skipped.has(it.nodeId);
          const asserts = r.assertions?.filter((a) => a.enabled).length ?? 0;
          const drop = dropAt?.id === it.nodeId ? (dropAt.below ? " drop-below" : " drop-above") : "";
          return (
            <div
              key={it.nodeId}
              data-id={it.nodeId}
              className={`run-item${!on && it.runnable ? " is-off" : ""}${!it.runnable ? " is-live" : ""}${dragId === it.nodeId ? " is-drag" : ""}${drop}`}
              title={!it.runnable ? "A live connection: the runner can't send it" : locked ? undefined : "Drag to change the order of this run"}
              onMouseDown={(e) => startDrag(e, it.nodeId)}
            >
              <input
                type="checkbox"
                aria-label={`Run ${r.name}`}
                checked={on}
                disabled={!it.runnable || locked}
                onChange={(e) => toggle(it.nodeId, e.target.checked)}
              />
              <span className="ix">{on ? seq.indexOf(it.nodeId) + 1 : ""}</span>
              <span className={`m m-${r.method}`}>{methodLabel(r.method)}</span>
              <span className="nm">
                <b>{r.name}</b>
                <span>{it.folder}</span>
              </span>
              <span className="has">
                {!it.runnable ? (
                  <span>{it.kind}: not run</span>
                ) : (
                  <>
                    {asserts > 0 && <span>Assert {asserts}</span>}
                    {hasScript(r.scripts?.pre) && <span>Pre-request</span>}
                    {hasScript(r.scripts?.post) && <span>Post-response</span>}
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** How many rows the preview table shows; the rest are counted under it. */
const SHOWN_ROWS = 50;

/** The data file: one iteration per row, its columns as variables. Takes a file dropped on it instead of Import. */
function DataPanel({
  path,
  file,
  items,
  seq,
  locked,
  set,
}: {
  path: string | undefined;
  file: DataState | null;
  items: RunnerItem[];
  seq: string[];
  locked: boolean;
  set: (patch: Partial<RunnerConfig>) => void;
}) {
  const notify = useStore((s) => s.notify);
  const zone = useRef<HTMLDivElement>(null);
  /** a file held over the panel */
  const [held, setHeld] = useState<string | null>(null);

  const use = (p: string) => {
    const ext = extOf(p);
    if (ext !== "csv" && ext !== "json") return notify(`${basename(p)} can't drive a run: choose a .csv or .json file`);
    set({ dataFile: p });
    readDataFile(p).then(
      (d) => notify(`Loaded ${basename(p)}: ${plural(d.rows.length, "row")}, ${plural(d.rows.length, "iteration")}`),
      () => {},
    );
  };
  const pick = async () => {
    const p = await open({ multiple: false, directory: false, filters: [{ name: "Data file", extensions: ["csv", "json"] }] });
    if (typeof p === "string") use(p);
  };

  // a file dropped on the panel becomes the data file, instead of opening Import
  const latest = useRef(use);
  latest.current = use;
  useEffect(() => {
    const el = zone.current;
    if (locked || !el) return;
    return addDropTarget({
      el,
      over: (paths) => setHeld(paths?.[0] ?? null),
      drop: (paths) => {
        setHeld(null);
        if (paths[0]) latest.current(paths[0]);
      },
    });
  }, [locked]);

  const used = useMemo(() => {
    const ids = new Set(seq);
    return variablesUsed(items.filter((i) => ids.has(i.nodeId)).map((i) => i.request));
  }, [items, seq]);

  const where = path ? tildeHome(dirname(path)) : "";
  const choose = (
    <button type="button" className="btn" disabled={locked} onClick={pick}>
      <FileUp {...ico} />
      Choose file…
    </button>
  );
  const remove = (
    <button type="button" className="icon-btn" title="Remove file" aria-label="Remove file" disabled={locked} onClick={() => set({ dataFile: undefined })}>
      <X {...ico} />
    </button>
  );

  let body: React.ReactNode;
  if (held || !path) {
    const ext = held ? extOf(held) : "";
    body = (
      <div className={`bin-drop${held ? " is-over" : ""}`}>
        <div className="bin-types" aria-hidden="true">
          {TYPES.map(([e, what]) => (
            <span key={e} className={e === `.${ext}` ? "is-match" : undefined}>
              <b>{e}</b>
              <i>{what}</i>
            </span>
          ))}
        </div>
        <strong>{held ? `Drop to run once per row of ${basename(held)}` : "Run once per row of a file"}</strong>
        <p>
          {held ? (
            ext === "csv" || ext === "json" ? (
              "Each row is one iteration, its columns variables for that iteration."
            ) : (
              "Only a .csv or .json file can drive a run."
            )
          ) : (
            <>
              Each row is one iteration. Its columns become variables for that iteration, ahead of the environment: <code>{"{{amount}}"}</code> reads the{" "}
              <code>amount</code> column. Drop a file here or choose one.
            </>
          )}
        </p>
        {!held && (
          <div className="bin-drop-actions">
            <button type="button" className="btn btn--primary" disabled={locked} onClick={pick}>
              <FileUp {...ico} />
              Choose file…
            </button>
            <span className="note">Kept by path, read again on every run.</span>
          </div>
        )}
      </div>
    );
  } else if (file?.error) {
    body = (
      <div className="bin-file is-missing" role="alert">
        <span className="bin-ext">
          <FileX {...ico} />
        </span>
        <div className="bin-file-text">
          <span className="bin-file-name" title={path}>
            {basename(path)}
          </span>
          <span className="bin-file-meta" title={file.error}>
            {file.error}
          </span>
        </div>
        {choose}
        {remove}
      </div>
    );
  } else {
    const data = file?.data;
    const unused = data?.columns.filter((c) => !used.get(c)) ?? [];
    body = (
      <>
        <div className="bin-file">
          <span className="bin-ext">{extOf(path) || "file"}</span>
          <div className="bin-file-text">
            <span className="bin-file-name" title={path}>
              {basename(path)}
            </span>
            <span className="bin-file-meta">
              {data ? `${plural(data.rows.length, "row")}, ${plural(data.columns.length, "column")} · ${where}` : where}
            </span>
          </div>
          {choose}
          {remove}
        </div>
        {data && data.columns.length > 0 && (
          <table className="run-table">
            <thead>
              <tr>
                <th />
                {data.columns.map((c) => {
                  const k = used.get(c) ?? 0;
                  return (
                    <th key={c} className={k ? undefined : "is-unused"}>
                      <code>{c}</code>
                      <small>{k ? `used by ${k}` : "not used"}</small>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {data.rows.slice(0, SHOWN_ROWS).map((row, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {data.columns.map((c) => (
                    <td key={c}>{row[c] ? row[c] : <span className="run-more">empty</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && data.rows.length > SHOWN_ROWS && <p className="run-more">and {plural(data.rows.length - SHOWN_ROWS, "more row")}</p>}
        {unused.length > 0 && (
          <p className="kv-note">
            {unused.map((c, i) => (
              <span key={c}>
                {i > 0 && (i === unused.length - 1 ? " and " : ", ")}
                <code>{c}</code>
              </span>
            ))}{" "}
            {unused.length === 1 ? "isn't" : "aren't"} used by any request.
          </p>
        )}
      </>
    );
  }

  return (
    <div className="run-data" ref={zone}>
      {body}
    </div>
  );
}

/** A number field that commits each valid entry at once, clamped, and shows the saved value again on blur. */
function NumberField({
  id,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onCommit,
}: {
  id: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  disabled: boolean;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  // the field follows the value whenever it changes (a valid entry, a data file); adjusted during render,
  // not in an effect, so it never paints a stale value first
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(String(value));
  }
  return (
    <span className="unit-field">
      <input
        id={id}
        className="field"
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft}
        disabled={disabled}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value.trim() === "") return;
          const n = Math.floor(Number(e.target.value));
          if (Number.isFinite(n)) onCommit(Math.min(max, Math.max(min, n)));
        }}
        onBlur={() => setDraft(String(value))}
      />
      <span className="unit">{unit}</span>
    </span>
  );
}

/** How the run behaves. Saved at once; locked while a run goes. */
function RunSettings({
  tab,
  config,
  fileName,
  rows,
  envName,
  locked,
  set,
}: {
  tab: RunnerTab;
  config: ReturnType<typeof withDefaults>;
  fileName: string;
  /** the data file's row count, once read */
  rows: number | undefined;
  envName: string | undefined;
  locked: boolean;
  set: (patch: Partial<RunnerConfig>) => void;
}) {
  const file = !!config.dataFile;
  return (
    <>
      <div className="set-list">
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="rn-it">
              Iterations
            </label>
            <span className="desc">{file ? `Set by ${fileName}: one per row.` : "Runs the whole list this many times."}</span>
          </div>
          <div className="set-ctl">
            <NumberField
              id="rn-it"
              value={file ? (rows ?? config.iterations) : config.iterations}
              min={1}
              max={1000}
              unit="×"
              disabled={file || locked}
              onCommit={(iterations) => set({ iterations })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="rn-delay">
              Delay
            </label>
            <span className="desc">Waits this long between two requests.</span>
          </div>
          <div className="set-ctl">
            <NumberField id="rn-delay" value={config.delayMs} min={0} max={600000} step={100} unit="ms" disabled={locked} onCommit={(delayMs) => set({ delayMs })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="rn-stop">
              Stop on first failure
            </label>
            <span className="desc">Stops at the first failed test or assertion, or a request that can't be sent.</span>
          </div>
          <div className="set-ctl">
            <input
              id="rn-stop"
              className="switch"
              type="checkbox"
              role="switch"
              checked={config.stopOnFailure}
              disabled={locked}
              onChange={(e) => set({ stopOnFailure: e.target.checked })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="rn-keep">
              Keep variable changes
            </label>
            <span className="desc">
              Saves what scripts set during the run, as Send does. {envName ? `Off leaves ${envName} and the collection as they were.` : "Off leaves the collection as it was."}
            </span>
          </div>
          <div className="set-ctl">
            <input
              id="rn-keep"
              className="switch"
              type="checkbox"
              role="switch"
              checked={config.keepVariables}
              disabled={locked}
              onChange={(e) => set({ keepVariables: e.target.checked })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="rn-bodies">
              Keep response bodies
            </label>
            <span className="desc">Lets you open each response after the run. Turn off for long runs.</span>
          </div>
          <div className="set-ctl">
            <input
              id="rn-bodies"
              className="switch"
              type="checkbox"
              role="switch"
              checked={config.keepBodies}
              disabled={locked}
              onChange={(e) => set({ keepBodies: e.target.checked })}
            />
          </div>
        </div>
      </div>
      <p className="k-foot">Kept with {tab.name}. Each folder's runner keeps its own.</p>
    </>
  );
}
