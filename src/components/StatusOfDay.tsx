import "./StatusOfDay.css";
import { useEffect, useRef, useState } from "react";
import { STATUSES, anotherStatus, localDayNo, statusOfDay, tone } from "../lib/playful";
import { Dice5, ico } from "./Icon";

/** Ticks of the roll before it lands, and the time between two. */
const ROLL_TICKS = 12;
const ROLL_MS = 45;

/** Home's "Status of the day": the same code all day; Another spins through a few, then lands on a new one. */
export function StatusOfDay() {
  const [index, setIndex] = useState(() => statusOfDay(localDayNo()));
  // the code flashing by while rolling, null when not rolling
  const [shown, setShown] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  const roll = () => {
    if (timer.current) return;
    let ticks = 0;
    setShown(Math.floor(Math.random() * STATUSES.length));
    timer.current = setInterval(() => {
      if (++ticks < ROLL_TICKS) {
        setShown(Math.floor(Math.random() * STATUSES.length));
        return;
      }
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setIndex((cur) => anotherStatus(cur));
      setShown(null);
    }, ROLL_MS);
  };

  const rolling = shown !== null;
  const [code, name, note] = STATUSES[shown ?? index];
  return (
    <div className="hm-card" data-tone={tone(code)}>
      <div className="hm-card-head">
        <h2>Status of the day</h2>
        <button type="button" className="btn btn--quiet" disabled={rolling} onClick={roll}>
          <Dice5 {...ico} />
          Another
        </button>
      </div>
      <div className={`hm-sotd${rolling ? " is-rolling" : ""}`}>
        <span className="hm-code">{code}</span>
        <span className="hm-code-name">{name}</span>
      </div>
      <p className="hm-note">{rolling ? " " : note}</p>
    </div>
  );
}
