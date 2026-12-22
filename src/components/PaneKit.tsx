import type { ClipboardEvent, ReactNode } from "react";
import { useStore } from "../store";
import type { RequestDef } from "../types";
import { looksLikeCurl, parseCurl } from "../lib/curl";
import { capRequest } from "../lib/formats/common";
import { pathVarsFromUrl } from "../lib/model";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { Plug, Unplug, WandSparkles, WrapText, ico } from "./Icon";

// Shared pieces used across request panes: subtab count badge, Connect button, cURL paste handler, and JSON code toolbar.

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

/**
 * Handles pasting a cURL command into a URL field: parses, sanitizes with `capRequest`, extracts path variables,
 * and updates the tab. Returns true when the paste was a cURL command (handled, even if invalid).
 */
export function handleCurlPaste(
  e: ClipboardEvent,
  tabId: string,
  opts?: { disabled?: boolean; onBody?: () => void },
): boolean {
  if (opts?.disabled) return false;
  const text = e.clipboardData.getData("text");
  if (!looksLikeCurl(text)) return false;
  e.preventDefault();
  const st = useStore.getState();
  const parsed = parseCurl(text);
  if (!parsed) {
    st.notify("Couldn’t find a URL in that cURL command");
    return true;
  }
  st.updateRequest(tabId, { ...capRequest(parsed as RequestDef), pathVars: pathVarsFromUrl(parsed.url) });
  if (parsed.body.mode !== "none") opts?.onBody?.();
  st.notify("Imported from cURL");
  return true;
}

/** Validates JSON (allowing comments) and formats it with `formatJsonc`, notifying on error. */
export function beautifyJson(raw: string, onFormatted: (formatted: string) => void, resolve?: (s: string) => string) {
  try {
    JSON.parse(resolve ? resolve(raw) : stripJsonComments(raw));
    onFormatted(formatJsonc(raw));
  } catch (e) {
    useStore.getState().notify(`Invalid JSON: ${(e as Error).message}`);
  }
}

/** Shared wrap toggle + optional Beautify button for request body `CodeArea` toolbars. */
export function JsonCodeToolbar({
  value,
  onChange,
  json = true,
  lead,
  iconOnly,
}: {
  value: string;
  onChange: (formatted: string) => void;
  json?: boolean;
  lead?: ReactNode;
  /** Compact icon-only Beautify (for header bars like gRPC). */
  iconOnly?: boolean;
}) {
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const setSettings = useStore((s) => s.setSettings);
  const onBeautify = () => beautifyJson(value, onChange);
  const wrapBtn = (
    <button
      type="button"
      className="icon-btn"
      title={wrap ? "Don't wrap lines" : "Wrap lines"}
      aria-label="Wrap lines"
      aria-pressed={wrap}
      onClick={() => setSettings({ wrapRequestBody: !wrap })}
    >
      <WrapText {...ico} />
    </button>
  );
  const beautifyBtn =
    json &&
    (iconOnly ? (
      <button type="button" className="icon-btn" title="Beautify" aria-label="Beautify" onClick={onBeautify}>
        <WandSparkles {...ico} />
      </button>
    ) : (
      <button type="button" className="btn btn--quiet" onClick={onBeautify}>
        <WandSparkles {...ico} />
        Beautify
      </button>
    ));
  return (
    <>
      {lead}
      {iconOnly ? (
        <>
          {beautifyBtn}
          {wrapBtn}
        </>
      ) : (
        <>
          {wrapBtn}
          {beautifyBtn}
        </>
      )}
    </>
  );
}
