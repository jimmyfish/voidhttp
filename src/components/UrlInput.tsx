import "./UrlInput.css";
import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import type { CompletionItem } from "../lib/pmComplete";
import { varCompletionsAt } from "../lib/varComplete";
import { nameCompletions } from "../lib/headerNames";
import type { VarLayer } from "../lib/vars";
import { CompleteMenu, EDGE, GAP, LIST_MAX, type Popup } from "./CompleteMenu";
import { Pencil, ico } from "./Icon";
import { isMod } from "../lib/platform";

/** What the address bar knows about one {{variable}}. */
export type VarInfo =
  /** onEdit: open the Variables dialog on the layer the value comes from (the card's pencil) */
  | { kind: "value"; value: string; source: string; secret?: boolean; onEdit?: () => void }
  | { kind: "dynamic" }
  | { kind: "missing"; addLabel: string; onAdd: () => void };

/** What the address bar knows about one :path variable: its value from Params, and how to get there. */
export type PathInfo = { value: string; onSet: () => void };

type Tok = { t: "text" | "q"; s: string } | { t: "var"; s: string; name: string } | { t: "path"; s: string; name: string };

// same name rule as VAR_RE in lib/vars.ts; a path variable is a ":name" segment before the query
const TOKEN = /(\{\{([^{}]*)\}\})|\/(:([A-Za-z_][\w-]*))|([?&=])/g;

export function tokenizeUrl(v: string): Tok[] {
  const out: Tok[] = [];
  let last = 0;
  let query = false;
  const text = (s: string) => s && out.push({ t: "text", s });
  for (const m of v.matchAll(TOKEN)) {
    text(v.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1] && m[2].trim()) out.push({ t: "var", s: m[1], name: m[2].trim() });
    else if (m[1]) text(m[1]);
    else if (m[3]) {
      text("/");
      out.push(query ? { t: "text", s: m[3] } : { t: "path", s: m[3], name: m[4] });
    } else {
      if (m[5] === "?") query = true;
      out.push(query ? { t: "q", s: m[5] } : { t: "text", s: m[5] });
    }
  }
  text(v.slice(last));
  return out;
}

/** A plain text field's tokens: only {{variables}}; `:name`, `?`, `&` and `=` are text. */
export function tokenizeText(v: string): Tok[] {
  const out: Tok[] = [];
  let last = 0;
  const text = (s: string) => s && out.push({ t: "text", s });
  for (const m of v.matchAll(/\{\{([^{}]*)\}\}/g)) {
    text(v.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1].trim()) out.push({ t: "var", s: m[0], name: m[1].trim() });
    else text(m[0]);
  }
  text(v.slice(last));
  return out;
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Without it the line has no {{variable}} pills: all of it is plain text. */
  lookup?: (name: string) => VarInfo;
  /** Path variables with values (HTTP); without it a :name is shown as sent as typed. */
  pathLookup?: (name: string) => PathInfo;
  /** The tab's variable layers: typing `{{` offers them and the dynamic `$` names, as the body editor does (⌃Space asks). */
  vars?: VarLayer[];
  /** Whole-field names to offer as you type (a header key): the list picks one in place of the text. */
  names?: string[];
  /** Focusing the empty field opens the `names` list (a header value: its few choices are the point). */
  openOnFocus?: boolean;
  /** Runs before the default plain-text paste; call preventDefault to take the paste over. */
  onPaste?: (e: ClipboardEvent<HTMLDivElement>) => void;
  /** A plain text field (a header, a param, an auth value): only {{variables}} are tokens, not the URL's parts. */
  plain?: boolean;
  /** Extra classes on the outer box, e.g. "field" for the boxed look of a form field. */
  className?: string;
  placeholder?: string;
  readOnly?: boolean;
  autoFocus?: boolean;
  title?: string;
  spellCheck?: boolean;
  "aria-label"?: string;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The line's markup. Its textContent is always exactly the value. */
function markup(toks: Tok[], lookup: NonNullable<Props["lookup"]>, pathLookup: Props["pathLookup"]) {
  return toks
    .map((k, i) => {
      if (k.t === "var") {
        const cls = lookup(k.name).kind === "missing" ? "tok-var is-missing" : "tok-var";
        return `<span data-i="${i}" class="${cls}"><i>{{</i>${esc(k.s.slice(2, -2))}<i>}}</i></span>`;
      }
      if (k.t === "path") {
        const cls = pathLookup && !pathLookup(k.name).value ? "tok-path is-missing" : "tok-path";
        return `<span data-i="${i}" class="${cls}">${esc(k.s)}</span>`;
      }
      if (k.t === "q") return `<span class="tok-q">${esc(k.s)}</span>`;
      return esc(k.s);
    })
    .join("");
}

type Caret = [number, number];

/** The selection as character offsets into the line's text, or null when it is elsewhere. */
function getCaret(el: HTMLElement): Caret | null {
  const sel = getSelection();
  if (!sel?.rangeCount || !el.contains(sel.anchorNode)) return null;
  const r = sel.getRangeAt(0);
  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(r.startContainer, r.startOffset);
  const start = pre.toString().length;
  return [start, start + r.toString().length];
}

const inTok = (n: Node) => !!n.parentElement?.closest(".tok-var, .tok-path");

/** The DOM point for offset n. On a token's edge it picks the plain-text side, so typing lands outside the pill. */
function pointAt(el: HTMLElement, n: number): [Node, number] {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Text | null;
  while ((node = walk.nextNode() as Text | null)) {
    if (n < node.length) return [node, n];
    if (n === node.length) {
      const next = walk.nextNode() as Text | null;
      if (next && inTok(node) && !inTok(next)) return [next, 0];
      return [node, n];
    }
    n -= node.length;
  }
  return [el, el.childNodes.length];
}

function setCaret(el: HTMLElement, [a, b]: Caret) {
  const r = document.createRange();
  r.setStart(...pointAt(el, a));
  r.setEnd(...pointAt(el, b));
  const sel = getSelection();
  sel?.removeAllRanges();
  sel?.addRange(r);
}

/** Character offset of a DOM point inside the line. */
function offsetOf(el: HTMLElement, node: Node, off: number) {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.setEnd(node, off);
  return r.toString().length;
}

// one character back or forward, keeping a surrogate pair (emoji) whole
const lo = (c: number) => c >= 0xdc00 && c <= 0xdfff;
const stepBack = (v: string, n: number) => (n >= 2 && lo(v.charCodeAt(n - 1)) ? 2 : n >= 1 ? 1 : 0);
const stepFwd = (v: string, n: number) => (n < v.length - 1 && lo(v.charCodeAt(n + 1)) ? 2 : n < v.length ? 1 : 0);

// deletes the line does itself, by character offset: the pill's padding and gap are not characters
const DELETES = new Set([
  "deleteContentBackward",
  "deleteContentForward",
  "deleteWordBackward",
  "deleteWordForward",
  "deleteSoftLineBackward",
  "deleteSoftLineForward",
  "deleteHardLineBackward",
  "deleteHardLineForward",
]);

type Entry = { v: string; c: Caret };

/**
 * The URL field with {{variables}} and :path variables shown as padded pills.
 * A single-line contenteditable (plaintext-only): the browser does typing, caret, selection and IME;
 * every input re-tokenizes the text and rewrites the markup, putting the caret back by character offset.
 * Rewriting the markup clears the browser's undo stack, so undo and redo are kept here.
 */
export function UrlInput({ value, onChange, lookup, pathLookup, vars, names, openOnFocus, onPaste, plain, className, placeholder, readOnly, autoFocus, title, spellCheck, ...aria }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ i: number; left: number } | null>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  // the {{variable}} list, and whether to open (or refresh) it once the markup is back in the line
  const [pop, setPop] = useState<Popup | null>(null);
  const listId = useId();
  const wantList = useRef(false);
  const { toks, html } = useMemo(() => {
    const t: Tok[] = !lookup ? (value ? [{ t: "text", s: value }] : []) : plain ? tokenizeText(value) : tokenizeUrl(value);
    return { toks: t, html: markup(t, lookup ?? (() => ({ kind: "dynamic" })), pathLookup) };
  }, [value, lookup, pathLookup, plain]);
  const completes = !!(vars || names?.length);

  // what the DOM holds, and whether the browser has edited it since
  const shown = useRef<string | null>(null);
  const dirty = useRef(false);
  const composing = useRef(false);
  // undo: the value we last emitted, the value last rendered, and the two stacks
  const own = useRef<string | null>(null);
  const lastValue = useRef(value);
  const hist = useRef<{ past: Entry[]; future: Entry[]; at: number; kind: string | null }>({ past: [], future: [], at: 0, kind: null });
  const before = useRef<Entry | null>(null);
  const caretNext = useRef<Caret | null>(null);

  useLayoutEffect(() => {
    const el = line.current!;
    if (value !== lastValue.current && value !== own.current) hist.current = { past: [], future: [], at: 0, kind: null };
    lastValue.current = value;
    own.current = null;
    if (composing.current || (!dirty.current && shown.current === html)) return;
    const focused = document.activeElement === el;
    const c = caretNext.current ?? (focused ? getCaret(el) : null);
    el.innerHTML = html;
    shown.current = html;
    dirty.current = false;
    caretNext.current = null;
    if (focused && c) setCaret(el, [Math.min(c[0], value.length), Math.min(c[1], value.length)]);
  });

  // after the markup above, so the list is placed by the pill the text has become
  useLayoutEffect(() => {
    if (!wantList.current) return;
    wantList.current = false;
    suggest();
  });

  /**
   * Opens (or refreshes, or closes) the list for the caret: the {{variable}} list after a `{{`, else the `names`
   * matching the field's text. Under the field, at the name's start. `all` (⌃Space) lists every name for an empty field.
   */
  const suggest = (all = false) => {
    const el = line.current!;
    const c = getCaret(el);
    const text = el.textContent ?? "";
    const can = !readOnly && document.activeElement === el && c && c[0] === c[1];
    const comp = !can
      ? null
      : ((vars && varCompletionsAt(text, c[0], vars, "text")) ?? (names?.length && c[0] === text.length ? nameCompletions(text, names, all) : null));
    if (!comp) return setPop(null);
    const f = el.getBoundingClientRect();
    // the name starts after a `{` (or a space after `{{`): the right edge of that character, kept inside the field;
    // a whole-field name starts at the field's left edge
    let x = f.left;
    if (comp.from > 0) {
      const r = document.createRange();
      r.setStart(...pointAt(el, comp.from - 1));
      r.setEnd(...pointAt(el, comp.from));
      x = Math.max(f.left, Math.min(r.getBoundingClientRect().right, f.right));
    }
    const box = wrap.current!.getBoundingClientRect();
    const w = Math.min(340, innerWidth - 2 * EDGE);
    const below = innerHeight - box.bottom - GAP - EDGE;
    const above = box.top - GAP - EDGE;
    // above the field only when below has less than a full list and above has more
    const up = below < LIST_MAX && above > below;
    setPop((p) => ({
      c: comp,
      // keep the highlighted name while typing narrows the list
      i: Math.max(0, p ? comp.items.findIndex((it) => it.label === p.c.items[p.i]?.label) : 0),
      left: Math.max(EDGE, Math.min(x - 8, innerWidth - w - EDGE)),
      maxHeight: Math.max(0, Math.min(LIST_MAX, up ? above : below)),
      ...(up ? { bottom: innerHeight - box.top + GAP } : { top: box.bottom + GAP }),
    }));
  };

  /** Puts the picked name (and its `}}`) in place of the partial one, and of the rest of a name already there. */
  const accept = (item: CompletionItem) => {
    if (!pop) return;
    const c = getCaret(line.current!);
    const caret = c ? c[1] : pop.c.to;
    const at = pop.c.from + item.insert.length;
    setPop(null);
    record({ v: value, c: c ?? [caret, caret] }, null);
    caretNext.current = [at, at];
    dirty.current = true;
    emit(value.slice(0, pop.c.from) + item.insert + value.slice(Math.max(caret, pop.c.to)));
  };

  useEffect(() => {
    if (!autoFocus) return;
    const el = line.current!;
    el.focus();
    setCaret(el, [value.length, value.length]);
  }, []); // on mount only, like the input attribute

  const emit = (v: string) => {
    if (v !== value) {
      own.current = v;
      onChange(v);
    }
    bump();
  };

  const travel = (from: "past" | "future") => {
    const h = hist.current;
    const e = h[from].pop();
    if (!e) return;
    h[from === "past" ? "future" : "past"].push({ v: value, c: getCaret(line.current!) ?? [value.length, value.length] });
    h.kind = null;
    setPop(null);
    caretNext.current = e.c;
    dirty.current = true;
    emit(e.v);
  };

  /** One undo step per typing or deleting burst (kind); a paste, cut or word delete is its own step. */
  const record = (prev: Entry, kind: string | null) => {
    const h = hist.current;
    if (!(kind && kind === h.kind && Date.now() - h.at < 600)) h.past.push(prev);
    if (h.past.length > 200) h.past.shift();
    h.future = [];
    h.kind = kind;
    h.at = Date.now();
  };

  const onBeforeInput = (e: InputEvent) => {
    const el = line.current!;
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      e.preventDefault();
      travel(e.inputType === "historyUndo" ? "past" : "future");
      return;
    }
    const c = getCaret(el) ?? ([value.length, value.length] as Caret);
    if (DELETES.has(e.inputType) && !composing.current) {
      let [a, b] = c;
      if (a === b) {
        if (e.inputType === "deleteContentBackward") a -= stepBack(value, a);
        else if (e.inputType === "deleteContentForward") b += stepFwd(value, b);
        else {
          // word and line deletes: the browser's own reach, read back as offsets
          const r = e.getTargetRanges()[0];
          if (!r) return;
          a = offsetOf(el, r.startContainer, r.startOffset);
          b = offsetOf(el, r.endContainer, r.endOffset);
        }
      }
      e.preventDefault();
      if (a === b) return;
      record({ v: value, c }, e.inputType === "deleteContentBackward" || e.inputType === "deleteContentForward" ? "del" : null);
      setTip(null);
      // deleting refreshes a list already open
      if (pop) wantList.current = true;
      caretNext.current = [a, a];
      dirty.current = true;
      emit(value.slice(0, a) + value.slice(b));
      return;
    }
    before.current = { v: value, c };
  };

  const onInput = (e: React.FormEvent<HTMLDivElement>) => {
    dirty.current = true;
    if (composing.current) return;
    setTip(null);
    const text = line.current!.textContent ?? "";
    const typing = (e.nativeEvent as InputEvent).inputType === "insertText";
    // typing opens the list after a `{{`; any other edit refreshes one already open
    if ((e.nativeEvent as InputEvent).inputType?.startsWith("insert") || pop) wantList.current = true;
    if (before.current && text !== value) record(before.current, typing ? "type" : null);
    before.current = null;
    emit(text);
  };

  /** ← and → move one character, so the pill's padding and gap never take a key press of their own. */
  const arrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = line.current!;
    const sel = getSelection();
    if (!sel?.anchorNode || !sel.focusNode || !el.contains(sel.focusNode)) return;
    e.preventDefault();
    const anchor = offsetOf(el, sel.anchorNode, sel.anchorOffset);
    const focus = offsetOf(el, sel.focusNode, sel.focusOffset);
    const left = e.key === "ArrowLeft";
    if (!e.shiftKey && anchor !== focus) {
      const n = left ? Math.min(anchor, focus) : Math.max(anchor, focus);
      return setCaret(el, [n, n]);
    }
    const to = left ? focus - stepBack(value, focus) : focus + stepFwd(value, focus);
    if (!e.shiftKey) return setCaret(el, [to, to]);
    sel.setBaseAndExtent(...pointAt(el, anchor), ...pointAt(el, to));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (completes && !readOnly && e.ctrlKey && !e.metaKey && (e.key === " " || e.code === "Space")) {
      e.preventDefault();
      suggest(true);
      return;
    }
    if (pop && !e.nativeEvent.isComposing) {
      const n = pop.c.items.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setPop({ ...pop, i: (pop.i + (e.key === "ArrowDown" ? 1 : n - 1)) % n });
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        accept(pop.c.items[pop.i]);
        return;
      }
      if (e.key === "Escape") {
        // only the list closes, not what the field sits in
        e.preventDefault();
        e.stopPropagation();
        setPop(null);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") setPop(null);
    }
    if (e.key === "Enter") {
      // one line: Enter submits the surrounding form, as it did in an <input>
      e.preventDefault();
      if (!e.nativeEvent.isComposing) line.current!.closest("form")?.requestSubmit();
      return;
    }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.nativeEvent.isComposing) return arrow(e);
    const k = e.key.toLowerCase();
    if (readOnly || !isMod(e) || e.altKey) return;
    if (k === "z" || k === "y") {
      e.preventDefault();
      travel(k === "z" && !e.shiftKey ? "past" : "future");
    }
  };

  const paste = (e: ClipboardEvent<HTMLDivElement>) => {
    onPaste?.(e);
    if (e.defaultPrevented || readOnly) return;
    e.preventDefault();
    // the field is one line: pasted line breaks (and the spaces around them) are dropped
    const text = e.clipboardData.getData("text/plain").replace(/\s*[\r\n]+\s*/g, "");
    document.execCommand("insertText", false, text);
  };

  const hover = (e: React.MouseEvent) => {
    const spans = line.current?.querySelectorAll<HTMLElement>("[data-i]") ?? [];
    const hit = [...spans].find((x) => {
      const r = x.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4;
    });
    if (line.current) line.current.style.cursor = hit ? "help" : "";
    if (!hit || pop) {
      if (!(e.target as HTMLElement).closest(".url-tip")) setTip(null);
      return;
    }
    const i = Number(hit.dataset.i);
    if (tip?.i === i) return;
    const w = wrap.current!.getBoundingClientRect();
    // keep the card inside the field's right edge
    setTip({ i, left: Math.max(0, Math.min(hit.getBoundingClientRect().left - w.left, w.width - 260)) });
  };

  // body is user-select: none, so a click elsewhere leaves the selection (and WebKit's caret and
  // keystrokes) in the line; let go of it on any press outside, as an <input> would
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = line.current;
      // a press on the {{variable}} list keeps the line focused: the row takes the pick on mousedown
      if (!el || el.contains(e.target as Node) || document.getElementById(listId)?.contains(e.target as Node)) return;
      const sel = getSelection();
      const held = document.activeElement === el || (!!sel?.anchorNode && el.contains(sel.anchorNode));
      if (!held) return;
      el.blur();
      sel?.removeAllRanges();
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, []);

  // React has no typed onBeforeInput for InputEvent.inputType; attach it natively
  useEffect(() => {
    const el = line.current!;
    const h = (e: Event) => onBeforeInput(e as InputEvent);
    el.addEventListener("beforeinput", h);
    return () => el.removeEventListener("beforeinput", h);
  });

  const shownTok = tip && toks[tip.i];
  return (
    <div className={className ? `url-input ${className}` : "url-input"} ref={wrap} onMouseMove={hover} onMouseLeave={() => setTip(null)}>
      <div
        ref={line}
        className="url-edit"
        role={completes ? "combobox" : "textbox"}
        aria-multiline={completes ? undefined : "false"}
        aria-readonly={readOnly || undefined}
        aria-placeholder={placeholder}
        data-placeholder={placeholder}
        title={title}
        tabIndex={0}
        contentEditable={readOnly ? "false" : "plaintext-only"}
        suppressContentEditableWarning
        spellCheck={spellCheck}
        autoCorrect="off"
        autoCapitalize="off"
        onInput={onInput}
        onKeyDown={onKeyDown}
        onBlur={() => setPop(null)}
        onFocus={() => {
          // after the focus has placed the caret
          if (openOnFocus && !value && names?.length) requestAnimationFrame(() => suggest(true));
        }}
        onMouseDown={() => setPop(null)}
        onScroll={() => pop && suggest()}
        onPaste={paste}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={(e) => {
          composing.current = false;
          onInput(e as unknown as React.FormEvent<HTMLDivElement>);
        }}
        {...(completes && {
          "aria-autocomplete": "list" as const,
          "aria-expanded": !!pop,
          "aria-controls": listId,
          "aria-activedescendant": pop ? `${listId}-${pop.i}` : undefined,
        })}
        {...aria}
      />
      {pop && <CompleteMenu pop={pop} id={listId} onPick={accept} onHover={(i) => setPop({ ...pop, i })} />}
      {shownTok && (shownTok.t === "var" || shownTok.t === "path") && (
        <div className="url-tip" style={{ left: tip.left }}>
          {shownTok.t === "path" ? (
            <PathTip s={shownTok.s} info={pathLookup?.(shownTok.name)} />
          ) : (
            <VarTip name={shownTok.name} info={lookup!(shownTok.name)} />
          )}
        </div>
      )}
    </div>
  );
}

function PathTip({ s, info }: { s: string; info?: PathInfo }) {
  if (!info)
    return (
      <>
        <span className="tip-k is-path">{s}</span>
        <span className="tip-src">Path variable · sent as typed</span>
      </>
    );
  if (!info.value)
    return (
      <>
        <span className="tip-k is-missing">{s}</span>
        <span className="tip-src">No value · sent as typed</span>
        <button type="button" className="tip-link" onClick={info.onSet}>
          Set in Params
        </button>
      </>
    );
  return (
    <>
      <span className="tip-k is-path">{s}</span>
      <code>{info.value}</code>
      <span className="tip-src">Path variable · Params</span>
    </>
  );
}

/** The card for one {{variable}}: its value and where it comes from, or how to add it. Also CodeArea's hover card. */
export function VarTip({ name, info }: { name: string; info: VarInfo }) {
  if (info.kind === "dynamic")
    return (
      <>
        <span className="tip-k">{name}</span>
        <span className="tip-src">Dynamic · a new value on every send</span>
      </>
    );
  if (info.kind === "missing")
    return (
      <>
        <span className="tip-k is-missing">{name}</span>
        <span className="tip-src">Not defined, sent as typed</span>
        <button type="button" className="tip-link" onClick={info.onAdd}>
          {info.addLabel}
        </button>
      </>
    );
  return (
    <>
      <span className="tip-head">
        <span className="tip-k">{name}</span>
        {info.onEdit && (
          <button type="button" className="icon-btn tip-edit" aria-label={`Edit ${name}`} title="Edit in Variables" onClick={info.onEdit}>
            <Pencil {...ico} />
          </button>
        )}
      </span>
      {info.secret ? <code className="muted">•••••••• hidden</code> : <code>{info.value || "(empty)"}</code>}
      <span className="tip-src">{info.source}</span>
    </>
  );
}
