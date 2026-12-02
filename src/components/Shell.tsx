import "./Shell.css";
import { useId, type ReactNode } from "react";
import { X, ico } from "./Icon";

type Tone = "create" | "danger" | "plain";

/**
 * Every simple dialog: a header that says what it does (a tinted tile, the title, one line of context, close),
 * then the caller's `.sh-body` and `footer.sh-foot`. Escape and a click on the backdrop close it too.
 */
export function Shell({
  title,
  sub,
  icon,
  tile,
  tone = "plain",
  onClose,
  children,
  wide,
}: {
  title: string;
  sub?: ReactNode;
  icon?: ReactNode;
  /** replaces the tinted tile, e.g. the project's own tile */
  tile?: ReactNode;
  tone?: Tone;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog sh${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={`${id}t`} aria-describedby={sub ? `${id}s` : undefined}>
        <div className="sh-head">
          {tile ?? <span className={`sh-tile sh-tile--${tone}`}>{icon}</span>}
          <div className="sh-title">
            <h3 id={`${id}t`}>{title}</h3>
            {sub && (
              <p className="sh-sub" id={`${id}s`}>
                {sub}
              </p>
            )}
          </div>
          <button type="button" className="icon-btn sh-close" aria-label="Close" title="Close" onClick={onClose}>
            <X {...ico} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
