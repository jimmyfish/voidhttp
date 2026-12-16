import { useRef, useState } from "react";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { useStore } from "../store";
import type { HistoryEntry } from "../types";
import { isGrpcResult } from "../lib/mask";
import { entryStatus, methodLabel } from "../lib/model";
import { BookmarkPlus, CopyPlus, Ellipsis, FilePlus, Trash2, ico } from "./Icon";

function HistoryRow({ entry: h }: { entry: HistoryEntry }) {
  const s = useStore.getState(); // actions only
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuState>(false);
  const label = `${h.request.method} ${h.request.url}`;
  const asExample = async () => {
    const response = await s.historyResponse(h.id);
    // a gRPC entry keeps its call (messages, status, metadata) in the same file; never a live session's (no menu item)
    if (!response || !(isGrpcResult(response) || "status" in response)) return s.notify("The saved response is missing");
    s.openModal({ kind: "example", request: h.request, response });
  };
  const toCollection = async () => {
    await s.openHistory(h.id);
    const tabId = useStore.getState().activeTabId;
    if (tabId) s.openModal({ kind: "save", tabId });
  };
  const items: MenuItem[] = [
    { label: "Open in new tab", icon: <FilePlus {...ico} />, run: () => s.openHistory(h.id) },
    // a WebSocket session has no example form
    ...(h.kept === "full" && h.request.method !== "WS" && h.request.method !== "SIO" && h.request.method !== "KAFKA" && h.request.method !== "MQTT" && h.request.method !== "PUBSUB" ? ([{ label: "Save response as example…", icon: <BookmarkPlus {...ico} />, run: asExample }] as MenuItem[]) : []),
    { label: "Save request to collection…", icon: <CopyPlus {...ico} />, run: toCollection },
    "sep",
    { label: "Delete from history", icon: <Trash2 {...ico} />, run: () => s.deleteHistory(h.id), danger: true },
  ];
  return (
    <div className={`row${menu ? " menu-open" : ""}`} onContextMenu={openAtPointer(setMenu)}>
      <button type="button" className="row-main" onClick={() => s.openHistory(h.id)}>
        <span className={`m m-${h.request.method}`}>{methodLabel(h.request.method)}</span>
        {h.request.grpc?.method ? (
          <span className="name" title={`${h.request.url} ${h.request.grpc.service}/${h.request.grpc.method}`}>
            {h.request.grpc.service.slice(h.request.grpc.service.lastIndexOf(".") + 1)}/{h.request.grpc.method}
          </span>
        ) : (
          <span className="name" title={h.request.url}>
            {h.request.url.replace(/^(https?:\/\/|\{\{[^}]+\}\})/, "") || "(empty)"}
          </span>
        )}
        <span className="htime">{new Date(h.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        <span className={`hstatus ${entryStatus(h).ok ? "ok" : "fail"}`}>{entryStatus(h).text}</span>
      </button>
      <button
        ref={moreRef}
        type="button"
        className="icon-btn row-more"
        title="More actions"
        aria-label={`More actions for ${label}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis {...ico} />
      </button>
      {menu && <RowMenu anchor={moreRef} label="History entry actions" items={items} onClose={() => setMenu(false)} at={menu} />}
    </div>
  );
}

/** What a history search matches: the URL, the method label and, for gRPC, the full `service/method` the row shows. */
function historyText(h: HistoryEntry): string {
  const g = h.request.grpc;
  return [h.request.url, methodLabel(h.request.method), g?.method ? `${g.service}/${g.method}` : ""].join(" ").toLowerCase();
}

/** A day header: "Today", "Yesterday", or "Wed, 9 Dec" (year only when not this year), with how long ago. */
function dayLabel(at: number): { label: string; ago: string; past: boolean } {
  const d = new Date(at);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(d)) / 86_400_000);
  if (days <= 0) return { label: "Today", ago: "", past: false };
  if (days === 1) return { label: "Yesterday", ago: "", past: true };
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const label = d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  const ago = days < 7 ? `${days} days ago` : days < 30 ? `${Math.floor(days / 7)} wk ago` : days < 365 ? `${Math.floor(days / 30)} mo ago` : `${Math.floor(days / 365)} yr ago`;
  return { label, ago, past: true };
}

export function HistoryList({ filter }: { filter: string }) {
  const history = useStore((s) => s.history);
  const items = history.filter((h) => !filter || historyText(h).includes(filter));
  if (items.length === 0)
    return (
      <div className="tree">
        {history.length > 0 ? (
          <div className="empty">
            <strong>No matches</strong>
          </div>
        ) : (
          <div className="empty">
            <strong>No requests yet</strong>
            <span>Requests you send show up here.</span>
          </div>
        )}
      </div>
    );

  // one group per day, so its header stays pinned while that day's rows scroll by
  const groups: { key: string; at: number; rows: HistoryEntry[] }[] = [];
  for (const h of items) {
    const key = new Date(h.at).toDateString();
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(h);
    else groups.push({ key, at: h.at, rows: [h] });
  }
  return (
    <div className="tree">
      {groups.map((g) => {
        const { label, ago, past } = dayLabel(g.at);
        return (
          <section key={g.key} className="hday">
            <div className={`day${past ? " past" : ""}`}>
              <span className="day-name">{label}</span>
              {ago && <span className="day-ago">{ago}</span>}
            </div>
            {g.rows.map((h) => (
              <HistoryRow key={h.id} entry={h} />
            ))}
          </section>
        );
      })}
    </div>
  );
}