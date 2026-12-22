import { getCurrentWebview } from "@tauri-apps/api/webview";
import { promptNewCollection, useStore, type State } from "./store";
import { mockTab, requestTab, runnerTab } from "./lib/tabs";
import { isMod } from "./lib/platform";

/**
 * Keyboard shortcuts: a single declarative binding table drives `KEYS`, `SHORTCUT_GROUPS` (Settings › Shortcuts),
 * and `onGlobalKey`. Read-only: the keys are not user-configurable.
 * ⌘ means Ctrl on Windows and Linux; ⌘W comes from the native menu (src-tauri/src/lib.rs).
 */

export interface ShortcutRow {
  label: string;
  keys: string[];
  /** word between the keys: "or" (either works), "to" (a range); none = shown side by side */
  joiner?: string;
}

// ---------- zoom ----------

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;

/** Every level ⌘+ / ⌘− can reach, 50% to 200%: the Settings zoom menu lists these. */
export const ZOOM_LEVELS = Array.from({ length: Math.round((ZOOM_MAX - ZOOM_MIN) / ZOOM_STEP) + 1 }, (_, i) => Math.round((ZOOM_MIN + i * ZOOM_STEP) * 10) / 10);

/** Applies a zoom factor to the webview; quietly does nothing outside Tauri. */
export function applyZoom(z: number) {
  getCurrentWebview()
    .setZoom(z)
    .catch(() => undefined);
}

function zoomBy(delta: number | null) {
  const s = useStore.getState();
  const cur = s.settings.zoom ?? 1;
  const next = delta === null ? 1 : Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cur + delta)) * 10) / 10;
  if (next !== cur) s.setSettings({ zoom: next === 1 ? undefined : next });
  s.notify(`Zoom ${Math.round(next * 100)}%`);
}

// ---------- actions (keys and ⇧⌘P run the same ones) ----------

const focusField = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return false;
  el.focus();
  if (el instanceof HTMLInputElement) el.select();
  else getSelection()?.selectAllChildren(el); // the address bar is a contenteditable line
  return true;
};

/** Runs `fn` once the frame has rendered, e.g. after a dialog closed or the sidebar came back. */
const nextFrame = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));

export const act = {
  send() {
    const s = useStore.getState();
    if (!s.activeTabId) return;
    // in a runner tab ⌘↵ is its Run button, which turns into Stop while it runs
    const r = runnerTab(s.tabs, s.activeTabId);
    if (r) return r.run?.status === "running" ? s.stopRun(r.id) : void s.startRun(r.id);
    // in a mock tab it is Start, which turns into Stop while the server is on (or starting)
    const m = mockTab(s.tabs, s.activeTabId);
    if (m) {
      const st = s.mocks[m.collectionId]?.status;
      return void (st === "on" || st === "starting" ? s.stopMock(m.collectionId) : s.startMock(m.collectionId));
    }
    void s.sendTab(s.activeTabId);
  },
  /** ⇧⌘R: the runner of the collection the active tab belongs to; a runner tab is already there */
  runCollection() {
    const s = useStore.getState();
    const t = s.tabs.find((x) => x.id === s.activeTabId);
    if (t?.kind === "runner") return;
    const ref =
      t?.kind === "settings" ? t.settings : t?.kind === "mock" ? { collectionId: t.collectionId } : t?.savedRef && { collectionId: t.savedRef.collectionId };
    if (ref) s.openRunner(ref);
    else s.notify("Open a saved request first, or pick Run collection in a collection’s menu");
  },
  cancel() {
    const s = useStore.getState();
    const t = requestTab(s.tabs, s.activeTabId);
    if (t?.inflightId) s.cancelTab(t.id);
  },
  save() {
    const s = useStore.getState();
    if (s.activeTabId) s.saveTab(s.activeTabId);
  },
  saveAs() {
    const s = useStore.getState();
    // a settings tab saves to its collection or folder, never as a request
    const t = requestTab(s.tabs, s.activeTabId);
    if (t && !t.example) s.openModal({ kind: "save", tabId: t.id });
  },
  focusUrl() {
    focusField(".work .url-edit");
  },
  newTab() {
    useStore.getState().newTab();
  },
  /** a pinned tab stays: only "Close tab" in its right-click menu closes it */
  closeTab() {
    const s = useStore.getState();
    const t = s.tabs.find((x) => x.id === s.activeTabId);
    if (t && !t.pinned) s.closeTab(t.id);
  },
  reopenTab() {
    useStore.getState().reopenTab();
  },
  /** +1 next, -1 previous; wraps around */
  cycleTab(dir: 1 | -1) {
    const s = useStore.getState();
    const i = s.tabs.findIndex((t) => t.id === s.activeTabId);
    const n = s.tabs.length;
    if (n > 1) s.setActiveTab(s.tabs[(i + dir + n) % n].id);
  },
  /** 0-based; past the end does nothing */
  goTab(i: number) {
    const s = useStore.getState();
    const t = s.tabs[i];
    if (t) s.setActiveTab(t.id);
  },
  lastTab() {
    const s = useStore.getState();
    const t = s.tabs[s.tabs.length - 1];
    if (t) s.setActiveTab(t.id);
  },
  toggleSidebar() {
    const s = useStore.getState();
    s.setSettings({ sidebarHidden: !s.settings.sidebarHidden });
  },
  searchSidebar() {
    const s = useStore.getState();
    if (s.settings.sidebarHidden) s.setSettings({ sidebarHidden: false });
    nextFrame(() => focusField(".sidebar .search input"));
  },
  filterResponse() {
    return focusField(".rf-input");
  },
  /** opens the environment picker in the tabs bar; it focuses the current environment */
  environment() {
    document.querySelector<HTMLButtonElement>(".tabsbar .env-picker")?.click();
  },
  variables() {
    const s = useStore.getState();
    // never stacks on top of another dialog
    if (s.modal?.kind === "environments") s.openModal(null);
    else if (!s.modal) s.openModal({ kind: "environments" });
  },
  zoomIn: () => zoomBy(ZOOM_STEP),
  zoomOut: () => zoomBy(-ZOOM_STEP),
  zoomReset: () => zoomBy(null),
  importDialog() {
    const s = useStore.getState();
    if (!s.modal) s.openModal({ kind: "import" });
  },
  settings() {
    const s = useStore.getState();
    s.openModal(s.modal?.kind === "settings" ? null : { kind: "settings" });
  },
  shortcuts() {
    const s = useStore.getState();
    const open = s.modal?.kind === "settings" && s.modal.section === "shortcuts";
    s.openModal(open ? null : { kind: "settings", section: "shortcuts" });
  },
  /** ⌘P / ⇧⌘P: opens the box, switches its mode, or closes it when that mode is already up */
  quickOpen(actions: boolean) {
    const s = useStore.getState();
    if (s.modal?.kind === "quickopen") s.openModal(!!s.modal.actions === actions ? null : { kind: "quickopen", actions });
    else if (!s.modal) s.openModal({ kind: "quickopen", actions });
  },
  newCollection() {
    promptNewCollection();
  },
  toggleLayout() {
    const s = useStore.getState();
    s.setSettings({ layout: s.settings.layout === "split" ? "stacked" : "split" });
  },
  /** flips between Light and Dark from whatever is showing now (Auto included) */
  toggleTheme() {
    const dark = document.documentElement.dataset.theme === "dark";
    useStore.getState().setSettings({ theme: dark ? "light" : "dark" });
  },
  later: nextFrame,
};

// ---------- single declarative binding table ----------

type Scope = "global" | "project" | "projectNoModal";

interface GlobalBinding {
  scope: Scope;
  /** True for non-⌘ bindings (⌥E, ⌃Tab) checked before the `mod && !altKey` gate. */
  raw?: boolean;
  /** Default true; set false to ignore when focus is in an editable element. */
  allowEditable?: boolean;
  match: (e: KeyboardEvent, k: string, mod: boolean) => boolean;
  when?: (s: State) => boolean;
  run: (e: KeyboardEvent) => unknown;
}

interface KeySpec {
  id?: KeyId;
  key: string;
  global?: GlobalBinding;
}

interface RowSpec {
  label: string;
  joiner?: string;
  specs: KeySpec[];
}

interface GroupSpec {
  title: string;
  rows: RowSpec[];
}

type KeyId =
  | "quickOpen"
  | "actions"
  | "shortcuts"
  | "send"
  | "cancel"
  | "runCollection"
  | "save"
  | "saveAs"
  | "focusUrl"
  | "filter"
  | "comment"
  | "selectNext"
  | "newTab"
  | "closeTab"
  | "reopenTab"
  | "nextTab"
  | "nextTabAlt"
  | "prevTab"
  | "prevTabAlt"
  | "firstTabs"
  | "eighthTab"
  | "lastTab"
  | "searchSidebar"
  | "rename"
  | "duplicate"
  | "remove"
  | "toggleSidebar"
  | "toggleLayout"
  | "variables"
  | "environment"
  | "zoomIn"
  | "zoomOut"
  | "zoomReset"
  | "import"
  | "settings"
  | "closeProject"
  | "nextChange"
  | "prevChange";

const GROUPS: GroupSpec[] = [
  {
    title: "Quick open",
    rows: [
      {
        label: "Quick open a request",
        specs: [{ id: "quickOpen", key: "⌘P", global: { scope: "project", match: (e, k) => k === "p" && !e.shiftKey, run: () => act.quickOpen(false) } }],
      },
      {
        label: "Run an action",
        specs: [{ id: "actions", key: "⇧⌘P", global: { scope: "project", match: (e, k) => k === "p" && e.shiftKey, run: () => act.quickOpen(true) } }],
      },
      {
        label: "Keyboard shortcuts",
        specs: [
          {
            id: "shortcuts",
            key: "⌘/",
            // inside an editor ⌘/ comments lines (or nothing); everywhere else it opens the list
            global: { scope: "global", allowEditable: false, match: (e) => e.code === "Slash" && !e.shiftKey, run: act.shortcuts },
          },
        ],
      },
    ],
  },
  {
    title: "Request",
    rows: [
      {
        label: "Send",
        specs: [{ id: "send", key: "⌘↵", global: { scope: "project", match: (e) => e.key === "Enter", when: (s) => !!s.activeTabId, run: act.send } }],
      },
      {
        label: "Cancel request",
        specs: [{ id: "cancel", key: "⌘.", global: { scope: "projectNoModal", match: (e, k) => k === "." && !e.shiftKey, run: act.cancel } }],
      },
      {
        label: "Run collection",
        specs: [{ id: "runCollection", key: "⇧⌘R", global: { scope: "projectNoModal", match: (e, k) => k === "r" && e.shiftKey, run: act.runCollection } }],
      },
      {
        label: "Save",
        specs: [{ id: "save", key: "⌘S", global: { scope: "project", match: (e, k) => k === "s" && !e.shiftKey, when: (s) => !!s.activeTabId, run: act.save } }],
      },
      {
        label: "Save as",
        specs: [{ id: "saveAs", key: "⇧⌘S", global: { scope: "project", match: (e, k) => k === "s" && e.shiftKey, when: (s) => !!s.activeTabId, run: act.saveAs } }],
      },
      {
        label: "Go to URL",
        specs: [{ id: "focusUrl", key: "⌘L", global: { scope: "projectNoModal", match: (e, k) => k === "l" && !e.shiftKey, run: act.focusUrl } }],
      },
      {
        label: "Filter response",
        specs: [
          {
            id: "filter",
            key: "⌘F",
            // ⌘F only takes over when a response body (and its filter) is on screen
            global: { scope: "project", match: (e, k) => k === "f" && !e.shiftKey, when: () => !!document.querySelector(".rf-input"), run: act.filterResponse },
          },
        ],
      },
      { label: "Next change in a comparison", specs: [{ id: "nextChange", key: "F7" }] },
      { label: "Previous change in a comparison", specs: [{ id: "prevChange", key: "⇧F7" }] },
      { label: "Toggle comment in the editor", specs: [{ id: "comment", key: "⌘/" }] },
      { label: "Select a word, then add its next match", specs: [{ id: "selectNext", key: "⌘D" }] },
    ],
  },
  {
    title: "Tabs",
    rows: [
      {
        label: "New tab",
        specs: [{ id: "newTab", key: "⌘T", global: { scope: "project", match: (e, k) => k === "t" && !e.shiftKey, run: act.newTab } }],
      },
      { label: "Close tab", specs: [{ id: "closeTab", key: "⌘W" }] },
      {
        label: "Reopen closed tab",
        specs: [{ id: "reopenTab", key: "⇧⌘T", global: { scope: "project", match: (e, k) => k === "t" && e.shiftKey, run: act.reopenTab } }],
      },
      {
        label: "Next tab",
        joiner: "or",
        specs: [
          { id: "nextTab", key: "⇧⌘]", global: { scope: "projectNoModal", match: (e) => e.shiftKey && e.code === "BracketRight", run: () => act.cycleTab(1) } },
          {
            id: "nextTabAlt",
            key: "⌃Tab",
            global: { scope: "projectNoModal", raw: true, match: (e) => e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === "Tab", run: () => act.cycleTab(1) },
          },
        ],
      },
      {
        label: "Previous tab",
        joiner: "or",
        specs: [
          { id: "prevTab", key: "⇧⌘[", global: { scope: "projectNoModal", match: (e) => e.shiftKey && e.code === "BracketLeft", run: () => act.cycleTab(-1) } },
          {
            id: "prevTabAlt",
            key: "⌃⇧Tab",
            global: { scope: "projectNoModal", raw: true, match: (e) => e.ctrlKey && !e.metaKey && !e.altKey && e.shiftKey && e.key === "Tab", run: () => act.cycleTab(-1) },
          },
        ],
      },
      {
        label: "Go to tab 1 to 8",
        joiner: "to",
        specs: [
          {
            id: "firstTabs",
            key: "⌘1",
            global: {
              scope: "projectNoModal",
              match: (e) => !e.shiftKey && /^Digit[1-8]$/.test(e.code),
              run: (e) => act.goTab(Number(e.code.slice(5)) - 1),
            },
          },
          { id: "eighthTab", key: "⌘8" },
        ],
      },
      {
        label: "Go to last tab",
        specs: [{ id: "lastTab", key: "⌘9", global: { scope: "projectNoModal", match: (e) => !e.shiftKey && e.code === "Digit9", run: act.lastTab } }],
      },
    ],
  },
  {
    title: "Sidebar",
    rows: [
      {
        label: "Search sidebar",
        specs: [{ id: "searchSidebar", key: "⇧⌘F", global: { scope: "project", match: (e, k) => k === "f" && e.shiftKey, run: act.searchSidebar } }],
      },
      { label: "Move up or down", specs: [{ key: "↑" }, { key: "↓" }] },
      { label: "Open", specs: [{ key: "↵" }] },
      { label: "Expand or collapse", specs: [{ key: "→" }, { key: "←" }] },
      { label: "Expand or collapse all", specs: [{ key: "⌥→" }, { key: "⌥←" }] },
      { label: "Add or remove a row", specs: [{ key: "⌘ click" }] },
      { label: "Select a range", joiner: "or", specs: [{ key: "⇧ click" }, { key: "⇧↑ ⇧↓" }] },
      { label: "Select all", specs: [{ key: "⌘A" }] },
      { label: "Clear selection", specs: [{ key: "Esc" }] },
      { label: "Rename", specs: [{ id: "rename", key: "F2" }] },
      { label: "Duplicate", specs: [{ id: "duplicate", key: "⌘D" }] },
      { label: "Delete", specs: [{ id: "remove", key: "⌘⌫" }] },
    ],
  },
  {
    title: "Interface",
    rows: [
      {
        label: "Show or hide sidebar",
        specs: [{ id: "toggleSidebar", key: "⌘\\", global: { scope: "project", match: (_e, k) => k === "\\", run: act.toggleSidebar } }],
      },
      {
        label: "Response below or beside the request",
        specs: [{ id: "toggleLayout", key: "⌘K", global: { scope: "project", match: (e, k) => k === "k" && !e.shiftKey, run: act.toggleLayout } }],
      },
      {
        label: "Variables",
        specs: [{ id: "variables", key: "⌘E", global: { scope: "project", match: (e, k) => k === "e" && !e.shiftKey, run: act.variables } }],
      },
      {
        label: "Switch environment",
        specs: [
          {
            id: "environment",
            key: "⌥E",
            // by physical key, since ⌥E types an accent on macOS; never while typing
            global: { scope: "projectNoModal", raw: true, allowEditable: false, match: (e, _k, mod) => e.altKey && !mod && !e.shiftKey && e.code === "KeyE", run: act.environment },
          },
        ],
      },
      {
        label: "Zoom in, out, reset",
        specs: [
          { id: "zoomIn", key: "⌘+", global: { scope: "global", match: (_e, k) => k === "=" || k === "+", run: act.zoomIn } },
          { id: "zoomOut", key: "⌘−", global: { scope: "global", match: (_e, k) => k === "-" || k === "_", run: act.zoomOut } },
          { id: "zoomReset", key: "⌘0", global: { scope: "global", match: (e) => e.code === "Digit0" && !e.shiftKey, run: act.zoomReset } },
        ],
      },
      {
        label: "Import",
        specs: [{ id: "import", key: "⌘O", global: { scope: "global", match: (e, k) => k === "o" && !e.shiftKey, run: act.importDialog } }],
      },
      {
        label: "Settings",
        specs: [{ id: "settings", key: "⌘,", global: { scope: "global", match: (_e, k) => k === ",", run: act.settings } }],
      },
      { label: "Close project", specs: [{ id: "closeProject", key: "⇧⌘W" }] },
    ],
  },
];

/** The label each shortcut shows, one per action, derived from the binding table. */
export const KEYS: Readonly<Record<KeyId, string>> = Object.fromEntries(
  GROUPS.flatMap((g) => g.rows.flatMap((r) => r.specs.flatMap((s) => (s.id ? [[s.id, s.key] as const] : [])))),
) as Record<KeyId, string>;

/** Settings › Shortcuts, in order, derived from the binding table. */
export const SHORTCUT_GROUPS: { title: string; rows: ShortcutRow[] }[] = GROUPS.map((g) => ({
  title: g.title,
  rows: g.rows.map((r) => ({ label: r.label, keys: r.specs.map((s) => s.key), ...(r.joiner && { joiner: r.joiner }) })),
}));

const RAW_BINDINGS: GlobalBinding[] = GROUPS.flatMap((g) => g.rows.flatMap((r) => r.specs.flatMap((s) => (s.global?.raw ? [s.global] : []))));
const MOD_BINDINGS: GlobalBinding[] = GROUPS.flatMap((g) => g.rows.flatMap((r) => r.specs.flatMap((s) => (s.global && !s.global.raw ? [s.global] : []))));

/** The ⌘1–⌘8 / ⌘9 label of the tab at `i` of `n`, or undefined. */
export function tabKey(i: number, n: number): string | undefined {
  if (i < 8) return `⌘${i + 1}`;
  return i === n - 1 ? KEYS.lastTab : undefined;
}

// ---------- the window-level handler ----------

export const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");

/** Every app-wide shortcut. Editors and lists handle their own keys first (⌘/ in a JSON body, arrows in menus). */
export function onGlobalKey(e: KeyboardEvent) {
  if (e.defaultPrevented) return;
  const s = useStore.getState();
  const inProject = s.view === "project";
  const mod = isMod(e);
  const k = e.key.toLowerCase();

  const tryList = (list: GlobalBinding[]) => {
    for (const b of list) {
      if (!b.match(e, k, mod)) continue;
      if (b.scope !== "global" && !inProject) return true;
      if (b.scope === "projectNoModal" && s.modal) return true;
      if (b.allowEditable === false && isEditable(e.target)) return true;
      if (b.when && !b.when(s)) return true;
      e.preventDefault();
      b.run(e);
      return true;
    }
    return false;
  };

  // non-⌘ bindings (⌥E, ⌃Tab / ⌃⇧Tab) run before the ⌘ gate: on Windows/Linux Ctrl is also the main modifier
  if (tryList(RAW_BINDINGS)) return;
  if (!mod || e.altKey) return;
  tryList(MOD_BINDINGS);
}
