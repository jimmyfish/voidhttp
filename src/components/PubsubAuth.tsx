import { useEffect, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useStore } from "../store";
import type { PubsubDef, RequestTab } from "../types";
import { AUTH_KINDS, authOf, pubsubInspect, type PubsubInspect } from "../lib/pubsub";
import { TriangleAlert, ico } from "./Icon";

// ---------- auth ----------

export function AuthEditor({ tab, def, onChange }: { tab: RequestTab; def: PubsubDef; onChange: (patch: Partial<PubsubDef>) => void }) {
  const [info, setInfo] = useState<PubsubInspect | null>(null);
  const file = def.auth === "key" ? def.keyFile : def.auth === "adc" ? def.adcFile : "";
  // who the file signs in as: read locally, a moment after typing stops
  useEffect(() => {
    if (def.auth !== "key" && def.auth !== "adc") return setInfo(null);
    if (def.auth === "key" && !file.trim()) return setInfo(null);
    let live = true;
    const t = setTimeout(() => {
      pubsubInspect(authOf(def, useStore.getState().scopeFor(tab.id)))
        .then((r) => live && setInfo(r))
        .catch((e) => live && setInfo({ kind: "", projects: [], error: String(e) }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [def.auth, file, def.impersonate, tab.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (key: "keyFile" | "adcFile") => {
    const picked = await openDialog({ multiple: false, filters: [{ name: "JSON", extensions: ["json"] }] });
    if (typeof picked === "string") onChange({ [key]: picked });
  };
  // a file that can't be used says so in a row of its own, red, like Certificates does
  const problem = info?.error ? (
    <p className="set-problem" role="alert">
      <TriangleAlert {...ico} />
      {info.error}
    </p>
  ) : null;
  const who = info?.error ? null : info?.email ? (
    <span className="desc">
      Signs in as <code>{info.email}</code>
      {info.kind && info.kind !== "service account" ? ` (${info.kind})` : ""}.
    </span>
  ) : info?.kind ? (
    <span className="desc">Signs in with your {info.kind}.</span>
  ) : null;

  return (
    <>
      <div className="set-list sio-settings kafka-settings">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="ps-auth">
              Credentials
            </span>
            <span className="desc">How voidHTTP gets a Google access token.</span>
          </div>
          <div className="set-ctl">
            <div className="seg seg--lg" role="group" aria-labelledby="ps-auth">
              {AUTH_KINDS.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={def.auth === v} onClick={() => onChange({ auth: v })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {def.auth === "key" && (
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="ps-key">
                Key file
              </label>
              <span className="desc">Kept by path only; the private key never goes into the workspace or an export.</span>
              {who}
            </div>
            <div className="set-ctl">
              <input id="ps-key" className="field mono" spellCheck={false} placeholder="~/keys/service-account.json" title={def.keyFile} value={def.keyFile} onChange={(e) => onChange({ keyFile: e.target.value })} />
              <button type="button" className="btn" onClick={() => choose("keyFile")}>
                Choose…
              </button>
            </div>
          </div>
        )}
        {def.auth === "key" && problem}
        {def.auth === "adc" && (
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="ps-adc">
                Credentials file
              </label>
              <span className="desc">
                Made by <code>gcloud auth application-default login</code>. Empty uses gcloud's default file.
              </span>
              {who}
            </div>
            <div className="set-ctl">
              <input
                id="ps-adc"
                className="field mono"
                spellCheck={false}
                placeholder="~/.config/gcloud/application_default_credentials.json"
                title={def.adcFile}
                value={def.adcFile}
                onChange={(e) => onChange({ adcFile: e.target.value })}
              />
              <button type="button" className="btn" onClick={() => choose("adcFile")}>
                Choose…
              </button>
            </div>
          </div>
        )}
        {def.auth === "adc" && problem}
        {(def.auth === "key" || def.auth === "adc") && (
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="ps-imp">
                Act as service account
              </label>
              <span className="desc">Optional. Sign in as yourself, then work as this account; for teams that may not download keys. Needs Service Account Token Creator on it.</span>
            </div>
            <div className="set-ctl">
              <input
                id="ps-imp"
                className="field mono"
                spellCheck={false}
                placeholder="name@project.iam.gserviceaccount.com"
                title={def.impersonate}
                value={def.impersonate}
                onChange={(e) => onChange({ impersonate: e.target.value })}
              />
            </div>
          </div>
        )}
        {def.auth === "token" && (
          <div className="set-item">
            <div className="set-text">
              <label className="set-label" htmlFor="ps-token">
                Access token
              </label>
              <span className="desc">
                From <code>gcloud auth print-access-token</code>. Expires after about an hour and is not refreshed. Use a variable so it stays out of exports.
              </span>
            </div>
            <div className="set-ctl">
              <input
                id="ps-token"
                className="field mono"
                spellCheck={false}
                type={def.token.startsWith("{{") ? "text" : "password"}
                placeholder="{{gcpToken}}"
                value={def.token}
                onChange={(e) => onChange({ token: e.target.value })}
              />
            </div>
          </div>
        )}
        {def.auth === "emulator" && (
          <>
            <div className="set-item">
              <div className="set-text">
                <label className="set-label" htmlFor="ps-emu">
                  Emulator host
                </label>
                <span className="desc">
                  The local Pub/Sub emulator, same as <code>PUBSUB_EMULATOR_HOST</code>. No sign-in, plain HTTP.
                </span>
              </div>
              <div className="set-ctl">
                <input id="ps-emu" className="field mono" spellCheck={false} placeholder="localhost:8085" value={def.emulatorHost} onChange={(e) => onChange({ emulatorHost: e.target.value })} />
              </div>
            </div>
            <div className="set-item">
              <div className="set-text">
                <span className="set-label" id="ps-create">
                  Create the topic if missing
                </span>
                <span className="desc">The emulator starts empty. Real projects are never changed this way.</span>
              </div>
              <div className="set-ctl">
                <input type="checkbox" className="switch" role="switch" aria-labelledby="ps-create" checked={def.createTopic} onChange={(e) => onChange({ createTopic: e.target.checked })} />
              </div>
            </div>
          </>
        )}
      </div>
      <p className="k-foot">Not built yet: Workload Identity Federation, signing in with Google inside the app.</p>
    </>
  );
}
