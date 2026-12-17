import { useCallback, useEffect, useRef, useState } from "react";
import { listCookies, type CookieRow } from "../lib/cookies";

/** how often the open dialog reads the jar again, so cookies that sends set show up */
const POLL_MS = 2000;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * A collection's jar as the dialog shows it: read now, then again every 2 s.
 * `hold` is the open editor's cookie id: while one is open the list holds still.
 */
export function useCookieJar(collectionId: string, persist: boolean, hold: string | null) {
  const [rows, setRows] = useState<CookieRow[] | null>(null);
  const [loadErr, setLoadErr] = useState("");

  // the newest read wins, so a slow poll never paints over what an edit just did
  const seq = useRef(0);
  const refresh = useCallback(() => {
    const n = ++seq.current;
    return listCookies(collectionId, persist).then(
      (r) => {
        if (n !== seq.current) return;
        setRows(r);
        setLoadErr("");
      },
      (e) => {
        if (n === seq.current) setLoadErr(message(e));
      },
    );
  }, [collectionId, persist]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // polled while open; an open editor holds the list still until it is saved or cancelled
  const openRef = useRef(hold);
  openRef.current = hold;
  useEffect(() => {
    const t = setInterval(() => {
      if (!openRef.current) void refresh();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  return { rows, loadErr, refresh };
}
