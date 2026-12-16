import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { paintSquiggle } from "../../lib/codeMeasure";
import { toReal, toView, type FoldSeg } from "../../lib/fold";
import { jsoncProblem } from "../../lib/jsonc";
import { checkScript } from "../../lib/script";
import type { CodeLang } from "../CodeArea";

export type Problem = { message: string; line?: number; at?: number; len?: number };

/*
 * A syntax mistake, found while typing so it shows before Send: JSON (comments, trailing commas and {{variables}}
 * allowed, as the send allows them) here, a script by compiling it in the sandbox without running it. Shown once the
 * text rests for a moment, so a half-typed line does not flash red; a fixed JSON mistake clears at once.
 */
export function useSyntaxProblem(value: string, lang: CodeLang | undefined, big: boolean) {
  const json = lang === "json";
  const js = lang === "js";
  const [problem, setProblem] = useState<Problem | null>(null);
  useEffect(() => {
    if (big || !(json || js) || !value.trim()) return setProblem(null);
    const found = json ? jsoncProblem(value) : null;
    if (json && !found) return setProblem(null);
    let live = true;
    const t = setTimeout(() => {
      if (found) setProblem(found);
      else void checkScript(value).then((p) => live && setProblem(p));
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [value, json, js, big]);
  return problem;
}

/** The wavy line under the mistake, painted again whenever the layer under is (its `html`, its folds). */
export function useSquiggle(preRef: RefObject<HTMLPreElement | null>, problem: Problem | null, value: string, html: string, ranges: unknown, folded: number[]) {
  // the wavy line under the mistake: its token (JSON), or its line's text when only the line is known (a script)
  useLayoutEffect(() => {
    const pre = preRef.current;
    if (!pre) return;
    if (!problem?.line) return paintSquiggle(pre, null);
    const line = problem.line - 1;
    const lineStart = problem.at !== undefined ? value.lastIndexOf("\n", problem.at - 1) + 1 : 0;
    const t = value.split("\n")[line] ?? "";
    const from = problem.at !== undefined ? problem.at - lineStart : t.length - t.trimStart().length;
    const to = problem.at !== undefined ? from + (problem.len ?? 1) : t.trimEnd().length;
    paintSquiggle(pre, { line, from, to: Math.max(to, from + 1) });
  }, [preRef, html, ranges, folded, problem, value]);
}

/** Puts the caret on the mistake (its line's start when only the line is known), opening the blocks closed over it. */
export function goToProblem(
  el: HTMLTextAreaElement | null,
  problem: Problem | null,
  value: string,
  folds: { view: { segs: FoldSeg[] }; text: string; keepSel: RefObject<[number, number] | null>; setFolded: (f: number[]) => void },
) {
  if (!el || !problem) return;
  const { view, text } = folds;
  const at = problem.at ?? (problem.line ? value.split("\n").slice(0, problem.line - 1).join("\n").length + (problem.line > 1 ? 1 : 0) : 0);
  el.focus();
  if (toReal(view.segs, toView(view.segs, at)) !== at) {
    folds.keepSel.current = [at, at];
    return folds.setFolded([]);
  }
  el.setSelectionRange(toView(view.segs, at), toView(view.segs, at));
  // the caret's line in sight: a monospace grid, so its row times the line height
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
  const row = text.slice(0, toView(view.segs, at)).split("\n").length - 1;
  const scroller = el.parentElement?.parentElement;
  if (scroller && (row * lh < scroller.scrollTop || (row + 1) * lh > scroller.scrollTop + scroller.clientHeight))
    scroller.scrollTop = Math.max(0, row * lh - scroller.clientHeight / 3);
}
