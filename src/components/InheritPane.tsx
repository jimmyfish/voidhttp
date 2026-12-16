import "./InheritPane.css";
import { keyLabel } from "../lib/platform";
import { useMemo, useState } from "react";
import { useScope, useStore } from "../store";
import type { Auth, SettingsTab } from "../types";
import { countRequests, findNode, pathTo } from "../lib/model";
import { authCount, levelsAbove } from "../lib/inherit";
import { hasScript } from "../lib/script";
import { KEYS } from "../shortcuts";
import { ScriptsEditor } from "./ScriptsEditor";
import { VarScope, useVarLookup } from "./VarField";
import { AuthEditor } from "./AuthEditor";
import { HeadersSection, ScriptOrder } from "./Inherit";
import { CircleCheck, Folder, Layers, ico } from "./Icon";

type Section = "auth" | "headers" | "scripts";

/**
 * A collection's or folder's settings in a tab: the auth, headers and scripts every request inside it inherits.
 * Edits stay in the tab (its draft) until Save, like a request's.
 */
export function InheritPane({ tab }: { tab: SettingsTab }) {
  const collections = useStore((s) => s.collections);
  const runScripts = useStore((s) => s.settings.runScripts !== false);
  const st = useStore.getState(); // actions only
  const ref = tab.settings;
  const draft = tab.draft;
  const isCol = !ref.folderId;
  const [section, setSection] = useState<Section>("auth");
  const [phase, setPhase] = useState<"pre" | "post">(hasScript(draft.scripts?.pre) || !hasScript(draft.scripts?.post) ? "pre" : "post");
  const levels = useMemo(() => levelsAbove(collections, ref), [collections, ref]);
  // the collection's variables under the active environment, for the scripts' {{ and pm.*.get(" autocomplete
  const { layers } = useScope(tab.id);
  // and their hover card in the editor, as a request's
  const lookup = useVarLookup(tab.id);

  const col = collections.find((c) => c.id === ref.collectionId);
  const folder = ref.folderId && col ? findNode(col.children, ref.folderId) : undefined;
  if (!col || (ref.folderId && folder?.type !== "folder")) return null;
  const name = folder?.name ?? col.name;
  const where = isCol ? "Collection" : [col.name, ...(pathTo(col.children, ref.folderId!) ?? [])].join(" / ");
  const count = countRequests(folder?.type === "folder" ? folder.children : col.children);
  const set = (patch: Parameters<typeof st.updateSettingsDraft>[1]) => st.updateSettingsDraft(tab.id, patch);

  // a collection has nothing above it: no auth means none; a folder left alone passes on what is above
  const auth: Auth = draft.auth ?? (isCol ? { type: "none" } : { type: "inherit" });
  const headers = draft.headers ?? [];
  const scripts = draft.scripts ?? {};
  const n = (count: number) => (count ? <span className="n">{count}</span> : null);
  const clean = !tab.dirty;
  const requests = `${count} ${count === 1 ? "request" : "requests"}`;

  return (
    <div className="req-pane inh-pane">
      <div className="inh-head">
        {isCol ? <Layers {...ico} /> : <Folder {...ico} />}
        <h2>{name}</h2>
        <span className="path">{where}</span>
        <button
          type="button"
          className="btn btn--save"
          data-saved={clean}
          disabled={clean}
          title={clean ? "No changes since the last save" : `Save  ${keyLabel(KEYS.save)}`}
          onClick={() => st.saveTab(tab.id)}
        >
          {clean && <CircleCheck {...ico} className="ico save-ico" />}
          {clean ? "Saved" : "Save"}
          {!clean && <span className="save-dot" role="img" aria-label="Unsaved changes" />}
        </button>
      </div>
      <p className="inh-sub">
        Applies to the <strong>{requests}</strong> in this {isCol ? "collection" : "folder and its subfolders"}.{" "}
        {isCol ? "Folders and requests can set their own." : "Each request can still set its own."}
      </p>

      <nav className="subtabs" aria-label={isCol ? "Collection settings" : "Folder settings"}>
        {(["auth", "headers", "scripts"] as Section[]).map((s) => (
          <button key={s} type="button" className="subtab" aria-pressed={section === s} onClick={() => setSection(s)}>
            {s[0].toUpperCase() + s.slice(1)}
            {s === "auth" && n(authCount(levels, auth))}
            {s === "headers" && n(headers.filter((h) => h.enabled && h.key).length)}
            {s === "scripts" && n(Number(hasScript(scripts.pre)) + Number(hasScript(scripts.post)))}
          </button>
        ))}
      </nav>

      <div className="section">
        {section === "auth" && (
          <div>
            <AuthEditor auth={auth} onChange={(auth) => set({ auth })} inherit={isCol ? undefined : { levels, self: name, saved: true }} tabId={tab.id} />
          </div>
        )}
        {section === "headers" && (
          <HeadersSection rows={headers} levels={levels} onChange={(headers) => set({ headers })} />
        )}
        {section === "scripts" && (
          <VarScope value={{ lookup, vars: layers }}>
            <ScriptsEditor
              scripts={scripts}
              onChange={(scripts) => set({ scripts })}
              phase={phase}
              setPhase={setPhase}
              vars={layers}
              order={<ScriptOrder levels={levels} phase={phase} self={name} after="each request" />}
              hint={
                runScripts ? (
                  <span className="script-hint">
                    {phase === "pre"
                      ? `Runs before every HTTP and GraphQL request in ${name}, ahead of the request’s own script.`
                      : `Runs after every response in ${name}, ahead of the request’s own script. Its tests show with the request’s.`}
                  </span>
                ) : undefined
              }
            />
          </VarScope>
        )}
      </div>
    </div>
  );
}
