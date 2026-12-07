import { useEffect, useState } from "react";
import type { MqttQos } from "../types";

export function QosSeg({ value, onChange, label = "QoS", lg }: { value: MqttQos; onChange: (q: MqttQos) => void; label?: string; lg?: boolean }) {
  return (
    <div className={`seg${lg ? " seg--lg" : ""}`} role="group" aria-label={label} title="0 at most once · 1 at least once · 2 exactly once">
      {([0, 1, 2] as MqttQos[]).map((q) => (
        <button key={q} type="button" aria-pressed={value === q} onClick={() => onChange(q)}>
          {q}
        </button>
      ))}
    </div>
  );
}

/** A whole number typed freely, kept when the field loses focus. Empty = `empty` (null for "never"). */
export function NumField({
  id,
  value,
  onChange,
  min = 0,
  max = 4_294_967_295,
  placeholder,
  disabled,
}: {
  id: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  useEffect(() => setText(value === null ? "" : String(value)), [value]);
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
        const v = text.trim() === "" ? (placeholder ? null : min) : Math.min(max, Math.max(min, Math.floor(Number(text))));
        setText(v === null ? "" : String(v));
        if (v !== value) onChange(v);
      }}
    />
  );
}
