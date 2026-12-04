import "./SettingsModal.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Shell } from "./Shell";
import { Select } from "./Select";
import { useStore, type SettingsSection } from "../store";
import type { NetSettings } from "../types";
import { Check, ChevronDown, CircleArrowDown, CircleCheck, FileBadge, Keyboard, Network, Search, Send, Settings2 as Gear, TriangleAlert, Type, ico } from "./Icon";
import { CertificatesPane } from "./CertificatesPane";
import { ShortcutsPane } from "./ShortcutsPane";
import { UpdatesPane } from "./UpdatesPane";
import { systemFonts } from "../lib/fonts";
import { DNS_PROVIDERS, checkHost, netSettings, useNetProblems, type NetCheck } from "../lib/net";
import { BUILTIN, DEFAULT_SCHEME, SCHEMES, isDark, schemeSwatch, type BuiltinId } from "../lib/themes";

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
                    <SchemeRow id="set-scheme-light" label="Light theme" desc="Used while your Mac is light" tone="light" value={settings.lightScheme ?? DEFAULT_SCHEME.light} onChange={(lightScheme) => setSettings({ lightScheme })} />
                    <SchemeRow id="set-scheme-dark" label="Dark theme" desc="Used while your Mac is dark" tone="dark" value={settings.darkScheme ?? DEFAULT_SCHEME.dark} onChange={(darkScheme) => setSettings({ darkScheme })} />
                  </>
                ) : (
                  <SchemeRow
                    id="set-scheme"
                    label={theme === "dark" ? "Dark theme" : "Light theme"}
                    desc={`Any ${theme} scheme`}
                    tone={theme}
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

/** Every scheme the picker can offer, built-in first, with the lightness that decides its slot. */
const PICKS = [
  ...(Object.keys(BUILTIN) as BuiltinId[]).map((id) => ({ id, name: BUILTIN[id].name, family: "voidHTTP", dark: BUILTIN[id].dark as boolean })),
  ...SCHEMES.map((s) => ({ id: s.id, name: s.name, family: s.family, dark: isDark(s) })),
];

function SchemeDots({ id, className }: { id: string; className?: string }) {
  const [bg, ...dots] = schemeSwatch(id);
  return (
    <span className={`scheme-dots${className ? ` ${className}` : ""}`} aria-hidden="true" style={{ background: bg }}>
      {dots.map((c, i) => (
        <i key={i} style={{ background: c }} />
      ))}
    </span>
  );
}

/** `name` with the first search word underlined where it occurs. */
function Hit({ name, q }: { name: string; q: string }) {
  const w = q.trim().toLowerCase().split(/\s+/)[0];
  const i = w ? name.toLowerCase().indexOf(w) : -1;
  if (i < 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, i)}
      <mark>{name.slice(i, i + w.length)}</mark>
      {name.slice(i + w.length)}
    </>
  );
}

/**
 * One colour scheme slot: the scheme's chip and a searchable menu of the schemes of that slot's tone
 * (light schemes for the light slot, dark for the dark), grouped by family. A saved pick of the other tone,
 * from before the menu filtered, stays listed. The highlighted scheme shows on the whole app until Enter,
 * a click, or Escape (which puts the saved one back). Preview: .hallmark/preview/themepicker.html.
 */
function SchemeRow(p: { id: string; label: string; desc: string; tone: "light" | "dark"; value: string; onChange: (id: string) => void }) {
  const setPeek = useStore((s) => s.setThemePeek);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // fixed to the window, so the Settings scroll box neither clips the menu nor grows to hold it (as RowMenu)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });

  // every word must hit the name or the family: "mono", "gruv", "pro spec"
  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return PICKS.filter((x) => (x.dark === (p.tone === "dark") || x.id === p.value) && words.every((w) => `${x.name} ${x.family}`.toLowerCase().includes(w)));
  }, [q, p.tone, p.value]);

  const close = (pick?: string, refocus = true) => {
    setOpen(false);
    setQ("");
    setPeek(null);
    if (pick) p.onChange(pick);
    if (refocus) trigger.current?.focus();
  };
  const move = (i: number) => {
    setActive(i);
    setPeek(list[i]?.id ?? null);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && close(undefined, false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close the menu, not Settings
      close();
    };
    // the menu stays where it opened, so the page moving under it (scroll, resize) closes it; its own list may scroll
    const drift = (e: Event) => !menuRef.current?.contains(e.target as Node) && close(undefined, false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("scroll", drift, true);
    window.addEventListener("resize", drift);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("scroll", drift, true);
      window.removeEventListener("resize", drift);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Settings closing with the menu open must not leave a scheme on show
  useEffect(() => () => setPeek(null), [setPeek]);
  // below the trigger, right edges lined up; above it when only that side has room. Pinned by its bottom edge
  // when above, so the menu shrinking as the search narrows keeps it against the trigger.
  useLayoutEffect(() => {
    if (!open) return;
    const a = trigger.current!.getBoundingClientRect();
    const m = menuRef.current!.getBoundingClientRect();
    const left = Math.max(8, a.right - m.width);
    const room = window.innerHeight - a.bottom - 12;
    setPos(m.height > room && a.top - 12 > room ? { left, bottom: window.innerHeight - a.top + 4 } : { left, top: a.bottom + 4 });
  }, [open]);
  // keep the highlighted row in view by scrolling the list only (scrollIntoView could move the page and close the menu)
  useEffect(() => {
    const l = listRef.current;
    const b = l?.querySelector<HTMLElement>(".active");
    if (!l || !b) return;
    const head = b.previousElementSibling as HTMLElement | null;
    const top = head?.classList.contains("ths-group") ? head.offsetTop : b.offsetTop;
    if (top < l.scrollTop) l.scrollTop = top;
    else if (b.offsetTop + b.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = b.offsetTop + b.offsetHeight - l.clientHeight;
  }, [open, active]);

  const groups: { family: string; items: { x: (typeof PICKS)[number]; i: number }[] }[] = [];
  list.forEach((x, i) => {
    const last = groups[groups.length - 1];
    if (last?.family === x.family) last.items.push({ x, i });
    else groups.push({ family: x.family, items: [{ x, i }] });
  });
  const labelId = `${p.id}-label`;
  const listId = `${p.id}-list`;

  return (
    <div className="set-item">
      <div className="set-text">
        <span className="set-label" id={labelId}>
          {p.label}
        </span>
        <span className="desc">{p.desc}</span>
      </div>
      <div className="set-ctl">
        <SchemeDots id={p.value} />
        <div className="ths" ref={wrap}>
          <button
            ref={trigger}
            id={p.id}
            type="button"
            className="field ths-trigger"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-labelledby={labelId}
            onClick={() => {
              if (open) return close();
              setQ("");
              setActive(Math.max(0, list.findIndex((x) => x.id === p.value)));
              setOpen(true);
            }}
          >
            <span className="name">{PICKS.find((x) => x.id === p.value)?.name ?? BUILTIN["void-light"].name}</span>
            <ChevronDown {...ico} />
          </button>
          {open && (
            <div ref={menuRef} className="menu ths-menu" role="dialog" aria-label={`Pick a ${p.tone} scheme`} style={pos}>
              <div className="search">
                <Search {...ico} />
                <input
                  className="field"
                  placeholder="Search themes"
                  aria-label="Search themes"
                  aria-controls={listId}
                  aria-activedescendant={list[active] ? `${p.id}-o${active}` : undefined}
                  autoFocus
                  spellCheck={false}
                  autoComplete="off"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setActive(0);
                    setPeek(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      if (list.length) move((active + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      if (list[active]) close(list[active].id);
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      close();
                    }
                  }}
                />
              </div>
              {list.length === 0 ? (
                <div className="ths-empty">No scheme matches</div>
              ) : (
                // mousedown keeps focus in the search field, so the arrow keys still work after a click
                <div className="ths-list" id={listId} role="listbox" aria-label={`${p.tone === "dark" ? "Dark" : "Light"} schemes`} ref={listRef} onMouseDown={(e) => e.preventDefault()}>
                  {groups.map((g) => (
                    <div key={g.family} role="group" aria-label={g.family}>
                      <div className="ths-group">{g.family}</div>
                      {g.items.map(({ x, i }) => {
                        const cur = x.id === p.value;
                        return (
                          <button
                            key={x.id}
                            id={`${p.id}-o${i}`}
                            type="button"
                            role="option"
                            aria-selected={cur}
                            className={i === active ? "active" : undefined}
                            onMouseMove={() => i !== active && move(i)}
                            onClick={() => close(x.id)}
                          >
                            {cur ? <Check {...ico} /> : <span className="tick-gap" />}
                            <SchemeDots id={x.id} />
                            <span className="name">
                              <Hit name={x.name} q={q} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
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
