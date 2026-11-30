import "./Inherit.css";
import { useMemo } from "react";
import { useStore } from "../store";
import type { Auth, KV, Tab } from "../types";
import { inheritedHeaders, levelsFor, resolveAuth, settingsRefOf, type Level } from "../lib/inherit";
import { hasScript } from "../lib/script";
import { Folder, Layers, ico } from "./Icon";

/** The collection and folders a tab's saved request sits under, collection first; kept in step with the tree. */
export function useLevels(tab: Tab): Level[] {
  const collections = useStore((s) => s.collections);
  const ref = tab.savedRef;
  return useMemo(() => levelsFor(collections, ref), [collections, ref]);
}

/** 1 when the request sends auth, its own or inherited: the count beside the Auth tab. */
export const authCount = (levels: Level[], auth: Auth) => (resolveAuth(levels, auth).auth.type !== "none" ? 1 : 0);

const AUTH_NAME: Record<string, string> = { none: "No auth", bearer: "Bearer token", basic: "Basic auth", apikey: "API key" };

/** A link that opens a collection's or folder's settings tab. */
function LevelLink({ level }: { level: Level }) {
  const open = useStore((s) => s.openSettings);
  return (
    <button type="button" className="link" title={`Open ${level.name} ${level.kind} settings`} onClick={() => open(settingsRefOf(level))}>
      {level.name}
    </button>
  );
}

/**
 * Under an Auth type of "Inherit from parent": what actually goes out and where it comes from.
 * `levels` are the ones above (collection first); `self` names what is being edited, for the chain's last step.
 */
export function InheritedAuth({ levels, self, saved }: { levels: Level[]; self: string; saved: boolean }) {
  const { auth, from } = resolveAuth(levels, { type: "inherit" });
  if (!saved)
    return (
      <div className="inh-card is-empty">
        <div className="inh-src">Not saved in a collection yet, so there is nothing to inherit: it goes without auth.</div>
      </div>
    );
  if (!from) {
    const col = levels[0];
    const parent = levels.length > 1 ? levels[levels.length - 1] : undefined;
    return (
      <div className="inh-card is-empty">
        <div className="inh-src">Nothing above sets auth, so this goes without it.</div>
        {col && (
          <div className="inh-src">
            Set it once on <LevelLink level={col} />
            {parent && (
              <>
                {" "}
                or <LevelLink level={parent} />
              </>
            )}
            .
          </div>
        )}
      </div>
    );
  }
  const vals: [string, string][] =
    auth.type === "bearer"
      ? [["Token", auth.token]]
      : auth.type === "basic"
        ? [
            ["Username", auth.username],
            ["Password", auth.password ? "••••••••" : ""],
          ]
        : auth.type === "apikey"
          ? [
              ["Key", auth.key],
              ["Value", auth.value],
              ["Add to", auth.in === "query" ? "Query params" : "Header"],
            ]
          : [];
  const at = levels.indexOf(from);
  return (
    <div className="inh-card">
      <div className="inh-src">
        Uses <strong>{AUTH_NAME[auth.type]}</strong> from <LevelLink level={from} />
      </div>
      {vals.length > 0 && (
        <dl className="inh-vals">
          {vals.map(([k, v]) => (
            <div key={k} className="inh-val">
              <dt>{k}</dt>
              <dd title={v}>{v || "(empty)"}</dd>
            </div>
          ))}
        </dl>
      )}
      <ol className="inh-chain" aria-label="Where it comes from">
        {levels.slice(at).map((l, i) => (
          <li key={l.id} className={i === 0 ? "is-src" : undefined}>
            {l.name}
            {i > 0 && <span className="how">inherits</span>}
          </li>
        ))}
        <li>
          {self} <span className="how">inherits</span>
        </li>
      </ol>
    </div>
  );
}

/** Below a Headers table: the enabled headers from above, read-only, nearest level first. Nothing when there are none. */
export function InheritedHeaders({ levels, own }: { levels: Level[]; own: KV[] }) {
  const rows = inheritedHeaders(levels, own);
  if (!rows.length) return null;
  return (
    <>
      <h4 className="kv-h">
        Inherited<span className="n">{rows.length}</span>
      </h4>
      <table className="kv kv--inh">
        <tbody>
          {rows.map(({ row, from, over, overBy }) => (
            <tr key={`${from.id}:${row.id}`} className={over ? "is-over" : undefined} title={over ? `Replaced by ${overBy ? `${overBy.name}’s` : "this"} ${row.key}` : undefined}>
              <td className="check" />
              <td>
                <span className="inh-k">{row.key}</span>
              </td>
              <td>
                <span className="inh-v">{row.value}</span>
              </td>
              <td className="inh-from">
                {over && !overBy ? (
                  "Overridden here"
                ) : (
                  <>
                    {from.kind === "folder" ? <Folder {...ico} /> : <Layers {...ico} />}
                    <LevelLink level={from} />
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="kv-note">Add a header with the same name to override one.</p>
    </>
  );
}

/**
 * Above a script editor: the order the scripts of this phase run in, when a level above has one.
 * `self` is what the editor belongs to; `after` names who runs after it (a folder's requests), if anyone.
 */
export function ScriptOrder({ levels, phase, self, after }: { levels: Level[]; phase: "pre" | "post"; self: string; after?: string }) {
  if (!levels.some((l) => hasScript(l.scripts?.[phase])) && !after) return null;
  return (
    <div className="inh-order">
      {phase === "pre" ? "Runs before Send:" : "Runs after the response:"}
      <ol>
        {levels.map((l) => (
          <li key={l.id}>
            <LevelStep level={l} phase={phase} />
          </li>
        ))}
        <li>
          <span className="step is-here">{self}</span>
        </li>
        {after && (
          <li>
            <span className="step">{after}</span>
          </li>
        )}
      </ol>
    </div>
  );
}

function LevelStep({ level, phase }: { level: Level; phase: "pre" | "post" }) {
  const open = useStore((s) => s.openSettings);
  const has = hasScript(level.scripts?.[phase]);
  return (
    <button
      type="button"
      className={`step${has ? "" : " is-none"}`}
      title={has ? `Open ${level.name}’s script` : `${level.name} has no ${phase === "pre" ? "pre-request" : "post-response"} script`}
      onClick={() => open(settingsRefOf(level))}
    >
      {level.name}
      {has && <span className="has" role="img" aria-label="has a script" />}
    </button>
  );
}
