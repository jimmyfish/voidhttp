import "./GqlSchemaDocs.css";
import { useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useScope, useStore } from "../store";
import type { RequestTab } from "../types";
import { ChevronRight, Network, RefreshCw, Search, ShieldOff, ico, icoLg } from "./Icon";
import { isBuiltinType, namedType, typeParts, type GqlField, type GqlInputValue, type GqlSchema, type GqlType, type GqlTypeRef } from "../lib/graphql";
import { fetchGqlSchema, gqlSchemaKey, loadGqlSchemaFile, useGqlSchema, type GqlSchemaState } from "../lib/gqlSchema";
import { resolve } from "../lib/vars";
import { baseName, readTextFile } from "../lib/files";
import { ago } from "../lib/time";

/** The schema key and fetch for this tab: the endpoint with variables resolved, the request's own headers and auth. */
function useTabSchema(tab: RequestTab) {
  const scopeFor = useStore((s) => s.scopeFor);
  // re-renders when the variables change: the endpoint may be a variable
  const { scope } = useScope(tab.id);
  const settings = useStore((s) => s.settings);
  const key = gqlSchemaKey(resolve(tab.request.url, scope));
  const state = useGqlSchema(key);
  const fetchNow = async () => {
    if (!tab.request.url.trim()) return;
    const st = useStore.getState();
    // introspection goes out with the request's auth, OAuth 2.0 and JWT included
    let req;
    try {
      req = await st.authorize(tab.id, st.effectiveRequest(tab.id));
    } catch (e) {
      return st.notify((e as Error).message);
    }
    return fetchGqlSchema(req, scopeFor(tab.id), settings);
  };
  const loadFile = async () => {
    const picked = await open({ multiple: false, filters: [{ name: "Introspection JSON", extensions: ["json"] }] });
    if (typeof picked !== "string") return;
    try {
      loadGqlSchemaFile(key, baseName(picked), await readTextFile(picked));
    } catch (e) {
      useStore.getState().notify(String(e));
    }
  };
  return { key, state, fetchNow, loadFile };
}

export function SchemaState({ tab }: { tab: RequestTab }) {
  const { state, fetchNow } = useTabSchema(tab);
  const refresh = (
    <button type="button" className="icon-btn" title="Fetch the schema again" aria-label="Fetch the schema again" onClick={fetchNow} disabled={state?.loading}>
      <RefreshCw {...ico} />
    </button>
  );
  if (state?.loading)
    return (
      <span className="schema-state push" role="status">
        <span className="dot" aria-hidden="true" />
        Fetching schema…
      </span>
    );
  if (state?.schema)
    return (
      <span className="schema-state push">
        <span className="dot" aria-hidden="true" />
        {typeof state.from === "object" ? `Schema · ${state.from.file}` : `Schema · ${ago(state.loadedAt ?? Date.now())}`}
        {refresh}
      </span>
    );
  if (state?.error)
    return (
      <span className="schema-state fail push" title={state.error}>
        <span className="dot" aria-hidden="true" />
        {state.refused ? "Introspection refused" : "Schema failed"}
        {refresh}
      </span>
    );
  return (
    <span className="schema-state none push">
      <span className="dot" aria-hidden="true" />
      No schema
    </span>
  );
}

export function SchemaDocs({ tab }: { tab: RequestTab }) {
  const { state, fetchNow, loadFile } = useTabSchema(tab);
  if (state?.schema) return <DocsBrowser schema={state.schema} />;
  return <SchemaEmpty state={state} url={tab.request.url} onFetch={fetchNow} onFile={loadFile} />;
}

function SchemaEmpty({ state, url, onFetch, onFile }: { state?: GqlSchemaState; url: string; onFetch: () => void; onFile: () => void }) {
  const fileLink = (
    <button type="button" className="link" onClick={onFile}>
      Load an introspection JSON file
    </button>
  );
  if (state?.loading)
    return (
      <div className="gdoc">
        <div className="empty" role="status">
          <div className="spinner" />
          <span>Fetching the schema…</span>
        </div>
      </div>
    );
  if (state?.error)
    return (
      <div className="gdoc">
        <div className="empty fail" role="alert">
          <ShieldOff {...icoLg} />
          <strong>{state.refused ? "The server refused introspection" : "Couldn’t fetch the schema"}</strong>
          <span>
            <code>{state.error}</code>
            {state.refused && ". Production servers often turn it off; queries still send."}
          </span>
          <button type="button" className="btn" onClick={onFetch}>
            <RefreshCw {...ico} />
            Try again
          </button>
          {fileLink}
        </div>
      </div>
    );
  return (
    <div className="gdoc">
      <div className="empty">
        <Network {...icoLg} />
        <strong>No schema yet</strong>
        <span>
          {url.trim() ? (
            <>
              Ask <code>{url}</code> for its schema with an introspection query. Headers and Auth from this request go along.
            </>
          ) : (
            "Enter the endpoint’s URL, then fetch its schema with an introspection query."
          )}
        </span>
        <button type="button" className="btn btn--primary" onClick={onFetch} disabled={!url.trim()}>
          <RefreshCw {...ico} />
          Fetch schema
        </button>
        {fileLink}
      </div>
    </div>
  );
}

/** At most this many search hits and "used by" chips: a big schema has thousands of fields. */
const MAX_HITS = 100;
const MAX_USED_BY = 12;

function DocsBrowser({ schema }: { schema: GqlSchema }) {
  // the types opened, root first; empty is the schema's front page
  const [trail, setTrail] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const openType = (name: string) => {
    if (!schema.types.has(name)) return;
    setQ("");
    setTrail((t) => (t[t.length - 1] === name ? t : [...t, name]));
    body.current?.scrollTo({ top: 0 });
  };
  // a schema fetched again may no longer have a type on the trail
  const here = trail.length ? schema.types.get(trail[trail.length - 1]) : undefined;

  return (
    <div className="gdoc">
      <div className="search">
        <Search {...ico} />
        <input className="field" placeholder="Search types and fields" aria-label="Search the schema" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {trail.length > 0 && !q && (
        <nav className="gdoc-crumbs" aria-label="Schema path">
          <button type="button" onClick={() => setTrail([])}>
            Schema
          </button>
          {trail.map((name, i) => (
            <span key={`${name}:${i}`} className="crumb">
              <ChevronRight {...ico} />
              {i === trail.length - 1 ? (
                <span className="here">{name}</span>
              ) : (
                <button type="button" onClick={() => setTrail(trail.slice(0, i + 1))}>
                  {name}
                </button>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="gdoc-body" ref={body}>
        {q.trim() ? <SearchHits schema={schema} q={q.trim()} onOpen={openType} /> : here ? <TypeDoc schema={schema} type={here} onOpen={openType} /> : <RootDoc schema={schema} onOpen={openType} />}
      </div>
    </div>
  );
}

function RootDoc({ schema, onOpen }: { schema: GqlSchema; onOpen: (name: string) => void }) {
  const roots = (
    [
      ["query", schema.queryType],
      ["mutation", schema.mutationType],
      ["subscription", schema.subscriptionType],
    ] as const
  ).filter((r): r is readonly ["query" | "mutation" | "subscription", string] => !!r[1]);
  const query = schema.queryType ? schema.types.get(schema.queryType) : undefined;
  const others = [...schema.types.values()]
    .filter((t) => !isBuiltinType(t.name) && !roots.some((r) => r[1] === t.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <div className="gdoc-grp">Root types</div>
      {roots.map(([kind, name]) => (
        <button key={kind} type="button" className="gdoc-row" onClick={() => onOpen(name)}>
          <span className="f">{kind}</span>
          <span className="p">: </span>
          <span className="t">{name}</span>
          <span className="d">{fieldCount(schema.types.get(name))}</span>
        </button>
      ))}
      {query?.fields?.length ? (
        <>
          <div className="gdoc-grp">{query.name}</div>
          {query.fields.map((f) => (
            <FieldRow key={f.name} field={f} onOpen={onOpen} />
          ))}
        </>
      ) : null}
      {others.length > 0 && (
        <>
          <div className="gdoc-grp">All types</div>
          {others.map((t) => (
            <button key={t.name} type="button" className="gdoc-row" onClick={() => onOpen(t.name)}>
              <span className="t">{t.name}</span>
              <span className="gdoc-kind">{kindLabel(t.kind)}</span>
            </button>
          ))}
        </>
      )}
    </>
  );
}

const fieldCount = (t?: GqlType) => {
  const n = t?.fields?.length ?? 0;
  return `${n} ${n === 1 ? "field" : "fields"}`;
};

const KIND_LABEL: Record<string, string> = {
  OBJECT: "type",
  INTERFACE: "interface",
  UNION: "union",
  ENUM: "enum",
  INPUT_OBJECT: "input",
  SCALAR: "scalar",
};
const kindLabel = (k: string) => KIND_LABEL[k] ?? k.toLowerCase();

/** `[Account!]!` with the name as the part a click opens. */
function TypeName({ type }: { type: GqlTypeRef }) {
  const [a, name, b] = typeParts(type);
  return (
    <>
      {a && <span className="p">{a}</span>}
      <span className="t">{name}</span>
      {b && <span className="p">{b}</span>}
    </>
  );
}

function Args({ args }: { args: GqlInputValue[] }) {
  if (!args.length) return null;
  return (
    <>
      <span className="p">(</span>
      {args.map((a, i) => (
        <span key={a.name}>
          {i > 0 && <span className="p">, </span>}
          <span className="a">{a.name}</span>
          <span className="p">: </span>
          <TypeName type={a.type} />
          {a.defaultValue != null && <span className="p"> = {a.defaultValue}</span>}
        </span>
      ))}
      <span className="p">)</span>
    </>
  );
}

function FieldRow({ field, onOpen, owner }: { field: GqlField | GqlInputValue; onOpen: (name: string) => void; owner?: string }) {
  const f = field as GqlField;
  const dep = !!f.isDeprecated;
  const desc = dep ? f.deprecationReason || field.description : field.description;
  return (
    <button type="button" className={`gdoc-row${dep ? " dep" : ""}`} onClick={() => onOpen(namedType(field.type))} title={`Open ${namedType(field.type)}`}>
      {owner && <span className="t">{owner}.</span>}
      <span className="f">{field.name}</span>
      {"args" in field && <Args args={field.args ?? []} />}
      <span className="p">: </span>
      <TypeName type={field.type} />
      {"defaultValue" in field && field.defaultValue != null && <span className="p"> = {field.defaultValue}</span>}
      {dep && <span className="dep-tag">deprecated</span>}
      {desc && <span className="d">{desc}</span>}
    </button>
  );
}

function TypeDoc({ schema, type, onOpen }: { schema: GqlSchema; type: GqlType; onOpen: (name: string) => void }) {
  const usedBy = useMemo(() => {
    const out: string[] = [];
    for (const t of schema.types.values()) {
      if (isBuiltinType(t.name)) continue;
      for (const f of [...(t.fields ?? []), ...(t.inputFields ?? [])]) {
        if (namedType(f.type) === type.name) out.push(`${t.name}.${f.name}`);
        if (out.length > MAX_USED_BY) return out;
      }
    }
    return out;
  }, [schema, type.name]);
  const impl = type.interfaces ?? [];
  const possible = type.possibleTypes ?? [];
  return (
    <>
      <div className="gdoc-title">
        <strong>{type.name}</strong>
        <span className="gdoc-kind">{kindLabel(type.kind)}</span>
      </div>
      {type.description && <p className="gdoc-desc">{type.description}</p>}
      {impl.length > 0 && (
        <>
          <div className="gdoc-grp">Implements</div>
          <div className="gdoc-chips">
            {impl.map((i) => (
              <button key={i.name} type="button" className="chip-link" onClick={() => onOpen(i.name)}>
                {i.name}
              </button>
            ))}
          </div>
        </>
      )}
      {!!type.fields?.length && (
        <>
          <div className="gdoc-grp">Fields</div>
          {type.fields.map((f) => (
            <FieldRow key={f.name} field={f} onOpen={onOpen} />
          ))}
        </>
      )}
      {!!type.inputFields?.length && (
        <>
          <div className="gdoc-grp">Input fields</div>
          {type.inputFields.map((f) => (
            <FieldRow key={f.name} field={f} onOpen={onOpen} />
          ))}
        </>
      )}
      {!!type.enumValues?.length && (
        <>
          <div className="gdoc-grp">Values</div>
          {type.enumValues.map((v) => (
            <div key={v.name} className={`gdoc-row static${v.isDeprecated ? " dep" : ""}`}>
              <span className="f e">{v.name}</span>
              {v.isDeprecated && <span className="dep-tag">deprecated</span>}
              {(v.isDeprecated ? v.deprecationReason || v.description : v.description) && <span className="d">{v.isDeprecated ? v.deprecationReason || v.description : v.description}</span>}
            </div>
          ))}
        </>
      )}
      {possible.length > 0 && (
        <>
          <div className="gdoc-grp">{type.kind === "UNION" ? "Members" : "Implemented by"}</div>
          <div className="gdoc-chips">
            {possible.map((p) => (
              <button key={p.name} type="button" className="chip-link" onClick={() => onOpen(p.name)}>
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}
      {type.kind === "SCALAR" && !type.description && <p className="gdoc-desc">A scalar: a single value, sent and received as JSON.</p>}
      {usedBy.length > 0 && (
        <>
          <div className="gdoc-grp">Used by</div>
          <div className="gdoc-chips">
            {usedBy.slice(0, MAX_USED_BY).map((u) => (
              <button key={u} type="button" className="chip-link" onClick={() => onOpen(u.slice(0, u.indexOf(".")))}>
                {u}
              </button>
            ))}
            {usedBy.length > MAX_USED_BY && <span className="more">and more</span>}
          </div>
        </>
      )}
    </>
  );
}

function SearchHits({ schema, q, onOpen }: { schema: GqlSchema; q: string; onOpen: (name: string) => void }) {
  const hits = useMemo(() => {
    const needle = q.toLowerCase();
    const types: GqlType[] = [];
    const fields: { owner: string; field: GqlField | GqlInputValue }[] = [];
    for (const t of schema.types.values()) {
      if (t.name.startsWith("__")) continue;
      if (t.name.toLowerCase().includes(needle)) types.push(t);
      for (const f of [...(t.fields ?? []), ...(t.inputFields ?? [])]) if (f.name.toLowerCase().includes(needle)) fields.push({ owner: t.name, field: f });
      if (types.length + fields.length > MAX_HITS) break;
    }
    return { types, fields };
  }, [schema, q]);
  if (!hits.types.length && !hits.fields.length)
    return (
      <p className="gdoc-desc">
        Nothing in the schema matches “{q}”.
      </p>
    );
  return (
    <>
      {hits.types.length > 0 && (
        <>
          <div className="gdoc-grp">Types</div>
          {hits.types.map((t) => (
            <button key={t.name} type="button" className="gdoc-row" onClick={() => onOpen(t.name)}>
              <span className="t">{t.name}</span>
              <span className="gdoc-kind">{kindLabel(t.kind)}</span>
            </button>
          ))}
        </>
      )}
      {hits.fields.length > 0 && (
        <>
          <div className="gdoc-grp">Fields</div>
          {hits.fields.map(({ owner, field }) => (
            <FieldRow key={`${owner}.${field.name}`} field={field} owner={owner} onOpen={onOpen} />
          ))}
        </>
      )}
    </>
  );
}
