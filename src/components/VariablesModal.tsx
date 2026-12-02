import "./VariablesModal.css";
import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import type { Environment, KV } from "../types";
import { kv, uid } from "../lib/model";
import { Shell } from "./Shell";
import { KVEditor } from "./KVEditor";
import { Ban, Braces, Check, CopyPlus, Ellipsis, Globe, Plus, Trash2, ico } from "./Icon";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { CodeArea } from "./CodeArea";
import { formatVars, parseVars, type VarsFormat } from "../lib/varsFormat";
import { APP_GLOBALS_ID, GLOBALS_ID } from "../lib/vars";
import { TAG_COLORS, envStyle, tagName, type TagColor } from "../lib/tags";

/**
 * The project's globals, environments and collection variables, then (at the bottom: they are the ones overridden)
 * the globals and environments every project shares. Edited on a local draft and committed on Save.
 * Opened from Home, only the part for all projects.
 */
export function VariablesModal({ onClose, select, addVar }: { onClose: () => void; select?: string; addVar?: string }) {
  const s = useStore.getState();
  const home = s.view === "home" || !s.currentProjectId;
  const projectName = s.projects.find((p) => p.id === s.currentProjectId)?.name;
  // the draft rows of every scope, keyed by its id: the project's and the shared globals, each collection, each environment
  const [drafts, setDrafts] = useState<Record<string, KV[]>>(() => {
    const all: Record<string, KV[]> = {
      [GLOBALS_ID]: structuredClone(s.globals),
      [APP_GLOBALS_ID]: structuredClone(s.appGlobals),
      ...Object.fromEntries(s.collections.map((c) => [c.id, structuredClone(c.variables)])),
      ...Object.fromEntries([...s.environments, ...s.appEnvironments].map((e) => [e.id, structuredClone(e.variables)])),
    };
    // a variable added from the address bar lands in the draft, so Cancel drops it
    if (addVar && select && all[select]) all[select] = [...all[select], kv(addVar)];
    return all;
  });
  // the environment lists: order, name and colour. Their `variables` are placeholders (the rows are in `drafts`),
  // kept so a saved environment keeps its key order
  const [envs, setEnvs] = useState<Environment[]>(() => s.environments.map((e) => ({ ...e, variables: [] })));
  const [appEnvs, setAppEnvs] = useState<Environment[]>(() => s.appEnvironments.map((e) => ({ ...e, variables: [] })));
  const [sel, setSel] = useState<string>(() =>
    home
      ? select && (select === APP_GLOBALS_ID || appEnvs.some((e) => e.id === select))
        ? select
        : APP_GLOBALS_ID
      : (select ?? s.activeEnvironmentId ?? envs[0]?.id ?? s.collections[0]?.id ?? GLOBALS_ID),
  );
  const [format, setFormat] = useState<VarsFormat>(s.settings.variablesFormat ?? "table");
  const wrap = useStore((st) => st.settings.wrapVariables ?? false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const appEnv = appEnvs.find((e) => e.id === sel);
  const env = (!home && envs.find((e) => e.id === sel)) || appEnv;
  const col = home ? undefined : s.collections.find((c) => c.id === sel);
  const glob = !home && sel === GLOBALS_ID;
  const appGlob = sel === APP_GLOBALS_ID;
  const shown = !!(env || col || glob || appGlob);
  const rows = (shown && drafts[sel]) || [];
  /** the environment list `env` belongs to, and its setter */
  const [list, setList] = appEnv ? [appEnvs, setAppEnvs] : [envs, setEnvs];
  const setRows = (v: KV[]) => shown && setDrafts({ ...drafts, [sel]: v });

  // the text is written from the rows when the selection or the format changes, never while typing
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  useEffect(() => {
    if (format !== "table") setText(formatVars(format, rowsRef.current));
    setError(null);
  }, [sel, format]);

  const onText = (t: string) => {
    setText(t);
    try {
      setRows(parseVars(format, t, rows));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const pickFormat = (f: VarsFormat) => {
    if (error) return; // fix the text first, so nothing typed is lost
    setFormat(f);
    s.setSettings({ variablesFormat: f });
  };

  // the same actions for the project's environments and for those every project shares
  const envActions = (all: Environment[], setAll: (e: Environment[]) => void, fallback: string) => ({
    add: () => {
      const e: Environment = { id: uid(), name: `Environment ${envs.length + appEnvs.length + 1}`, variables: [] };
      setAll([...all, e]);
      setDrafts({ ...drafts, [e.id]: [] });
      setSel(e.id);
    },
    duplicate: (id: string) => {
      const i = all.findIndex((e) => e.id === id);
      const src = all[i];
      const copy: Environment = { id: uid(), name: `${src.name} copy`, color: src.color, variables: [] };
      setAll([...all.slice(0, i + 1), copy, ...all.slice(i + 1)]);
      setDrafts({ ...drafts, [copy.id]: (drafts[id] ?? []).map((v) => ({ ...v, id: uid() })) });
      setSel(copy.id);
    },
    remove: (id: string) => {
      const i = all.findIndex((e) => e.id === id);
      const rest = all.filter((e) => e.id !== id);
      setAll(rest);
      if (sel === id) setSel(rest[Math.min(i, rest.length - 1)]?.id ?? fallback);
    },
  });
  const own = envActions(envs, setEnvs, s.collections[0]?.id ?? GLOBALS_ID);
  const shared = envActions(appEnvs, setAppEnvs, APP_GLOBALS_ID);

  const save = () => {
    // each environment gets its draft rows back in its `variables` slot
    const withRows = (list: Environment[]) => list.map((e) => ({ ...e, variables: drafts[e.id] ?? [] }));
    const globals = drafts[GLOBALS_ID];
    const appGlobals = drafts[APP_GLOBALS_ID];
    const appEnvironments = withRows(appEnvs);
    if (!home) {
      s.setEnvironments(withRows(envs));
      if (globals !== s.globals) s.setGlobals(globals);
      for (const c of s.collections) if (drafts[c.id] !== c.variables) s.updateCollection(c.id, { variables: drafts[c.id] });
    }
    if (appGlobals !== s.appGlobals || appEnvironments !== s.appEnvironments) s.setAppVariables(appGlobals, appEnvironments);
    onClose();
  };

  const editor =
    format === "table" ? (
      <KVEditor rows={rows} nameLabel="Variable" addLabel="Add a variable" onChange={setRows} />
    ) : (
      <>
        <div className="vars-code">
          <CodeArea
            value={text}
            onChange={onText}
            json={format === "json"}
            env={format === "env"}
            label={format === "json" ? "Variables as JSON" : "Variables as .env"}
            placeholder={format === "json" ? '{\n  "baseUrl": "https://api.example.com"\n}' : "baseUrl=https://api.example.com"}
            wrap={wrap}
          />
        </div>
        {error && (
          <p className="vars-error" role="alert">
            {error}
          </p>
        )}
      </>
    );

  return (
    <Shell title="Variables" sub={home ? "All projects" : projectName} icon={<Braces {...ico} />} onClose={onClose} wide>
      <div className="sh-body">
        <div className="vars">
          <ul>
            {!home && (
              <>
                <li className="scope">{projectName}</li>
                <li>
                  <button type="button" aria-current={glob} onClick={() => !error && setSel(GLOBALS_ID)}>
                    Globals
                  </button>
                </li>
                <li className="group">
                  Environments
                  <button type="button" className="icon-btn" title="Add environment" aria-label="Add environment" onClick={own.add}>
                    <Plus {...ico} />
                  </button>
                </li>
                {envs.map((e) => (
                  <EnvItem
                    key={e.id}
                    env={e}
                    current={sel === e.id}
                    onSelect={() => !error && setSel(e.id)}
                    onDuplicate={() => own.duplicate(e.id)}
                    onDelete={() => own.remove(e.id)}
                  />
                ))}
                {s.collections.length > 0 && <li className="group">Collection variables</li>}
                {s.collections.map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-current={sel === c.id} onClick={() => !error && setSel(c.id)}>
                      {c.name}
                    </button>
                  </li>
                ))}
              </>
            )}
            {/* last: whatever a project sets overrides these */}
            <li className="scope scope--app">
              <Globe {...ico} />
              All projects
            </li>
            <li>
              <button type="button" aria-current={appGlob} onClick={() => !error && setSel(APP_GLOBALS_ID)}>
                Globals
              </button>
            </li>
            <li className="group">
              Environments
              <button type="button" className="icon-btn" title="Add an environment for all projects" aria-label="Add an environment for all projects" onClick={shared.add}>
                <Plus {...ico} />
              </button>
            </li>
            {appEnvs.map((e) => (
              <EnvItem
                key={e.id}
                env={e}
                current={sel === e.id}
                onSelect={() => !error && setSel(e.id)}
                onDuplicate={() => shared.duplicate(e.id)}
                onDelete={() => shared.remove(e.id)}
              />
            ))}
          </ul>
          <div className="vars-body">
            {shown && (
              <>
                {env ? (
                  <>
                    <div className="env-head">
                      <input
                        className="field"
                        aria-label="Environment name"
                        value={env.name}
                        onChange={(ev) => setList(list.map((x) => (x.id === env.id ? { ...x, name: ev.target.value } : x)))}
                      />
                      <EnvColor value={env.color} onChange={(color) => setList(list.map((x) => (x.id === env.id ? { ...x, color } : x)))} />
                    </div>
                    {appEnv && (
                      <p className="muted">
                        <span className="vars-scope">
                          <Globe {...ico} />
                          All projects
                        </span>{" "}
                        Every project can pick <b>{env.name || "it"}</b> in its environment picker. Used only while it is picked, like any environment.
                      </p>
                    )}
                  </>
                ) : appGlob ? (
                  <p className="muted">
                    <span className="vars-scope">
                      <Globe {...ico} />
                      All projects
                    </span>{" "}
                    Used by every request in every project. A project's globals, collection variables and environments override these.
                  </p>
                ) : col ? (
                  <p className="muted">
                    Used by requests saved in <b>{col.name}</b>. Environment values override these.
                  </p>
                ) : (
                  <p className="muted">
                    Used by every request in <b>{projectName}</b>. Collection variables and environments override these; these override the globals for all projects.
                  </p>
                )}
                <div className="vars-tools">
                  <div className="seg" role="group" aria-label="Format">
                    {(["table", "json", "env"] as VarsFormat[]).map((f) => (
                      <button key={f} type="button" aria-pressed={format === f} disabled={!!error && format !== f} onClick={() => pickFormat(f)}>
                        {f === "table" ? "Table" : f === "json" ? "JSON" : ".env"}
                      </button>
                    ))}
                  </div>
                  {format === "json" && rows.some((r) => !r.enabled && r.key) && <span className="vars-hint">Disabled variables are kept, not shown</span>}
                  {format === "env" && <span className="vars-hint">Lines starting with # are disabled</span>}
                  {format !== "table" && (
                    <label className="vars-wrap">
                      <input type="checkbox" className="xf-check" checked={wrap} onChange={(e) => s.setSettings({ wrapVariables: e.target.checked })} />
                      Wrap lines
                    </label>
                  )}
                </div>
                {editor}
                {glob && (
                  <p className="kv-note">
                    Scripts read and write these with <code>pm.globals</code>.
                  </p>
                )}
              </>
            )}
            {!shown && (
              <div className="empty">
                <strong>No environments yet</strong>
                <span>Add one to store variables like {"{{baseUrl}}"}.</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <footer className="sh-foot">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" disabled={!!error} title={error ? "Fix the variables text first" : undefined} onClick={save}>
          <Check {...ico} />
          Save
        </button>
      </footer>
    </Shell>
  );
}

/** One environment in the Variables list, with its "…" menu (Duplicate, Delete). */
/** [ name ][ o ]: the colour button beside an environment's name, opening a popover of the tag colours. */
function EnvColor({ value, onChange }: { value?: TagColor; onChange: (c: TagColor | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close the popover, not the dialog
      setOpen(false);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  const pick = (c: TagColor | undefined) => {
    onChange(c);
    setOpen(false);
  };
  return (
    <div className="env-color" ref={wrap}>
      <button
        type="button"
        className="env-color-btn"
        title="Colour"
        aria-label={`Environment colour: ${tagName(value) ?? "none"}`}
        aria-haspopup="true"
        aria-expanded={open}
        style={envStyle(value)}
        onClick={() => setOpen(!open)}
      >
        {value ? <span className="env-dot" aria-hidden="true" /> : <Ban {...ico} className="ico env-none-ico" />}
      </button>
      {open && (
        <div className="env-color-pop" role="radiogroup" aria-label="Environment colour">
          {TAG_COLORS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="env-swatch"
              role="radio"
              aria-checked={value === t.id}
              aria-label={t.name}
              title={t.name}
              style={envStyle(t.id)}
              onClick={() => pick(t.id)}
            />
          ))}
          <button type="button" className="link" onClick={() => pick(undefined)}>
            No colour
          </button>
        </div>
      )}
    </div>
  );
}

function EnvItem({
  env,
  current,
  onSelect,
  onDuplicate,
  onDelete,
}: {
  env: Pick<Environment, "name" | "color">;
  current: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuState>(false);
  const items: MenuItem[] = [
    { label: "Duplicate", icon: <CopyPlus {...ico} />, run: onDuplicate },
    "sep",
    { label: "Delete", icon: <Trash2 {...ico} />, run: onDelete, danger: true },
  ];
  return (
    <li className={`env-item${menu ? " menu-open" : ""}`} onContextMenu={openAtPointer(setMenu)}>
      <button type="button" aria-current={current} title={env.name} onClick={onSelect}>
        {env.color && <span className="env-dot" aria-hidden="true" style={envStyle(env.color)} />}
        {env.name}
      </button>
      <button
        ref={moreRef}
        type="button"
        className="icon-btn row-more"
        title="More actions"
        aria-label={`More actions for ${env.name}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis {...ico} />
      </button>
      {menu && <RowMenu anchor={moreRef} label={`${env.name} actions`} items={items} onClose={() => setMenu(false)} at={menu} />}
    </li>
  );
}
