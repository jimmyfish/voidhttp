import type { Collection, Environment, HistoryEntry, KV, Tab } from "../types";
// type-only: nothing of codegen.ts loads at runtime
import type { CodeLang } from "../lib/codegen";

export interface Settings {
  timeoutMs: number;
  followRedirects: boolean;
  insecure: boolean;
  /** Type overrides, written to the four type tokens on :root. Empty = the token default. */
  fontUi?: string;
  fontMono?: string;
  fontSizeUi?: number;
  fontSizeCode?: number;
  /** Sidebar width in px; hidden when the edge is dragged past the minimum or toggled off. */
  sidebarWidth?: number;
  sidebarHidden?: boolean;
  /** Where the response sits: below the request (stacked) or beside it (split). */
  layout?: "stacked" | "split";
  /** auto follows the OS appearance */
  theme?: "auto" | "light" | "dark";
  /** colour scheme id (src/lib/themes.ts) used while the look is light: Auto with a light Mac, or Theme Light. Any scheme fits either slot. */
  lightScheme?: string;
  /** colour scheme id used while the look is dark */
  darkScheme?: string;
  /** Compact mode: same sizes and spacing, fewer icons (no folder or project icons; methods as coloured squares in the sidebar and tabs). */
  compact?: boolean;
  /** Reopen the projects that were open at quit, and the one in front (default off: launch lands on Home). */
  restoreProjects?: boolean;
  /** Ask before closing a tab whose changes are not saved (default on). */
  confirmCloseUnsaved?: boolean;
  /** Store each response with its history entry (default on). */
  keepResponses?: boolean;
  /** Bodies bigger than this many MB keep only status and headers (default 1). */
  keepResponseMaxMb?: number;
  /** how the Variables dialog shows variables; remembered between openings */
  variablesFormat?: "table" | "json" | "env";
  /** Soft-wrap long lines in the request body editor (default off) and the response body (default on). */
  wrapRequestBody?: boolean;
  wrapResponseBody?: boolean;
  /** Soft-wrap long lines in the Variables dialog's JSON and .env views (default off). */
  wrapVariables?: boolean;
  /** How static response bodies open: Pretty (default), Raw or Table; remembered between responses and launches. */
  responseView?: "pretty" | "raw" | "table";
  /** Comparing responses: one column (default) or side by side, and whether JSON key order is ignored (default on). */
  diffView?: "unified" | "split";
  diffIgnoreKeyOrder?: boolean;
  /** Request descriptions show their first line only (default on); remembered app-wide. */
  descFolded?: boolean;
  /** The language Generate code opened with last. */
  codeLang?: CodeLang;
  /** Run pre-request and post-response scripts on send (default on). */
  runScripts?: boolean;
  /** Look for a new version when the app opens (default on). */
  autoUpdateCheck?: boolean;
  /** Page zoom (⌘+ / ⌘− / ⌘0), 0.5 to 2; missing = 100%. */
  zoom?: number;
  /** Settings > Network; missing fields take DEFAULT_NET (src/lib/net.ts): all off. */
  network?: NetSettings;
  /** Settings > Certificates; missing = nothing added. */
  certs?: CertSettings;
}

/** Settings > Certificates for every TLS connection (HTTP, WebSocket, gRPC). Files are kept by path;
 * passphrases live in the macOS Keychain, never here. */
export interface CertSettings {
  /** Trust caFiles on top of the public CAs. */
  caEnabled?: boolean;
  /** PEM files with the certificate of a self-signed server or of a company / dev CA (mkcert). */
  caFiles?: string[];
  /** Client certificates for mutual TLS, picked by host and port. */
  clients?: ClientCert[];
}

export interface ClientCert {
  /** Stable id; also the Keychain account of its passphrase. */
  id: string;
  /** api.example.com, or *.example.com for its subdomains */
  host: string;
  /** missing: any port */
  port?: number;
  /** pem: certificate file + key file; pfx: one PKCS#12 file */
  format: "pem" | "pfx";
  cert?: string;
  /** empty: the key is in the certificate file */
  key?: string;
  pfx?: string;
}

/** Secure DNS and proxy for every request (HTTP, WebSocket, gRPC). */
export interface NetSettings {
  /** Look up hostnames over HTTPS (DoH) instead of the Mac's resolver. */
  secureDns?: boolean;
  /** cloudflare | google | quad9 | adguard | custom */
  provider?: string;
  /** DoH endpoint when provider is custom */
  dohUrl?: string;
  /** When secure DNS has no answer, ask the Mac's resolver (intranet names on a VPN). Default on. */
  fallback?: boolean;
  /** Domains that always use the Mac's resolver, comma separated; each covers its subdomains. */
  systemDomains?: string;
  proxy?: "none" | "socks5" | "http";
  /** host:port, optionally user:pass@host:port */
  proxyAddr?: string;
  /** Hosts reached directly, comma separated; each covers its subdomains. */
  proxySkip?: string;
}

/** A project: the unit shown as a tab in the title strip and as a card on Home. */
export interface ProjectMeta {
  id: string;
  name: string;
  /** Lucide icon name from PROJECT_ICONS */
  icon: string;
  /** 1..6, the --proj-N-fg / --proj-N-bg token pair */
  color: number;
  createdAt: number;
  openedAt: number;
}

/** Everything a project owns. The open project's copy lives at the top of the store. */
export interface ProjectData {
  collections: Collection[];
  environments: Environment[];
  /** variables every request in the project sees; collection variables and environments override them */
  globals: KV[];
  activeEnvironmentId: string | null;
  history: HistoryEntry[];
  tabs: Tab[];
  activeTabId: string | null;
}

/** workspace.json, version 2: settings plus every project's collections and environments. */
export interface WorkspaceV2 {
  version: 2;
  settings: Settings;
  projects: (ProjectMeta & Pick<ProjectData, "collections" | "environments" | "activeEnvironmentId"> & { globals?: KV[] })[];
  /** variables every project shares, always on, under each project's own globals */
  appGlobals?: KV[];
  /** environments every project can pick, beside its own */
  appEnvironments?: Environment[];
}

/** session.json, version 2: what was open, per project. */
export interface SessionV2 {
  view: "home" | "project";
  currentProjectId: string | null;
  openProjectIds: string[];
  perProject: Record<string, { tabs: Tab[]; activeTabId: string | null }>;
}

/** workspace.json, version 1 (before projects); migrated into one project on first load. */
export interface Workspace {
  version: 1;
  collections: Collection[];
  environments: Environment[];
  activeEnvironmentId: string | null;
  settings: Settings;
}
