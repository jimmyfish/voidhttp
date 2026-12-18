import "./GrpcPane.css";
import { RequestTitle } from "./RequestTitle";
import { RENDER_GROWTH } from "../lib/vars";
import { useEffect, useRef, useState } from "react";
import { useScope, useStore } from "../store";
import type { GrpcDef } from "../types";
import {
  clientStreams,
  defaultGrpc,
  findMethod,
  loadSchema,
  looksLikeGrpcurl,
  parseGrpcurl,
  prepareGrpc,
  schemaKey,
  toGrpcurl,
  useSchema,
  type MethodInfo,
} from "../lib/grpc";
import { looksLikeCurl, parseCurl } from "../lib/curl";
import { MethodMenu } from "./MethodMenu";
import { UrlInput } from "./UrlInput";
import { HeadersSection, ScriptOrder } from "./Inherit";
import { ScriptsEditor } from "./ScriptsEditor";
import { hasScript } from "../lib/script";
import type { ScriptPhase } from "../store/paneUi";
import type { InheritProps, PaneProps, SwitchProps } from "./paneProps";
import { authCount, withInherited } from "../lib/inherit";
import { ChevronDown, CodeXml, FileUp, Lock, LockOpen, SlidersHorizontal, ico } from "./Icon";
import { addDropTarget } from "../lib/dropTarget";
import { basename } from "../lib/platform";
import { countBadge } from "./PaneKit";
import { useDismiss } from "./useDismiss";
import { GrpcMethodPicker } from "./GrpcMethodPicker";
import { GrpcMessageEditor } from "./GrpcMessageEditor";
import { GrpcSchemaEditor } from "./GrpcSchemaEditor";

type Section = "message" | "metadata" | "auth" | "scripts" | "schema";

type Props = PaneProps & SwitchProps & InheritProps;

/** The request side of a gRPC tab: server, method, message, metadata, schema. */
export function GrpcRequestPane({ tab, grow, lookup, vars, missing, path, saveControls, authEditor, levels, onKind }: Props) {
  const [section, setSection] = useState<Section>("message");
  // the script open: in the store, so the response side can switch to it (Go to line, Open script)
  const [phase0] = useState<ScriptPhase>(() => (hasScript(tab.request.scripts?.pre) || !hasScript(tab.request.scripts?.post) ? "pre" : "post"));
  const ui = useStore((s) => s.paneUi[tab.id]);
  const phase = ui?.phase ?? phase0;
  useEffect(() => {
    if (ui?.section === "scripts") setSection("scripts");
  }, [ui?.seq, ui?.section]);
  useEffect(() => () => useStore.getState().forgetPane(tab.id), [tab.id]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));
  const update = useStore((s) => s.updateRequest);
  const settings = useStore((s) => s.settings);
  const scopeFor = useStore((s) => s.scopeFor);
  // re-renders when variables change, so a {{var}} in the address resolves to the right schema
  const { scope, layers } = useScope(tab.id);
  const st = useStore.getState(); // actions only

  const req = tab.request;
  const def: GrpcDef = req.grpc ?? defaultGrpc(req.url);
  const setDef = (patch: Partial<GrpcDef>) => update(tab.id, { grpc: { ...def, ...patch } });
  const ex = tab.example;
  const loading = !!tab.inflightId;
  const streamsOut = clientStreams(def.stream);

  // on every render: variables fill in within the render budget; a send prepares again with the full one
  // with what it inherits: reflection and Copy as grpcurl need the same metadata and auth as the call
  const call = prepareGrpc(withInherited(req, levels), scope, settings, RENDER_GROWTH);
  const key = schemaKey(call);
  const schema = useSchema(key);
  // reflection carries the call's auth: an OAuth 2.0 token or a signed JWT is made first
  const load = async () => {
    try {
      const sendable = await st.authorize(tab.id, st.effectiveRequest(tab.id, req));
      return loadSchema(prepareGrpc(sendable, scopeFor(tab.id), settings));
    } catch (e) {
      st.notify((e as Error).message);
      return loadSchema(call);
    }
  };
  const info = findMethod(schema?.info, def.service, def.method);

  const copyGrpcurl = async () => {
    setMenuOpen(false);
    try {
      const sendable = await st.authorize(tab.id, st.effectiveRequest(tab.id, req), { fetch: false });
      await navigator.clipboard.writeText(toGrpcurl(prepareGrpc(sendable, scopeFor(tab.id), settings)));
      st.notify("grpcurl command copied to clipboard");
    } catch (e) {
      st.notify(`Copy failed: ${e}`);
    }
  };

  /** Picking a method fills an empty message with an example of its input. */
  const pick = (service: string, m: MethodInfo) => {
    const prev = findMethod(schema?.info, def.service, def.method);
    const raw = req.body.raw.trim();
    const replace = !raw || raw === "{}" || (prev && raw === prev.example.trim());
    update(tab.id, {
      grpc: { ...def, service, method: m.name, stream: m.stream, inputType: m.inputType },
      ...(replace && { body: { ...req.body, mode: "json", raw: m.example } }),
    });
  };

  const fillExample = async () => {
    let m = info;
    if (!m) m = findMethod((await load()).info, def.service, def.method);
    if (!m) return st.notify("Load the schema to see this method's message");
    update(tab.id, { body: { ...req.body, mode: "json", raw: m.example } });
  };

  const enabledMeta = req.headers.filter((h) => h.enabled && h.key).length;

  // .proto files dropped on the tab join its schema, instead of opening Import; any other file still goes to Import
  const lineRef = useRef<HTMLFormElement>(null);
  const [held, setHeld] = useState(false);
  const addProtos = useRef((_: string[]) => {});
  addProtos.current = (paths) => {
    const cur = useStore.getState().tabs.find((t) => t.id === tab.id);
    const now = (cur?.kind === "request" && cur.request.grpc) || def;
    const added = paths.filter((p) => !now.protoFiles.includes(p));
    update(tab.id, { grpc: { ...now, source: "protos", protoFiles: [...now.protoFiles, ...added] } });
    setSection("schema");
    st.notify(added.length ? `Added ${added.length === 1 ? basename(added[0]) : `${added.length} .proto files`} to the schema` : "Already in the schema");
  };
  useEffect(() => {
    // the whole tab body: in the side-by-side layout the pane itself has no box (display: contents)
    const el = lineRef.current?.closest<HTMLElement>(".work-body") ?? lineRef.current;
    if (ex || !el) return;
    return addDropTarget({
      el,
      accepts: (paths) => paths.length > 0 && paths.every((p) => /\.proto$/i.test(p)),
      over: (paths) => setHeld(!!paths),
      drop: (paths) => {
        setHeld(false);
        addProtos.current(paths);
      },
    });
  }, [ex]);

  return (
    <div className="req-pane" style={{ flexGrow: grow }}>
      <form
        ref={lineRef}
        className="request-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ex) loading ? st.cancelTab(tab.id) : st.callGrpc(tab.id);
        }}
      >
        <div className="url-field grpc-field">
          <MethodMenu value="GRPC" disabled={!!ex} className="kind-btn" title="Request kind" onPick={onKind}>
            gRPC
            <ChevronDown {...ico} />
          </MethodMenu>
          <button
            type="button"
            className="icon-btn tls-btn"
            aria-pressed={def.tls}
            aria-label={def.tls ? "TLS on" : "TLS off"}
            title={def.tls ? "TLS on · click for plaintext" : "Plaintext · click to use TLS"}
            disabled={!!ex}
            onClick={() => setDef({ tls: !def.tls })}
          >
            {def.tls ? <Lock {...ico} /> : <LockOpen {...ico} />}
          </button>
          <UrlInput
            lookup={lookup}
            vars={vars}
            aria-label="Server"
            spellCheck={false}
            autoFocus={!ex}
            readOnly={!!ex}
            placeholder="host:port or {{grpcHost}}"
            value={req.url}
            onChange={(v) => update(tab.id, { url: v })}
            onPaste={(e) => {
              if (ex) return;
              const text = e.clipboardData.getData("text");
              if (looksLikeGrpcurl(text)) {
                e.preventDefault();
                const parsed = parseGrpcurl(text);
                if (!parsed) return st.notify("Couldn’t find a server address in that grpcurl command");
                update(tab.id, parsed.request);
                if (parsed.request.grpc?.method) setSection("message");
                st.notify(["Imported from grpcurl", ...parsed.notes].join(" · "));
              } else if (looksLikeCurl(text)) {
                // a cURL command turns this tab back into an HTTP request
                e.preventDefault();
                const parsed = parseCurl(text);
                if (!parsed) return st.notify("Couldn’t find a URL in that cURL command");
                update(tab.id, parsed);
                st.notify("Imported from cURL");
              }
            }}
          />
          <span className="gf-sep" aria-hidden="true" />
          <GrpcMethodPicker def={def} schema={schema} disabled={!!ex} onLoad={load} onPick={pick} onSchema={() => setSection("schema")} />
        </div>

        {ex ? null : loading ? (
          <button type="submit" className="btn btn--danger" aria-busy="true">
            Cancel
          </button>
        ) : (
          <div className="joined send-group" ref={menuRef}>
            <button type="submit" className="btn btn--primary">
              Invoke
            </button>
            <button
              type="button"
              className="btn btn--primary joined-tail"
              aria-label="More invoke options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <ChevronDown {...ico} />
            </button>
            {menuOpen && (
              <div className="menu" role="menu" aria-label="Invoke options">
                <button type="button" role="menuitem" onClick={copyGrpcurl}>
                  <CodeXml {...ico} />
                  Copy as grpcurl
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    st.openModal({ kind: "settings", section: "requests" });
                  }}
                >
                  <SlidersHorizontal {...ico} />
                  Request settings
                </button>
              </div>
            )}
          </div>
        )}
        {saveControls}
      </form>

      <RequestTitle tab={tab} path={path} missing={missing} lookup={lookup}>
        {def.service && def.method && (
          <span className="rpc-full">
            {def.service}/{def.method}
          </span>
        )}
      </RequestTitle>

      <nav className="subtabs" aria-label="Request">
        {(["message", "metadata", "auth", "scripts", "schema"] as Section[]).map((s) => (
          <button key={s} type="button" className="subtab" aria-pressed={section === s} onClick={() => setSection(s)}>
            {s[0].toUpperCase() + s.slice(1)}
            {s === "metadata" && countBadge(enabledMeta)}
            {s === "auth" && countBadge(authCount(levels, req.auth, req.method))}
            {s === "scripts" && countBadge(Number(hasScript(req.scripts?.pre)) + Number(hasScript(req.scripts?.post)))}
          </button>
        ))}
      </nav>

      <div className="section">
        <fieldset className="ro" disabled={!!ex}>
          {section === "message" && (
            <GrpcMessageEditor tab={tab} def={def} streamsOut={streamsOut} canFill={!!def.method} onFill={fillExample} />
          )}
          {section === "metadata" && (
            <HeadersSection
              rows={req.headers}
              levels={levels}
              nameLabel="Key"
              addLabel="Add a key"
              names={[]}
              onChange={(headers) => update(tab.id, { headers })}
              note={
                <>
                  Keys are sent in lowercase. A key ending in <code>-bin</code> takes a base64 value. Unary calls use the timeout in Request
                  settings as their deadline; streams stay open until they end or you cancel.
                </>
              }
            />
          )}
          {section === "auth" && authEditor}
          {section === "scripts" && (
            <ScriptsEditor
              grpc
              scripts={req.scripts ?? {}}
              onChange={(scripts) => update(tab.id, { scripts })}
              phase={phase}
              setPhase={(p) => st.openSection(tab.id, "scripts", { phase: p })}
              vars={layers}
              // the line the last run failed on, while the failing script is this one (not one above)
              mark={tab.scripts?.failed?.src === phase && !tab.scripts.failed.from ? tab.scripts.failed.line : undefined}
              order={<ScriptOrder levels={levels} phase={phase} self="this request" />}
            />
          )}
          {section === "schema" && <GrpcSchemaEditor def={def} schema={schema} onChange={setDef} onLoad={load} />}
        </fieldset>
      </div>
      {held && (
        <div className="xf-dropover" aria-hidden="true">
          <FileUp size={40} className="ico" />
          <strong>Drop to add to this request's schema</strong>
          <span>.proto files</span>
        </div>
      )}
    </div>
  );
}
