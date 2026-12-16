import { useEffect, useRef } from "react";

/**
 * Closes a popover on a click outside it or Escape. With `capture`, Escape is caught before anything else hears it and
 * stops there: a popover inside a dialog closes without the dialog closing too.
 */
export function useDismiss<T extends HTMLElement = HTMLDivElement>(open: boolean, close: () => void, opts?: { capture?: boolean }) {
  const ref = useRef<T>(null);
  const capture = !!opts?.capture;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (capture) e.stopPropagation();
      close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, capture);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, capture);
    };
  }, [open, close, capture]);
  return ref;
}
