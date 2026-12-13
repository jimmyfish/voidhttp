import { invoke } from "@tauri-apps/api/core";
import type { HttpResponse, RequestDef, RequestOptions, Settings, Timing } from "../types";
import { resolve, type VarScope, resolveWithin } from "./vars";
import { uid, withPathVars } from "./model";
import { stripJsonComments } from "./jsonc";
import { gqlAsHttp } from "./graphql";
import { engineAuth, type EngineAuth } from "./auth";
import type { CookieScope } from "./cookies";

type WireKV = { key: string; value: string };
type WireBody =
  | { type: "text"; content: string }
  | { type: "formUrlEncoded"; fields: WireKV[] }
  | { type: "multipart"; fields: (WireKV & { kind: "text" | "file" })[] }
  /** binary: the engine reads the file on every send and refuses an empty or missing path */
  | { type: "file"; path: string };

/** A request with variables, auth and implicit headers applied: what the HTTP engine and the socket kinds build on. */
export interface Wire {
  method: string;
  url: string;
  headers: WireKV[];
  body: WireBody | null;
  /** Digest, NTLM or AWS Signature: the engine applies it as the request goes out */
  auth?: EngineAuth;
  /** the request's own timeout, redirects and TLS, over Settings › Requests */
  options?: RequestOptions;
}

/** A Wire ready for Send: the timeout, redirects and TLS it goes out with, settled against Settings › Requests. */
export interface Prepared extends Wire {
  options: Required<RequestOptions>;
}

const CONTENT_TYPES: Record<string, string> = {
  json: "application/json",
  xml: "application/xml",
  text: "text/plain",
};

/** UTF-8 then base64, in chunks: spreading a large credential into one call overflows the stack. */
function base64Utf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Applies variables, auth and implicit headers. Pure: used by Send and by cURL export.
 * OAuth 2.0 and JWT must be turned into what they send first (materialize in ./auth); left as is they send nothing.
 */
export function toWire(request: RequestDef, scope: VarScope, budget?: number): Wire {
  // GraphQL goes out as a POST of its JSON payload; a request a pre-request script already turned into one passes as is
  const req = gqlAsHttp(request);
  // `budget`: one allowance for the whole request when rendering a preview; left out (a send), each field gets the full one
  const shared = budget === undefined ? undefined : { left: budget };
  const r = (s: string) => (shared ? resolveWithin(s, scope, shared) : resolve(s, scope));
  let url = r(withPathVars(req.url, req.pathVars));
  const headers: WireKV[] = req.headers
    .filter((h) => h.enabled && h.key)
    .map((h) => ({ key: r(h.key), value: r(h.value) }));
  const has = (name: string) => headers.some((h) => h.key.toLowerCase() === name.toLowerCase());

  const auth = req.auth;
  if (auth.type === "bearer" && auth.token && !has("authorization")) {
    headers.push({ key: "Authorization", value: `Bearer ${r(auth.token)}` });
  } else if (auth.type === "basic" && !has("authorization")) {
    const raw = `${r(auth.username)}:${r(auth.password)}`;
    const b64 = base64Utf8(raw);
    headers.push({ key: "Authorization", value: `Basic ${b64}` });
  } else if (auth.type === "apikey" && auth.key) {
    if (auth.in === "header") headers.push({ key: r(auth.key), value: r(auth.value) });
    else url += (url.includes("?") ? "&" : "?") + `${encodeURIComponent(r(auth.key))}=${encodeURIComponent(r(auth.value))}`;
  }

  let body: WireBody | null = null;
  const b = req.body;
  if (b.mode === "json" || b.mode === "text" || b.mode === "xml") {
    // JSON bodies may carry // and /* */ comments while editing; they never go on the wire
    body = { type: "text", content: r(b.mode === "json" ? stripJsonComments(b.raw) : b.raw) };
    if (!has("content-type")) headers.push({ key: "Content-Type", value: CONTENT_TYPES[b.mode] });
  } else if (b.mode === "form") {
    body = {
      type: "formUrlEncoded",
      fields: b.form.filter((f) => f.enabled && f.key).map((f) => ({ key: r(f.key), value: r(f.value) })),
    };
  } else if (b.mode === "multipart") {
    body = {
      type: "multipart",
      fields: b.multipart
        .filter((f) => f.enabled && f.key)
        .map((f) => ({ key: r(f.key), value: f.kind === "file" ? f.value : r(f.value), kind: f.kind })),
    };
  } else if (b.mode === "binary") {
    body = { type: "file", path: b.file?.path ?? "" };
    if (!has("content-type") && b.file?.type) headers.push({ key: "Content-Type", value: b.file.type });
  }

  const engine = engineAuth(auth, r);
  return { method: req.method, url, headers, body, ...(engine && { auth: engine }), ...(req.options && { options: req.options }) };
}

/** toWire with the send settings settled: what Send, Copy as cURL and Generate code take. */
export function prepare(request: RequestDef, scope: VarScope, settings: Settings): Prepared {
  const w = toWire(request, scope);
  return { ...w, options: effectiveOptions(w.options, settings) };
}

/** A send that got no response. String(e) is the message alone, as when the engine rejected with a string. */
export class SendError extends Error {
  readonly timing?: Timing;
  /** the person cancelled the send; `message` is then "Request cancelled" */
  readonly cancelled: boolean;
  constructor(message: string, timing?: Timing, cancelled = false) {
    super(message);
    this.timing = timing;
    this.cancelled = cancelled;
  }
  override toString() {
    return this.message;
  }
}

/** `cookies`: the jar the request reads and fills; none = the default jar (requests outside a collection) */
export async function send(p: Prepared, inflightId: string = uid(), cookies?: CookieScope): Promise<HttpResponse> {
  try {
    return await invoke<HttpResponse>("send_request", {
      request: {
        id: inflightId,
        method: p.method,
        url: p.url,
        headers: p.headers,
        body: p.body,
        auth: p.auth ?? null,
        options: p.options,
        cookies: cookies ?? null,
      },
    });
  } catch (e) {
    // the engine rejects with { message, cancelled, timing? }
    if (e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string") {
      const { message, timing, cancelled } = e as { message: string; timing?: Timing; cancelled?: boolean };
      throw new SendError(message, timing, cancelled === true);
    }
    throw e;
  }
}

export function cancel(inflightId: string): Promise<void> {
  return invoke("cancel_request", { id: inflightId });
}

/** What a send uses: the request's own settings where it has them, Settings › Requests for the rest. */
export function effectiveOptions(own: RequestOptions | undefined, settings: Settings): Required<RequestOptions> {
  return {
    timeoutMs: own?.timeoutMs ?? settings.timeoutMs,
    followRedirects: own?.followRedirects ?? settings.followRedirects,
    insecure: own?.insecure ?? settings.insecure,
  };
}
