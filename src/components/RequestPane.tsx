import "./RequestPane.css";
import { RequestTitle } from "./RequestTitle";
import { RequestSettings, ownSettings } from "./RequestSettings";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { subscribing, useStore } from "../store";
import type { BodyMode, RequestDef, RequestScripts, Tab } from "../types";
import { capRequest } from "../lib/formats/common";
import { findNode, paramsFromUrl, pathTo, pathVarsFromUrl, urlWithParams } from "../lib/model";
import { DYNAMIC, fakeReady, resolve, unresolved } from "../lib/vars";
import { isSecretKey } from "../lib/mask";
import { MethodMenu } from "./MethodMenu";
import { UrlInput, type PathInfo, type VarInfo } from "./UrlInput";
import { effectiveOptions, prepare } from "../lib/http";
import { looksLikeCurl, parseCurl, toCurl } from "../lib/curl";
import { KVEditor, PathVarsEditor } from "./KVEditor";
import { BinaryBody } from "./BinaryBody";
import { CodeArea } from "./CodeArea";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { KEYS } from "../shortcuts";
import { ChevronDown, CircleCheck, CircleStop, CodeXml, Copy, FileCode, LoaderCircle, Radio, SendHorizontal, SlidersHorizontal, WandSparkles, WrapText, ico, icoLg } from "./Icon";
import { OPEN_SCRIPT, SNIPPETS, hasScript, type OpenScript } from "../lib/script";
import { defaultGrpc, isGrpc, looksLikeGrpcurl, parseGrpcurl } from "../lib/grpc";
import { GrpcRequestPane } from "./GrpcPane";
import { WsRequestPane } from "./WsPane";
import { defaultWs, isWs } from "../lib/ws";
import { SioRequestPane } from "./SioPane";
import { defaultSio, isSio } from "../lib/sio";
import { KafkaRequestPane } from "./KafkaPane";
import { defaultKafka, isKafka } from "../lib/kafka";
import { MqttRequestPane } from "./MqttPane";
import { defaultMqtt, isMqtt } from "../lib/mqtt";
import { PubsubRequestPane } from "./PubsubPane";
import { defaultPubsub, isPubsub } from "../lib/pubsub";
import { defaultGql, gqlFromJson, gqlPayload, isGql } from "../lib/graphql";
import { GqlQueryEditor, GqlSubSettings, OPEN_GQL_LINE, OPEN_GQL_SECTION, type OpenGqlLine, type OpenGqlSection } from "./GqlPane";
import { isGqlSub } from "../lib/gqlSub";
import { InheritedHeaders, ScriptOrder, authCount, useLevels } from "./Inherit";
import { AuthEditor } from "./AuthEditor";
import { AssertEditor } from "./AssertEditor";
import { GLOBALS_ID } from "../lib/vars";
import { OPEN_ASSERT, type OpenAssert } from "../lib/assert";

type Section = "params" | "headers" | "body" | "query" | "auth" | "scripts" | "assert" | "settings";

export function RequestPane({ tab, grow }: { tab: Tab; grow: number }) {
  const [picked, setSection] = useState<Section>(isGql(tab.request) ? "query" : tab.request.body.mode !== "none" ? "body" : "params");
  const [menuOpen, setMenuOpen] = useState(false);
  const [phase, setPhase] = useState<"pre" | "post">(hasScript(tab.request.scripts?.pre) || !hasScript(tab.request.scripts?.post) ? "pre" : "post");
  const menuRef = useRef<HTMLDivElement>(null);
  const update = useStore((s) => s.updateRequest);
  const scopeFor = useStore((s) => s.scopeFor);
  // re-render when variables change so the unresolved hint and the address bar stay correct
  const activeEnvId = useStore((s) => s.activeEnvironmentId);
  const environments = useStore((s) => s.environments);
  const globals = useStore((s) => s.globals);
  const appGlobals = useStore((s) => s.appGlobals);
  const appEnvironments = useStore((s) => s.appEnvironments);
  const collections = useStore((s) => s.collections);
  const st = useStore.getState(); // actions only

  const req = tab.request;
  const gql = isGql(req);
  // a subscription goes over a WebSocket: Subscribe instead of Send; `live` once its socket is connecting or open
  const subOp = gql && isGqlSub(req);
  const live = subscribing(tab);
  // GraphQL's Query takes Body's place, both ways when the method changes; a subscription has no Assert
  const section: Section = gql ? (picked === "body" || (picked === "assert" && subOp) ? "query" : picked) : picked === "query" ? "body" : picked;
  const set = (patch: Parameters<typeof update>[1]) => update(tab.id, patch);
  const scope = scopeFor(tab.id);
  const missing = unresolved(req.url, scope);
  const loading = !!tab.inflightId;
  // an example is a saved record: shown read-only, never sent
  const ex = tab.example;

  // where the saved request lives, for the title row
  const col = tab.savedRef && collections.find((c) => c.id === tab.savedRef!.collectionId);
  const saved = !!(col && findNode(col.children, tab.savedRef!.nodeId));
  const folders = saved ? pathTo(col!.children, tab.savedRef!.nodeId) ?? [] : [];
  const exCol = ex && collections.find((c) => c.id === ex.collectionId);
  const exNode = exCol ? findNode(exCol.children, ex.nodeId) : undefined;
  const exPath = exCol && exNode ? [exCol.name, ...(pathTo(exCol.children, ex.nodeId) ?? []), exNode.name].join(" / ") : "Request deleted";
  // the collection and folders it inherits auth, headers and scripts from
  const levels = useLevels(tab);
  const inherit = { levels, self: "this request", saved };
  const authEditor = <AuthEditor auth={req.auth} onChange={(auth) => set({ auth })} inherit={inherit} tabId={tab.id} method={req.method} />;

  // where a {{name}} in the address bar gets its value; the environment overrides the collection, the collection the
  // project's globals, those the globals every project shares
  const env = environments.find((e) => e.id === activeEnvId) ?? appEnvironments.find((e) => e.id === activeEnvId);
  // an example tab has no savedRef: its variables come from the collection that holds the example
  const varCol = col || exCol || undefined;
  // once per name per render: the address bar asks for every {{token}}, and a URL may repeat one many times
  const looked = new Map<string, VarInfo>();
  const byName = (vars: { enabled: boolean; key: string; value: string }[] | undefined) => {
    const m = new Map<string, { enabled: boolean; key: string; value: string }>();
    for (const v of vars ?? []) if (v.enabled && !m.has(v.key)) m.set(v.key, v);
    return m;
  };
  let envVars: ReturnType<typeof byName> | undefined;
  let colVars: ReturnType<typeof byName> | undefined;
  let globVars: ReturnType<typeof byName> | undefined;
  let appVars: ReturnType<typeof byName> | undefined;
  const lookup = (name: string): VarInfo => {
    const known = looked.get(name);
    if (known) return known;
    const info = lookupOnce(name);
    looked.set(name, info);
    return info;
  };
  const lookupOnce = (name: string): VarInfo => {
    envVars ??= byName(env?.variables);
    colVars ??= byName(varCol?.variables);
    globVars ??= byName(globals);
    appVars ??= byName(appGlobals);
    const hit = envVars.get(name);
    const colHit = colVars.get(name);
    const globHit = globVars.get(name);
    const v = hit ?? colHit ?? globHit ?? appVars.get(name);
    // a tooltip shows the value: a small budget keeps a variable that grows on expansion cheap
    if (v)
      return {
        kind: "value",
        value: resolve(v.value, scope, 0, 1 << 12),
        source: hit ? env!.name : colHit ? `Collection · ${varCol?.name}` : globHit ? "Globals" : "Globals · All projects",
        secret: isSecretKey(name),
      };
    if (DYNAMIC.includes(name)) return { kind: "dynamic" };
    // no environment and no collection: it can still go in the project's globals
    const target = env ?? varCol ?? { id: GLOBALS_ID, name: "Globals" };
    return {
      kind: "missing",
      addLabel: `Add to ${target.name}`,
      onAdd: () => st.openModal({ kind: "environments", select: target.id, addVar: name }),
    };
  };

  // rows for the URL's :name segments; derived, so a request saved before path variables existed gets them too
  const pathRows = useMemo(() => pathVarsFromUrl(req.url, req.pathVars) ?? [], [req.url, req.pathVars]);
  // the address bar's :name tooltip: the value from Params, or a link there when it has none
  const pathLookup = (name: string): PathInfo => ({
    value: pathRows.find((p) => p.key === name)?.value ?? "",
    onSet: () => setSection("params"),
  });

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  useEffect(() => {
    const open = (e: Event) => {
      const d = (e as CustomEvent<OpenScript>).detail;
      if (d.tabId !== tab.id) return;
      setSection("scripts");
      setPhase(d.src);
    };
    const openQuery = (e: Event) => (e as CustomEvent<OpenGqlLine>).detail.tabId === tab.id && setSection("query");
    const openAssert = (e: Event) => (e as CustomEvent<OpenAssert>).detail.tabId === tab.id && setSection("assert");
    window.addEventListener(OPEN_SCRIPT, open);
    window.addEventListener(OPEN_GQL_LINE, openQuery);
    const openSection = (e: Event) => {
      const d = (e as CustomEvent<OpenGqlSection>).detail;
      if (d.tabId === tab.id) setSection(d.section);
    };
    window.addEventListener(OPEN_ASSERT, openAssert);
    window.addEventListener(OPEN_GQL_SECTION, openSection);
    return () => {
      window.removeEventListener(OPEN_GQL_SECTION, openSection);
      window.removeEventListener(OPEN_SCRIPT, open);
      window.removeEventListener(OPEN_GQL_LINE, openQuery);
      window.removeEventListener(OPEN_ASSERT, openAssert);
    };
  }, [tab.id]);

  const copyCurl = async () => {
    setMenuOpen(false);
    try {
      const scope = scopeFor(tab.id);
      const sent = st.effectiveRequest(tab.id, req);
      await fakeReady(sent, scope);
      // a token already in hand goes in; Copy never starts a sign-in
      const p = prepare(await st.authorize(tab.id, sent, { scope, fetch: false }), scope);
      await navigator.clipboard.writeText(toCurl(p, effectiveOptions(p.options, useStore.getState().settings)));
      st.notify("cURL copied to clipboard");
    } catch (e) {
      st.notify(`Copy failed: ${e}`);
    }
  };
  const removeExample = () =>
    ex &&
    st.openModal({
      kind: "confirm",
      title: `Delete example “${req.name}”?`,
      message: "This cannot be undone.",
      onConfirm: () => st.deleteExample(ex),
    });
  // Save and its state: the same for every request kind. One button, one width (so nothing beside it moves):
  // saved and unchanged it reads "Saved" with a green check and does nothing; changed or never saved it reads
  // "Save" with the tab's blue unsaved dot beside it. No Delete here (too easy to hit next to Save); a saved
  // request is deleted from its "…" menu in the sidebar.
  const clean = saved && !tab.dirty;
  const saveControls = !ex && (
    <button
      type="button"
      className="btn btn--save"
      data-saved={clean}
      disabled={clean}
      title={clean ? "No changes since the last save" : saved ? `Save  ${KEYS.save}` : `Save to a collection  ${KEYS.save}`}
      onClick={() => st.saveTab(tab.id)}
    >
      {clean && <CircleCheck {...ico} className="ico save-ico" />}
      {clean ? "Saved" : "Save"}
      {!clean && <span className="save-dot" role="img" aria-label={saved ? "Unsaved changes" : "Not saved yet"} />}
    </button>
  );
  const titlePath = ex ? `${exPath} · example` : saved ? [col!.name, ...folders].join(" / ") : "Not saved";
  // the method menu, whichever pane shows it: gRPC, WebSocket, Socket.IO, Kafka and MQTT bring their own settings and a message body;
  // GraphQL takes a JSON body that already is one ({ "query": … }), and leaving it keeps its payload as the JSON body
  const pickMethod = (m: string) =>
    m === "GQL"
      ? set({ method: "GQL", gql: req.gql ?? (req.body.mode === "json" ? gqlFromJson(req.body.raw) : null) ?? defaultGql() })
      : gql && !["GRPC", "WS", "SIO", "KAFKA", "MQTT", "PUBSUB"].includes(m) && req.body.mode === "none"
        ? set({ method: m, body: { ...req.body, mode: "json", raw: gqlPayload(req.gql ?? defaultGql()) } })
        : m === "GRPC"
      ? set({ method: "GRPC", grpc: req.grpc ?? defaultGrpc(req.url), body: { ...req.body, mode: "json" } })
      : m === "WS"
        ? set({ method: "WS", ws: req.ws ?? defaultWs(), body: { ...req.body, mode: req.body.mode === "text" ? "text" : "json" } })
        : m === "SIO"
          ? set({ method: "SIO", sio: req.sio ?? defaultSio(), body: { ...req.body, mode: req.body.mode === "text" ? "text" : "json" } })
          : m === "KAFKA"
            ? set({ method: "KAFKA", kafka: req.kafka ?? defaultKafka(), body: { ...req.body, mode: req.body.mode === "text" ? "text" : "json" } })
            : m === "MQTT"
              ? set({ method: "MQTT", mqtt: req.mqtt ?? defaultMqtt(), body: { ...req.body, mode: req.body.mode === "text" ? "text" : "json" } })
              : m === "PUBSUB"
                ? set({ method: "PUBSUB", pubsub: req.pubsub ?? defaultPubsub(), body: { ...req.body, mode: req.body.mode === "text" ? "text" : "json" } })
                : set({ method: m });

  if (isGrpc(req))
    return (
      <GrpcRequestPane
        tab={tab}
        grow={grow}
        lookup={lookup}
        missing={missing}
        path={titlePath}
        saveControls={saveControls}
        authEditor={authEditor}
      />
    );

  if (isWs(req))
    return (
      <WsRequestPane
        tab={tab}
        grow={grow}
        lookup={lookup}
        missing={missing}
        path={titlePath}
        saveControls={saveControls}
        authEditor={authEditor}
        onKind={pickMethod}
      />
    );

  if (isMqtt(req))
    return <MqttRequestPane tab={tab} grow={grow} lookup={lookup} missing={missing} path={titlePath} saveControls={saveControls} onKind={pickMethod} />;

  if (isPubsub(req))
    return <PubsubRequestPane tab={tab} grow={grow} lookup={lookup} missing={missing} path={titlePath} saveControls={saveControls} onKind={pickMethod} />;

  if (isKafka(req))
    return <KafkaRequestPane tab={tab} grow={grow} lookup={lookup} missing={missing} path={titlePath} saveControls={saveControls} onKind={pickMethod} />;

  if (isSio(req))
    return (
      <SioRequestPane
        tab={tab}
        grow={grow}
        lookup={lookup}
        missing={missing}
        path={titlePath}
        saveControls={saveControls}
        authEditor={authEditor}
        onKind={pickMethod}
      />
    );

  const n = (count: number) => (count ? <span className="n">{count}</span> : null);
  const enabledParams = req.params.filter((p) => p.enabled && p.key).length + pathRows.filter((p) => p.value).length;
  const enabledHeaders = req.headers.filter((h) => h.enabled && h.key).length;

  return (
    <div className="req-pane" style={{ flexGrow: grow }}>
      <form
        className="request-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ex) loading ? st.cancelTab(tab.id) : st.sendTab(tab.id);
        }}
      >
        <div className={`url-field${live ? " is-live" : ""}`}>
          <MethodMenu
            value={req.method}
            disabled={!!ex || live}
            className={`method-pick m-${req.method}`}
            title={live ? "Unsubscribe to change the method" : undefined}
            onPick={pickMethod}
          >
            {req.method}
          </MethodMenu>
          <UrlInput
            lookup={lookup}
            pathLookup={pathLookup}
            aria-label="URL"
            spellCheck={false}
            autoFocus={!ex}
            readOnly={!!ex || live}
            title={live ? "Unsubscribe to change the URL" : undefined}
            placeholder="https://api.example.com/users or {{baseUrl}}/users"
            value={req.url}
            onChange={(e) => set({ url: e.target.value, params: paramsFromUrl(e.target.value, req.params), pathVars: pathVarsFromUrl(e.target.value, req.pathVars) })}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (!ex && looksLikeGrpcurl(text)) {
                // a grpcurl command turns this tab into a gRPC request
                e.preventDefault();
                const parsed = parseGrpcurl(text);
                if (!parsed) return st.notify("Couldn’t find a server address in that grpcurl command");
                set({ ...parsed.request, params: [], pathVars: undefined });
                return st.notify(["Imported from grpcurl", ...parsed.notes].join(" · "));
              }
              if (ex || !looksLikeCurl(text)) return;
              e.preventDefault();
              const parsed = parseCurl(text);
              if (!parsed) return st.notify("Couldn’t find a URL in that cURL command");
              set({ ...capRequest(parsed as RequestDef), pathVars: pathVarsFromUrl(parsed.url) });
              if (parsed.body.mode !== "none") setSection("body");
              st.notify("Imported from cURL");
            }}
          />
        </div>

        {ex ? (
          <button type="button" className="btn" onClick={removeExample}>
            Delete
          </button>
        ) : live || (subOp && loading) ? (
          // Cancel while the scripts run or the socket opens, Unsubscribe once the server acknowledged
          <button type="submit" className="btn ws-disconnect" aria-busy={tab.ws?.gql?.ackMs === undefined || undefined}>
            <CircleStop {...ico} />
            {tab.ws?.gql?.ackMs !== undefined ? "Unsubscribe" : "Cancel"}
          </button>
        ) : subOp ? (
          <button type="submit" className="btn btn--primary ws-connect" title={`Subscribe  ${KEYS.send}`}>
            <Radio {...ico} />
            Subscribe
          </button>
        ) : loading ? (
          // the slot keeps Send's width, so Save never moves while a request is out
          <div className="send-slot">
            <button type="submit" className="btn btn--danger btn--send btn--cancel" aria-busy="true" title={`Cancel  ${KEYS.cancel}`}>
              <LoaderCircle {...ico} className="ico send-spin" />
              <span>Cancel</span>
              <span className="send-kbd" aria-hidden="true">
                {KEYS.cancel}
              </span>
            </button>
          </div>
        ) : (
          <div className="send-slot">
            <div className="joined send-group" ref={menuRef}>
              {/* the label and its shortcut inside the button, as ypacapy's Run */}
              <button type="submit" className="btn btn--primary btn--send" title={`Send  ${KEYS.send}`}>
                <span>Send</span>
                <span className="send-kbd" aria-hidden="true">
                  {KEYS.send}
                </span>
              </button>
              <button
                type="button"
                className="btn btn--primary joined-tail"
                aria-label="More send options"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
              >
                <ChevronDown {...ico} />
              </button>
              {menuOpen && (
                <div className="menu" role="menu" aria-label="Send options">
                  {(hasScript(req.scripts?.pre) || hasScript(req.scripts?.post)) && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        st.sendTab(tab.id, { skipScripts: true });
                      }}
                    >
                      <SendHorizontal {...ico} />
                      Send without scripts
                    </button>
                  )}
                  <button type="button" role="menuitem" onClick={copyCurl}>
                    <Copy {...ico} />
                    Copy as cURL
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      st.openModal({ kind: "code", tabId: tab.id });
                    }}
                  >
                    <CodeXml {...ico} />
                    Generate code…
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setSection("settings");
                    }}
                  >
                    <SlidersHorizontal {...ico} />
                    Request settings
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {saveControls}
      </form>

      <RequestTitle tab={tab} path={titlePath} missing={missing} />

      <nav className="subtabs" aria-label="Request">
        {((gql ? ["query", "params", "headers", "auth", "scripts", "assert", "settings"] : ["params", "body", "headers", "auth", "scripts", "assert", "settings"]) as Section[]).map((s) => (
          <button
            key={s}
            type="button"
            className={`subtab${s === "assert" && subOp ? " gsub-off" : ""}`}
            aria-pressed={section === s}
            aria-disabled={(s === "assert" && subOp) || undefined}
            title={s === "assert" && subOp ? "Assertions check one response. A subscription has a stream of events, so they don't run here." : undefined}
            onClick={() => !(s === "assert" && subOp) && setSection(s)}
          >
            {s[0].toUpperCase() + s.slice(1)}
            {s === "params" && n(enabledParams)}
            {s === "body" && n(req.body.mode !== "none" ? 1 : 0)}
            {s === "headers" && n(enabledHeaders)}
            {s === "auth" && n(authCount(levels, req.auth, req.method))}
            {s === "scripts" && n(Number(hasScript(req.scripts?.pre)) + Number(hasScript(req.scripts?.post)))}
            {s === "assert" && n(req.assertions?.filter((a) => a.enabled).length ?? 0)}
            {s === "settings" && n(ownSettings(req.options))}
          </button>
        ))}
        <button
          type="button"
          className="icon-btn push"
          title={subOp ? "Generate code: only for queries and mutations" : "Generate code"}
          aria-label="Generate code"
          disabled={subOp}
          onClick={() => st.openModal({ kind: "code", tabId: tab.id })}
        >
          <CodeXml {...ico} />
        </button>
      </nav>

      <div className="section">
        <fieldset className="ro" disabled={!!ex}>
          {section === "params" && !pathRows.length && (
            <KVEditor
              rows={req.params}
              addLabel="Add a param"
              onChange={(params) => set({ params, url: urlWithParams(req.url, params) })}
            />
          )}
          {section === "params" && pathRows.length > 0 && (
            <>
              <h4 className="kv-h">Query params</h4>
              <KVEditor
                rows={req.params}
                addLabel="Add a param"
                onChange={(params) => set({ params, url: urlWithParams(req.url, params) })}
              />
              <h4 className="kv-h">Path variables</h4>
              <PathVarsEditor rows={pathRows} onChange={(pathVars) => set({ pathVars })} />
              <p className="kv-note">
                One row per <code>:name</code> in the URL path. Rename or remove it in the URL. Variables work in values.
              </p>
            </>
          )}
          {section === "headers" && (
            <>
              <KVEditor rows={req.headers} nameLabel="Header" addLabel="Add a header" onChange={(headers) => set({ headers })} />
              <InheritedHeaders levels={levels} own={req.headers} />
            </>
          )}
          {section === "body" && <BodyEditor tab={tab} />}
          {section === "query" && <GqlQueryEditor tab={tab} />}
          {section === "auth" && authEditor}
          {section === "settings" && <RequestSettings options={req.options} subscription={subOp} onChange={(options) => set({ options })} />}
          {section === "settings" && subOp && <GqlSubSettings tab={tab} />}
          {section === "assert" && (
            <AssertEditor
              rows={req.assertions ?? []}
              onChange={(assertions) => set({ assertions: assertions.length ? assertions : undefined })}
              results={tab.response ? tab.scripts?.tests : undefined}
            />
          )}
          {section === "scripts" && (
            <ScriptsEditor
              scripts={req.scripts ?? {}}
              onChange={(scripts) => set({ scripts })}
              phase={phase}
              setPhase={setPhase}
              // the line the last run failed on, while the failing script is this one (not one above)
              mark={tab.scripts?.failed?.src === phase && !tab.scripts.failed.from ? tab.scripts.failed.line : undefined}
              order={<ScriptOrder levels={levels} phase={phase} self="this request" />}
            />
          )}
        </fieldset>
      </div>
    </div>
  );
}

const BODY_MODES: { mode: BodyMode; label: string }[] = [
  { mode: "none", label: "none" },
  { mode: "json", label: "json" },
  { mode: "text", label: "text" },
  { mode: "xml", label: "xml" },
  { mode: "form", label: "x-www-form-urlencoded" },
  { mode: "multipart", label: "form-data" },
  { mode: "binary", label: "binary" },
];

function BodyEditor({ tab }: { tab: Tab }) {
  const update = useStore((s) => s.updateRequest);
  const notify = useStore((s) => s.notify);
  const wrap = useStore((s) => s.settings.wrapRequestBody ?? false);
  const setSettings = useStore((s) => s.setSettings);
  const body = tab.request.body;
  const set = (patch: Partial<typeof body>) => update(tab.id, { body: { ...body, ...patch } });

  const beautify = () => {
    try {
      JSON.parse(stripJsonComments(body.raw)); // validate; formatting keeps comments
      set({ raw: formatJsonc(body.raw) });
    } catch (e) {
      notify(`Invalid JSON: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <div className="modes" role="group" aria-label="Body type">
        {BODY_MODES.map(({ mode, label }) => (
          <button key={mode} type="button" className="mode" aria-pressed={body.mode === mode} onClick={() => set({ mode })}>
            {label}
          </button>
        ))}
      </div>
      {(body.mode === "json" || body.mode === "text" || body.mode === "xml") && (
        <CodeArea
          value={body.raw}
          json={body.mode === "json"}
          xml={body.mode === "xml"}
          onChange={(raw) => set({ raw })}
          placeholder={body.mode === "json" ? '{ "hello": "world" }' : ""}
          wrap={wrap}
          tools={
            <>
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
              {body.mode === "json" && (
                <button type="button" className="btn btn--quiet" onClick={beautify}>
                  <WandSparkles {...ico} />
                  Beautify
                </button>
              )}
            </>
          }
        />
      )}
      {body.mode === "form" && <KVEditor rows={body.form} addLabel="Add a field" onChange={(form) => set({ form })} />}
      {body.mode === "multipart" && <KVEditor files rows={body.multipart} addLabel="Add a field" onChange={(multipart) => set({ multipart })} />}
      {body.mode === "binary" && (
        <BinaryBody
          file={body.file}
          onChange={(file) => set({ file })}
          headerType={tab.request.headers.find((h) => h.enabled && h.key.trim().toLowerCase() === "content-type" && h.value.trim())?.value.trim()}
          readOnly={!!tab.example}
        />
      )}
      {body.mode === "none" && <p className="muted">This request has no body.</p>}
    </>
  );
}

const SCRIPT_TEXT = {
  pre: {
    label: "Pre-request script",
    empty: "No pre-request script",
    what: (
      <>
        Runs before Send. Change the request with <code>pm.request</code>, or set values with <code>pm.environment.set</code>.
      </>
    ),
  },
  post: {
    label: "Post-response script",
    empty: "No post-response script",
    what: (
      <>
        Runs after the response arrives. Check it with <code>pm.test</code>, or save values with <code>pm.environment.set</code>.
      </>
    ),
  },
};

/** Pre-request and post-response scripts of a request, or of a collection or folder (run around each request in it). */
export function ScriptsEditor({
  scripts,
  onChange,
  phase,
  setPhase,
  mark,
  order,
  hint,
}: {
  scripts: RequestScripts;
  onChange: (s: RequestScripts) => void;
  phase: "pre" | "post";
  setPhase: (p: "pre" | "post") => void;
  /** a line to mark as the one the last run failed on */
  mark?: number;
  /** above the editor: the order the levels' scripts run in */
  order?: ReactNode;
  /** in place of the line under the editor */
  hint?: ReactNode;
}) {
  const runScripts = useStore((s) => s.settings.runScripts !== false);
  const envName = useStore((s) => (s.environments.find((e) => e.id === s.activeEnvironmentId) ?? s.appEnvironments.find((e) => e.id === s.activeEnvironmentId))?.name);
  const openModal = useStore((s) => s.openModal);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const code = scripts[phase] ?? "";
  const set = (v: string) => onChange({ ...scripts, [phase]: v });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  const insert = (snippet: string) => {
    set(code.trim() ? `${code.replace(/\s*$/, "")}\n\n${snippet}\n` : `${snippet}\n`);
    setOpen(false);
  };
  const groups = SNIPPETS.map((g) => ({ ...g, items: g.items.filter((i) => !i.only || i.only === phase) })).filter((g) => g.items.length);
  const t = SCRIPT_TEXT[phase];

  return (
    <>
      <div className="script-head">
        <div className="seg" role="group" aria-label="When it runs">
          {(["pre", "post"] as const).map((p) => (
            <button key={p} type="button" aria-pressed={phase === p} onClick={() => setPhase(p)}>
              {p === "pre" ? "Pre-request" : "Post-response"}
              {hasScript(scripts[p]) && <span className="has" role="img" aria-label="has a script" />}
            </button>
          ))}
        </div>
        <div className="snip-wrap push" ref={ref}>
          <button type="button" className="btn btn--quiet" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            Snippets
            <ChevronDown {...ico} />
          </button>
          {open && (
            <div className="menu snip-menu" role="menu" aria-label="Snippets">
              {groups.map((g, i) => (
                <div key={g.group} role="group" aria-label={g.group}>
                  {i > 0 && <hr />}
                  <div className="grp">{g.group}</div>
                  {g.items.map((s) => (
                    <button key={s.label} type="button" role="menuitem" onClick={() => insert(s.code)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {order}
      <CodeArea
        value={code}
        js
        mark={mark}
        label={t.label}
        onChange={set}
        empty={
          <>
            <FileCode {...icoLg} />
            <strong>{t.empty}</strong>
            <span>{t.what}</span>
            <span>Start from Snippets, or type here.</span>
          </>
        }
      />
      {runScripts ? (
        hint ?? <span className="script-hint">
          {phase === "pre" ? (
            <>
              Runs before Send. Changes to <code>pm.request</code> go on the wire; <code>pm.environment.set</code>{" "}
              {envName ? <>writes to {envName}.</> : <>needs an environment.</>}
            </>
          ) : (
            "Runs after the response arrives. Results show in the Tests and Console tabs."
          )}
        </span>
      ) : (
        <span className="script-hint">
          Scripts are off.{" "}
          <button type="button" className="link" onClick={() => openModal({ kind: "settings", section: "requests" })}>
            Turn them on in Settings
          </button>
        </span>
      )}
    </>
  );
}
