import "./PingVoid.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useStore } from "../store";
import { kindColor } from "../lib/activity";
import { PING_METHODS, POKE_LINES, landOutcome, pickOutcome, tone } from "../lib/playful";
import { Send, ico } from "./Icon";

/** How long the pill flies into the void, and the void's think time after it (a random span). */
const FLY_MS = 460;
const WAIT_MIN_MS = 250;
const WAIT_SPAN_MS = 650;

type Phase = "idle" | "fly" | "wait" | "done";

/**
 * Home's "Ping the void": a request flies into the vortex and a status comes back, drawn by chance (no network).
 * 2xx builds a streak, 4xx and 5xx end it. The streak lives while Home is open; best and teapots are kept in the store.
 */
export function PingVoid() {
  const score = useStore((s) => s.voidScore);
  const [phase, setPhase] = useState<Phase>("idle");
  const [method, setMethod] = useState<string>("GET");
  const [status, setStatus] = useState<readonly [number, string] | null>(null);
  const [streak, setStreak] = useState(0);
  const [msg, setMsg] = useState("Click Send, or the void itself.");
  // read by the timers, which outlive the render that started them
  const streakRef = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  const pokes = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const vortex = useRef<HTMLButtonElement>(null);

  useEffect(
    () => () => {
      for (const t of timers.current) clearTimeout(t);
    },
    [],
  );

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const send = () => {
    if (phaseRef.current === "fly" || phaseRef.current === "wait") return;
    const m = PING_METHODS[Math.floor(Math.random() * PING_METHODS.length)];
    setMethod(m);
    setMsg(`${m} into the void…`);
    go("fly");
    timers.current = [
      setTimeout(() => go("wait"), FLY_MS),
      setTimeout(
        () => {
          const [code, name] = pickOutcome();
          const prev = useStore.getState().voidScore;
          const next = landOutcome({ streak: streakRef.current, ...prev }, code);
          streakRef.current = next.streak;
          setStreak(next.streak);
          setStatus([code, name]);
          setMsg(next.msg);
          go("done");
          if (next.best !== prev.best || next.teapots !== prev.teapots) {
            useStore.getState().setVoidScore({ best: next.best, teapots: next.teapots });
          }
        },
        FLY_MS + WAIT_MIN_MS + Math.floor(Math.random() * WAIT_SPAN_MS),
      ),
    ];
  };

  const poke = () => {
    const el = vortex.current;
    if (el) {
      // restart the wobble even when it is still running
      el.classList.remove("is-poke");
      void el.offsetWidth;
      el.classList.add("is-poke");
    }
    const line = POKE_LINES[++pokes.current];
    if (line) setMsg(line);
    else send();
  };

  const busy = phase === "fly" || phase === "wait";
  const pillStyle = { "--mc": kindColor(method) } as CSSProperties;
  return (
    <div className="hm-card">
      <div className="hm-card-head">
        <h2>Ping the void</h2>
        <button type="button" className="btn" disabled={busy} onClick={send}>
          <Send {...ico} />
          Send
        </button>
      </div>
      <div className={`hm-void-stage${phase === "wait" ? " is-wait" : ""}`}>
        {(phase === "idle" || phase === "fly") && (
          <span className={`hm-pill${phase === "fly" ? " is-fly" : ""}`} style={pillStyle}>
            {method}
          </span>
        )}
        <button
          ref={vortex}
          type="button"
          className="hm-vortex"
          aria-label="The void"
          onClick={poke}
          onAnimationEnd={(e) => e.target === e.currentTarget && e.currentTarget.classList.remove("is-poke")}
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="56" fill="currentColor" opacity=".06" />
            <circle className="ring" cx="60" cy="60" r="50" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 9" opacity=".35" />
            <circle className="ring ring--b" cx="60" cy="60" r="38" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="20 12" opacity=".55" />
            <circle cx="60" cy="60" r="24" fill="currentColor" opacity=".85" />
            <circle cx="60" cy="60" r="12" fill="var(--color-paper)" opacity=".9" />
            <path d="M30 90L90 30" stroke="var(--color-paper)" strokeWidth="7" strokeLinecap="round" />
            <path d="M30 90L90 30" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </button>
        {phase === "done" && status && (
          <span className="hm-out" data-tone={tone(status[0])}>
            {status[0]} {status[1]}
          </span>
        )}
      </div>
      <div className="hm-void-foot">
        <span className="hm-void-msg" aria-live="polite">
          {msg}
        </span>
        <span className="hm-tally">
          <span>
            Streak <b className={streak > 0 && streak >= score.best ? "is-up" : undefined}>{streak}</b>
          </span>
          <span>
            Best <b>{score.best}</b>
          </span>
          <span>
            Teapots <b>{score.teapots}</b>
          </span>
        </span>
      </div>
    </div>
  );
}
