import "./ImportModal.css";
import { TreeReview } from "./TreeReview";
import { HarReview } from "./HarReview";
import { useEffect, useMemo, useState } from "react";
import { envOf, useStore } from "../store";
import { FileUp, X, ico } from "./Icon";
import { analyze, READS, type Analysis } from "../lib/formats";
import type { Source } from "../lib/formats/common";
import { commandsSummary } from "../lib/formats/commands";
import { pickImportFile, pickImportFolder, readRefFile } from "../lib/files";
import { cancel, prepare, send } from "../lib/http";
import { buildScope, resolve } from "../lib/vars";
import { envStyle } from "../lib/tags";
import { newRequest, uid } from "../lib/model";
import { plural } from "../lib/text";
import { Frame, NoteText } from "./ImportKit";

type Tab = "file" | "url" | "paste";

const isUrl = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s);

/** GET a URL through the app's own HTTP engine (no browser CORS), as text. */
async function fetchText(url: string): Promise<string> {
  const s = useStore.getState();
  const id = uid();
  try {
    const res = await send(prepare(newRequest({ url }), new Map(), s.settings), id);
    if (res.status >= 400) throw new Error(`${res.status} ${res.statusText} from ${url}`);
    if (res.bodyEncoding === "base64") return new TextDecoder().decode(Uint8Array.from(atob(res.body), (c) => c.charCodeAt(0)));
    return res.body;
  } catch (e) {
    cancel(id).catch(() => {});
    throw e instanceof Error ? e : new Error(String(e));
  }
}

/** `$ref` files: beside a local file, or fetched beside a URL. */
const loadRef =
  (spec: string | undefined) =>
  (key: string): Promise<string> =>
    isUrl(key) ? fetchText(key) : spec ? readRefFile(spec, key) : Promise.reject(new Error(`${key} is not beside a local file`));

// ---------- the dialog ----------

export function ImportModal({ source, onClose }: { source?: Source; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("file");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [src, setSrc] = useState<Source | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);

  const start = async (s: Source) => {
    setBusy(true);
    setError("");
    try {
      const a = await analyze(s, s.path || s.url ? loadRef(s.path) : undefined);
      setSrc(s);
      setAnalysis(a);
    } catch (e) {
      setError(`${s.name}: ${(e as Error).message ?? e}`);
    } finally {
      setBusy(false);
    }
  };

  // a file dropped on the window or picked elsewhere arrives as a new source
  useEffect(() => {
    if (source) start(source);
  }, [source]);

  const back = () => {
    setAnalysis(null);
    setSrc(null);
  };

  if (analysis && src) {
    const head = (
      <Head step="review" onClose={onClose} />
    );
    if (analysis.kind === "har") return <HarReview head={head} src={src} har={analysis.har} onBack={back} onClose={onClose} />;
    return <TreeReview head={head} src={src} analysis={analysis} onBack={back} onClose={onClose} />;
  }
  return (
    <Frame>
      <Head step="source" onClose={onClose} />
      <div className="xf-body">
        <div className="seg seg--lg xf-src" role="group" aria-label="Source">
          {(["file", "url", "paste"] as Tab[]).map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => (setTab(t), setError(""))}>
              {t === "file" ? "File" : t === "url" ? "URL" : "Paste"}
            </button>
          ))}
        </div>
        {tab === "file" && <FileTab busy={busy} onPick={async (folder) => {
          try {
            const s = await (folder ? pickImportFolder() : pickImportFile());
            if (s) start(s);
          } catch (e) {
            setError(String(e));
          }
        }} />}
        {tab === "url" && <UrlTab busy={busy} onFetch={async (url) => {
          setBusy(true);
          setError("");
          try {
            const text = await fetchText(url);
            await start({ name: url.split("/").pop() || url, text, url });
          } catch (e) {
            setError((e as Error).message ?? String(e));
            setBusy(false);
          }
        }} />}
        {tab === "paste" && <PasteTab busy={busy} onContinue={(text) => start({ name: "Pasted text", text })} footer={onClose} error={error} />}
        {error && tab !== "paste" && <p className="xf-error" role="alert">{error}</p>}
      </div>
      {tab !== "paste" && (
        <div className="xf-foot">
          <span className="note">{tab === "file" ? "The format is detected from the file." : "Fetched once. Nothing stays linked to the URL."}</span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      )}
    </Frame>
  );
}

function Head({ step, onClose }: { step: "source" | "review"; onClose: () => void }) {
  return (
    <div className="xf-head">
      <h3 id="xf-title">Import</h3>
      <ol className="xf-steps">
        <li aria-current={step === "source" ? "step" : undefined}>Source</li>
        <li aria-current={step === "review" ? "step" : undefined}>Review</li>
      </ol>
      <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
        <X {...ico} />
      </button>
    </div>
  );
}

function FileTab({ busy, onPick }: { busy: boolean; onPick: (folder: boolean) => void }) {
  // the whole area picks a file; "choose a folder" is a button of its own, so the two never nest
  return (
    <>
      <div className="xf-drop" onClick={() => !busy && onPick(false)} aria-busy={busy} aria-disabled={busy || undefined}>
        {busy ? <span className="spinner" aria-hidden="true" /> : <FileUp size={28} strokeWidth={1.5} className="ico" aria-hidden />}
        <strong>{busy ? "Reading…" : "Drop a file or a Bruno folder here"}</strong>
        <span>
          or{" "}
          <button type="button" className="link" disabled={busy} onClick={(e) => (e.stopPropagation(), onPick(false))}>
            choose a file
          </button>{" "}
          ·{" "}
          <button type="button" className="link" disabled={busy} onClick={(e) => (e.stopPropagation(), onPick(true))}>
            choose a folder
          </button>{" "}
          · you can also drop it anywhere in the window
        </span>
      </div>
      <span className="xf-label">Reads</span>
      <ul className="xf-formats">
        {READS.map((r) => (
          <li key={r.name}>
            <b>{r.title}</b>
            <span>
              <NoteText text={r.desc} />
            </span>
            <code>{r.ext}</code>
          </li>
        ))}
      </ul>
    </>
  );
}

function UrlTab({ busy, onFetch }: { busy: boolean; onFetch: (url: string) => void }) {
  const s = useStore.getState();
  const env = envOf(s, s.activeEnvironmentId);
  const [url, setUrl] = useState("");
  const resolved = resolve(url.trim(), buildScope(s.appGlobals, s.globals, env?.variables));
  const go = () => resolved && !busy && onFetch(resolved);
  return (
    <>
      <label htmlFor="xf-spec-url" className="xf-label xf-label--first">
        OpenAPI or Swagger spec
      </label>
      <div className="xf-url">
        <input
          id="xf-spec-url"
          className="field"
          autoFocus
          placeholder="{{baseUrl}}/v3/api-docs"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go()}
        />
        <button type="button" className="btn" disabled={!resolved || busy} aria-busy={busy} onClick={go}>
          {busy ? "Fetching…" : "Fetch"}
        </button>
      </div>
      {env && url.includes("{{") && (
        <div className="xf-resolve">
          <span className="env-dot" style={envStyle(env.color)} aria-hidden="true" />
          <span>{env.name}:</span>
          <code>{resolved}</code>
        </div>
      )}
      <p className="xf-hint">
        JSON or YAML. Spring (springdoc) serves it at <code>/v3/api-docs</code>, FastAPI at <code>/openapi.json</code>. Any <code>$ref</code> to another file is fetched next to it.
      </p>
    </>
  );
}

function PasteTab({ busy, onContinue, footer, error }: { busy: boolean; onContinue: (text: string) => void; footer: () => void; error: string }) {
  const [text, setText] = useState("");
  const sum = useMemo(() => commandsSummary(text), [text]);
  const commands = sum.curl + sum.grpcurl;
  const note = !text.trim()
    ? "Nothing pasted yet."
    : commands
      ? `Found ${plural(commands, "request")}: ${[sum.curl && `${sum.curl} cURL`, sum.grpcurl && `${sum.grpcurl} grpcurl`].filter(Boolean).join(", ")}.`
      : "Read as a file.";
  return (
    <>
      <textarea
        className="field xf-paste"
        aria-label="Pasted text"
        autoFocus
        spellCheck={false}
        placeholder={"curl -X POST https://api.example.com/v1/customers \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\":\"Ada\"}'"}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="xf-hint">One or many cURL / grpcurl commands, or the text of any file above.</p>
      {error && <p className="xf-error" role="alert">{error}</p>}
      <div className="xf-foot xf-foot--inset">
        <span className="note">{note}</span>
        <button type="button" className="btn" onClick={footer}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" disabled={!text.trim() || busy} aria-busy={busy} onClick={() => onContinue(text)}>
          Continue
        </button>
      </div>
    </>
  );
}
