import "./SettingsModal.css";
import { useEffect, useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Shell } from "./Shell";
import { Select } from "./Select";
import { useStore, type SettingsSection } from "../store";
import type { NetSettings } from "../types";
import { CircleArrowDown, CircleCheck, ExternalLink, FileBadge, Keyboard, Network, Send, Settings2 as Gear, TriangleAlert, Type, ico } from "./Icon";
import { useUpdates } from "../updates";
import { DEV_BUILD } from "../build";
import { BuildBadge } from "./BuildTag";
import { CertificatesPane } from "./CertificatesPane";
import { ShortcutsPane } from "./ShortcutsPane";
import { RELEASES_URL } from "../lib/updater";
import { ago } from "../lib/time";
import { systemFonts } from "../lib/fonts";
import { DNS_PROVIDERS, checkHost, netSettings, useNetProblems, type NetCheck } from "../lib/net";
import { BUILTIN, DEFAULT_SCHEME, FAMILIES, SCHEMES, schemeSwatch, type BuiltinId } from "../lib/themes";

/** Fallback suggestions when the system font list is unavailable (browser dev build). */
const UI_FONTS = ["Inter", "SF Pro Text", "Helvetica Neue", "Avenir Next", "IBM Plex Sans", "Roboto", "Georgia"];
const MONO_FONTS = ["JetBrains Mono", "SF Mono", "Menlo", "Monaco", "Fira Code", "IBM Plex Mono", "Cascadia Code", "Courier New"];
const UI_SIZES = [12, 13, 14, 15, 16, 17, 18];
const CODE_SIZES = [11, 12, 13, 14, 15, 16];

/** The one app-wide settings dialog: appearance (theme, fonts), request defaults, network, certificates and updates. */
export function SettingsModal({ onClose, section: initial }: { onClose: () => void; section?: SettingsSection }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [section, setSection] = useState<SettingsSection>(initial ?? "appearance");
  // ⌘/ while Settings is open on another section moves it to Shortcuts
  useEffect(() => {
    if (initial) setSection(initial);
  }, [initial]);
  const theme = settings.theme ?? "auto";
  const [fonts, setFonts] = useState({ all: UI_FONTS, mono: MONO_FONTS });
  useEffect(() => {
    let live = true;
    systemFonts().then((f) => {
      if (live && f.all.length) setFonts({ all: f.all, mono: f.mono.length ? f.mono : MONO_FONTS });
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <Shell title="Settings" sub="Applies to every project" icon={<Gear {...ico} />} onClose={onClose} wide>
      <div className="sh-body sh-body--end">
        <div className="vars settings">
          <ul>
            <li>
              <button type="button" aria-current={section === "appearance"} onClick={() => setSection("appearance")}>
                <Type {...ico} />
                Appearance
              </button>
            </li>
            <li>
              <button type="button" aria-current={section === "requests"} onClick={() => setSection("requests")}>
                <Send {...ico} />
                Requests
              </button>
            </li>
            <li>
              <button type="button" aria-current={section === "network"} onClick={() => setSection("network")}>
                <Network {...ico} />
                Network
              </button>
            </li>
            <li>
              <button type="button" aria-current={section === "certificates"} onClick={() => setSection("certificates")}>
                <FileBadge {...ico} />
                Certificates
              </button>
            </li>
            <li>
              <button type="button" aria-current={section === "shortcuts"} onClick={() => setSection("shortcuts")}>
                <Keyboard {...ico} />
                Shortcuts
              </button>
            </li>
            <li>
              <button type="button" aria-current={section === "updates"} onClick={() => setSection("updates")}>
                <CircleArrowDown {...ico} />
                Updates
              </button>
            </li>
          </ul>

          {section === "appearance" ? (
            <div className="set-pane">
              <h4>Appearance</h4>
              <div className="set-list">
                <div className="set-item">
                  <div className="set-text">
                    <span className="set-label" id="set-theme">
                      Theme
                    </span>
                    <span className="desc">Auto follows your Mac's appearance</span>
                  </div>
                  <div className="set-ctl">
                    <div className="seg seg--lg" role="group" aria-labelledby="set-theme">
                      {(["auto", "light", "dark"] as const).map((t) => (
                        <button key={t} type="button" aria-pressed={theme === t} onClick={() => setSettings({ theme: t === "auto" ? undefined : t })}>
                          {t[0].toUpperCase() + t.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {theme === "auto" ? (
                  <>
                    <SchemeRow id="set-scheme-light" label="Light theme" desc="Used while your Mac is light" value={settings.lightScheme ?? DEFAULT_SCHEME.light} onChange={(lightScheme) => setSettings({ lightScheme })} />
                    <SchemeRow id="set-scheme-dark" label="Dark theme" desc="Used while your Mac is dark" value={settings.darkScheme ?? DEFAULT_SCHEME.dark} onChange={(darkScheme) => setSettings({ darkScheme })} />
                  </>
                ) : (
                  <SchemeRow
                    id="set-scheme"
                    label="Color scheme"
                    desc="Any scheme, light or dark"
                    value={(theme === "dark" ? settings.darkScheme : settings.lightScheme) ?? DEFAULT_SCHEME[theme]}
                    onChange={(v) => setSettings(theme === "dark" ? { darkScheme: v } : { lightScheme: v })}
                  />
                )}
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-compact">Compact mode</label>
                    <span className="desc">UI elements take up less screen space</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-compact"
                      className="switch"
                      type="checkbox"
                      role="switch"
                      checked={settings.compact === true}
                      onChange={(e) => setSettings({ compact: e.target.checked || undefined })}
                    />
                  </div>
                </div>
                <FontRow
                  id="set-ui-font"
                  label="Interface font"
                  desc="Menus, tabs and dialogs"
                  placeholder="System default"
                  fonts={fonts.all}
                  font={settings.fontUi}
                  size={settings.fontSizeUi ?? 14}
                  sizes={UI_SIZES}
                  onFont={(fontUi) => setSettings({ fontUi })}
                  onSize={(n) => setSettings({ fontSizeUi: n === 14 ? undefined : n })}
                />
                <FontRow
                  id="set-code-font"
                  label="Code font"
                  desc="URLs, bodies and responses"
                  placeholder="System monospace"
                  fonts={fonts.mono}
                  font={settings.fontMono}
                  size={settings.fontSizeCode ?? 13}
                  sizes={CODE_SIZES}
                  onFont={(fontMono) => setSettings({ fontMono })}
                  onSize={(n) => setSettings({ fontSizeCode: n === 13 ? undefined : n })}
                />
                <div className="set-sample" aria-label="Sample">
                  <span className="set-sample-ui">
                    Create customer <span className="muted">trx-service / Customers</span>
                  </span>
                  <code>
                    <span className="m m-POST">POST</span> {"{{baseUrl}}"}/v1/customers
                  </code>
                </div>
              </div>
              <button
                type="button"
                className="link set-reset"
                onClick={() => setSettings({ theme: undefined, lightScheme: undefined, darkScheme: undefined, compact: undefined, fontUi: undefined, fontMono: undefined, fontSizeUi: undefined, fontSizeCode: undefined })}
              >
                Reset to defaults
              </button>
            </div>
          ) : section === "updates" ? (
            <UpdatesPane />
          ) : section === "network" ? (
            <NetworkPane />
          ) : section === "shortcuts" ? (
            <ShortcutsPane />
          ) : section === "certificates" ? (
            <CertificatesPane onOpenRequests={() => setSection("requests")} />
          ) : (
            <div className="set-pane">
              <h4>Requests</h4>
              <div className="set-list">
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-timeout">Timeout</label>
                    <span className="desc">How long to wait for a response before giving up</span>
                  </div>
                  <div className="set-ctl">
                    <span className="unit-field">
                      <input
                        id="set-timeout"
                        className="field"
                        type="number"
                        min={1}
                        value={settings.timeoutMs}
                        onChange={(e) => setSettings({ timeoutMs: Math.max(1, Number(e.target.value) || 30000) })}
                      />
                      <span className="unit">ms</span>
                    </span>
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-redirects">Follow redirects</label>
                    <span className="desc">Follow 3xx responses to their Location</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-redirects"
                      className="switch"
                      type="checkbox"
                      role="switch"
                      checked={settings.followRedirects}
                      onChange={(e) => setSettings({ followRedirects: e.target.checked })}
                    />
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-insecure">Skip TLS verification</label>
                    <span className="desc">Accept self-signed or invalid certificates. Use only for local servers.</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-insecure"
                      className="switch switch--warn"
                      type="checkbox"
                      role="switch"
                      checked={settings.insecure}
                      onChange={(e) => setSettings({ insecure: e.target.checked })}
                    />
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-scripts">Run scripts</label>
                    <span className="desc">Run pre-request and post-response scripts on each send, including those from imported collections</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-scripts"
                      className="switch"
                      type="checkbox"
                      role="switch"
                      checked={settings.runScripts !== false}
                      onChange={(e) => setSettings({ runScripts: e.target.checked })}
                    />
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-keep">Keep responses in history</label>
                    <span className="desc">Status, headers and body of each send, stored on this Mac as received</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-keep"
                      className="switch"
                      type="checkbox"
                      role="switch"
                      checked={settings.keepResponses !== false}
                      onChange={(e) => setSettings({ keepResponses: e.target.checked })}
                    />
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-keep-max">Largest body kept</label>
                    <span className="desc">Bigger responses keep only status and headers</span>
                  </div>
                  <div className="set-ctl">
                    <span className="unit-field">
                      <input
                        id="set-keep-max"
                        className="field"
                        type="number"
                        min={1}
                        disabled={settings.keepResponses === false}
                        value={settings.keepResponseMaxMb ?? 1}
                        onChange={(e) => setSettings({ keepResponseMaxMb: Math.max(1, Number(e.target.value) || 1) })}
                      />
                      <span className="unit">MB</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}

/** Settings > Network: secure DNS, a proxy (Cloudflare WARP in proxy mode) and a connection check.
 * Applies to HTTP, WebSocket and gRPC alike; see src/lib/net.ts and src-tauri/src/net.rs. */
function NetworkPane() {
  const raw = useStore((s) => s.settings.network);
  const setSettings = useStore((s) => s.setSettings);
  const n = netSettings(raw);
  const set = (patch: Partial<NetSettings>) => setSettings({ network: { ...raw, ...patch } });
  const problems = useNetProblems();
  const dnsProblem = problems.find((p) => p.startsWith("Secure DNS"));
  const proxyProblem = problems.find((p) => p.startsWith("Proxy"));
  const other = problems.filter((p) => p !== dnsProblem && p !== proxyProblem);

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
        <div className="set-item">
          <div className="set-text">
            <label htmlFor="set-dns">Secure DNS</label>
            <span className="desc">Look up hostnames over HTTPS, like Chrome's secure DNS. Gets past DNS blocking by your ISP.</span>
          </div>
          <div className="set-ctl">
            <input id="set-dns" className="switch" type="checkbox" role="switch" checked={n.secureDns} onChange={(e) => set({ secureDns: e.target.checked })} />
          </div>
        </div>
        {n.secureDns && (
          <>
            <div className="set-item set-item--sub">
              <div className="set-text">
                <label htmlFor="set-dns-provider">Provider</label>
                <span className="desc">Who answers the lookups</span>
              </div>
              <div className="set-ctl">
                <Select id="set-dns-provider" className="field set-wide" value={n.provider} onChange={(e) => set({ provider: e.target.value })}>
                  {DNS_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {n.provider === "custom" && (
              <div className="set-item set-item--sub">
                <div className="set-text">
                  <label htmlFor="set-dns-url">Server URL</label>
                  <span className="desc">A DNS-over-HTTPS endpoint (RFC 8484)</span>
                </div>
                <div className="set-ctl">
                  <input
                    id="set-dns-url"
                    className="field set-wide"
                    placeholder="https://dns.example.com/dns-query"
                    spellCheck={false}
                    value={n.dohUrl}
                    onChange={(e) => set({ dohUrl: e.target.value })}
                  />
                </div>
              </div>
            )}
            <div className="set-item set-item--sub">
              <div className="set-text">
                <label htmlFor="set-dns-fallback">Fall back to system DNS</label>
                <span className="desc">When secure DNS has no answer, ask your Mac's DNS. Keeps intranet hosts on your VPN working.</span>
              </div>
              <div className="set-ctl">
                <input id="set-dns-fallback" className="switch" type="checkbox" role="switch" checked={n.fallback} onChange={(e) => set({ fallback: e.target.checked })} />
              </div>
            </div>
            <div className="set-item set-item--sub">
              <div className="set-text">
                <label htmlFor="set-dns-system">Always use system DNS for</label>
                <span className="desc">Intranet domains, comma separated. Lookups for them never leave your Mac.</span>
              </div>
              <div className="set-ctl">
                <input
                  id="set-dns-system"
                  className="field set-wide"
                  placeholder="*.corp.local, *.internal"
                  spellCheck={false}
                  value={n.systemDomains}
                  onChange={(e) => set({ systemDomains: e.target.value })}
                />
              </div>
            </div>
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
            <div className="set-item set-item--sub">
              <div className="set-text">
                <label htmlFor="set-proxy-addr">Address</label>
                <span className="desc">Cloudflare WARP in proxy mode listens on 127.0.0.1:40000. The proxy looks up hostnames itself.</span>
              </div>
              <div className="set-ctl">
                <input
                  id="set-proxy-addr"
                  className="field set-wide"
                  placeholder="127.0.0.1:40000"
                  spellCheck={false}
                  value={n.proxyAddr}
                  onChange={(e) => set({ proxyAddr: e.target.value })}
                />
              </div>
            </div>
            <div className="set-item set-item--sub">
              <div className="set-text">
                <label htmlFor="set-proxy-skip">Skip proxy for</label>
                <span className="desc">Hosts reached directly, comma separated. localhost always is.</span>
              </div>
              <div className="set-ctl">
                <input
                  id="set-proxy-skip"
                  className="field set-wide"
                  placeholder="*.corp.local, 10.0.0.5"
                  spellCheck={false}
                  value={n.proxySkip}
                  onChange={(e) => set({ proxySkip: e.target.value })}
                />
              </div>
            </div>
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
        <div className="set-item">
          <div className="set-text">
            <label htmlFor="set-net-host">Check a host</label>
            <span className="desc">Look up, connect and finish a TLS handshake with the settings above</span>
          </div>
          <div className="set-ctl">
            <form
              className="net-test"
              onSubmit={(e) => {
                e.preventDefault();
                void test();
              }}
            >
              <input
                id="set-net-host"
                className="field"
                placeholder="api.example.com"
                spellCheck={false}
                value={host}
                onChange={(e) => setHost(e.target.value)}
              />
              <button type="submit" className="btn" disabled={testing || !host.trim()}>
                {testing ? "Testing…" : "Test"}
              </button>
            </form>
          </div>
        </div>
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

/** Settings > Updates in a dev build: where it comes from, and the updater switched off so it never replaces this build. */
function DevUpdatesPane({ version }: { version: string }) {
  const b = DEV_BUILD!;
  const where = [b.describe, b.branch && `on branch ${b.branch}`].filter(Boolean).join(" ");
  return (
    <div className="set-pane">
      <h4>Updates</h4>
      <div className="set-list">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label">
              voidHTTP {version}
              <BuildBadge />
            </span>
            <span className="desc">{where ? `${where} · ` : ""}updates are off in dev builds</span>
          </div>
          <div className="set-ctl">
            <button type="button" className="upd-link" onClick={() => void openUrl(`${RELEASES_URL}/latest`)}>
              Get the release
              <ExternalLink {...ico} />
            </button>
          </div>
        </div>
        <div className="set-item" aria-disabled="true">
          <div className="set-text">
            <label htmlFor="set-auto-update">Check automatically</label>
            <span className="desc">Off in dev builds, so an update never replaces this build</span>
          </div>
          <div className="set-ctl">
            <input id="set-auto-update" className="switch" type="checkbox" role="switch" checked={false} disabled readOnly />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <span className="set-label">Release notes</span>
            <span className="desc">What changed in each version</span>
          </div>
          <div className="set-ctl">
            <button type="button" className="upd-link" onClick={() => void openUrl(RELEASES_URL)}>
              Open on GitHub
              <ExternalLink {...ico} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Settings > Updates: the running version and what the updater knows, plus the launch check switch. */
function UpdatesPane() {
  const auto = useStore((s) => s.settings.autoUpdateCheck !== false);
  const setSettings = useStore((s) => s.setSettings);
  const u = useUpdates();
  if (DEV_BUILD) return <DevUpdatesPane version={u.version} />;
  const st = u.state;
  const pct = st.kind === "downloading" && st.total ? Math.floor((st.received / st.total) * 100) : undefined;

  let status: ReactNode;
  let action: ReactNode = (
    <button type="button" className="btn" disabled={st.kind === "checking"} onClick={() => void u.check()}>
      {st.kind === "checking" ? "Checking…" : "Check for updates"}
    </button>
  );
  if (st.kind === "checking") status = "Checking…";
  else if (st.kind === "current")
    status = (
      <span className="set-status ok">
        <CircleCheck {...ico} />
        Up to date{u.checkedAt ? ` · checked ${ago(u.checkedAt)}` : ""}
      </span>
    );
  else if (st.kind === "available") {
    status = (
      <span className="set-status new">
        <CircleArrowDown {...ico} />
        {st.version} is available
      </span>
    );
    action = (
      <button type="button" className="btn btn--primary" onClick={() => void u.install()}>
        Install update
      </button>
    );
  } else if (st.kind === "downloading" || st.kind === "installing") {
    status = st.kind === "installing" ? `Installing ${st.version}…` : `Downloading ${st.version}${pct !== undefined ? ` · ${pct}%` : "…"}`;
    action = null;
  } else if (st.kind === "ready") {
    status = (
      <span className="set-status ok">
        <CircleCheck {...ico} />
        {st.version} is installed · restart to finish
      </span>
    );
    action = (
      <button type="button" className="btn btn--primary" onClick={() => void u.restart()}>
        Restart now
      </button>
    );
  } else if (st.kind === "error") {
    status = (
      <span className="set-status bad" title={st.message}>
        <TriangleAlert {...ico} />
        {u.failed === "install" ? `Couldn't install ${u.target ?? "the update"}` : "Couldn't check for updates"}
      </span>
    );
    if (u.failed === "install")
      action = (
        <button type="button" className="btn" onClick={() => void u.install()}>
          Try again
        </button>
      );
  } else status = "Not checked yet";

  return (
    <div className="set-pane">
      <h4>Updates</h4>
      <div className="set-list">
        <div className="set-item">
          <div className="set-text">
            <span className="set-label">voidHTTP {u.version}</span>
            <span className="desc">{status}</span>
          </div>
          <div className="set-ctl">{action}</div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label htmlFor="set-auto-update">Check automatically</label>
            <span className="desc">Look for a new version when voidHTTP opens</span>
          </div>
          <div className="set-ctl">
            <input
              id="set-auto-update"
              className="switch"
              type="checkbox"
              role="switch"
              checked={auto}
              onChange={(e) => setSettings({ autoUpdateCheck: e.target.checked ? undefined : false })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <span className="set-label">Release notes</span>
            <span className="desc">What changed in each version</span>
          </div>
          <div className="set-ctl">
            <button type="button" className="upd-link" onClick={() => void openUrl(RELEASES_URL)}>
              Open on GitHub
              <ExternalLink {...ico} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One colour scheme slot: the scheme's chip and a dropdown of every scheme, grouped by family. */
function SchemeRow(p: { id: string; label: string; desc: string; value: string; onChange: (id: string) => void }) {
  const [bg, ...dots] = schemeSwatch(p.value);
  return (
    <div className="set-item">
      <div className="set-text">
        <label htmlFor={p.id}>{p.label}</label>
        <span className="desc">{p.desc}</span>
      </div>
      <div className="set-ctl">
        <span className="scheme-dots" aria-hidden="true" style={{ background: bg }}>
          {dots.map((c, i) => (
            <i key={i} style={{ background: c }} />
          ))}
        </span>
        <Select id={p.id} className="field set-scheme" value={p.value} onChange={(e) => p.onChange(e.target.value)}>
          <optgroup label="voidHTTP">
            {(Object.keys(BUILTIN) as BuiltinId[]).map((id) => (
              <option key={id} value={id}>
                {BUILTIN[id].name}
              </option>
            ))}
          </optgroup>
          {FAMILIES.map((f) => (
            <optgroup key={f} label={f}>
              {SCHEMES.filter((s) => s.family === f).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </div>
    </div>
  );
}

function FontRow(p: {
  id: string;
  label: string;
  desc: string;
  placeholder: string;
  fonts: string[];
  font?: string;
  size: number;
  sizes: number[];
  onFont: (v: string | undefined) => void;
  onSize: (n: number) => void;
}) {
  return (
    <div className="set-item">
      <div className="set-text">
        <label htmlFor={p.id}>{p.label}</label>
        <span className="desc">{p.desc}</span>
      </div>
      <div className="set-ctl">
        <input
          id={p.id}
          className="field set-font"
          list={`${p.id}-list`}
          placeholder={p.placeholder}
          spellCheck={false}
          value={p.font ?? ""}
          onChange={(e) => p.onFont(e.target.value.trim() ? e.target.value : undefined)}
        />
        <datalist id={`${p.id}-list`}>
          {p.fonts.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
        <Select className="field set-size" aria-label={`${p.label} size`} value={p.size} onChange={(e) => p.onSize(Number(e.target.value))}>
          {p.sizes.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
