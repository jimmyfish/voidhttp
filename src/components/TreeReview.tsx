import "./TreeReview.css";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useStore } from "../store";
import type { Collection, Environment, TreeNode } from "../types";
import { Braces, ChevronDown, ChevronRight, Folder, Info, TriangleAlert, ico } from "./Icon";
import type { Analysis } from "../lib/formats";
import { requestsOf, type ImportPlan, type Note, type Source } from "../lib/formats/common";
import { buildOpenApi } from "../lib/formats/openapi";
import { methodLabel } from "../lib/model";
import { plural } from "../lib/text";
import { Check3, FileCard, Frame, NoteText, useTarget } from "./ImportKit";

function Report({ notes }: { notes: Note[] }) {
  if (!notes.length) return null;
  return (
    <div className="xf-report">
      <h4>Changed on the way in</h4>
      <ul>
        {notes.map((n, i) => (
          <li key={i} className={n.level === "info" ? "info" : undefined}>
            {n.level === "info" ? <Info {...ico} /> : <TriangleAlert {...ico} />}
            <span>
              <NoteText text={n.text} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The plan minus what was unticked; folders left empty go too. */
function prune(nodes: TreeNode[], off: Set<string>): TreeNode[] {
  return nodes.flatMap((n): TreeNode[] => {
    if (n.type === "request") return off.has(n.id) ? [] : [n];
    const children = prune(n.children, off);
    return children.length || !n.children.length ? [{ ...n, children }] : [];
  });
}

const withoutExamples = (nodes: TreeNode[]): TreeNode[] =>
  nodes.map((n) => (n.type === "folder" ? { ...n, children: withoutExamples(n.children) } : { ...n, examples: undefined }));

// ---------- review: a tree to tick (Postman, OpenAPI, Insomnia, Bruno, Hoppscotch, voidHTTP, pasted commands) ----------

export function TreeReview({ head, src, analysis, onBack, onClose }: { head: ReactNode; src: Source; analysis: Exclude<Analysis, { kind: "har" }>; onBack: () => void; onClose: () => void }) {
  const s = useStore.getState();
  const [folders, setFolders] = useState<"tags" | "paths">("tags");
  const [examples, setExamples] = useState(true);
  const plan: ImportPlan = useMemo(
    () => (analysis.kind === "openapi" ? buildOpenApi(analysis.spec, { folders, examples: true }) : analysis.plan),
    [analysis, folders],
  );
  const [off, setOff] = useState<Set<string>>(new Set());
  const [closed, setClosed] = useState<Set<string>>(new Set());
  useEffect(() => setOff(new Set()), [plan]);
  const single = plan.collections.length === 1 ? plan.collections[0] : null;
  const [name, setName] = useState(single?.name ?? "");
  useEffect(() => setName(single?.name ?? ""), [single?.name]);
  const { rows: targetRows, resolveTarget } = useTarget();

  const all = plan.collections.flatMap((c) => requestsOf(c.children));
  const picked = all.filter((r) => !off.has(r.id)).length;
  const envsPicked = plan.environments.filter((e) => !off.has(e.id));
  const exampleCount = all.reduce((n, r) => n + (r.examples?.length ?? 0), 0);
  const baseUrl = single?.variables.find((v) => v.key === "baseUrl")?.value;

  const stateOf = (nodes: TreeNode[]): "on" | "off" | "some" => {
    const reqs = requestsOf(nodes);
    const n = reqs.filter((r) => !off.has(r.id)).length;
    return n === 0 ? "off" : n === reqs.length ? "on" : "some";
  };
  const toggle = (ids: string[], on: boolean) =>
    setOff((prev) => {
      const next = new Set(prev);
      for (const id of ids) on ? next.delete(id) : next.add(id);
      return next;
    });
  const toggleNodes = (nodes: TreeNode[]) => {
    const ids = requestsOf(nodes).map((r) => r.id);
    toggle(ids, stateOf(nodes) !== "on");
  };
  const flip = (id: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const renderNodes = (nodes: TreeNode[], depth: number): ReactNode[] =>
    nodes.flatMap((n) => {
      const indent = { "--indent": `${depth * 24}px` } as React.CSSProperties;
      if (n.type === "folder") {
        const open = !closed.has(n.id);
        const st = stateOf(n.children);
        return [
          <div key={n.id} className={`row${st === "off" ? " off" : ""}`} style={indent}>
            <Check3 state={st} onChange={() => toggleNodes(n.children)} label={`Include ${n.name}`} />
            <button type="button" className="row-main" aria-expanded={open} onClick={() => flip(n.id)}>
              {open ? <ChevronDown {...ico} className="ico caret" /> : <ChevronRight {...ico} className="ico caret" />}
              <Folder {...ico} className="ico folder" />
              <span className="name">{n.name}</span>
              <span className="count">({requestsOf(n.children).length})</span>
            </button>
          </div>,
          ...(open ? renderNodes(n.children, depth + 1) : []),
        ];
      }
      const on = !off.has(n.id);
      const from = n.examples?.length ? `${plural(n.examples.length, "example")}` : (plan.tags?.[n.id] ?? "");
      return [
        <label key={n.id} className={`row${on ? "" : " off"}`} style={{ "--indent": `${depth * 24 + 24}px` } as React.CSSProperties}>
          <input type="checkbox" className="xf-check" checked={on} onChange={() => toggle([n.id], !on)} />
          <span className={`m m-${n.method.toUpperCase()}`}>{methodLabel(n.method)}</span>
          <span className="name">{n.name}</span>
          {from && <span className="from">{from}</span>}
        </label>,
      ];
    });

  const submit = () => {
    const collections: Collection[] = plan.collections
      .map((c) => ({ ...c, name: single && name.trim() ? name.trim() : c.name, children: prune(examples ? c.children : withoutExamples(c.children), off) }))
      .filter((c) => c.children.length || !requestsOf(plan.collections.find((p) => p.id === c.id)!.children).length);
    const environments: Environment[] = envsPicked;
    if (!collections.length && !environments.length) return;
    const projectId = resolveTarget();
    const n = collections.reduce((m, c) => m + requestsOf(c.children).length, 0);
    const what = collections.length
      ? `${plural(n, "request")} into “${collections.length === 1 ? collections[0].name : `${collections.length} collections`}”`
      : environments.length === 1
        ? `environment “${environments[0].name}”`
        : `${environments.length} environments`;
    const changed = plan.notes.filter((x) => x.level === "warn").length;
    s.applyImport(projectId, collections, environments, `Imported ${what}${changed ? ` · ${changed} changed on the way in` : ""}`);
    onClose();
  };

  const nothing = picked === 0 && envsPicked.length === 0;
  return (
    <Frame wide>
      {head}
      <div className="xf-body">
        <FileCard src={src} label={plan.label} detail={plan.detail} onBack={onBack} />
        <div className="xf-cols">
          <div className="xf-pick">
            <div className="xf-pick-head">
              {all.length ? "Requests" : "Environments"}
              <span className="dim">
                {all.length ? `${picked} of ${all.length}` : `${envsPicked.length} of ${plan.environments.length}`}
              </span>
              <button
                type="button"
                className="link"
                onClick={() => setOff(off.size ? new Set() : new Set([...all.map((r) => r.id), ...plan.environments.map((e) => e.id)]))}
              >
                {off.size ? "Select all" : "Select none"}
              </button>
            </div>
            <div className="xf-tree">
              {plan.collections.map((c) =>
                plan.collections.length > 1 ? (
                  <div key={c.id}>
                    <div className={`row collection${stateOf(c.children) === "off" ? " off" : ""}`}>
                      <Check3 state={stateOf(c.children)} onChange={() => toggleNodes(c.children)} label={`Include ${c.name}`} />
                      <span className="name">{c.name}</span>
                      <span className="count">({requestsOf(c.children).length})</span>
                    </div>
                    {renderNodes(c.children, 1)}
                  </div>
                ) : (
                  <div key={c.id}>{renderNodes(c.children, 0)}</div>
                ),
              )}
              {plan.environments.map((e) => {
                const on = !off.has(e.id);
                return (
                  <label key={e.id} className={`row${on ? "" : " off"}`}>
                    <input type="checkbox" className="xf-check" checked={on} onChange={() => toggle([e.id], !on)} />
                    <Braces {...ico} className="ico folder" />
                    <span className="name">{e.name}</span>
                    <span className="from">{plural(e.variables.length, "variable")}</span>
                  </label>
                );
              })}
              {!all.length && !plan.environments.length && <p className="xf-hint xf-empty">Nothing to import in this file.</p>}
            </div>
          </div>
          <div>
            <div className="set-list xf-opts">
              {targetRows}
              {single && (
                <div className="set-item stack">
                  <label className="set-label" htmlFor="xf-name">
                    Collection name
                  </label>
                  <input id="xf-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
              )}
              {analysis.kind === "openapi" && (
                <div className="set-item">
                  <div className="set-text">
                    <span className="set-label">Folders from</span>
                  </div>
                  <div className="seg" role="group" aria-label="Folders from">
                    <button type="button" aria-pressed={folders === "tags"} onClick={() => setFolders("tags")}>
                      Tags
                    </button>
                    <button type="button" aria-pressed={folders === "paths"} onClick={() => setFolders("paths")}>
                      Paths
                    </button>
                  </div>
                </div>
              )}
              {analysis.kind === "openapi" && baseUrl !== undefined && (
                <div className="set-item">
                  <div className="set-text">
                    <span className="set-label">Base URL</span>
                    <span className="desc">
                      <code>{"{{baseUrl}}"}</code> = <code>{baseUrl || "(empty)"}</code>
                    </span>
                  </div>
                </div>
              )}
              {exampleCount > 0 && (
                <div className="set-item">
                  <div className="set-text">
                    <label className="set-label" htmlFor="xf-ex">
                      Response examples
                    </label>
                    <span className="desc">{plural(exampleCount, "found")}, saved under their request</span>
                  </div>
                  <input id="xf-ex" type="checkbox" className="switch" checked={examples} onChange={(e) => setExamples(e.target.checked)} />
                </div>
              )}
            </div>
            <Report notes={plan.notes} />
          </div>
        </div>
      </div>
      <div className="xf-foot">
        <span className="note">{src.files ? "Read only. Nothing in the folder is changed." : "Nothing is saved until you import."}</span>
        <button type="button" className="btn" onClick={onBack}>
          Back
        </button>
        <button type="button" className="btn btn--primary" disabled={nothing} onClick={submit}>
          {all.length ? `Import ${plural(picked, "request")}` : "Import"}
        </button>
      </div>
    </Frame>
  );
}
