import "./CodeModal.css";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";
import { CODE_LANGS, generateCode, type CodeLang } from "../lib/codegen";
import { effectiveOptions, prepare } from "../lib/http";
import { highlightLines } from "../lib/highlight";
import { fakeReady } from "../lib/vars";
import { EnvMenu } from "./EnvMenu";
import { Select } from "./Select";
import { Copy, X, ico } from "./Icon";

/**
 * Generate code (approved preview .hallmark/preview/codegen.html): the tab's request as cURL, HTTPie, fetch,
 * Python requests or Go, sent as Send would send it (inherited auth and headers, variables, an OAuth 2.0 token
 * already in hand; it never starts a sign-in). The environment beside the language is for this code only:
 * it starts on the workspace's and never changes it.
 */
export function CodeModal({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const st = useStore.getState();
  const tab = useStore((s) => s.tabs.find((t) => t.id === tabId));
  const environments = useStore((s) => s.environments);
  const shared = useStore((s) => s.appEnvironments);
  const projectName = useStore((s) => s.projects.find((p) => p.id === s.currentProjectId)?.name);
  const workspaceEnv = useStore((s) => s.activeEnvironmentId);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const notify = useStore((s) => s.notify);
  const lang: CodeLang = settings.codeLang ?? "curl";
  const [envId, setEnvId] = useState<string>(workspaceEnv ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const envName = (environments.find((e) => e.id === envId) ?? shared.find((e) => e.id === envId))?.name;

  useEffect(() => {
    if (!tab) return;
    let live = true;
    (async () => {
      try {
        const scope = st.scopeFor(tabId, envId);
        const sent = st.effectiveRequest(tabId, tab.request);
        await fakeReady(sent, scope);
        // a token already in hand goes in; this never starts a sign-in
        const p = prepare(await st.authorize(tabId, sent, { scope, fetch: false }), scope);
        if (live) {
          setCode(generateCode(lang, p, effectiveOptions(p.options, settings)));
          setError(null);
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      live = false;
    };
    // the request, the language, the environment and the app's request settings shape the code
  }, [tab?.request, lang, envId, settings.timeoutMs, settings.followRedirects, settings.insecure, environments, shared]);

  const html = useMemo(() => highlightLines(code, code.length > 200_000 ? false : "js"), [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify(`${CODE_LANGS.find((l) => l.id === lang)?.label ?? "Code"} copied`);
    } catch (e) {
      notify(`Copy failed: ${e}`);
    }
  };

  if (!tab) return null;
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog xf cg" role="dialog" aria-modal="true" aria-labelledby="cg-title">
        <div className="xf-head">
          <h3 id="cg-title">Code</h3>
          <Select className="field cg-lang" aria-label="Language" value={lang} onChange={(e) => setSettings({ codeLang: e.target.value as CodeLang })}>
            {CODE_LANGS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </Select>
          <div className="cg-env">
            <EnvMenu environments={environments} shared={shared} projectName={projectName} activeId={envId || null} onPick={(id) => setEnvId(id ?? "")} workspaceId={workspaceEnv ?? null} label="Environment for this code" />
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X {...ico} />
          </button>
        </div>
        <div className="xf-body">
          {error ? (
            <div className="error-box">
              <strong>Couldn't build the code</strong>
              <span className="msg">{error}</span>
            </div>
          ) : (
            <div className="editor">
              <pre className="code" aria-label="Code" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          )}
        </div>
        <div className="xf-foot">
          <span className="note">
            {envName ? (
              <>
                Values from <strong>{envName}</strong>, the token included.
              </>
            ) : (
              <>Values from the collection's variables, the token included.</>
            )}
          </span>
          <button type="button" className="btn btn--primary" disabled={!!error || !code} onClick={copy}>
            <Copy {...ico} />
            Copy
          </button>
        </div>
      </div>
    </div>
  );
}
