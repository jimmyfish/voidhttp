import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DependencyList, type UIEvent } from "react";

/**
 * A live list that follows new rows while it is scrolled to the bottom. Spread the result on the scroller
 * (`<div {...stick}>`); `deps` are whatever adds rows (message count, the close, a resume).
 * `threshold`: how near the bottom still counts as at it (px). `active`: false stops following (a stopped server or run).
 * `follow`: the caller's own flag, for a list that stops following on something else too (a row opened).
 */
export function useStickToBottom(deps: DependencyList, { threshold = 24, active = true, follow }: { threshold?: number; active?: boolean; follow?: { current: boolean } } = {}) {
  const ref = useRef<HTMLDivElement>(null);
  const own = useRef(true);
  const stick = follow ?? own;
  // follow new rows while the list is scrolled to the bottom
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && active && stick.current) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  const onScroll = useCallback(
    (e: UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    },
    [stick, threshold],
  );
  return { ref, onScroll };
}

/** Re-renders every `ms` while `active`, for a time that counts up (time open, an ack wait). */
export function useTicker(ms: number, active: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => tick((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms, active]);
}

/** Which rows of a list are open: the set of open row numbers and a toggle for one. */
export function useOpenRows() {
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  const toggle = useCallback(
    (n: number) =>
      setOpen((s) => {
        const next = new Set(s);
        if (next.has(n)) next.delete(n);
        else next.add(n);
        return next;
      }),
    [],
  );
  return [open, toggle, setOpen] as const;
}
