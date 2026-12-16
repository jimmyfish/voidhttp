import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { DYNAMIC, type VarLayer } from "../../lib/vars";
import { EDGE } from "../CompleteMenu";
import type { VarInfo } from "../UrlInput";
import { useVarScope } from "../VarField";

/**
 * The hover card over a {{variable}} in the editor. What it says comes from the request's VarScope, the address bar's
 * lookup, so the editor and the fields around it never tell two stories about one name.
 */
export function useVarHover(editorRef: RefObject<HTMLDivElement | null>, vars: VarLayer[] | undefined) {
  /**
   * the hover card over a {{variable}}: its name and where it sits in the window (fixed, like the list). `top` is just
   * under the token, `above` just over it: the card goes above when it would run past the window's bottom edge.
   */
  const [tip, setTip] = useState<{ name: string; left: number; top: number; above: number } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const lookup = useVarScope()?.lookup;

  /** whether a {{name}} has a value: a variable some layer has on, or a dynamic name; unset without `vars` */
  const known = useMemo(() => {
    if (!vars) return undefined;
    const names = new Set<string>(DYNAMIC);
    for (const l of vars) for (const v of l.vars ?? []) if (v.enabled && v.key) names.add(v.key);
    return (name: string) => names.has(name);
  }, [vars]);

  /** What the card says about `name`; its links close it as they open the variables. Null outside a VarScope. */
  const lookupVar = (name: string): VarInfo | null => {
    const info = lookup?.(name);
    if (info?.kind === "value" && info.onEdit) {
      const edit = info.onEdit;
      return { ...info, onEdit: () => (setTip(null), edit()) };
    }
    if (info?.kind === "missing") return { ...info, onAdd: () => (setTip(null), info.onAdd()) };
    return info ?? null;
  };

  /** Shows the card for the {{variable}} under the pointer (the text layer takes no pointer events, so by its boxes). */
  const hoverVar = (e: React.MouseEvent, busy: boolean) => {
    if (!known || busy || e.buttons) return setTip(null);
    // on the card itself: keep it, so its link can be clicked
    if ((e.target as HTMLElement).closest(".ca-tip")) return;
    let hit: { el: HTMLElement; r: DOMRect } | undefined;
    for (const el of editorRef.current?.querySelectorAll<HTMLElement>("pre.code .ca-var") ?? []) {
      // a token can wrap: each of its line boxes counts
      for (const r of el.getClientRects()) if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) hit = { el, r };
      if (hit) break;
    }
    const name = hit?.el.textContent?.slice(2, -2).trim();
    if (!hit || !name || !lookupVar(name)) return setTip(null);
    const left = Math.max(EDGE, Math.min(hit.r.left, innerWidth - 360 - EDGE));
    const top = hit.r.bottom + 6;
    if (tip?.name === name && tip.left === left && tip.top === top) return;
    setTip({ name, left, top, above: hit.r.top - 6 });
  };
  const tipInfo = tip && lookupVar(tip.name);
  // before paint: under the token, or over it when below runs past the window and above has more room
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    const h = el.offsetHeight;
    const roomBelow = innerHeight - EDGE - tip.top;
    const roomAbove = tip.above - EDGE;
    const up = h > roomBelow && roomAbove > roomBelow;
    el.style.top = `${up ? Math.max(EDGE, tip.above - h) : tip.top}px`;
    el.classList.toggle("is-up", up);
  }, [tip]);

  return { known, tip, setTip, tipRef, tipInfo, hoverVar };
}
