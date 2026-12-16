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
