import "./UpdatesPane.css";
import type { CSSProperties, ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useStore } from "../store";
import { useUpdates } from "../updates";
import { DEV_BUILD } from "../build";
import { RELEASES_URL, mb, releaseDate } from "../lib/updater";
import { ago } from "../lib/time";
import { BuildBadge } from "./BuildTag";
import { ReleaseNotes } from "./ReleaseNotes";
import { ArrowRight, Check, CircleArrowDown, ExternalLink, RefreshCw, X, ico } from "./Icon";

/**
 * Settings > Updates (approved 2026-12-02, preview .hallmark/preview/settings-updates.html, option D): the update drawn
 * like the Timing waterfall. Only the Check row shows until a check finds a new version; then the whole pipeline
 * (Check, Download, Verify, Install, Restart) does, each step done, running, next, skipped or failed.
 * Reads the same store as the title-strip chip and About.
 */

type StepKind = "done" | "run" | "ind" | "next" | "skip" | "fail" | "off";
interface Step {
  kind: StepKind;
  value: ReactNode;
  /** how far the running step is, 0..1; without it a running step slides */
  p?: number;
}

const STEPS = ["Check", "Download", "Verify", "Install", "Restart"] as const;
const skip: Step = { kind: "skip", value: "—" };

function StepRow({ n, label, step }: { n: number; label: string; step: Step }) {
  const run = step.kind === "run" || step.kind === "ind";
  return (
    <div className={`supd-step ${step.kind === "ind" ? "run ind" : step.kind}`}>
      <span className="n" aria-hidden="true">
        {step.kind === "done" ? <Check {...ico} /> : step.kind === "fail" ? <X {...ico} /> : n}
      </span>
      <span className="l">{label}</span>
      <span className="tr" role={run ? "progressbar" : undefined} aria-label={run ? label : undefined} aria-valuenow={step.p !== undefined ? Math.round(step.p * 100) : undefined}>
        <i style={step.p !== undefined ? ({ "--p": step.p } as CSSProperties) : undefined} />
      </span>
      <span className="v">{step.value}</span>
    </div>
  );
}

/** The rows under the pipeline: the launch check switch and where the release notes live. */
function SettingsRows({ dev }: { dev: boolean }) {
  const auto = useStore((s) => s.settings.autoUpdateCheck !== false);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="set-list">
      <div className="set-item" aria-disabled={dev || undefined}>
        <div className="set-text">
          <label htmlFor="set-auto-update">Check automatically</label>
          <span className="desc">{dev ? "Off in dev builds, so an update never replaces this build" : "Look for a new version when voidHTTP opens"}</span>
        </div>
        <div className="set-ctl">
          <input
            id="set-auto-update"
            className="switch"
            type="checkbox"
            role="switch"
            checked={!dev && auto}
            disabled={dev}
            onChange={(e) => setSettings({ autoUpdateCheck: e.target.checked ? undefined : false })}
          />
        </div>
      </div>
      <div className="set-item">
        <div className="set-text">
          <span className="set-label">{dev ? "Release build" : "Release notes"}</span>
          <span className="desc">{dev ? "The signed build from GitHub, which updates itself" : "What changed in each version"}</span>
        </div>
        <div className="set-ctl">
          <button type="button" className="upd-link" onClick={() => void openUrl(dev ? `${RELEASES_URL}/latest` : RELEASES_URL)}>
            <span>{dev ? "Get the release" : "Open on GitHub"}</span>
            <ExternalLink {...ico} />
          </button>
        </div>
      </div>
    </div>
  );
}

function Pipeline(p: { title: ReactNode; sub: ReactNode; badge?: ReactNode; steps: Step[]; extra?: ReactNode; foot: ReactNode; action?: ReactNode }) {
  return (
    <div className="supd-pipe" aria-live="polite">
      <div className="supd-head">
        <img src="/app-icon.png" alt="" />
        <div className="t">
          <strong>{p.title}</strong>
          <span>{p.sub}</span>
        </div>
        {p.badge}
      </div>
      <div className="supd-steps">
        {p.steps.map((s, i) => (
          <StepRow key={STEPS[i]} n={i + 1} label={STEPS[i]} step={s} />
        ))}
      </div>
      {p.extra}
      <div className="supd-foot">
        <p>{p.foot}</p>
        {p.action}
      </div>
    </div>
  );
}

/** A dev build: only the Check step, switched off, and where the build comes from. */
function DevPane() {
  const b = DEV_BUILD!;
  const at = new Date(b.at).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="set-pane">
      <h4>Updates</h4>
      <Pipeline
        title={b.describe || "dev build"}
        sub="Dev build · updates are off"
        badge={<BuildBadge />}
        steps={[{ kind: "off", value: "off in dev" }]}
        extra={
          <dl className="supd-facts">
            {b.tag && b.ahead > 0 && (
              <>
                <dt>Ahead</dt>
                <dd>
                  {b.ahead} commit{b.ahead === 1 ? "" : "s"} after {b.tag}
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
          </dl>
        }
        foot="An update would replace this build, so updates stay off."
      />
      <SettingsRows dev />
    </div>
  );
}

export function UpdatesPane() {
  const u = useUpdates();
  if (DEV_BUILD) return <DevPane />;
  const st = u.state;
  const cur = u.version;
  const size = u.size ? `${mb(u.size)} MB` : undefined;
  const checkBtn = (label: string) => (
    <button type="button" className="btn" disabled={st.kind === "checking"} onClick={() => void u.check()}>
      <RefreshCw {...ico} />
      {label}
    </button>
  );
  const arrow = (to: string) => (
    <>
      {cur}
      <ArrowRight {...ico} />
      <span className="to">{to}</span>
    </>
  );

  let title: ReactNode = cur;
  let sub: ReactNode;
  let steps: Step[];
  let extra: ReactNode = null;
  let foot: ReactNode;
  let action: ReactNode = null;

  if (st.kind === "available") {
    const date = releaseDate(st.date);
    title = arrow(st.version);
    sub = date ? `Released ${date}` : "A new version is out";
    steps = [{ kind: "done", value: "200" }, { kind: "next", value: "ready" }, { kind: "skip", value: "signature" }, skip, skip];
    extra = <ReleaseNotes notes={st.notes} />;
    foot = (
      <>
        <strong>{st.version}</strong> is ready to download.
      </>
    );
    action = (
      <button type="button" className="btn btn--primary" onClick={() => void u.install()}>
        <CircleArrowDown {...ico} />
        Install update
      </button>
    );
  } else if (st.kind === "downloading") {
    const p = st.total ? st.received / st.total : undefined;
    title = arrow(st.version);
    sub = "Downloading · you can keep working";
    steps = [
      { kind: "done", value: "200" },
      { kind: p !== undefined ? "run" : "ind", value: st.total ? `${mb(st.received)} / ${mb(st.total)} MB` : `${mb(st.received)} MB`, p },
      { kind: "skip", value: "signature" },
      skip,
      skip,
    ];
    foot = p !== undefined ? `${Math.floor(p * 100)}% · it finishes on its own.` : "It finishes on its own.";
  } else if (st.kind === "installing") {
    title = arrow(st.version);
    sub = "Installing…";
    steps = [{ kind: "done", value: "200" }, { kind: "done", value: size ?? "done" }, { kind: "ind", value: "signature" }, { kind: "next", value: "—" }, skip];
    foot = "Downloaded. Checking the signature, then replacing the app.";
  } else if (st.kind === "ready") {
    title = arrow(st.version);
    sub = "Installed · restart to finish";
    steps = [
      { kind: "done", value: "200" },
      { kind: "done", value: size ?? "done" },
      { kind: "done", value: "signed" },
      { kind: "done", value: st.version },
      { kind: "next", value: "your call" },
    ];
    foot = "Restart to finish. Your tabs come back.";
    action = (
      <button type="button" className="btn btn--primary" onClick={() => void u.restart()}>
        <RefreshCw {...ico} />
        Restart now
      </button>
    );
  } else if (st.kind === "error" && u.failed === "install") {
    // where it stopped: the download, the signature, or replacing the app
    const target = u.target ?? "the update";
    const sig = /signature/i.test(st.message);
    title = u.target ? arrow(u.target) : cur;
    sub = `Couldn't install ${target}`;
    const fail: Step = { kind: "fail", value: sig ? "bad signature" : "failed" };
    steps =
      u.failedAt === "download"
        ? [{ kind: "done", value: "200" }, fail, skip, skip, skip]
        : sig
          ? [{ kind: "done", value: "200" }, { kind: "done", value: size ?? "done" }, fail, skip, skip]
          : [{ kind: "done", value: "200" }, { kind: "done", value: size ?? "done" }, { kind: "done", value: "signed" }, fail, skip];
    foot = (
      <>
        {cur} is unchanged.<span className="sub">{st.message}</span>
      </>
    );
    action = (
      <button type="button" className="btn" onClick={() => void u.install()}>
        Try again
      </button>
    );
  } else if (st.kind === "error") {
    const timeout = /time(d)? ?out/i.test(st.message);
    sub = "Couldn't check for updates";
    steps = [{ kind: "fail", value: timeout ? "timed out" : "failed" }];
    foot = <span className="sub">{st.message}</span>;
    action = (
      <button type="button" className="btn" onClick={() => void u.check()}>
        Try again
      </button>
    );
  } else if (st.kind === "current") {
    sub = "The latest version";
    steps = [{ kind: "done", value: "304" }];
    foot = (
      <>
        You're on the latest version.
        {u.checkedAt && <span className="sub">Checked {ago(u.checkedAt)}</span>}
      </>
    );
    action = checkBtn("Check again");
  } else if (st.kind === "checking") {
    sub = "Checking GitHub…";
    steps = [{ kind: "ind", value: "pending" }];
    foot = "Asking GitHub for the latest release…";
    action = checkBtn("Checking…");
  } else {
    sub = "Not checked yet";
    steps = [{ kind: "next", value: "not sent" }];
    foot = "voidHTTP checks when it opens, or check now.";
    action = checkBtn("Check now");
  }

  return (
    <div className="set-pane">
      <h4>Updates</h4>
      <Pipeline title={title} sub={sub} steps={steps} extra={extra} foot={foot} action={action} />
      <SettingsRows dev={false} />
    </div>
  );
}
