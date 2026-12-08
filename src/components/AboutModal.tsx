import "./AboutModal.css";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useUpdates } from "../updates";
import { RELEASES_URL, REPO_URL, mb, releaseDate } from "../lib/updater";
import { ago } from "../lib/time";
import { DEV_BUILD, type DevBuild } from "../build";
import { BuildBadge } from "./BuildTag";
import { ReleaseNotes } from "./ReleaseNotes";
import { CircleArrowDown, CircleDot, Copy, ExternalLink, Github, HandHeart, LoaderCircle, RefreshCw, Scale, X, ico } from "./Icon";

type Tab = "updates" | "license" | "headers";

/** What voidHTTP answers about itself, as response headers. Every value is a fact from the README. */
const HEADERS: [string, ReactNode][] = [
  ["X-Account", "none"],
  ["X-Cloud-Sync", "none"],
  // biome-ignore lint/correctness/useJsxKeyInIterable: a tuple field, rendered inside a keyed element
  ["X-Telemetry", <span className="ok">none, zero, nada</span>],
  ["Content-Location", "plain JSON on your disk"],
  ["X-Built-With", "Tauri 2, Rust, React"],
  ["X-Made-By", "Fish & Lovely OSS Community"],
];

/**
 * About voidHTTP (approved 2026-12-02, preview .hallmark/preview/about.html), opened from the app menu in place of the
 * native macOS panel. The dialog is a request tab: `GET voidhttp://about` in the address bar, the name under it, and a
 * response viewer with tabs: Updates (Build in a dev build), License as pretty JSON, and Headers.
 * The update tab reads the same store as the title-strip chip and Settings > Updates.
 */
export function AboutModal({ onClose }: { onClose: () => void }) {
  const version = useUpdates((u) => u.version);
  const kind = useUpdates((u) => u.state.kind);
  const orbit = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<Tab>("updates");
  // the address bar's meta is measured, not made up: time from opening to the first frame, and the dialog's own size
  const [meta, setMeta] = useState<{ ms: number; kb: string } | null>(null);
  const opened = useRef(performance.now());

  // opening About is a good moment to look: check once if nothing has been checked yet
  useEffect(() => {
    if (kind === "idle") void useUpdates.getState().check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const bytes = new Blob([dialog.current?.outerHTML ?? ""]).size;
      setMeta({ ms: Math.max(1, Math.round(performance.now() - opened.current)), kb: (bytes / 1024).toFixed(1) });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(t);
  }, [copied]);

  // a dev build shows the commit it runs from (v0.1.6-12-g8b686a8+), not the tauri.conf.json version
  const shown = DEV_BUILD?.describe || (version && `v${version}`);
  const copyVersion = () => {
    const text = DEV_BUILD
      ? `voidHTTP ${version} dev (${[DEV_BUILD.describe, DEV_BUILD.branch && `branch ${DEV_BUILD.branch}`].filter(Boolean).join(", ")})`
      : `voidHTTP ${version}`;
    void navigator.clipboard.writeText(text).then(() => setCopied(true));
  };

  // a click on the icon restarts the ripple from the middle
  const ping = () => {
    const el = orbit.current;
    if (!el) return;
    el.classList.remove("ping");
    void el.offsetWidth;
    el.classList.add("ping");
  };

  // a dot on the first tab when the update wants attention: one to install, one to restart, or a failure
  const dot = DEV_BUILD ? "warn" : kind === "available" || kind === "ready" ? "" : kind === "error" ? "fail" : null;
  const tabs: [Tab, string, ReactNode][] = [
    ["updates", DEV_BUILD ? "Build" : "Updates", dot !== null && <span className={`dot ${dot}`} />],
    ["license", "License", null],
    // biome-ignore lint/correctness/useJsxKeyInIterable: a tuple field, rendered inside a keyed element
    ["headers", "Headers", <span className="count">{HEADERS.length}</span>],
  ];

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="about" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="about-name">
        <div className="about-bar">
          <div className="about-url">
            <span className="m">GET</span>
            <span className="url">voidhttp://about</span>
            {meta && (
              <span className="about-meta">
                <span className="ok">200 OK</span>
                <span>{meta.ms}ms</span>
                <span>{meta.kb}KB</span>
              </span>
            )}
          </div>
          <button type="button" className="icon-btn about-close" aria-label="Close" onClick={onClose}>
            <X {...ico} />
          </button>
        </div>
        <header className="about-hero">
          <div className="about-orbit ping" ref={orbit} aria-hidden="true" onClick={ping}>
            <i />
            <i />
            <img src="/app-icon.png" alt="" />
          </div>
          <div className="about-titles">
            <h2 className="about-name" id="about-name">
              void<span>HTTP</span>
            </h2>
            <p className="about-tag">Antisocial by design. Speaks API, avoids people.</p>
          </div>
          {shown && (
            <div className="about-verline">
              {DEV_BUILD && <BuildBadge />}
              <button type="button" className="about-ver" title="Copy version" data-copied={copied || undefined} onClick={copyVersion}>
                {copied ? "Copied" : shown}
                <Copy {...ico} />
              </button>
            </div>
          )}
        </header>
        <div className="about-tabs" role="tablist" aria-label="Response">
          {tabs.map(([k, label, extra]) => (
            <button key={k} type="button" role="tab" id={`about-tab-${k}`} aria-selected={tab === k} aria-controls="about-panel" onClick={() => setTab(k)}>
              {label}
              {extra}
            </button>
          ))}
        </div>
        <div className="about-panel" id="about-panel" role="tabpanel" aria-labelledby={`about-tab-${tab}`} aria-live="polite">
          {tab === "updates" ? DEV_BUILD ? <BuildPanel b={DEV_BUILD} /> : <UpdatePanel /> : tab === "license" ? <LicenseJson /> : <Headers />}
        </div>
        {/* no donation link: the owner asks people to give to a charity near them, in voidHTTP's or the OSS community's name */}
        <section className="about-support" aria-labelledby="about-support-h">
          <h3 className="about-support-h" id="about-support-h">
            <HandHeart {...ico} />
            Support us
          </h3>
          <p>
            voidHTTP is free, no tip jar. If it's been good to you, give to a charity near you in voidHTTP's name or the open-source
            community's. How much? Whatever your soul asks. No request needed, no response expected.
          </p>
        </section>
        <footer className="about-foot">
          <nav className="about-links" aria-label="Links">
            <button type="button" className="btn btn--quiet" onClick={() => void openUrl(REPO_URL)}>
              <Github {...ico} />
              GitHub
            </button>
            <button type="button" className="btn btn--quiet" onClick={() => void openUrl(`${REPO_URL}/blob/master/LICENSE`)}>
              <Scale {...ico} />
              Full license
            </button>
            <button type="button" className="btn btn--quiet" onClick={() => void openUrl(`${REPO_URL}/issues/new/choose`)}>
              <CircleDot {...ico} />
              Report an issue
            </button>
          </nav>
          <p className="about-copy">© 2026 Fish &amp; Lovely OSS Community</p>
        </footer>
      </div>
    </div>
  );
}

/** The request a tab stands for, with its status pushed to the right, and progress under it while downloading. */
function Status({ path, status, progress }: { path: string; status: ReactNode; progress?: number }) {
  return (
    <>
      <div className="about-status">
        <span className="path">GET {path}</span>
        {status}
      </div>
      {progress !== undefined && (
        <div className="about-prog">
          <i style={{ "--p": progress / 100 } as CSSProperties} />
        </div>
      )}
    </>
  );
}

const Code = ({ cls = "", children }: { cls?: string; children: ReactNode }) => <span className={`about-code ${cls}`}>{children}</span>;

const Wait = ({ label }: { label: string }) => (
  <span className="about-code wait">
    <LoaderCircle {...ico} className="ico upd-spin" />
    {label}
  </span>
);

/** A dev build in place of the updates: where it comes from, and that updates are off. */
function BuildPanel({ b }: { b: DevBuild }) {
  const at = new Date(b.at).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <Status path="/build" status={<Code cls="dev">200 OK</Code>} />
      <div className="about-res">
        <dl>
          <dt>Channel</dt>
          <dd>dev</dd>
          {b.describe && (
            <>
              <dt>Version</dt>
              <dd>
                {b.describe}
                {b.tag && b.ahead > 0 && (
                  <span className="muted">
                    {" "}
                    · {b.ahead} commit{b.ahead === 1 ? "" : "s"} after {b.tag}
                  </span>
                )}
              </dd>
            </>
          )}
          {b.branch && (
            <>
              <dt>Branch</dt>
              <dd>{b.branch}</dd>
            </>
          )}
          {b.sha && (
            <>
              <dt>Commit</dt>
              <dd>
                {b.sha}
                {b.dirty && <span className="muted"> + uncommitted changes</span>}
              </dd>
            </>
          )}
          <dt>{b.serve ? "Started" : "Built"}</dt>
          <dd>{at}</dd>
          <dt>Updates</dt>
          <dd className="warn">off in dev builds</dd>
        </dl>
      </div>
    </>
  );
}

/** Updates as a request: 304 when current, 200 with notes when there is one, 206 while downloading, 205 to restart. */
function UpdatePanel() {
  const u = useUpdates();
  const st = u.state;
  const latest = "/releases/latest";

  let status: ReactNode;
  let body: ReactNode;
  const checkAgain = (
    <button type="button" className="btn" disabled={st.kind === "checking"} onClick={() => void u.check()}>
      <RefreshCw {...ico} />
      Check again
    </button>
  );

  if (st.kind === "available") {
    status = <Status path={latest} status={<Code>200 OK</Code>} />;
    const date = releaseDate(st.date);
    body = (
      <>
        <div className="about-upd-row">
          <p className="about-upd-text">
            <strong>voidHTTP {st.version} is out</strong>
            <span className="sub">
              You have {st.current}
              {date ? ` · released ${date}` : ""}
            </span>
          </p>
        </div>
        <ReleaseNotes notes={st.notes} />
        <div className="about-upd-row">
          <button type="button" className="upd-link" onClick={() => void openUrl(`${RELEASES_URL}/tag/v${st.version}`)}>
            Release notes
            <ExternalLink {...ico} />
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void u.install()}>
            <CircleArrowDown {...ico} />
            Install update
          </button>
        </div>
      </>
    );
  } else if (st.kind === "downloading") {
    const pct = st.total ? Math.floor((st.received / st.total) * 100) : undefined;
    status = <Status path={`/releases/${st.version}`} status={<Code cls="busy">206 Partial Content</Code>} progress={pct ?? 0} />;
    body = (
      <div className="about-upd-row">
        <p className="about-upd-text">
          Downloading {st.version}
          {pct !== undefined ? ` · ${pct}%` : "…"}
          <span className="sub">
            {st.total ? `${mb(st.received)} of ${mb(st.total)} MB` : `${mb(st.received)} MB`} · you can keep working
          </span>
        </p>
      </div>
    );
  } else if (st.kind === "installing") {
    status = <Status path={`/releases/${st.version}`} status={<Wait label="installing" />} progress={100} />;
    body = (
      <div className="about-upd-row">
        <p className="about-upd-text">
          Installing {st.version}…<span className="sub">Downloaded and verified</span>
        </p>
      </div>
    );
  } else if (st.kind === "ready") {
    status = <Status path={`/releases/${st.version}`} status={<Code>205 Reset Content</Code>} />;
    body = (
      <div className="about-upd-row">
        <p className="about-upd-text">
          <strong>{st.version} is installed</strong>
          <span className="sub">Restart voidHTTP to finish. Your tabs come back.</span>
        </p>
        <button type="button" className="btn btn--primary" onClick={() => void u.restart()}>
          <RefreshCw {...ico} />
          Restart now
        </button>
      </div>
    );
  } else if (st.kind === "error") {
    const install = u.failed === "install";
    status = <Status path={install && u.target ? `/releases/${u.target}` : latest} status={<Code cls="fail">Failed</Code>} />;
    body = (
      <>
        <p className="upd-err">{st.message}</p>
        <div className="about-upd-row">
          <button type="button" className="upd-link" onClick={() => void openUrl(`${RELEASES_URL}/latest`)}>
            Download from GitHub
            <ExternalLink {...ico} />
          </button>
          <button type="button" className="btn" onClick={() => void (install ? u.install() : u.check())}>
            Try again
          </button>
        </div>
      </>
    );
  } else if (st.kind === "current") {
    status = <Status path={latest} status={<Code cls="redir">304 Not Modified</Code>} />;
    body = (
      <div className="about-upd-row">
        <p className="about-upd-text">
          You're on the latest version.
          {u.checkedAt && <span className="sub">Checked {ago(u.checkedAt)}</span>}
        </p>
        {checkAgain}
      </div>
    );
  } else {
    // checking, or idle for the moment before the first check starts
    status = <Status path={latest} status={<Wait label="pending" />} />;
    body = (
      <div className="about-upd-row">
        <p className="about-upd-text">
          Looking for a new version…<span className="sub">github.com/jimmyfish/voidhttp</span>
        </p>
        {checkAgain}
      </div>
    );
  }

  return (
    <>
      {status}
      <div className="about-upd-body">{body}</div>
    </>
  );
}

/** The licence as the response viewer's pretty JSON, line numbers in the gutter. */
function LicenseJson() {
  const k = (t: string) => <span className="k">"{t}"</span>;
  const s = (t: string, deny?: boolean) => <span className={deny ? "s deny" : "s"}>"{t}"</span>;
  const p = (t: string) => <span className="p">{t}</span>;
  const list = (key: string, items: string[], deny?: boolean) => [
    <>
      {"  "}
      {k(key)}
      {p(": [")}
    </>,
    ...items.map((x, i) => (
      <>
        {"    "}
        {s(x, deny)}
        {i < items.length - 1 && p(",")}
      </>
    )),
    <>
      {"  "}
      {p("],")}
    </>,
  ];
  const lines: ReactNode[] = [
    p("{"),
    <>
      {"  "}
      {k("license")}
      {p(": ")}
      {s("Apache-2.0 + Commons Clause")}
      {p(",")}
    </>,
    ...list("allow", ["use", "modify", "fork", "redistribute"]),
    ...list("deny", ["selling it", "paid hosting or support"], true),
    <>
      {"  "}
      {k("keep")}
      {p(": ")}
      {s("NOTICE and a link back here")}
    </>,
    p("}"),
  ];
  return (
    <pre className="about-json" aria-label="License">
      {lines.map((l, i) => (
        <span key={i} className="l">
          {l}
        </span>
      ))}
    </pre>
  );
}

function Headers() {
  return (
    <dl className="about-heads" aria-label="Headers">
      {HEADERS.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
