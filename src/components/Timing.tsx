import "./Timing.css";
import { useCallback, useState } from "react";
import type { HttpResponse, Timing, TimingPhase } from "../types";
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

/** 0.4 ms, 8.1 ms, 142 ms, 1.2 s, 30 s */
export function fmtMs(ms: number): string {
  if (ms >= 10_000) return `${Math.round(ms / 1000)} s`;
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`;
  if (ms < 10) return `${ms.toFixed(1)} ms`;
  return `${Math.round(ms)} ms`;
}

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

/** The elapsed time in the status line; opens the waterfall. A response kept before timing existed shows the plain time. */
export function TimingButton({ res }: { res: HttpResponse }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const t = res.timing;
  if (!t?.phases.length) return <span className="dim">{res.elapsedMs} ms</span>;
  const protocol = [res.httpVersion.replace(/^HTTP\/([23])\.0$/, "HTTP/$1"), t.tls].filter(Boolean).join(" · ");
  return (
    <span className="tm-wrap" ref={ref}>
      <button type="button" className="tm-btn" aria-haspopup="dialog" aria-expanded={open} title="Where the time went" onClick={() => setOpen(!open)}>
        {res.elapsedMs} ms
      </button>
      {open && (
        <div className="tm-pop" role="dialog" aria-label="Timing">
          <div className="tm-head">
            <strong>Timing</strong>
            <span className="tm-total">{res.elapsedMs} ms</span>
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
