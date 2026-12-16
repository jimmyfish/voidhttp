import "./MethodMenu.css";
import type { ReactNode } from "react";
import { useMenuButton } from "./useMenuButton";
import { METHODS } from "../lib/model";
import { kindName } from "../lib/kinds";

/**
 * The method in the request line: our own menu instead of the native macOS one. Each method in its
 * scheme colour, the current one on a soft fill, GraphQL, gRPC, WebSocket, Socket.IO, Kafka and MQTT after a rule. Methods are a fixed list.
 */
export function MethodMenu({
  value,
  disabled,
  className,
  title,
  onPick,
  children,
}: {
  value: string;
  disabled?: boolean;
  className: string;
  title?: string;
  onPick: (method: string) => void;
  children: ReactNode;
}) {
  const { open, setOpen, wrap, btn, menu, close, onKey } = useMenuButton();
  const current = value.toUpperCase();

  const pick = (m: string) => {
    close();
    if (m !== current) onPick(m);
  };
  const item = (m: string, label: string) => (
    <button key={m} type="button" role="menuitemradio" aria-checked={current === m} className={`m-${m}`} onClick={() => pick(m)}>
      {label}
    </button>
  );

  return (
    <div className="method-wrap" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className={className}
        title={title}
        aria-label={`Method: ${kindName(current)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {children}
      </button>
      {open && (
        <div className="menu method-menu" role="menu" aria-label="Method" ref={menu} onKeyDown={onKey}>
          {METHODS.map((m) => item(m, m))}
          <hr />
          {item("GQL", "GraphQL")}
          {item("GRPC", "gRPC")}
          {item("WS", "WebSocket")}
          {item("SIO", "Socket.IO")}
          {item("KAFKA", "Kafka")}
          {item("MQTT", "MQTT")}
          {item("PUBSUB", "Pub/Sub")}
        </div>
      )}
    </div>
  );
}
