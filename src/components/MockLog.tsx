import "./MockLog.css";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "../store";
import type { MockHit, MockRoute, MockServer, MockTab } from "../types";
import { methodLabel, newRequest } from "../lib/model";
import { plural } from "../lib/text";
import { buildMockItems, mockBaseVar, mockConfigOf, MOCK_HEADER } from "../lib/mock";
import { statusClass, useMockView } from "./MockPane";
import { ChevronRight, CircleDot, Trash2, TriangleAlert, ico } from "./Icon";

// The mock tab's log: one row per request the server answered, newest last, each opening in place to show what came in
// and what went out, with a way to the example, the request or the setting behind it.

type Filter = "all" | "missed" | "errors";

/** A server that was never started, for a collection with no entry in State.mocks yet. */
const IDLE: MockServer = { status: "off", port: 0, log: [] };

/** Didn't reach an example: no route, a route turned off, or one without an example. */
const isMissed = (h: MockHit) => h.outcome === "miss" || h.outcome === "off" || h.outcome === "noex";
const isError = (h: MockHit) => h.status >= 500;

/** A hit's row key: seq restarts at every Start and the log outlives a stop, so the time goes with it. */
const keyOf = (h: MockHit) => `${h.at}:${h.seq}`;

/** A record without one key. */
function without<T>(rec: Readonly<Record<string, T>>, k: string): Record<string, T> {
  const next = { ...rec };
  delete next[k];
  return next;
}

/** HH:MM:SS, local time. */
const clock = (at: number) => {
  const d = new Date(at);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
};

/** The pane under (or beside) the mock server: every request it got and how it answered. */
export function MockLog({ tab, grow }: { tab: MockTab; grow: number }) {
  const col = useStore((s) => s.collections.find((c) => c.id === tab.collectionId));
  const server = useStore((s) => s.mocks[tab.collectionId]) ?? IDLE;
  const cfg = useMemo(() => mockConfigOf(col), [col]);
  const items = useMemo(() => (col ? buildMockItems(col, cfg) : []), [col, cfg]);
  const st = useStore.getState(); // actions only
  const show = useMockView((s) => s.show);
  const log = server.log;
  const on = server.status === "on";
  const port = server.port || cfg.port;

  const sub = (
    <button type="button" className="subtab" aria-pressed="true">
      Log{log.length > 0 && <span className="n">{log.length}</span>}
    </button>
  );

  if (server.status === "failed")
    return (
      <section className="response mk-log" style={{ flexGrow: grow }} aria-label="Log">
        <nav className="subtabs" aria-label="Log">
          {sub}
        </nav>
        <div className="mk-fail" role="alert">
          <TriangleAlert {...ico} />
          {server.portInUse ? (
            <div>
              <strong>Port {port} is in use</strong>
              <p>
                Another program listens on 127.0.0.1:{port}. Pick a free port, or stop the other program.
              </p>
              <div className="mk-fail-acts">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    st.updateMockConfig(tab.collectionId, { port: Math.min(65535, port + 1) });
                    void st.startMock(tab.collectionId);
                  }}
                >
                  Use {port + 1}
                </button>
                <button type="button" className="link" onClick={() => show(tab.id, "settings")}>
                  Open Settings
                </button>
              </div>
            </div>
          ) : (
            <div>
              <strong>Could not start</strong>
              <p>{server.error ?? "The mock server could not listen."}</p>
              <div className="mk-fail-acts">
                <button type="button" className="btn btn--primary" onClick={() => void st.startMock(tab.collectionId)}>
                  Try again
                </button>
                <button type="button" className="link" onClick={() => show(tab.id, "settings")}>
                  Open Settings
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    );

  if (!log.length)
    return (
      <section className="response mk-log" style={{ flexGrow: grow }} aria-label="Log">
        <nav className="subtabs" aria-label="Log">
          {sub}
        </nav>
        <div className="empty">
          {on ? (
            <>
              <strong>Waiting for requests</strong>
              <span className="why">
                Point an app or a request at <code>{server.url}</code>. Each call shows up here.
              </span>
            </>
          ) : (
            <>
              <strong>Not running</strong>
              <span className="why">Start listens on port {cfg.port} and lists every request that comes in here.</span>
            </>
          )}
        </div>
      </section>
    );

  const avg = Math.round(log.reduce((a, h) => a + h.elapsedMs, 0) / log.length);
  return (
    <section className="response mk-log" style={{ flexGrow: grow }} aria-label="Log">
      <nav className="subtabs" aria-label="Log">
        {sub}
        <span className="push meta">
          {on && (
            <span className="mk-live">
              <CircleDot {...ico} />
              Live
            </span>
          )}
          <span className="dim">{plural(log.length, "request")}</span>
          <span className="dim">{avg} ms avg</span>
        </span>
      </nav>
      <LogList tab={tab} server={server} items={items} colName={col?.name ?? tab.name} errorRate={cfg.errorRate} baseVar={col ? mockBaseVar(col) : undefined} />
    </section>
  );
}

/** The filter, Clear and the rows. Rows open and close in place, the detail folding out of its row. */
function LogList({
  tab,
  server,
  items,
  colName,
  errorRate,
  baseVar,
}: {
  tab: MockTab;
  server: MockServer;
  items: MockRoute[];
  colName: string;
  errorRate: number;
  baseVar: string | undefined;
}) {
  const clearMockLog = useStore((s) => s.clearMockLog);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  // rows folding out (opening) or back (closing); a closing row's detail stays until its animation ends
  const [anim, setAnim] = useState<Readonly<Record<string, "opening" | "closing">>>({});
  const outRef = useRef<HTMLDivElement>(null);
  // the list follows the newest row while live, until you scroll up (or open a row)
  const follow = useRef(true);
  const log = server.log;
  const on = server.status === "on";
  const byId = useMemo(() => new Map(items.map((r) => [r.id, r])), [items]);
  const missedN = useMemo(() => log.filter(isMissed).length, [log]);
  const errorsN = useMemo(() => log.filter(isError).length, [log]);
  const shown = useMemo(() => log.filter((h) => filter === "all" || (filter === "missed" ? isMissed(h) : isError(h))), [log, filter]);

  useLayoutEffect(() => {
    const o = outRef.current;
    if (o && on && follow.current) o.scrollTop = o.scrollHeight;
  }, [log.length, on]);
  const onScroll = () => {
    const o = outRef.current;
    if (o) follow.current = o.scrollHeight - o.scrollTop - o.clientHeight < 40;
  };

  const drop = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      n.delete(k);
      return n;
    });
  // an animation ended: an opened row stays open, a closed one goes
  const settle = (k: string) => {
    const dir = anim[k];
    if (!dir) return;
    if (dir === "closing") drop(k);
    setAnim((a) => without(a, k));
  };
  const toggle = (k: string) => {
    follow.current = false;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (open.has(k) && anim[k] !== "closing") {
      if (still) {
        drop(k);
        setAnim((a) => without(a, k));
      } else setAnim((a) => ({ ...a, [k]: "closing" }));
    } else {
      setOpen((s) => new Set(s).add(k));
      setAnim((a) => (still ? without(a, k) : { ...a, [k]: "opening" }));
    }
  };
  const clear = () => {
    clearMockLog(tab.collectionId);
    setOpen(new Set());
    setAnim({});
    follow.current = true;
  };

  const rows: ReactNode[] = [];
  for (const h of shown) {
    const k = keyOf(h);
    const r = h.routeId ? byId.get(h.routeId) : undefined;
    const dir = anim[k];
    const cls = dir ? ` is-${dir}` : "";
    const isOpen = open.has(k);
    rows.push(
      <button key={k} type="button" className={`mk-row${cls}`} aria-expanded={isOpen && dir !== "closing"} onClick={() => toggle(k)}>
        <span className="mk-t">{clock(h.at)}</span>
        <span className={`m m-${h.method}`}>{methodLabel(h.method)}</span>
        <code className="mk-p">{h.path}</code>
        <What h={h} route={r} />
        <span className={`mk-st ${statusClass(h.status)}`}>{h.status}</span>
        <span className="mk-ms">{h.elapsedMs} ms</span>
        <ChevronRight {...ico} className="ico caret" />
      </button>,
    );
    if (isOpen)
      rows.push(
        <div key={`d-${k}`} className={`mk-fold${cls}`} onAnimationEnd={(e) => e.target === e.currentTarget && settle(k)}>
          <div>
            <Detail h={h} tab={tab} route={r} colName={colName} errorRate={errorRate} baseVar={baseVar} />
          </div>
        </div>,
      );
  }

  const none = filter === "missed" ? "No missed requests." : filter === "errors" ? "No errors." : "No requests.";
  return (
    <>
      <div className="res-tools">
        <div className="seg" role="group" aria-label="Show">
          {(
            [
              ["all", "All", log.length],
              ["missed", "Missed", missedN],
              ["errors", "Errors", errorsN],
            ] as const
          ).map(([f, label, n]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {label}
              <span className="c">{n}</span>
            </button>
          ))}
        </div>
        <span className="push" />
        <button type="button" className="icon-btn" title="Clear log" aria-label="Clear log" onClick={clear}>
          <Trash2 {...ico} />
        </button>
      </div>
      <div className="mk-out" ref={outRef} onScroll={onScroll}>
        {rows.length ? rows : <p className="tests-none">{none}</p>}
        {server.status === "off" && server.stoppedAt !== undefined && (
          <p className="mk-end">
            <b>Stopped</b> at {clock(server.stoppedAt)}. The log stays until you clear it or start again.
          </p>
        )}
      </div>
    </>
  );
}

/** What became of a request, in a word or two after the route's name. */
function What({ h, route }: { h: MockHit; route: MockRoute | undefined }) {
  const name = route?.name ?? "Request";
  switch (h.outcome) {
    case "ok":
      return (
        <span className="mk-what">
          {name}
          <i>
            {h.example}
            {h.byHeader ? " by header" : ""}
          </i>
        </span>
      );
    case "inject":
      return (
        <span className="mk-what">
          {name}
          <i className="fail">injected error</i>
        </span>
      );
    case "noex":
      return (
        <span className="mk-what">
          {name}
          <i className="warn">no example</i>
        </span>
      );
    default:
      return (
        <span className="mk-what is-miss">
          <i className="warn">{h.outcome === "off" ? "route off" : "no route"}</i>
        </span>
      );
  }
}

/** Past this much of a body the rest is left out, so a big response doesn't slow the log. */
const BODY_CAP = 64 * 1024;

/** A body as text: pretty JSON when it parses; null for binary. */
function bodyText(body: string, encoding: "utf8" | "base64"): string | null {
  if (encoding === "base64") return null;
  let text = body;
  if (text.length <= BODY_CAP * 2 && /^\s*[[{]/.test(text)) {
    try {
      text = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      // not JSON after all: shown as it came
    }
  }
  return text.length > BODY_CAP ? `${text.slice(0, BODY_CAP)}\n…` : text;
}

/** Bytes in a base64 body, for the binary note. */
const base64Bytes = (b: string) => Math.floor((b.replace(/=+$/, "").length * 3) / 4);

/** A request pane or a response pane: header names muted, then the body. */
function Pre({ headers, body, encoding }: { headers?: { key: string; value: string }[]; body: string; encoding: "utf8" | "base64" }) {
  const text = bodyText(body, encoding);
  const lines = headers ?? [];
  return (
    <pre className="mk-pre">
      {lines.map((x, i) => (
        <span key={i}>
          {i > 0 && "\n"}
          <span className="mk-hk">{x.key}:</span> {x.value}
        </span>
      ))}
      {lines.length > 0 && (text === null || text) ? "\n\n" : ""}
      {text === null ? (
        <span className="mk-none">Binary body, {plural(base64Bytes(body), "byte")}</span>
      ) : text ? (
        text
      ) : (
        !lines.length && <span className="mk-none">No body</span>
      )}
    </pre>
  );
}

/** A row opened: why it got this answer, what came in and what went out, and a way to what's behind it. */
function Detail({
  h,
  tab,
  route,
  colName,
  errorRate,
  baseVar,
}: {
  h: MockHit;
  tab: MockTab;
  route: MockRoute | undefined;
  colName: string;
  errorRate: number;
  baseVar: string | undefined;
}) {
  const openSaved = useStore((s) => s.openSaved);
  const openExample = useStore((s) => s.openExample);
  const notify = useStore((s) => s.notify);
  const show = useMockView((s) => s.show);
  const name = route?.name ?? "The request";
  const bare = h.path.split("?")[0] || "/";

  let why: ReactNode;
  if (h.outcome === "ok")
    why = (
      <>
        Answered with example <b>{h.example}</b> of {name}
        {h.byHeader && (
          <>
            , picked by <code>{MOCK_HEADER}</code>
          </>
        )}
        .
      </>
    );
  else if (h.outcome === "inject") why = `Error rate is ${errorRate}%: this one got ${h.status} instead of an example.`;
  else if (h.outcome === "noex") why = `${name} has no saved example. Send it once and save the response as an example.`;
  else if (h.outcome === "off") why = `${name} is turned off in Routes.`;
  else why = `Nothing in ${colName} matches ${h.method} ${bare}.`;

  const openReq = route && (
    <button type="button" className="link" onClick={() => openSaved(tab.collectionId, route.id)}>
      Open request
    </button>
  );
  const ex = h.outcome === "ok" && route ? route.examples.find((x) => x.name.toLowerCase() === (h.example ?? "").toLowerCase()) : undefined;

  // a request nothing matched becomes a request of the collection, at its top, with this method and path
  const addAsRequest = () => {
    const col = useStore.getState().collections.find((c) => c.id === tab.collectionId);
    if (!col) return;
    const method = h.method.toUpperCase();
    const req = newRequest({ name: `${method} ${bare}`, method, url: baseVar ? `{{${baseVar}}}${bare}` : bare });
    useStore.getState().updateCollection(col.id, { children: [...col.children, { type: "request", ...req }] });
    openSaved(col.id, req.id);
    notify(`New request “${req.name}” in ${col.name}`);
  };

  let acts: ReactNode;
  if (h.outcome === "ok")
    acts = (
      <>
        {ex && route && (
          <button type="button" className="link" onClick={() => openExample({ collectionId: tab.collectionId, nodeId: route.id, exampleId: ex.id })}>
            Open example
          </button>
        )}
        {openReq}
      </>
    );
  else if (h.outcome === "noex" || h.outcome === "inject")
    acts = (
      <>
        {openReq}
        {h.outcome === "inject" && (
          <button type="button" className="link" onClick={() => show(tab.id, "settings")}>
            Error rate
          </button>
        )}
      </>
    );
  else if (h.outcome === "off" && route)
    acts = (
      <button type="button" className="link" onClick={() => show(tab.id, "routes", route.id)}>
        Show in Routes
      </button>
    );
  else
    acts = (
      <button type="button" className="link" onClick={addAsRequest}>
        Add as request
      </button>
    );

  return (
    <div className="mk-detail">
      <p className="mk-why">{why}</p>
      <div className="mk-pair">
        <div>
          <h3>Request</h3>
          <Pre headers={h.requestHeaders} body={h.requestBody} encoding={h.requestBodyEncoding} />
        </div>
        <div>
          <h3>
            Response{" "}
            <span className={`mk-st ${statusClass(h.status)}`}>
              {h.status} {h.statusText}
            </span>
          </h3>
          <Pre body={h.responseBody} encoding={h.responseBodyEncoding} />
        </div>
      </div>
      <div className="mk-acts">{acts}</div>
    </div>
  );
}
