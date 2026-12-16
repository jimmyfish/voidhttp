import type { ReactNode } from "react";

/** One settings row: its label (for the control `id`) and a line on what it does, then the control. */
export function SetItem({ id, label, desc, className, children }: { id: string; label: string; desc: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={className ? `set-item ${className}` : "set-item"}>
      <div className="set-text">
        <label htmlFor={id}>{label}</label>
        <span className="desc">{desc}</span>
      </div>
      <div className="set-ctl">{children}</div>
    </div>
  );
}
