import type { ReactNode } from "react";

/** A stretch of text to mark: [from, to). */
export type Span = [number, number];

/** `text` with each of `spans` (in order, apart) in a <mark>: search hits in Quick Open, the table and the pickers. */
export function Highlight({ text, spans, className }: { text: string; spans: Span[]; className?: string }) {
  if (!spans.length) return <>{text}</>;
  const out: ReactNode[] = [];
  let at = 0;
  for (const [a, b] of spans) {
    if (a > at) out.push(text.slice(at, a));
    out.push(
      <mark key={a} className={className}>
        {text.slice(a, b)}
      </mark>,
    );
    at = b;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

/** Every place `q` stands in `text`, case ignored; with `first`, only the first one. */
export function spansOf(text: string, q: string, first = false): Span[] {
  if (!q) return [];
  const low = text.toLowerCase();
  const n = q.toLowerCase();
  const out: Span[] = [];
  for (let i = low.indexOf(n); i >= 0 && !(first && out.length); i = low.indexOf(n, i + n.length)) out.push([i, i + n.length]);
  return out;
}

/** The runs of matched letters (a fuzzy match's), as spans. */
export function runsOf(text: string, hits?: Set<number>): Span[] {
  const out: Span[] = [];
  for (let i = 0; i < text.length; i++) {
    if (!hits?.has(i)) continue;
    const last = out[out.length - 1];
    if (last?.[1] === i) last[1] = i + 1;
    else out.push([i, i + 1]);
  }
  return out;
}
