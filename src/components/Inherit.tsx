import "./Inherit.css";
import { useMemo, type ReactNode } from "react";
import { useStore } from "../store";
import type { KV, OAuth2Auth, RequestTab } from "../types";
import { headerOnly, inheritedHeaders, levelsFor, resolveAuth, settingsRefOfLevel, type Level } from "../lib/inherit";
import { AUTH_NAME, GRANT_NAME, sendsAuth, withDefaults } from "../lib/auth";
import { TokenCard, useOAuthToken } from "./OAuthToken";
import { hasScript } from "../lib/script";
import { KVEditor } from "./KVEditor";
import { HEADER_NAMES, headerValues } from "../lib/headerNames";
import { Folder, Layers, TriangleAlert, ico } from "./Icon";

/** The collection and folders a tab's saved request sits under, collection first; kept in step with the tree. */
export function useLevels(tab: RequestTab): Level[] {
  const collections = useStore((s) => s.collections);
  const ref = tab.savedRef;
  return useMemo(() => levelsFor(collections, ref), [collections, ref]);
}

/** The inherited OAuth 2.0 token: its state, and Refresh or Get token right here. */
function InheritedToken({ level, auth, tabId }: { level: Level; auth: OAuth2Auth; tabId: string }) {
  const { token, running, failed } = useOAuthToken(level.id);
  return <TokenCard compact tokenKey={level.id} auth={auth} tabId={tabId} token={token} running={running} failed={failed} />;
}

/** A link that opens a collection's or folder's settings tab. */
function LevelLink({ level }: { level: Level }) {
  const open = useStore((s) => s.openSettings);
  return (
    <button type="button" className="link" title={`Open ${level.name} ${level.kind} settings`} onClick={() => open(settingsRefOfLevel(level))}>
      {level.name}
    </button>
  );
}

/**
 * Under an Auth type of "Inherit from parent": what actually goes out and where it comes from.
 * `levels` are the ones above (collection first); `self` names what is being edited, for the chain's last step.
 */
export function InheritedAuth({ levels, self, saved, tabId, method }: { levels: Level[]; self: string; saved: boolean; tabId?: string; method?: string }) {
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
  const a = withDefaults(auth);
  const secret = (v: string) => (v ? "••••••••" : "");
  const vals: [string, string][] =
    a.type === "bearer"
      ? [["Token", a.token]]
      : a.type === "basic" || a.type === "digest"
        ? [
            ["Username", a.username],
            ["Password", secret(a.password)],
          ]
        : a.type === "apikey"
          ? [
              ["Key", a.key],
              ["Value", a.value],
              ["Add to", a.in === "query" ? "Query params" : "Header"],
            ]
          : a.type === "ntlm"
            ? [
                ["Username", a.domain ? `${a.domain}\\${a.username}` : a.username],
                ["Password", secret(a.password)],
              ]
            : a.type === "awsv4"
              ? [
                  ["Access key ID", a.accessKey],
                  ["Region", a.region],
                  ["Service", a.service],
                ]
              : a.type === "jwt"
                ? [
                    ["Algorithm", a.alg],
                    [a.alg.startsWith("HS") ? "Secret" : "Private key", a.alg.startsWith("HS") ? secret(a.secret) : a.keyFile],
                  ]
                : a.type === "oauth2"
                  ? [["Grant", `${GRANT_NAME[a.grant]}${a.grant === "authorization_code" && a.pkce ? ", PKCE" : ""}`]]
                  : [];
  // Digest, NTLM and AWS Signature need the HTTP engine; a WebSocket, Socket.IO or gRPC call goes without
  const blocked = !!method && headerOnly(method) && !sendsAuth(method, a.type);
  const at = levels.indexOf(from);
  return (
    <div className="inh-card">
      {blocked ? (
        <>
          <div className="inh-src">
            <LevelLink level={from} /> sets <strong>{AUTH_NAME[a.type]}</strong>
          </div>
          <div className="auth-warn">
            <TriangleAlert {...ico} />
            <span>This connection can't answer {AUTH_NAME[a.type]}, so it goes without auth. Pick a type here to override it.</span>
          </div>
        </>
      ) : (
        <div className="inh-src">
          Uses <strong>{AUTH_NAME[a.type]}</strong> from <LevelLink level={from} />
        </div>
      )}
      {!blocked && a.type === "oauth2" && tabId && <InheritedToken level={from} auth={a} tabId={tabId} />}
      {!blocked && vals.length > 0 && (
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
function InheritedHeaders({ levels, own }: { levels: Level[]; own: KV[] }) {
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
 * A Headers (or gRPC Metadata) section: the own rows, the inherited ones under them, then `note` when given.
 * Every request kind that inherits headers shows the same three parts. The key column offers `names` as you type:
 * the common HTTP header names unless told otherwise (gRPC metadata passes none). With names, the value column
 * offers the fixed values of the headers that have them (Content-Type, Accept…).
 */
export function HeadersSection({
  rows,
  levels,
  onChange,
  note,
  nameLabel = "Header",
  addLabel = "Add a header",
  names = HEADER_NAMES,
}: {
  rows: KV[];
  levels: Level[];
  onChange: (rows: KV[]) => void;
  note?: ReactNode;
  nameLabel?: string;
  addLabel?: string;
  names?: string[];
}) {
  return (
    <>
      <KVEditor rows={rows} nameLabel={nameLabel} addLabel={addLabel} names={names} values={names.length ? headerValues : undefined} onChange={onChange} />
      <InheritedHeaders levels={levels} own={rows} />
      {note && <p className="kv-note">{note}</p>}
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
      onClick={() => open(settingsRefOfLevel(level))}
    >
      {level.name}
      {has && <span className="has" role="img" aria-label="has a script" />}
    </button>
  );
}
