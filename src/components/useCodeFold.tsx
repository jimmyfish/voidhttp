import { useCallback, useLayoutEffect, useRef } from "react";
import { foldRanges, lineRows, paintFolds, rowLines, type FoldRange } from "../lib/fold";
import { useCodeSelection } from "./codeSelection";

/**
 * Folding for a read-only `<pre class="code">` whose lines are `.l` rows (highlightLines). `content` is what was
 * written into it: when it changes every block opens again. `redraw` names anything else that rewrites the rows
 * (a search marking matches) and keeps what is closed. Run it after whatever writes the rows.
 * Returns `reveal`: opens the closed blocks around an element inside the code, e.g. a search hit.
 */
export function useCodeFold(ref: React.RefObject<HTMLElement | null>, content: unknown, redraw?: unknown) {
  const folded = useRef(new Set<number>());
  const ranges = useRef(new Map<number, FoldRange>());
  const seen = useRef<unknown>(content);

  const paint = useCallback(() => {
    const pre = ref.current;
    if (pre) paintFolds(pre, ranges.current, folded.current);
  }, [ref]);

  useLayoutEffect(() => {
    const pre = ref.current;
    if (!pre) return;
    if (seen.current !== content) {
      seen.current = content;
      folded.current = new Set();
    }
    ranges.current = pre.firstElementChild?.classList.contains("l") ? foldRanges(rowLines(pre), true) : new Map();
    paint();
  }, [ref, content, redraw, paint]);

  useLayoutEffect(() => {
    const pre = ref.current;
    if (!pre) return;
    const click = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>(".fold-tg, .fold-pill");
      if (!t || !pre.contains(t)) return;
      e.preventDefault();
      const i = Number(t.dataset.fold);
      if (folded.current.has(i)) folded.current.delete(i);
      else folded.current.add(i);
      paint();
    };
    pre.addEventListener("click", click);
    return () => pre.removeEventListener("click", click);
  }, [ref, paint]);

  return useCallback(
    (el: Element) => {
      const pre = ref.current;
      const row = el.closest(".l");
      if (!pre || !row) return;
      const i = lineRows(pre).indexOf(row as HTMLElement);
      let changed = false;
      for (const s of [...folded.current]) {
        const f = ranges.current.get(s);
        if (f && i > f.start && i <= f.end) {
          folded.current.delete(s);
          changed = true;
        }
      }
      if (changed) paint();
    },
    [ref, paint],
  );
}

/** A highlighted, read-only code block that folds: `html` is highlightLines output. */
export function FoldingCode({ html, className = "code" }: { html: string; className?: string }) {
  const ref = useRef<HTMLPreElement>(null);
  useCodeFold(ref, html);
  useCodeSelection(ref, html);
  return <pre ref={ref} className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
