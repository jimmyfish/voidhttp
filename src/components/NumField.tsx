import { useState } from "react";

// Number fields that keep what you type as a draft and show the saved value again whenever it changes. The draft
// follows the value during render, not in an effect, so it never paints a stale value first.

/** The draft text of a number field, reset to `value` whenever `value` changes. */
function useDraft<V>(value: V, text: (v: V) => string) {
  const [draft, setDraft] = useState(() => text(value));
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(text(value));
  }
  return [draft, setDraft] as const;
}

const show = (v: number | null) => (v === null ? "" : String(v));

/**
 * A whole number typed freely, kept when the field loses focus, clamped. An empty (or 0) entry is `fallback`
 * (default `min`), or null when the field has a placeholder (null for "never").
 */
export function NumField({
  id,
  value,
  onChange,
  min = 0,
  max = 4_294_967_295,
  fallback = min,
  placeholder,
  disabled,
}: {
  id: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  fallback?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useDraft(value, show);
  return (
    <input
      id={id}
      className="field mono narrow"
      inputMode="numeric"
      placeholder={placeholder}
      disabled={disabled}
      value={text}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
      onBlur={() => {
        const v = text.trim() === "" && placeholder ? null : Math.min(max, Math.max(min, Math.floor(Number(text) || fallback)));
        setText(show(v));
        if (v !== value) onChange(v);
      }}
    />
  );
}

/**
 * A number field that commits each valid entry at once, clamped, and shows the saved value again on blur.
 * With `clamp` false an entry outside min–max is not committed.
 */
export function LiveNumField({
  id,
  value,
  min,
  max = Infinity,
  step,
  unit,
  label,
  disabled,
  clamp = true,
  onCommit,
}: {
  id?: string;
  value: number;
  min: number;
  max?: number;
  step?: number;
  unit?: string;
  label?: string;
  disabled?: boolean;
  clamp?: boolean;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useDraft(value, String);
  return (
    <span className="unit-field">
      <input
        id={id}
        className="field"
        type="number"
        min={min}
        max={max === Infinity ? undefined : max}
        step={step}
        value={draft}
        aria-label={label}
        disabled={disabled}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value.trim() === "") return;
          const n = Math.floor(Number(e.target.value));
          if (!Number.isFinite(n)) return;
          if (clamp) onCommit(Math.min(max, Math.max(min, n)));
          else if (n >= min && n <= max) onCommit(n);
        }}
        onBlur={() => setDraft(String(value))}
      />
      {unit && <span className="unit">{unit}</span>}
    </span>
  );
}
