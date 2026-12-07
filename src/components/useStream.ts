import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DependencyList, type UIEvent } from "react";

/**
 * A live list that follows new rows while it is scrolled to the bottom. Spread the result on the scroller
 * (`<div {...stick}>`); `deps` are whatever adds rows (message count, the close, a resume).
 */
export function useStickToBottom(deps: DependencyList) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  // follow new rows while the list is scrolled to the bottom
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  const onScroll = useCallback((e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  }, []);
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
