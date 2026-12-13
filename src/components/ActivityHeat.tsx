import "./ActivityHeat.css";
import { useState, type CSSProperties } from "react";
import { useStore } from "../store";
import { heatFacts, heatLevel, heatWindow, kindColor, kindLabel, monthLabels, HEAT_WEEKS } from "../lib/activity";

const fmtDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const fmtMonth = (m: number) => new Date(2000, m, 1).toLocaleDateString(undefined, { month: "short" });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** Row labels, Monday first; every other row is left blank. */
const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""];

/** Home's heatmap: requests sent per day over the last 26 weeks, from local activity, with a few figures and the picked day's kinds. */
export function ActivityHeat() {
  const activity = useStore((s) => s.activity);
  const { cells, lead } = heatWindow(activity);
  const todayKey = cells[cells.length - 1].key;
  const [sel, setSel] = useState(todayKey);
  const max = Math.max(0, ...cells.map((c) => c.n));
  const months = monthLabels(cells, lead);
  const f = heatFacts(cells);
  // a selection that fell out of the window (Home left open past midnight for weeks) goes back to today
  const day = cells.find((c) => c.key === sel) ?? cells[cells.length - 1];
  const parts = Object.entries(day.by).filter(([, n]) => n > 0);

  return (
    <div className="hm-card hm-card--wide">
      <div className="hm-card-head">
        <h2>Your last {HEAT_WEEKS} weeks</h2>
        <span className="hm-kicker">Requests sent, from local history</span>
      </div>
      <div className="hm-heat-wrap">
        <div className="hm-heat">
          <div className="hm-heat-months" aria-hidden="true">
            {months.map((m, w) => (
              <span key={w}>{m === null ? "" : fmtMonth(m)}</span>
            ))}
          </div>
          <div className="hm-heat-days" aria-hidden="true">
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="hm-heat-grid">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`lead-${i}`} className="hm-cell hm-cell--future" />
            ))}
            {cells.map((c) => (
              <button
                key={c.key}
                type="button"
                className="hm-cell"
                data-l={heatLevel(c.n, max)}
                aria-pressed={c.key === day.key}
                title={`${fmtDay(c.date)}: ${plural(c.n, "request")}`}
                onClick={() => setSel(c.key)}
              />
            ))}
          </div>
        </div>
        <dl className="hm-facts">
          <div>
            <dt>Sent</dt>
            <dd>{f.total.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Busiest day</dt>
            <dd>
              {f.busiest ? (
                <>
                  {f.busiest.n} <small>{fmtDay(f.busiest.date)}</small>
                </>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt>Longest streak</dt>
            <dd>
              {f.longest} <small>{f.longest === 1 ? "day" : "days"}</small>
            </dd>
          </div>
          <div>
            <dt>Current streak</dt>
            <dd>
              {f.current} <small>{f.current === 1 ? "day" : "days"}</small>
            </dd>
          </div>
          <div>
            <dt>Most sent</dt>
            {f.top ? (
              <dd className="hm-facts-kind" style={{ "--mc": kindColor(f.top.key) } as CSSProperties}>
                {kindLabel(f.top.key)} <small>{f.top.share}%</small>
              </dd>
            ) : (
              <dd>—</dd>
            )}
          </div>
        </dl>
        <div className="hm-day">
          <span className="hm-day-title">
            {fmtDay(day.date)}
            {day.key === todayKey ? " (today)" : ""} <span>· {day.n ? plural(day.n, "request") : "nothing sent. A day off."}</span>
          </span>
          {day.n > 0 && (
            <>
              <div className="hm-bar">
                {parts.map(([k, n]) => (
                  <i key={k} style={{ "--n": n, "--mc": kindColor(k) } as CSSProperties} title={`${kindLabel(k)} ${n}`} />
                ))}
              </div>
              <div className="hm-legend">
                {parts.map(([k, n]) => (
                  <span key={k} style={{ "--mc": kindColor(k) } as CSSProperties}>
                    {kindLabel(k)} <b>{n}</b>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
