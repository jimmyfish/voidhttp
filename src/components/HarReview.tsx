import "./HarReview.css";
import { useState, type ReactNode } from "react";
import { useStore } from "../store";
import { Check, Search, ico } from "./Icon";
import type { Source } from "../lib/formats/common";
import { defaultPick, harPlan, type HarFile, type HarOptions } from "../lib/formats/har";
import { formatBytes, methodLabel } from "../lib/model";
import { plural } from "../lib/text";
import { Check3, FileCard, Frame, useTarget } from "./ImportKit";

// ---------- review: captured calls to pick (HAR) ----------

export function HarReview({ head, src, har, onBack, onClose }: { head: ReactNode; src: Source; har: HarFile; onBack: () => void; onClose: () => void }) {
  const s = useStore.getState();
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState("");
  const [hosts, setHosts] = useState(() => new Set(har.defaultHosts));
  const [picked, setPicked] = useState(() => defaultPick(har));
  const [opts, setOpts] = useState<HarOptions>({ strip: true, hostVars: true, examples: true, folders: "host" });
  const { rows: targetRows, projectName, resolveTarget } = useTarget();
  const name = src.name.replace(/\.har$/i, "") || "Captured requests";

  const visible = har.rows.filter((r) => hosts.has(r.host) && (showAll || r.api) && (!filter || r.url.toLowerCase().includes(filter.toLowerCase())));
  const chosen = new Set(visible.filter((r) => picked.has(r.id)).map((r) => r.id));
  const allState = chosen.size === 0 ? "off" : chosen.size === visible.length ? "on" : "some";

  const setPick = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const id of ids) on ? next.add(id) : next.delete(id);
      return next;
    });
  const toggleHost = (h: string) => {
    const on = !hosts.has(h);
    setHosts((prev) => {
      const next = new Set(prev);
      on ? next.add(h) : next.delete(h);
      return next;
    });
    // switching a host on picks its API calls, the same way the first view does
    if (on) setPick(har.rows.filter((r) => r.host === h && r.api && !r.dupOf && !r.preflight).map((r) => r.id), true);
  };
  const opt = <K extends keyof HarOptions>(k: K, v: HarOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));

  const submit = () => {
    if (!chosen.size) return;
    const plan = harPlan(har, chosen, name, opts);
    const projectId = resolveTarget();
    s.applyImport(projectId, plan.collections, [], `Imported ${plural(chosen.size, "request")} into “${name}”`);
    onClose();
  };

  return (
    <Frame wide>
      {head}
      <div className="xf-body">
        <FileCard src={src} label={har.label} detail={har.detail} onBack={onBack} />
        <div className="xf-tools">
          <div className="seg" role="group" aria-label="Show">
            <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)}>
              Fetch / XHR
            </button>
            <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)}>
              All
            </button>
          </div>
          <div className="search">
            <Search {...ico} />
            <input className="field" placeholder="Filter by URL" aria-label="Filter by URL" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
        </div>
        <div className="xf-hosts" role="group" aria-label="Hosts">
          {har.hosts.map((h) => (
            <button key={h.host} type="button" className="xf-host" aria-pressed={hosts.has(h.host)} onClick={() => toggleHost(h.host)}>
              <Check {...ico} />
              {h.host || "(no host)"} <span className="n">{h.count}</span>
            </button>
          ))}
        </div>
        <div className="xf-scroll">
          <table className="xf-table">
            <thead>
              <tr>
                <th className="c-check">
                  <Check3 state={allState} label="Select all" onChange={() => setPick(visible.map((r) => r.id), allState !== "on")} />
                </th>
                <th className="c-m">Method</th>
                <th className="c-st">Status</th>
                <th>URL</th>
                <th className="c-num">Size</th>
                <th className="c-num">Time</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const on = picked.has(r.id);
                return (
                  <tr key={r.id} className={on ? undefined : "off"} onClick={(e) => (e.target as HTMLElement).tagName !== "INPUT" && setPick([r.id], !on)}>
                    <td className="c-check">
                      <input type="checkbox" className="xf-check" checked={on} aria-label={`Include ${r.method} ${r.url}`} onChange={() => setPick([r.id], !on)} />
                    </td>
                    <td>
                      <span className={`m m-${r.method}`}>{methodLabel(r.method)}</span>
                    </td>
                    <td>
                      <span className={`st st-${String(r.status)[0]}`}>{r.status || "—"}</span>
                    </td>
                    <td className="url" title={r.url}>
                      <span className="host">{r.host}</span>
                      {r.rest}
                      {r.dupOf && <span className="xf-tag">repeat</span>}
                      {r.preflight && <span className="xf-tag">CORS preflight</span>}
                    </td>
                    <td className="c-num">{formatBytes(r.size)}</td>
                    <td className="c-num">{r.time} ms</td>
                  </tr>
                );
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={6} className="xf-none">
                    No calls match. Switch on a host above, or show All.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="set-list xf-opts xf-har-opts">
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="xf-strip">
                Strip cookies and tokens
              </label>
              <span className="desc">
                <code>Cookie</code>, <code>Authorization</code> and <code>Set-Cookie</code> are left out
              </span>
            </div>
            <input id="xf-strip" type="checkbox" className="switch" checked={opts.strip} onChange={(e) => opt("strip", e.target.checked)} />
          </div>
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="xf-hv">
                Hosts as variables
              </label>
              <span className="desc">
                <code>{"{{baseUrl}}"}</code> for the most used host
              </span>
            </div>
            <input id="xf-hv" type="checkbox" className="switch" checked={opts.hostVars} onChange={(e) => opt("hostVars", e.target.checked)} />
          </div>
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="xf-hex">
                Responses as examples
              </label>
              <span className="desc">Masked like a saved example</span>
            </div>
            <input id="xf-hex" type="checkbox" className="switch" checked={opts.examples} onChange={(e) => opt("examples", e.target.checked)} />
          </div>
          <div className="set-item">
            <div className="set-text">
              <span className="set-label">Folders</span>
            </div>
            <div className="seg" role="group" aria-label="Folders">
              {(["host", "path", "none"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={opts.folders === f} onClick={() => opt("folders", f)}>
                  {f === "host" ? "By host" : f === "path" ? "By path" : "None"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="set-list xf-opts xf-opts-full">{targetRows}</div>
      </div>
      <div className="xf-foot">
        <span className="note">
          {chosen.size} of {har.rows.length} selected · into {projectName}, as “{name}”
        </span>
        <button type="button" className="btn" onClick={onBack}>
          Back
        </button>
        <button type="button" className="btn btn--primary" disabled={!chosen.size} onClick={submit}>
          Import {plural(chosen.size, "request")}
        </button>
      </div>
    </Frame>
  );
}
