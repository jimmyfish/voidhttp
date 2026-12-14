import "./MockPane.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { envOf, useStore } from "../store";
import type { MockConfig, MockRoute, MockServer, MockTab } from "../types";
import { keyLabel } from "../lib/platform";
import { methodLabel } from "../lib/model";
import { plural } from "../lib/text";
import { buildMockItems, hitsByRoute, mockBaseVar, mockConfigOf, MOCK_HEADER } from "../lib/mock";
import { KEYS } from "../shortcuts";
import { Check, ChevronDown, CircleStop, Copy, LoaderCircle, Play, Server, ico } from "./Icon";

export type MockSub = "routes" | "settings";

/**
 * Which subtab each mock tab shows, by tab id. Shared so the log's links ("Open Settings", "Show in Routes")
 * can turn the pane to the right place; `focus` is a route the Routes list scrolls to once.
 */
export const useMockView = create<{
  sub: Record<string, MockSub>;
  focus: Record<string, string | undefined>;
  show(tabId: string, sub: MockSub, routeId?: string): void;
}>((set) => ({
  sub: {},
  focus: {},
  show: (tabId, sub, routeId) => set((s) => ({ sub: { ...s.sub, [tabId]: sub }, focus: { ...s.focus, [tabId]: routeId } })),
}));

/** A server that was never started, for a collection with no entry in State.mocks yet. */
const IDLE: MockServer = { status: "off", port: 0, log: [] };

/** The statuses Error status offers. */
const ERROR_STATUSES: [number, string][] = [
  [500, "Internal Server Error"],
  [502, "Bad Gateway"],
  [503, "Service Unavailable"],
  [504, "Gateway Timeout"],
];

/** A status code's colour, as the response line has it: green, amber, red. */
export const statusClass = (st: number) => (st < 400 ? "ok" : st < 500 ? "warn" : "fail");

/** A path with its `:var` segments set apart. */
const pathParts = (p: string) =>
  p.split("/").map((s, i) => (
    <span key={i}>
      {i > 0 && "/"}
      {s.startsWith(":") ? <em>{s}</em> : s}
    </span>
  ));

/** Copies text and says so in a toast. */
export async function copyText(text: string, notify: (msg: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    notify(`Copied ${text}`);
  } catch (e) {
    notify(`Could not copy: ${e}`);
  }
}

/**
 * A collection's local mock server in a tab: Start and Stop, the address, which requests it serves and with which
 * example, and how it answers. Every change is saved at once with the collection (Collection.mock); the server and its
 * log live in State.mocks and show in MockLog.
 */
export function MockPane({ tab, grow }: { tab: MockTab; grow: number }) {
  const col = useStore((s) => s.collections.find((c) => c.id === tab.collectionId));
  const server = useStore((s) => s.mocks[tab.collectionId]) ?? IDLE;
  const project = useStore((s) => s.projects.find((p) => p.id === s.currentProjectId)?.name ?? "this project");
  const envName = useStore((s) => envOf(s, s.activeEnvironmentId)?.name);
  const beforeName = useStore((s) => (server.envBefore !== undefined ? (envOf(s, server.envBefore)?.name ?? "No environment") : ""));
  const notify = useStore((s) => s.notify);
  const st = useStore.getState(); // actions only
  const sub = useMockView((s) => s.sub[tab.id]) ?? "routes";
  const show = useMockView((s) => s.show);

  const cfg = useMemo(() => mockConfigOf(col), [col]);
  const items = useMemo(() => (col ? buildMockItems(col, cfg) : []), [col, cfg]);
  const baseVar = useMemo(() => (col ? mockBaseVar(col) : undefined), [col]);
  const served = items.filter((r) => !r.live && r.enabled && r.examples.length).length;

  const on = server.status === "on";
  const starting = server.status === "starting";
  const url = server.url ?? "";
  const set = (patch: Partial<MockConfig>) => st.updateMockConfig(tab.collectionId, patch);
  const mockEnvOn = server.envBefore !== undefined;

  let line: React.ReactNode;
  if (on) {
    line = (
      <>
        Listening on{" "}
        <span className="mk-url">
          <code>{url}</code>
          <button type="button" className="icon-btn" title="Copy address" aria-label="Copy address" onClick={() => void copyText(url, notify)}>
            <Copy {...ico} />
          </button>
        </span>{" "}
        {mockEnvOn ? (
          <>
            Requests in {project} go here through the <b>Mock</b> environment.{" "}
            <button type="button" className="link" onClick={() => st.useMockEnvironment(tab.collectionId, false)}>
              Back to {beforeName}
            </button>
          </>
        ) : baseVar ? (
          <>
            Requests in {project} still go to {envName ?? "their own addresses"}.{" "}
            <button type="button" className="link" onClick={() => st.useMockEnvironment(tab.collectionId, true)}>
              Send them here
            </button>
          </>
        ) : (
          <>Point a request or an app at this address to use it.</>
        )}
      </>
    );
  } else {
    line = (
      <>
        Serves <b>{plural(served, "route")}</b> from saved examples on <b>{`${cfg.lan ? "every network interface" : "127.0.0.1"}:${cfg.port}`}</b>
        {cfg.lan ? "" : ", reachable only from this Mac"}.
      </>
    );
  }

  return (
    <div className="req-pane inh-pane" style={{ flexGrow: grow }}>
      <div className="inh-head mk-head">
        <Server {...ico} className={`ico mk-state${on ? " is-on" : ""}`} />
        <h2>{tab.name}</h2>
        <span className="path">Mock server</span>
        {on ? (
          <button type="button" className="btn ws-disconnect" title={`Stop  ${keyLabel(KEYS.send)}`} onClick={() => void st.stopMock(tab.collectionId)}>
            <CircleStop {...ico} />
            Stop
          </button>
        ) : starting ? (
          <button type="button" className="btn btn--primary mk-go" disabled>
            <LoaderCircle {...ico} className="ico spin" />
            Starting
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary mk-go"
            title={`Start  ${keyLabel(KEYS.send)}`}
            disabled={!served}
            onClick={() => void st.startMock(tab.collectionId)}
          >
            <Play {...ico} />
            Start
          </button>
        )}
      </div>
      <p className="inh-sub mk-sub">{line}</p>

      <nav className="subtabs" aria-label="Mock server">
        <button type="button" className="subtab" aria-pressed={sub === "routes"} onClick={() => show(tab.id, "routes")}>
          Routes{served > 0 && <span className="n">{served}</span>}
        </button>
        <button type="button" className="subtab" aria-pressed={sub === "settings"} onClick={() => show(tab.id, "settings")}>
          Settings
        </button>
      </nav>

      <div className="section">
        {sub === "routes" ? (
          <RouteList tab={tab} items={items} served={served} server={server} cfg={cfg} baseVar={baseVar} set={set} />
        ) : (
          <MockSettings tab={tab} cfg={cfg} locked={on || starting} set={set} />
        )}
      </div>
    </div>
  );
}

/** Every request of the collection as a route: whether it's served, with which example, and how often it answered. */
function RouteList({
  tab,
  items,
  served,
  server,
  cfg,
  baseVar,
  set,
}: {
  tab: MockTab;
  items: MockRoute[];
  served: number;
  server: MockServer;
  cfg: ReturnType<typeof mockConfigOf>;
  baseVar: string | undefined;
  set: (patch: Partial<MockConfig>) => void;
}) {
  const notify = useStore((s) => s.notify);
  const openSaved = useStore((s) => s.openSaved);
  const focus = useMockView((s) => s.focus[tab.id]);
  const list = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const hits = useMemo(() => hitsByRoute(server.log), [server.log]);
  const on = server.status === "on";
  const http = items.filter((r) => !r.live);
  // a route with a second example names it in the header hint, so the hint reads like this collection
  const other = http.find((r) => r.examples.length > 1)?.examples[1]?.name ?? "Not found";

  // "Show in Routes" from the log: bring that row into view once
  useEffect(() => {
    if (!focus) return;
    list.current?.querySelector<HTMLElement>(`[data-route-id="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: "nearest" });
    useMockView.setState((s) => ({ focus: { ...s.focus, [tab.id]: undefined } }));
  }, [focus, tab.id]);

  const toggle = (id: string, serve: boolean) => {
    const skip = new Set(cfg.skip);
    if (serve) skip.delete(id);
    else skip.add(id);
    set({ skip: [...skip] });
  };
  const pick = (r: MockRoute, i: number) => {
    setMenu(null);
    const ex = r.examples[i];
    if (ex) set({ picks: { ...cfg.picks, [r.id]: ex.id } });
  };

  return (
    <div className="mk-routes">
      <div className="mk-tools">
        {served} of {plural(http.length, "request")} served
        <span className="push" />
        <span className="mk-hint">
          {baseVar ? (
            <>
              Paths come from each request's URL after <code>{`{{${baseVar}}}`}</code>
            </>
          ) : (
            "Paths come from each request's URL"
          )}
        </span>
      </div>
      {items.length ? (
        <div className="mk-list" ref={list}>
          {items.map((r) => {
            if (r.live)
              return (
                <div key={r.id} className="mk-route is-live" title="A live connection: the mock only serves HTTP">
                  <input type="checkbox" disabled aria-label={`${r.name} can't be served`} />
                  <span className={`m m-${r.requestMethod}`}>{methodLabel(r.requestMethod)}</span>
                  <span className="mk-path">
                    <code>{pathParts(r.path)}</code>
                    <span>{r.name}</span>
                  </span>
                  <span className="mk-hits" />
                  <span className="mk-none">{r.live}: not served</span>
                  <span />
                </div>
              );
            const n = hits[r.id] ?? 0;
            const ex = r.examples[r.pick] ?? r.examples[0];
            return (
              <div key={r.id} data-route-id={r.id} className={`mk-route${r.enabled ? "" : " is-off"}`}>
                <input type="checkbox" aria-label={`Serve ${r.name}`} checked={r.enabled} onChange={(e) => toggle(r.id, e.target.checked)} />
                <span className={`m m-${r.requestMethod}`}>{methodLabel(r.requestMethod)}</span>
                <span className="mk-path">
                  <code>{pathParts(r.path)}</code>
                  <span>
                    {r.name}
                    {r.operation ? ` (operation ${r.operation})` : ""}
                  </span>
                </span>
                <span className="mk-hits" title="Requests answered, as the log counts them">
                  {n ? plural(n, "hit") : ""}
                </span>
                {!ex ? (
                  <span className="mk-none" title="Answers 501 until the request has a saved example">
                    No example
                    <button type="button" className="link" onClick={() => openSaved(tab.collectionId, r.id)}>
                      Open request
                    </button>
                  </span>
                ) : (
                  <ExamplePick route={r} open={menu === r.id} disabled={!r.enabled} onOpen={(o) => setMenu(o ? r.id : null)} onPick={(i) => pick(r, i)} />
                )}
                <button
                  type="button"
                  className="icon-btn"
                  title="Copy URL"
                  aria-label={`Copy URL of ${r.name}`}
                  disabled={!on || !server.url}
                  onClick={() => void copyText(`${server.url}${r.path}`, notify)}
                >
                  <Copy {...ico} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="tests-none">This collection has no requests yet.</p>
      )}
      <p className="kv-note">
        A request can ask for another example with the header <code>{`${MOCK_HEADER}: ${other}`}</code>. Anything that matches no route answers 404 and
        shows in the log.
      </p>
    </div>
  );
}

/** The example a route answers with: a quiet picker whose menu is fixed to the window, so the scrolling list never clips it. */
function ExamplePick({
  route,
  open,
  disabled,
  onOpen,
  onPick,
}: {
  route: MockRoute;
  open: boolean;
  disabled: boolean;
  onOpen: (open: boolean) => void;
  onPick: (i: number) => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const ex = route.examples[route.pick] ?? route.examples[0];
  return (
    <span className="mk-pick">
      <button
        ref={btn}
        type="button"
        className="mk-ex"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        title="Example this route answers with"
        onClick={() => onOpen(!open)}
      >
        <span className={`mk-st ${statusClass(ex.status)}`}>{ex.status}</span>
        <span className="nm">{ex.name}</span>
        {route.examples.length > 1 && <span className="mk-of">{route.examples.length}</span>}
        <ChevronDown {...ico} className="ico chev" />
      </button>
      {open && <ExampleMenu anchor={btn} route={route} onClose={() => onOpen(false)} onPick={onPick} />}
    </span>
  );
}

/** The examples of a route, fixed under (or over) its picker as RowMenu hangs off its "…" button. */
function ExampleMenu({
  anchor,
  route,
  onClose,
  onPick,
}: {
  anchor: React.RefObject<HTMLButtonElement | null>;
  route: MockRoute;
  onClose: () => void;
  onPick: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const current = Math.min(route.pick, route.examples.length - 1);

  useLayoutEffect(() => {
    const a = anchor.current!.getBoundingClientRect();
    const m = ref.current!.getBoundingClientRect();
    const below = a.bottom + 2;
    const top = below + m.height > window.innerHeight - 8 ? Math.max(8, a.top - 2 - m.height) : below;
    setPos({ top, left: a.left, width: a.width });
  }, [anchor]);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const close = () => closeRef.current();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        anchor.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = buttons.length;
        const down = e.key === "ArrowDown";
        buttons[i < 0 ? (down ? 0 : n - 1) : (i + (down ? 1 : n - 1)) % n]?.focus();
      } else if (e.key === "Tab") close();
    };
    // fixed where it opened: the list scrolling under it closes it
    const drift = (e: Event) => !ref.current?.contains(e.target as Node) && close();
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", drift, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", drift, true);
    };
  }, [anchor]);

  return (
    <div
      ref={ref}
      className="menu mk-exmenu"
      role="menu"
      aria-label={`Examples of ${route.name}`}
      style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, width: pos?.width, right: "auto", visibility: pos ? "visible" : "hidden" }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {route.examples.map((x, i) => (
        <button key={x.id} type="button" role="menuitemradio" aria-checked={i === current} onClick={() => onPick(i)}>
          <span className={`mk-st ${statusClass(x.status)}`}>{x.status}</span>
          <span className="nm">{x.name}</span>
          {i === current && <Check {...ico} className="ico mk-tick" />}
        </button>
      ))}
    </div>
  );
}

/** A number field that commits each valid entry at once, clamped, and shows the saved value again on blur (as RunnerPane's). */
function NumberField({
  id,
  value,
  min,
  max,
  step,
  unit,
  label,
  disabled,
  onCommit,
}: {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  label?: string;
  disabled?: boolean;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  // follows the saved value whenever it changes; adjusted during render so it never paints a stale value first
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(String(value));
  }
  return (
    <span className="unit-field">
      <input
        id={id}
        className="field"
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft}
        aria-label={label}
        disabled={disabled}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value.trim() === "") return;
          const n = Math.floor(Number(e.target.value));
          if (Number.isFinite(n)) onCommit(Math.min(max, Math.max(min, n)));
        }}
        onBlur={() => setDraft(String(value))}
      />
      {unit && <span className="unit">{unit}</span>}
    </span>
  );
}

/** How the server answers. Saved at once; latency, errors and CORS reach a running server live, port and LAN wait for a stop. */
function MockSettings({
  tab,
  cfg,
  locked,
  set,
}: {
  tab: MockTab;
  cfg: ReturnType<typeof mockConfigOf>;
  /** on or starting: the port and the interface can't change */
  locked: boolean;
  set: (patch: Partial<MockConfig>) => void;
}) {
  const errOn = cfg.errorRate > 0;
  return (
    <>
      <div className="set-list">
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mk-port">
              Port
            </label>
            <span className="desc">{locked ? "Stop the server to change it." : "On 127.0.0.1. Pick another if something else uses it."}</span>
          </div>
          <div className="set-ctl">
            <NumberField id="mk-port" value={cfg.port} min={1024} max={65535} disabled={locked} onCommit={(port) => set({ port })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mk-lat">
              Latency
            </label>
            <span className="desc">Each answer waits a random time in this range.</span>
          </div>
          <div className="set-ctl mk-range">
            <NumberField
              id="mk-lat"
              label="Shortest latency"
              value={cfg.latencyMinMs}
              min={0}
              max={60000}
              step={10}
              unit="ms"
              onCommit={(n) => set({ latencyMinMs: n, latencyMaxMs: Math.max(n, cfg.latencyMaxMs) })}
            />
            <span className="mk-to">to</span>
            <NumberField
              label="Longest latency"
              value={cfg.latencyMaxMs}
              min={0}
              max={60000}
              step={10}
              unit="ms"
              onCommit={(n) => set({ latencyMaxMs: n, latencyMinMs: Math.min(n, cfg.latencyMinMs) })}
            />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mk-err">
              Error rate
            </label>
            <span className="desc">Share of requests that get an error instead of their example.</span>
          </div>
          <div className="set-ctl">
            <NumberField id="mk-err" value={cfg.errorRate} min={0} max={100} step={5} unit="%" onCommit={(errorRate) => set({ errorRate })} />
          </div>
        </div>
        <div className={`set-item${errOn ? "" : " mk-dim"}`}>
          <div className="set-text">
            <label className="set-label" htmlFor="mk-errst">
              Error status
            </label>
            <span className="desc">What those requests get.</span>
          </div>
          <div className="set-ctl">
            <span className="select-wrap">
              <select id="mk-errst" className="field" value={cfg.errorStatus} onChange={(e) => set({ errorStatus: Number(e.target.value) })}>
                {ERROR_STATUSES.map(([code, text]) => (
                  <option key={code} value={code}>
                    {code} {text}
                  </option>
                ))}
              </select>
              <ChevronDown {...ico} className="ico select-chev" />
            </span>
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mk-cors">
              Allow browsers (CORS)
            </label>
            <span className="desc">Answers preflight requests, so a web app on another port can call the mock.</span>
          </div>
          <div className="set-ctl">
            <input id="mk-cors" className="switch" type="checkbox" role="switch" checked={cfg.cors} onChange={(e) => set({ cors: e.target.checked })} />
          </div>
        </div>
        <div className="set-item">
          <div className="set-text">
            <label className="set-label" htmlFor="mk-lan">
              Reachable from other devices
            </label>
            <span className="desc">
              {cfg.lan
                ? "Listens on every network interface: anyone on this Wi-Fi can call it."
                : "Listens on every network interface, so a phone on the same Wi-Fi can call it."}
            </span>
          </div>
          <div className="set-ctl">
            <input
              id="mk-lan"
              className="switch"
              type="checkbox"
              role="switch"
              checked={cfg.lan}
              disabled={locked}
              onChange={(e) => set({ lan: e.target.checked })}
            />
          </div>
        </div>
      </div>
      <p className="k-foot">Kept with {tab.name}. Latency, errors and CORS apply at once, while it runs.</p>
    </>
  );
}
