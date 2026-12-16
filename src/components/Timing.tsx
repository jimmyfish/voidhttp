import "./Timing.css";
import { useCallback, useEffect, useState } from "react";
import type { Timing, TimingPhase } from "../types";
import { fmtMs } from "../lib/time";
import { useDismiss } from "./useDismiss";
import { CornerDownRight, RefreshCw, ico } from "./Icon";

// Timing (approved 2026-12-01, preview .hallmark/preview/timing.html): the elapsed time in the status
// line opens a waterfall of the send's phases; a failed send shows the same rows in its error box.

const LABEL: Record<TimingPhase["name"], string> = {
  dns: "DNS lookup",
  tcp: "TCP connect",
  tls: "TLS handshake",
  wait: "Waiting (TTFB)",
  download: "Download",
};

const TITLE: Record<TimingPhase["name"], string> = {
  dns: "Name to address. Uses Secure DNS when it is on in Settings › Network",
  tcp: "Opening the connection, through the proxy when one is set",
  tls: "Agreeing on encryption and checking the server's certificate",
  wait: "Time to first byte: sending the request and the server working on it",
  download: "Reading the body to its end",
};

/** Where a timeout hit, for "Timed out after 30 s …". */
const DURING: Record<TimingPhase["name"], string> = {
  dns: "during the DNS lookup",
  tcp: "while connecting",
  tls: "during the TLS handshake",
  wait: "waiting for the server's first byte",
  download: "during the download",
};

const HINT: Record<TimingPhase["name"], string> = {
  dns: "The name didn't resolve. Check the host, or Secure DNS in Settings › Network.",
  tcp: "Nothing answered on this port. Check the host and port, the proxy, or whether this host needs your VPN.",
  tls: "The server took the connection but never finished TLS. Check the port, or whether this host needs your VPN.",
  wait: "Connected, but the server didn't answer in time. If it is just slow, raise the timeout in the request's Settings tab.",
  download: "The body stopped arriving before it was complete.",
};

const CONNECTION: TimingPhase["name"][] = ["dns", "tcp", "tls"];

function Row({ p, total }: { p: TimingPhase; total: number }) {
  const span = Math.max(total, 0.001);
  const kind = p.open ? " tm-row--fail" : p.name === "wait" ? " tm-row--wait" : p.name === "download" ? " tm-row--x" : "";
  return (
    <div className={`tm-row${kind}`} title={TITLE[p.name]}>
      <span className="tm-l">{LABEL[p.name]}</span>
      <span className="tm-track">
        <i style={{ ["--s" as string]: `${(p.startMs / span) * 100}%`, ["--w" as string]: `${(p.ms / span) * 100}%` }} />
      </span>
      <span className="tm-v">{p.open ? "timed out" : fmtMs(p.ms)}</span>
    </div>
  );
}

function Facts({ rows }: { rows: [string, string | undefined][] }) {
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  if (!shown.length) return null;
  return (
    <dl className="tm-facts">
      {shown.map(([k, v]) => (
        <div key={k} className="tm-fact">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "After 1 redirect, 38 ms" / "After the auth challenge, 12 ms" */
function before(t: Timing): string | undefined {
  const parts = [
    t.redirects > 0 && `${t.redirects} ${t.redirects === 1 ? "redirect" : "redirects"}`,
    t.challenges > 0 && "the auth challenge",
  ].filter(Boolean);
  return parts.length ? `After ${parts.join(" and ")}, ${fmtMs(t.beforeMs)}` : undefined;
}

const cap = (s?: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function Waterfall({ t, open }: { t: Timing; open?: boolean }) {
  const conn = t.phases.filter((p) => CONNECTION.includes(p.name));
  const exchange = t.phases.filter((p) => !CONNECTION.includes(p.name));
  const earlier = before(t);
  return (
    <>
      {earlier && (
        <p className="tm-note">
          <CornerDownRight {...ico} />
          {earlier}
        </p>
      )}
      <div className="tm-sec">Connection</div>
      {t.reused ? (
        <p className="tm-note">
          <RefreshCw {...ico} />
          Reused a kept-alive connection: no DNS, connect or TLS.
        </p>
      ) : (
        conn.map((p) => <Row key={p.name} p={p} total={t.totalMs} />)
      )}
      {(exchange.length > 0 || !open) && <div className="tm-sec">Request</div>}
      {exchange.map((p) => (
        <Row key={p.name} p={p} total={t.totalMs} />
      ))}
    </>
  );
}

/** .tm-pop's width in Timing.css */
const POP_WIDTH = 380;

/**
 * The elapsed time in the status line (an HTTP response's, a gRPC call's); opens the waterfall.
 * A result kept before timing existed shows the plain `label`.
 */
export function TimingButton({ t, label, protocol, title = "Timing" }: { t?: Timing; label: string; protocol?: string; title?: string }) {
  // where the popover sits in the window: it is position: fixed, since the status line sits in a row that
  // scrolls sideways (.subtabs, overflow hidden) and would clip anything hanging below it
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const open = !!at;
  const close = useCallback(() => setAt(null), []);
  const ref = useDismiss<HTMLSpanElement>(open, close);
  // the anchor moves on a resize or a scroll: close rather than float away from it
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, close]);
  if (!t?.phases.length) return <span className="dim">{label}</span>;
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open) return close();
    const r = e.currentTarget.getBoundingClientRect();
    // right edge 120px past the time, as before; kept inside the window
    const left = Math.max(8, Math.min(r.right + 120 - POP_WIDTH, window.innerWidth - POP_WIDTH - 8));
    setAt({ top: r.bottom + 8, left });
  };
  return (
    <span className="tm-wrap" ref={ref}>
      <button type="button" className="tm-btn" aria-haspopup="dialog" aria-expanded={open} title="Where the time went" onClick={toggle}>
        {label}
      </button>
      {at && (
        <div className="tm-pop" role="dialog" aria-label={title} style={{ top: at.top, left: at.left }}>
          <div className="tm-head">
            <strong>{title}</strong>
            <span className="tm-total">{label}</span>
          </div>
          <Waterfall t={t} />
          <Facts
            rows={[
              ["Remote", t.remote],
              ["Protocol", protocol],
              ["DNS", t.reused ? undefined : cap(t.dns)],
              ["Connection", t.reused ? "Reused" : "New"],
            ]}
          />
        </div>
      )}
    </span>
  );
}

/** The phase a failed send ended in, if it got that far. */
export function failedPhase(t?: Timing): TimingPhase | undefined {
  return t?.phases.find((p) => p.open);
}

/** "Request timed out" said where: "Timed out after 30 s during the TLS handshake". */
export function failMessage(message: string, t?: Timing): string {
  const p = failedPhase(t);
  if (!t || !p || message !== "Request timed out") return message;
  return `Timed out after ${fmtMs(t.totalMs)} ${DURING[p.name]}`;
}

/** The waterfall inside the error box of a send that got no response. */
export function TimingCard({ t }: { t: Timing }) {
  const p = failedPhase(t);
  return (
    <div className="tm tm--card" aria-label="Timing">
      <Waterfall t={t} open />
      <Facts
        rows={[
          ["Remote", t.remote],
          ["DNS", cap(t.dns)],
        ]}
      />
      {p && <p className="tm-hint">{HINT[p.name]}</p>}
    </div>
  );
}
