import { Plug, Unplug, ico } from "./Icon";

// Small pieces the request panes share: a subtab's count, and the socket panes' Connect button.

/** A subtab's count beside its name; nothing for 0. */
export const countBadge = (count: number) => (count ? <span className="n">{count}</span> : null);

/** The socket panes' submit button: Connect, then Cancel while connecting and Disconnect once `ready`. */
export function ConnectButton({ busy, ready }: { busy: boolean; ready: boolean }) {
  return busy ? (
    <button type="submit" className="btn ws-disconnect" aria-busy={!ready || undefined}>
      <Unplug {...ico} />
      {ready ? "Disconnect" : "Cancel"}
    </button>
  ) : (
    <button type="submit" className="btn btn--primary ws-connect">
      <Plug {...ico} />
      Connect
    </button>
  );
}
