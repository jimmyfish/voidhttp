import "./SettingsModal.css";
import { useEffect, useState } from "react";
import { NetworkPane } from "./NetworkPane";
import { SchemeRow } from "./SchemePicker";
import { Shell } from "./Shell";
import { SetPicker, type PickItem } from "./SetPicker";
import { useStore, type SettingsSection } from "../store";
import { CircleArrowDown, CodeXml, FileBadge, HardDrive, Keyboard, Network, RotateCcw, Send, Settings2 as Gear, Timer, Type, ZoomIn, ico } from "./Icon";
import { CertificatesPane } from "./CertificatesPane";
import { ShortcutsPane } from "./ShortcutsPane";
import { UpdatesPane } from "./UpdatesPane";
import { MONO_FALLBACK, UI_FALLBACK, stack, systemFonts } from "../lib/fonts";
import { DEFAULT_SCHEME } from "../lib/themes";
import { ZOOM_LEVELS } from "../shortcuts";
import { COPY, isMac } from "../lib/platform";

/** Whose light or dark mode Auto follows: "your Mac" on macOS, "your system" elsewhere. */
const SYSTEM = isMac ? "your Mac" : "your system";

/** Fallback suggestions when the system font list is unavailable (browser dev build). */
const UI_FONTS = ["Inter", "SF Pro Text", "Helvetica Neue", "Avenir Next", "IBM Plex Sans", "Roboto", "Georgia"];
const MONO_FONTS = ["JetBrains Mono", "SF Mono", "Menlo", "Monaco", "Fira Code", "IBM Plex Mono", "Cascadia Code", "Courier New"];
const UI_SIZES = [12, 13, 14, 15, 16, 17, 18];
const CODE_SIZES = [11, 12, 13, 14, 15, 16];
const pct = (z: number) => `${Math.round(z * 100)}%`;

/** A font family as a CSS font-family value: the family quoted, then the fallback stack. */
const face = (f: string, fallback: "sans-serif" | "monospace") => `"${f.replace(/"/g, "")}", ${fallback}`;

/** What a font or size menu has highlighted, shown on the sample until the menu closes. A font of "" is the default. */
type Peek = { fontUi?: string; fontMono?: string; sizeUi?: number; sizeCode?: number };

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
  const [peek, setPeek] = useState<Peek>({});
  const peekKey = <K extends keyof Peek>(k: K) => (v: Peek[K] | null) => setPeek((p) => ({ ...p, [k]: v ?? undefined }));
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
                    <span className="desc">Auto follows {SYSTEM}'s appearance</span>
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
                    <SchemeRow id="set-scheme-light" label="Light theme" desc={`Used while ${SYSTEM} is light`} tone="light" value={settings.lightScheme ?? DEFAULT_SCHEME.light} onChange={(lightScheme) => setSettings({ lightScheme })} />
                    <SchemeRow id="set-scheme-dark" label="Dark theme" desc={`Used while ${SYSTEM} is dark`} tone="dark" value={settings.darkScheme ?? DEFAULT_SCHEME.dark} onChange={(darkScheme) => setSettings({ darkScheme })} />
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
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-zoom">Zoom</label>
                    <span className="desc">Scales the whole window</span>
                  </div>
                  <div className="set-ctl">
                    <SetPicker
                      id="set-zoom"
                      label="Zoom"
                      className="set-zoom"
                      menuClass="set-zoom-menu"
                      lead={<ZoomIn {...ico} />}
                      face={<span className="name">{pct(settings.zoom ?? 1)}</span>}
                      value={String(settings.zoom ?? 1)}
                      items={() => ZOOM_LEVELS.map((z) => ({ value: String(z), label: pct(z), meta: z === 1 ? "default" : undefined }))}
                      onPick={(v) => setSettings({ zoom: Number(v) === 1 ? undefined : Number(v) })}
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--outline set-zoom-reset"
                      aria-label="Reset zoom"
                      title="Reset to 100%"
                      disabled={(settings.zoom ?? 1) === 1}
                      onClick={() => setSettings({ zoom: undefined })}
                    >
                      <RotateCcw {...ico} />
                    </button>
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-restore">Reopen projects on launch</label>
                    <span className="desc">Open the projects that were open when the app last closed. Off: start on Home.</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-restore"
                      className="switch"
                      type="checkbox"
                      role="switch"
                      checked={settings.restoreProjects === true}
                      onChange={(e) => setSettings({ restoreProjects: e.target.checked || undefined })}
                    />
                  </div>
                </div>
                <div className="set-item">
                  <div className="set-text">
                    <label htmlFor="set-confirm-close">Ask before closing unsaved tabs</label>
                    <span className="desc">Confirm before a tab with unsaved changes closes. Off: it closes at once.</span>
                  </div>
                  <div className="set-ctl">
                    <input
                      id="set-confirm-close"
                      className="switch"
                      type="checkbox"
                      role="switch"
                      checked={settings.confirmCloseUnsaved !== false}
                      onChange={(e) => setSettings({ confirmCloseUnsaved: e.target.checked ? undefined : false })}
                    />
                  </div>
                </div>
                <FontRow
                  id="set-ui-font"
                  label="Interface font"
                  desc="Menus, tabs and dialogs"
                  placeholder="System default"
                  heading="Installed"
                  mono={false}
                  fonts={fonts.all}
                  font={settings.fontUi}
                  size={settings.fontSizeUi ?? 14}
                  sizes={UI_SIZES}
                  defaultSize={14}
                  onFont={(fontUi) => setSettings({ fontUi })}
                  onSize={(n) => setSettings({ fontSizeUi: n === 14 ? undefined : n })}
                  onPeekFont={peekKey("fontUi")}
                  onPeekSize={(n) => peekKey("sizeUi")(n)}
                />
                <FontRow
                  id="set-code-font"
                  label="Code font"
                  desc="URLs, bodies and responses"
                  placeholder="System monospace"
                  heading="Monospaced"
                  mono
                  fonts={fonts.mono}
                  font={settings.fontMono}
                  size={settings.fontSizeCode ?? 13}
                  sizes={CODE_SIZES}
                  defaultSize={13}
                  onFont={(fontMono) => setSettings({ fontMono })}
                  onSize={(n) => setSettings({ fontSizeCode: n === 13 ? undefined : n })}
                  onPeekFont={peekKey("fontMono")}
                  onPeekSize={(n) => peekKey("sizeCode")(n)}
                />
                <div className="set-sample" aria-label="Sample">
                  <span
                    className="set-sample-ui"
                    style={{ fontFamily: peek.fontUi === undefined ? undefined : (stack(peek.fontUi, UI_FALLBACK) ?? UI_FALLBACK), fontSize: peek.sizeUi ? `${peek.sizeUi}px` : undefined }}
                  >
                    Create customer <span className="muted">trx-service / Customers</span>
                  </span>
                  <code style={{ fontFamily: peek.fontMono === undefined ? undefined : (stack(peek.fontMono, MONO_FALLBACK) ?? MONO_FALLBACK), fontSize: peek.sizeCode ? `${peek.sizeCode}px` : undefined }}>
                    <span className="m m-POST">POST</span> {"{{baseUrl}}"}/v1/customers
                  </code>
                </div>
              </div>
              <button
                type="button"
                className="link set-reset"
                onClick={() => setSettings({ theme: undefined, lightScheme: undefined, darkScheme: undefined, compact: undefined, zoom: undefined, fontUi: undefined, fontMono: undefined, fontSizeUi: undefined, fontSizeCode: undefined })}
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
                    <label className="field set-num">
                      <Timer {...ico} />
                      <input
                        id="set-timeout"
                        type="number"
                        min={1}
                        value={settings.timeoutMs}
                        onChange={(e) => setSettings({ timeoutMs: Math.max(1, Number(e.target.value) || 30000) })}
                      />
                      <span className="unit">ms</span>
                    </label>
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
                    <span className="desc">Status, headers and body of each send, stored on {COPY.here} as received</span>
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
                    <label className="field set-num" aria-disabled={settings.keepResponses === false || undefined}>
                      <HardDrive {...ico} />
                      <input
                        id="set-keep-max"
                        type="number"
                        min={1}
                        disabled={settings.keepResponses === false}
                        value={settings.keepResponseMaxMb ?? 1}
                        onChange={(e) => setSettings({ keepResponseMaxMb: Math.max(1, Number(e.target.value) || 1) })}
                      />
                      <span className="unit">MB</span>
                    </label>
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

function FontRow(p: {
  id: string;
  label: string;
  desc: string;
  placeholder: string;
  /** group heading over the installed families */
  heading: string;
  mono: boolean;
  fonts: string[];
  font?: string;
  size: number;
  sizes: number[];
  defaultSize: number;
  onFont: (v: string | undefined) => void;
  onSize: (n: number) => void;
  /** the highlighted family, "" for the default, null when nothing is highlighted */
  onPeekFont: (v: string | null) => void;
  onPeekSize: (n: number | null) => void;
}) {
  const fallback = p.mono ? "monospace" : "sans-serif";
  // every word must hit the family; no search shows the default first. A family the scan missed can be typed in.
  const fontItems = (q: string): PickItem[] => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows: PickItem[] = words.length ? [] : [{ value: "", label: p.placeholder, group: "Default", unset: true }];
    for (const f of p.fonts) if (words.every((w) => f.toLowerCase().includes(w))) rows.push({ value: f, label: f, group: p.heading, style: { fontFamily: face(f, fallback) } });
    const typed = q.trim();
    if (typed && !p.fonts.some((f) => f.toLowerCase() === typed.toLowerCase())) rows.push({ value: typed, label: typed, use: true });
    return rows;
  };
  return (
    <div className="set-item">
      <div className="set-text">
        <label htmlFor={p.id}>{p.label}</label>
        <span className="desc">{p.desc}</span>
      </div>
      <div className="set-ctl">
        <SetPicker
          id={p.id}
          label={p.label}
          className="set-font"
          menuClass="set-font-menu"
          lead={p.mono ? <CodeXml {...ico} /> : <Type {...ico} />}
          face={
            p.font ? (
              <span className="name" style={{ fontFamily: face(p.font, fallback) }}>
                {p.font}
              </span>
            ) : (
              <span className="name unset">{p.placeholder}</span>
            )
          }
          value={p.font ?? ""}
          items={fontItems}
          search="Search fonts"
          empty="No font matches"
          onPick={(v) => p.onFont(v.trim() ? v.trim() : undefined)}
          onPeek={p.onPeekFont}
        />
        <SetPicker
          id={`${p.id}-size`}
          label={`${p.label} size`}
          className="set-size"
          menuClass="set-size-menu"
          face={<span className="name">{p.size}</span>}
          value={String(p.size)}
          items={() => p.sizes.map((n) => ({ value: String(n), label: String(n), meta: n === p.defaultSize ? "default" : undefined }))}
          onPick={(v) => p.onSize(Number(v))}
          onPeek={(v) => p.onPeekSize(v === null ? null : Number(v))}
        />
      </div>
    </div>
  );
}
