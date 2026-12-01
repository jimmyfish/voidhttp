// Line diff for comparing two responses: Myers, "An O(ND) Difference Algorithm" (ported from quokka's src/lib/diff.ts),
// with the earlier body's JSON keys put in the later body's order, and the changed words inside a changed line.

export type DiffOp = { t: "=" | "-" | "+"; text: string; a?: number; b?: number };

/** Past this many differing lines the two sides are shown as wholly replaced: the search would cost too much. */
const MAX_D = 2000;

export function diffLines(a: string[], b: string[]): DiffOp[] {
  // the common head and tail cost nothing to match and keep the search small
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const head: DiffOp[] = a.slice(0, pre).map((text, i) => ({ t: "=", text, a: i, b: i }));
  const tail: DiffOp[] = a.slice(a.length - suf).map((text, i) => ({ t: "=", text, a: a.length - suf + i, b: b.length - suf + i }));
  return [...head, ...middle(a.slice(pre, a.length - suf), b.slice(pre, b.length - suf), pre), ...tail];
}

function middle(A: string[], B: string[], off: number): DiffOp[] {
  const n = A.length;
  const m = B.length;
  if (n === 0) return B.map((text, j) => ({ t: "+", text, b: off + j }));
  if (m === 0) return A.map((text, i) => ({ t: "-", text, a: off + i }));
  const max = n + m;
  const v = new Int32Array(2 * max + 2);
  // each frontier is kept for diagonals -d..d only (index k + d), so the trace grows with d², not d·(n + m)
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= Math.min(max, MAX_D); d++) {
    trace.push(v.slice(max - d, max + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[max + k - 1] < v[max + k + 1]) ? v[max + k + 1] : v[max + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) {
        x++;
        y++;
      }
      v[max + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
    if (found >= 0) break;
  }
  if (found < 0) return [...A.map((text, i) => ({ t: "-" as const, text, a: off + i })), ...B.map((text, j) => ({ t: "+" as const, text, b: off + j }))];
  // walk back through the saved frontiers
  const ops: DiffOp[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const vv = trace[d];
    const at = (k: number) => vv[k + d];
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      x--;
      y--;
      ops.push({ t: "=", text: A[x], a: off + x, b: off + y });
    }
    if (x === prevX) {
      y--;
      ops.push({ t: "+", text: B[y], b: off + y });
    } else {
      x--;
      ops.push({ t: "-", text: A[x], a: off + x });
    }
  }
  while (x > 0 && y > 0) {
    x--;
    y--;
    ops.push({ t: "=", text: A[x], a: off + x, b: off + y });
  }
  return ops.reverse();
}

/**
 * `a` with its object keys put in `b`'s order at every level, so two bodies that differ only in key order compare equal.
 * A key only `a` has stays right after the key it followed, so a removed line shows where it was.
 */
export function alignKeys(a: unknown, b: unknown): unknown {
  if (Array.isArray(a)) return Array.isArray(b) ? a.map((x, i) => alignKeys(x, b[i])) : a;
  if (!isObject(a) || !isObject(b)) return a;
  const order = new Map(Object.keys(b).map((k, i) => [k, i]));
  let last = -1;
  const ranked = Object.keys(a).map((k, i) => {
    const r = order.get(k);
    last = r ?? last + 1e-6;
    return { k, r: last, i };
  });
  ranked.sort((p, q) => p.r - q.r || p.i - q.i);
  const out: Record<string, unknown> = {};
  for (const { k } of ranked) out[k] = alignKeys(a[k], b[k]);
  return out;
}

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/** One token of a line and its syntax class ("" for plain text). */
export type Tok = { s: string; c: string };

const JSON_TOK = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")(?=\s*:)|("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b|(\s+)|(\S)/g;
const TEXT_TOK = /\w+|\s+|[^\w\s]/g;

/** A line as tokens: JSON tokens with their colour class, or plain words and marks. Joined, the tokens give the line back. */
export function tokens(line: string, json: boolean): Tok[] {
  if (!json) return Array.from(line.matchAll(TEXT_TOK), (m) => ({ s: m[0], c: "" }));
  return Array.from(line.matchAll(JSON_TOK), (m) => ({
    s: m[0],
    c: m[1] ? "j-key" : m[2] ? "j-str" : m[3] ? "j-num" : m[4] ? "j-bool" : m[5] ? "j-null" : m[6] ? "" : "j-p",
  }));
}

/**
 * Inside each changed block the k-th removed line pairs with the k-th added one; for each paired line,
 * the indexes of its tokens that differ from its partner's. Unpaired lines have no entry (the whole line changed).
 */
export function wordMarks(ops: DiffOp[], json: boolean): Map<DiffOp, Set<number>> {
  const out = new Map<DiffOp, Set<number>>();
  for (let i = 0; i < ops.length; ) {
    if (ops[i].t === "=") {
      i++;
      continue;
    }
    let j = i;
    while (j < ops.length && ops[j].t !== "=") j++;
    const block = ops.slice(i, j);
    const dels = block.filter((o) => o.t === "-");
    const adds = block.filter((o) => o.t === "+");
    for (let k = 0; k < Math.min(dels.length, adds.length); k++) {
      const ta = tokens(dels[k].text, json).map((t) => t.s);
      const tb = tokens(adds[k].text, json).map((t) => t.s);
      const ma = new Set<number>();
      const mb = new Set<number>();
      let ia = 0;
      let ib = 0;
      for (const o of diffLines(ta, tb)) {
        if (o.t === "=") {
          ia++;
          ib++;
        } else if (o.t === "-") ma.add(ia++);
        else mb.add(ib++);
      }
      out.set(dels[k], ma);
      out.set(adds[k], mb);
    }
    i = j;
  }
  return out;
}

/** A run of the diff: a block of changes, unchanged lines shown as context, or unchanged lines folded away. */
export type Block = { kind: "chg"; ops: DiffOp[]; id: number } | { kind: "same"; ops: DiffOp[] } | { kind: "skip"; count: number; at: number };

/**
 * The diff in runs. Unchanged runs longer than the context on both sides fold to one skip, unless their start
 * index is in `open`. `changes` counts the change blocks (ids 0..changes-1).
 */
export function blocks(ops: DiffOp[], open: ReadonlySet<number>, context = 3): { list: Block[]; changes: number } {
  const list: Block[] = [];
  let changes = 0;
  for (let i = 0; i < ops.length; ) {
    const same = ops[i].t === "=";
    let j = i;
    while (j < ops.length && (ops[j].t === "=") === same) j++;
    const run = ops.slice(i, j);
    if (!same) list.push({ kind: "chg", ops: run, id: changes++ });
    else {
      const keepHead = i === 0 ? 0 : context;
      const keepTail = j === ops.length ? 0 : context;
      if (run.length > keepHead + keepTail + 1 && !open.has(i)) {
        if (keepHead) list.push({ kind: "same", ops: run.slice(0, keepHead) });
        list.push({ kind: "skip", count: run.length - keepHead - keepTail, at: i });
        if (keepTail) list.push({ kind: "same", ops: run.slice(run.length - keepTail) });
      } else list.push({ kind: "same", ops: run });
    }
    i = j;
  }
  return { list, changes };
}

/** Headers compared by name (case-insensitive; repeats joined with ", "), sorted by name. */
export type PairDiff = { name: string; was?: string; now?: string };

export function diffPairs(a: { key: string; value: string }[], b: { key: string; value: string }[]): { changed: PairDiff[]; same: PairDiff[] } {
  const map = (l: { key: string; value: string }[]) => {
    const m = new Map<string, string>();
    for (const h of l) {
      const k = h.key.toLowerCase();
      m.set(k, m.has(k) ? `${m.get(k)}, ${h.value}` : h.value);
    }
    return m;
  };
  const A = map(a);
  const B = map(b);
  const names = [...new Set([...A.keys(), ...B.keys()])].sort();
  const rows = names.map((name) => ({ name, was: A.get(name), now: B.get(name) }));
  return { changed: rows.filter((r) => r.was !== r.now), same: rows.filter((r) => r.was === r.now) };
}
