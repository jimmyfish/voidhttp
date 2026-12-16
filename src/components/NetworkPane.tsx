import "./NetworkPane.css";
import { useState } from "react";
import { SetPicker } from "./SetPicker";
import { useStore } from "../store";
import type { NetSettings } from "../types";
import { COPY } from "../lib/platform";
import { CircleCheck, Globe, Link, Server, TriangleAlert, ico } from "./Icon";
import { DNS_PROVIDERS, checkHost, netSettings, useNetProblems, type NetCheck } from "../lib/net";
import { SetItem } from "./SetItem";

/** "your Mac" on macOS, "your PC" on Windows, "your computer" on Linux. */
const YOURS = COPY.here.replace(/^this /, "your ");

/** Settings > Network: secure DNS, a proxy (Cloudflare WARP in proxy mode) and a connection check.
 * Applies to HTTP, WebSocket and gRPC alike; see src/lib/net.ts and src-tauri/src/net.rs. */
export function NetworkPane() {
  const raw = useStore((s) => s.settings.network);
  const setSettings = useStore((s) => s.setSettings);
  const n = netSettings(raw);
  const set = (patch: Partial<NetSettings>) => setSettings({ network: { ...raw, ...patch } });
  const problems = useNetProblems();
  const dnsProblem = problems.find((p) => p.startsWith("Secure DNS"));
  const proxyProblem = problems.find((p) => p.startsWith("Proxy"));
  const other = problems.filter((p) => p !== dnsProblem && p !== proxyProblem);
  const provider = DNS_PROVIDERS.find((p) => p.id === n.provider);

  const [host, setHost] = useState("");
  const [testing, setTesting] = useState(false);
  const [check, setCheck] = useState<NetCheck | string | null>(null);
  const test = async () => {
    if (!host.trim() || testing) return;
    setTesting(true);
    setCheck(null);
    try {
      setCheck(await checkHost(host));
    } catch (e) {
      setCheck(String(e));
    }
    setTesting(false);
  };

  return (
    <div className="set-pane">
      <h4>Network</h4>
      <div className="set-group">DNS</div>
      <div className="set-list">
        <SetItem id="set-dns" label="Secure DNS" desc="Look up hostnames over HTTPS, like Chrome's secure DNS. Gets past DNS blocking by your ISP.">
          <input id="set-dns" className="switch" type="checkbox" role="switch" checked={n.secureDns} onChange={(e) => set({ secureDns: e.target.checked })} />
        </SetItem>
        {n.secureDns && (
          <>
            <SetItem id="set-dns-provider" label="Provider" desc="Who answers the lookups" className="set-item--sub">
              <SetPicker
                id="set-dns-provider"
                label="Provider"
                className="set-provider"
                menuClass="set-provider-menu"
                lead={<Server {...ico} />}
                face={
                  <>
                    <span className="name">{provider?.name ?? n.provider}</span>
                    {provider && <span className="meta">{provider.where}</span>}
                  </>
                }
                value={n.provider}
                items={() => DNS_PROVIDERS.map((p) => ({ value: p.id, label: p.name, meta: p.where }))}
                onPick={(provider) => set({ provider })}
              />
            </SetItem>
            {n.provider === "custom" && (
              <SetItem id="set-dns-url" label="Server URL" desc="A DNS-over-HTTPS endpoint (RFC 8484)" className="set-item--sub">
                <span className="set-fld">
                  <Link {...ico} />
                  <input
                    id="set-dns-url"
                    className="field set-wide"
                    placeholder="https://dns.example.com/dns-query"
                    spellCheck={false}
                    value={n.dohUrl}
                    onChange={(e) => set({ dohUrl: e.target.value })}
                  />
                </span>
              </SetItem>
            )}
            <SetItem id="set-dns-fallback" label="Fall back to system DNS" desc={<>When secure DNS has no answer, ask {YOURS}'s DNS. Keeps intranet hosts on your VPN working.</>} className="set-item--sub">
              <input id="set-dns-fallback" className="switch" type="checkbox" role="switch" checked={n.fallback} onChange={(e) => set({ fallback: e.target.checked })} />
            </SetItem>
            <SetItem id="set-dns-system" label="Always use system DNS for" desc={<>Intranet domains, comma separated. Lookups for them never leave {YOURS}.</>} className="set-item--sub">
              <span className="set-fld">
                <Globe {...ico} />
                <input
                  id="set-dns-system"
                  className="field set-wide"
                  placeholder="*.corp.local, *.internal"
                  spellCheck={false}
                  value={n.systemDomains}
                  onChange={(e) => set({ systemDomains: e.target.value })}
                />
              </span>
            </SetItem>
          </>
        )}
        {dnsProblem && (
          <p className="set-problem" role="alert">
            <TriangleAlert {...ico} />
            {dnsProblem}
          </p>
        )}
      </div>

      <div className="set-group">Proxy</div>
      <div className="set-list">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label" id="set-proxy">
              Proxy
            </span>
            <span className="desc">Send HTTP, WebSocket and gRPC traffic through a proxy</span>
          </div>
          <div className="set-ctl">
            <div className="seg seg--lg" role="group" aria-labelledby="set-proxy">
              {(
                [
                  ["none", "None"],
                  ["socks5", "SOCKS5"],
                  ["http", "HTTP"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={n.proxy === id} onClick={() => set({ proxy: id })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {n.proxy !== "none" && (
          <>
            <SetItem id="set-proxy-addr" label="Address" desc="Cloudflare WARP in proxy mode listens on 127.0.0.1:40000. The proxy looks up hostnames itself." className="set-item--sub">
              <span className="set-fld">
                <Server {...ico} />
                <input
                  id="set-proxy-addr"
                  className="field set-wide"
                  placeholder="127.0.0.1:40000"
                  spellCheck={false}
                  value={n.proxyAddr}
                  onChange={(e) => set({ proxyAddr: e.target.value })}
                />
              </span>
            </SetItem>
            <SetItem id="set-proxy-skip" label="Skip proxy for" desc="Hosts reached directly, comma separated. localhost always is." className="set-item--sub">
              <span className="set-fld">
                <Globe {...ico} />
                <input
                  id="set-proxy-skip"
                  className="field set-wide"
                  placeholder="*.corp.local, 10.0.0.5"
                  spellCheck={false}
                  value={n.proxySkip}
                  onChange={(e) => set({ proxySkip: e.target.value })}
                />
              </span>
            </SetItem>
          </>
        )}
        {proxyProblem && (
          <p className="set-problem" role="alert">
            <TriangleAlert {...ico} />
            {proxyProblem}
          </p>
        )}
      </div>
      {other.map((p) => (
        <p key={p} className="set-problem" role="alert">
          <TriangleAlert {...ico} />
          {p}
        </p>
      ))}

      <div className="set-group">Test</div>
      <div className="set-list">
        <SetItem id="set-net-host" label="Check a host" desc="Look up, connect and finish a TLS handshake with the settings above">
          <form
            className="net-test"
            onSubmit={(e) => {
              e.preventDefault();
              void test();
            }}
          >
            <span className="set-fld">
              <Globe {...ico} />
              <input
                id="set-net-host"
                className="field"
                placeholder="api.example.com"
                spellCheck={false}
                value={host}
                onChange={(e) => setHost(e.target.value)}
              />
            </span>
            <button type="submit" className="btn" disabled={testing || !host.trim()}>
              {testing ? "Testing…" : "Test"}
            </button>
          </form>
        </SetItem>
        {typeof check === "string" && (
          <div className="net-result" role="status">
            <span className="set-status bad">
              <TriangleAlert {...ico} />
              {check}
            </span>
          </div>
        )}
        {check && typeof check !== "string" && (
          <div className="net-result" role="status">
            {check.ok ? (
              <span className="set-status ok">
                <CircleCheck {...ico} />
                Reachable · {check.ms} ms
              </span>
            ) : (
              <span className="set-status bad">
                <TriangleAlert {...ico} />
                {`${check.steps[check.steps.length - 1]?.name ?? "Check"} failed`}
              </span>
            )}
            <dl className="net-steps">
              {check.steps.map((st) => (
                <div key={st.name} className="net-step">
                  <dt>{st.name}</dt>
                  <dd className={st.ok ? undefined : "bad"}>{st.detail}</dd>
                </div>
              ))}
            </dl>
            {check.hint && <span className="net-hint">{check.hint}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
