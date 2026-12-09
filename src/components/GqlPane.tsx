import "./GqlPane.css";
import { SchemaDocs, SchemaState } from "./GqlSchemaDocs";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { subscribing, useScope, useStore } from "../store";
import type { GqlDef, GqlSubDef, RequestTab } from "../types";
import { CodeArea } from "./CodeArea";
import { Check, ChevronDown, WandSparkles, WrapText, ico } from "./Icon";
import { defaultGql, formatGraphql, gqlErrors, gqlOperations, pickedOperation } from "../lib/graphql";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { subProtocol, wsAddress } from "../lib/gqlSub";

/**
 * The Query tab of a GraphQL request: the document on the left with its operation picker and Beautify,
 * Variables or the schema's Docs on the right.
 */
export function GqlQueryEditor({ tab }: { tab: RequestTab }) {
  const { layers: varLayers } = useScope(tab.id);
  const update = useStore((s) => s.updateRequest);
  const notify = useStore((s) => s.notify);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const setSettings = useStore((s) => s.setSettings);
  const [side, setSide] = useState<"variables" | "docs">("variables");
  const queryCol = useRef<HTMLDivElement>(null);
  const def = tab.request.gql ?? defaultGql();
  const set = (patch: Partial<GqlDef>) => update(tab.id, { gql: { ...def, ...patch } });
  const ops = useMemo(() => gqlOperations(def.query), [def.query]);
  const picked = pickedOperation(def, ops);
  // the first error's line in the document, while its response (or a refused subscription) is on screen
  const errLine = useMemo(
    () => (tab.response ? gqlErrors(tab.response.body) : (tab.ws?.gql?.errors ?? [])).find((e) => e.line)?.line,
    [tab.response, tab.ws?.gql?.errors],
  );

  // a GraphQL error's "Line n" link opens Query with a line (src/store/paneUi.ts): the caret goes there. Only opens made
  // while this editor is up move it, as with the window event this replaced; `seq` makes the same line count twice
  const opened = useStore((s) => s.paneUi[tab.id]);
  const seen = useRef(opened?.seq);
  useEffect(() => {
    if (!opened || opened.seq === seen.current) return;
    seen.current = opened.seq;
    const line = opened.line;
    if (line === undefined) return;
    // after the Query tab has rendered
    requestAnimationFrame(() => {
      const ta = queryCol.current?.querySelector<HTMLTextAreaElement>("textarea");
      if (!ta) return;
      const text = ta.value;
      let at = 0;
      for (let n = 1; n < line && at !== -1; n++) at = text.indexOf("\n", at) + 1 || -1;
      if (at < 0) at = text.length;
      ta.focus();
      ta.setSelectionRange(at, at);
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
      ta.closest(".code-edit")?.scrollTo({ top: Math.max(0, (line - 4) * lh) });
    });
  }, [opened]);

  const beautify = () => set({ query: formatGraphql(def.query) });
  const beautifyVars = () => {
    try {
      JSON.parse(resolveForCheck(def.variables));
      set({ variables: formatJsonc(def.variables) });
    } catch (e) {
      notify(`Invalid JSON: ${(e as Error).message}`);
    }
  };
  const wrapBtn = (
    <button
      type="button"
      className="icon-btn"
      title={wrap ? "Don't wrap lines" : "Wrap lines"}
      aria-label="Wrap lines"
      aria-pressed={wrap}
      onClick={() => setSettings({ wrapRequestBody: !wrap })}
    >
      <WrapText {...ico} />
    </button>
  );

  return (
    <div className="gql-split">
      <div className="gql-col" ref={queryCol}>
        <div className="gql-head">
          <span className="lbl">Operation</span>
          <OperationPicker ops={ops} picked={picked} locked={subscribing(tab)} onPick={(operation) => set({ operation })} />
        </div>
        <CodeArea
          value={def.query}
          doc={tab.id}
          graphql
          label="Query"
          mark={errLine}
          wrap={wrap}
          onChange={(query) => set({ query })}
          placeholder={"query {\n  viewer { id }\n}"}
          tools={
            <>
              {wrapBtn}
              <button type="button" className="btn btn--quiet" onClick={beautify}>
                <WandSparkles {...ico} />
                Beautify
              </button>
            </>
          }
        />
      </div>

      <div className="gql-col">
        <div className="gql-head">
          <div className="seg" role="group" aria-label="Side panel">
            <button type="button" aria-pressed={side === "variables"} onClick={() => setSide("variables")}>
              Variables
            </button>
            <button type="button" aria-pressed={side === "docs"} onClick={() => setSide("docs")}>
              Docs
            </button>
          </div>
          <SchemaState tab={tab} />
        </div>
        {side === "variables" ? (
          <CodeArea
            value={def.variables}
            doc={tab.id}
            json
            label="Variables"
            vars={varLayers}
            wrap={wrap}
            onChange={(variables) => set({ variables })}
            placeholder={'{\n  "id": "{{customerId}}"\n}'}
            tools={
              <button type="button" className="btn btn--quiet" onClick={beautifyVars}>
                <WandSparkles {...ico} />
                Beautify
              </button>
            }
          />
        ) : (
          <SchemaDocs tab={tab} />
        )}
      </div>
    </div>
  );
}

/** Variables may hold {{name}} outside strings: check the JSON with those as numbers, the way they would not break it. */
const resolveForCheck = (text: string) => stripJsonComments(text).replace(/\{\{[^{}]*\}\}/g, "0");

type Op = ReturnType<typeof gqlOperations>[number];
/** The button an operation runs with: a subscription goes over a WebSocket. */
const via = (o: Op) => (o.kind === "subscription" ? "Subscribe" : "Send");

function OperationPicker({ ops, picked, locked, onPick }: { ops: Op[]; picked?: Op; locked?: boolean; onPick: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const named = ops.filter((o) => o.name);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  if (!picked)
    return (
      <div className="op-wrap">
        <button type="button" className="op-btn op-none" disabled>
          No operation
        </button>
      </div>
    );
  const face = (
    <>
      <span className="kind">{picked.kind}</span>
      {picked.name ? <span className="name">{picked.name}</span> : <span className="anon">anonymous</span>}
    </>
  );
  // a long name ends in "…": the whole one is the tooltip
  const full = `${picked.kind} ${picked.name || "(anonymous)"}`;
  if (ops.length < 2)
    return (
      <div className="op-wrap">
        <button type="button" className="op-btn" disabled title={`${full} · the document holds one operation`}>
          {face}
        </button>
      </div>
    );

  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const all = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
    }
  };
  return (
    <div className="op-wrap" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="op-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={locked}
        title={locked ? "Unsubscribe to pick another operation" : `${full} · the operation ${via(picked)} runs`}
        onClick={() => setOpen(!open)}
      >
        {face}
        {!locked && <ChevronDown {...ico} />}
      </button>
      {open && (
        <div className="menu op-menu" role="menu" aria-label="Operation to run" ref={menu} onKeyDown={onKey}>
          {named.map((o) => (
            <button
              key={`${o.name}:${o.line}`}
              type="button"
              role="menuitemradio"
              aria-checked={o === picked}
              title={o.name}
              onClick={() => {
                onPick(o.name);
                close();
              }}
            >
              {o === picked ? <Check {...ico} /> : <span className="tick-gap" />}
              <span className="kind">{o.kind}</span>
              <span className="name">{o.name}</span>
              <span className="via">{via(o)}</span>
            </button>
          ))}
          {named.length < ops.length && <div className="op-note">Anonymous operations can’t be picked: name them to send one.</div>}
        </div>
      )}
    </div>
  );
}

// ---------- subscriptions ----------

/**
 * The Settings tab's Subscriptions group, while the picked operation is a subscription: the protocol, where
 * subscriptions live, keep-alive and connection_init's payload. Headers and Auth go on the upgrade request.
 */
export function GqlSubSettings({ tab }: { tab: RequestTab }) {
  const { layers: varLayers } = useScope(tab.id);
  const update = useStore((s) => s.updateRequest);
  const notify = useStore((s) => s.notify);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const def = tab.request.gql ?? defaultGql();
  const sub = def.sub ?? {};
  const put = (patch: Partial<GqlSubDef>) => {
    const next: GqlSubDef = { ...sub, ...patch };
    for (const k of Object.keys(next) as (keyof GqlSubDef)[]) if (next[k] === undefined || next[k] === "" || next[k] === 0) delete next[k];
    const { sub: _, ...rest } = def;
    update(tab.id, { gql: Object.keys(next).length ? { ...rest, sub: next } : rest });
  };
  const protocol = subProtocol(def);
  const beautify = () => {
    try {
      JSON.parse(resolveForCheck(sub.payload ?? ""));
      put({ payload: formatJsonc(sub.payload ?? "") });
    } catch (e) {
      notify(`Invalid JSON: ${(e as Error).message}`);
    }
  };
  return (
    <>
      <h3 className="gsub-h">Subscriptions</h3>
      <div className="set-list req-settings">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label">Protocol</span>
            <span className="desc">
              <b>graphql-ws</b> is the current one (subprotocol <code>graphql-transport-ws</code>). Pick <b>Legacy</b> for Apollo&rsquo;s old{" "}
              <code>subscriptions-transport-ws</code> servers.
            </span>
          </div>
          <div className="set-ctl">
            <div className="seg" role="group" aria-label="Protocol">
              <button type="button" aria-pressed={protocol === "graphql-ws"} onClick={() => put({ protocol: undefined })}>
                graphql-ws
              </button>
              <button type="button" aria-pressed={protocol === "legacy"} onClick={() => put({ protocol: "legacy" })}>
                Legacy
              </button>
            </div>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="gs-url">
              Subscription URL
            </label>
            <span className="desc">
              Empty: the request URL with <code>ws://</code> or <code>wss://</code>. Set it when subscriptions live on another host or path.
            </span>
          </div>
          <div className="set-ctl">
            <input
              id="gs-url"
              className="field gsub-url"
              spellCheck={false}
              placeholder={wsAddress(tab.request.url) || "wss://api.example.com/graphql"}
              value={sub.url ?? ""}
              onChange={(e) => put({ url: e.target.value })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="gs-ping">
              Keep-alive ping
            </label>
            <span className="desc">
              {protocol === "legacy" ? (
                "Seconds between WebSocket pings while subscribed; 0 sends none."
              ) : (
                <>
                  Seconds between <code>ping</code> messages while subscribed; 0 sends none. The server&rsquo;s pings are always answered.
                </>
              )}
            </span>
          </div>
          <div className="set-ctl">
            <span className="unit-field">
              <input
                id="gs-ping"
                className="field"
                type="number"
                min={0}
                step={1}
                value={sub.pingSec ?? 0}
                onChange={(e) => put({ pingSec: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
              />
              <span className="unit">s</span>
            </span>
          </div>
        </div>
        <div className="set-item gsub-payload">
          <div className="set-text">
            <span className="set-label">Connection payload</span>
            <span className="desc">
              JSON sent in <code>connection_init</code>. Many servers read auth here instead of from headers. <code>{"{{variables}}"}</code> work. Headers and Auth
              still go on the upgrade request.
            </span>
          </div>
          <CodeArea
            value={sub.payload ?? ""}
            doc={tab.id}
            json
            label="Connection payload"
            vars={varLayers}
            wrap={wrap}
            onChange={(payload) => put({ payload })}
            placeholder={'{\n  "authorization": "Bearer {{accessToken}}"\n}'}
            tools={
              <button type="button" className="btn btn--quiet" onClick={beautify}>
                <WandSparkles {...ico} />
                Beautify
              </button>
            }
          />
        </div>
      </div>
    </>
  );
}
