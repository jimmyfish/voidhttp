import "./RequestPane.css";
import { keyLabel } from "../lib/platform";
import { RequestTitle } from "./RequestTitle";
import { RequestSettings, ownSettings } from "./RequestSettings";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { subscribing, useScope, useStore } from "../store";
import type { RequestSection, ScriptPhase } from "../store/paneUi";
import type { BodyMode, RequestDef, RequestTab } from "../types";
import { capRequest } from "../lib/formats/common";
import { findNode, paramsFromUrl, pathTo, pathVarsFromUrl, urlWithParams } from "../lib/model";
import { unresolved } from "../lib/vars";
import { MethodMenu } from "./MethodMenu";
import { UrlInput, type PathInfo } from "./UrlInput";
import { VarScope, useVarLookup } from "./VarField";
import { looksLikeCurl, parseCurl } from "../lib/curl";
import { KVEditor, PathVarsEditor } from "./KVEditor";
import { BinaryBody } from "./BinaryBody";
import { CodeArea } from "./CodeArea";
import { formatJsonc, stripJsonComments } from "../lib/jsonc";
import { KEYS } from "../shortcuts";
import { CircleCheck, WandSparkles, WrapText, ico } from "./Icon";
import { hasScript } from "../lib/script";
import { isGrpc, looksLikeGrpcurl, parseGrpcurl } from "../lib/grpc";
import { GrpcRequestPane } from "./GrpcPane";
import { WsRequestPane } from "./WsPane";
import { isWs } from "../lib/ws";
import { SioRequestPane } from "./SioPane";
import { isSio } from "../lib/sio";
import { KafkaRequestPane } from "./KafkaPane";
import { isKafka } from "../lib/kafka";
import { MqttRequestPane } from "./MqttPane";
import { isMqtt } from "../lib/mqtt";
import { PubsubRequestPane } from "./PubsubPane";
import { isPubsub } from "../lib/pubsub";
import { isGql } from "../lib/graphql";
import { switchMethod } from "../lib/switchMethod";
import { GqlQueryEditor, GqlSubSettings } from "./GqlPane";
import { isGqlSub } from "../lib/gqlSub";
import { HeadersSection, ScriptOrder, useLevels } from "./Inherit";
import { authCount } from "../lib/inherit";
import { AuthEditor } from "./AuthEditor";
import { AssertEditor } from "./AssertEditor";
import { ScriptsEditor } from "./ScriptsEditor";
import { SendButton } from "./SendButton";

/** One tab of the section bar: its label, the count beside it, and when it can't be opened, why (its tooltip). */
interface SectionTab {
  id: RequestSection;
  label: string;
  count: number;
  disabled?: string;
}

export function RequestPane({ tab, grow }: { tab: RequestTab; grow: number }) {
  // the section and script open: in the store, so the response side can switch them (src/store/paneUi.ts);
  // until something picks one, the defaults this tab had when the pane mounted
  const [initial] = useState(() => ({
    section: (isGql(tab.request) ? "query" : tab.request.body.mode !== "none" ? "body" : "params") as RequestSection,
    phase: (hasScript(tab.request.scripts?.pre) || !hasScript(tab.request.scripts?.post) ? "pre" : "post") as ScriptPhase,
  }));
  const ui = useStore((s) => s.paneUi[tab.id]);
  const picked = ui?.section ?? initial.section;
  const phase = ui?.phase ?? initial.phase;
  const update = useStore((s) => s.updateRequest);
  // re-renders when variables change so the unresolved hint and the address bar stay correct
  const { scope, layers } = useScope(tab.id);
  const collections = useStore((s) => s.collections);
  const st = useStore.getState(); // actions only
  const setSection = (s: RequestSection) => st.openSection(tab.id, s);
  const setPhase = (p: ScriptPhase) => st.openSection(tab.id, "scripts", { phase: p });
  // a pane mounted again (another tab, then back) starts on its defaults, as before the section lived in the store
  useEffect(() => () => useStore.getState().forgetPane(tab.id), [tab.id]);

  const req = tab.request;
  const gql = isGql(req);
  // a subscription goes over a WebSocket; `live` once its socket is connecting or open
  const subOp = gql && isGqlSub(req);
  const live = subscribing(tab);
  const set = (patch: Parameters<typeof update>[1]) => update(tab.id, patch);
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
  // the collection and folders it inherits auth, headers and scripts from; computed here once for every pane
  const levels = useLevels(tab);
  const inherit = { levels, self: "this request", saved };
  const authEditor = <AuthEditor auth={req.auth} onChange={(auth) => set({ auth })} inherit={inherit} tabId={tab.id} method={req.method} />;

  const lookup = useVarLookup(tab.id);

  // rows for the URL's :name segments; derived, so a request saved before path variables existed gets them too
  const pathRows = useMemo(() => pathVarsFromUrl(req.url, req.pathVars) ?? [], [req.url, req.pathVars]);
  // the address bar's :name tooltip: the value from Params, or a link there when it has none
  const pathLookup = (name: string): PathInfo => ({
    value: pathRows.find((p) => p.key === name)?.value ?? "",
    onSet: () => setSection("params"),
  });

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
      title={clean ? "No changes since the last save" : saved ? `Save  ${keyLabel(KEYS.save)}` : `Save to a collection  ${keyLabel(KEYS.save)}`}
      onClick={() => st.saveTab(tab.id)}
    >
      {clean && <CircleCheck {...ico} className="ico save-ico" />}
      <span className="save-label">{clean ? "Saved" : "Save"}</span>
      {!clean && <span className="save-dot" role="img" aria-label={saved ? "Unsaved changes" : "Not saved yet"} />}
    </button>
  );
  const titlePath = ex ? `${exPath} · example` : saved ? [col!.name, ...folders].join(" / ") : "Not saved";
  // the method menu, whichever pane shows it: gRPC, WebSocket, Socket.IO, Kafka and MQTT bring their own settings and a message body;
  // GraphQL takes a JSON body that already is one ({ "query": … }), and leaving it keeps its payload as the JSON body
  const pickMethod = (m: string) => set(switchMethod(req, m));

  // what every protocol's pane gets; the ones that inherit auth and headers also get the editor and the levels
  const pane = { tab, grow, lookup, vars: layers, missing, path: titlePath, saveControls };
  // headers, params, form fields and auth values show {{variables}} as the address bar does
  const scoped = (el: ReactNode) => <VarScope value={{ lookup, vars: layers, readOnly: !!ex }}>{el}</VarScope>;
  if (isGrpc(req)) return scoped(<GrpcRequestPane {...pane} authEditor={authEditor} levels={levels} onKind={pickMethod} />);
  if (isWs(req)) return scoped(<WsRequestPane {...pane} authEditor={authEditor} levels={levels} onKind={pickMethod} />);
  if (isMqtt(req)) return scoped(<MqttRequestPane {...pane} onKind={pickMethod} />);
  if (isPubsub(req)) return scoped(<PubsubRequestPane {...pane} onKind={pickMethod} />);
  if (isKafka(req)) return scoped(<KafkaRequestPane {...pane} onKind={pickMethod} />);
  if (isSio(req)) return scoped(<SioRequestPane {...pane} authEditor={authEditor} levels={levels} onKind={pickMethod} />);

  const n = (count: number) => (count ? <span className="n">{count}</span> : null);
  // GraphQL's Query takes Body's place; a subscription has no Assert (greyed, the reason in its tooltip)
  const sections: SectionTab[] = [
    ...(gql ? [{ id: "query" as const, label: "Query", count: 0 }] : []),
    { id: "params", label: "Params", count: req.params.filter((p) => p.enabled && p.key).length + pathRows.filter((p) => p.value).length },
    ...(gql ? [] : [{ id: "body" as const, label: "Body", count: req.body.mode !== "none" ? 1 : 0 }]),
    { id: "headers", label: "Headers", count: req.headers.filter((h) => h.enabled && h.key).length },
    { id: "auth", label: "Auth", count: authCount(levels, req.auth, req.method) },
    { id: "scripts", label: "Scripts", count: Number(hasScript(req.scripts?.pre)) + Number(hasScript(req.scripts?.post)) },
    {
      id: "assert",
      label: "Assert",
      count: req.assertions?.filter((a) => a.enabled).length ?? 0,
      disabled: subOp ? "Assertions check one response. A subscription has a stream of events, so they don't run here." : undefined,
    },
    { id: "settings", label: "Settings", count: ownSettings(req.options) },
  ];
  // a section this kind has no tab for (Body after switching to GraphQL, Query after leaving it) falls back to its stand-in
  const section: RequestSection = sections.some((x) => x.id === picked && !x.disabled) ? picked : gql ? "query" : "body";

  return scoped(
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
            vars={layers}
            aria-label="URL"
            spellCheck={false}
            autoFocus={!ex}
            readOnly={!!ex || live}
            title={live ? "Unsubscribe to change the URL" : undefined}
            placeholder="https://api.example.com/users or {{baseUrl}}/users"
            value={req.url}
            onChange={(v) => set({ url: v, params: paramsFromUrl(v, req.params), pathVars: pathVarsFromUrl(v, req.pathVars) })}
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
        ) : (
          <SendButton tab={tab} onSettings={() => setSection("settings")} />
        )}

        {saveControls}
      </form>

      <RequestTitle tab={tab} path={titlePath} missing={missing} lookup={lookup} />

      <nav className="subtabs" aria-label="Request">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`subtab${s.disabled ? " gsub-off" : ""}`}
            aria-pressed={section === s.id}
            aria-disabled={!!s.disabled || undefined}
            title={s.disabled}
            onClick={() => !s.disabled && setSection(s.id)}
          >
            {s.label}
            {n(s.count)}
          </button>
        ))}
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
          {section === "headers" && <HeadersSection rows={req.headers} levels={levels} onChange={(headers) => set({ headers })} />}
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
              kind="http"
              scripts={req.scripts ?? {}}
              onChange={(scripts) => set({ scripts })}
              phase={phase}
              setPhase={setPhase}
              // the line the last run failed on, while the failing script is this one (not one above)
              mark={tab.scripts?.failed?.src === phase && !tab.scripts.failed.from ? tab.scripts.failed.line : undefined}
              order={<ScriptOrder levels={levels} phase={phase} self="this request" />}
              vars={layers}
            />
          )}
        </fieldset>
      </div>
    </div>,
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

function BodyEditor({ tab }: { tab: RequestTab }) {
  const { layers: varLayers } = useScope(tab.id);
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
          doc={tab.id}
          lang={body.mode === "json" || body.mode === "xml" ? body.mode : undefined}
          onChange={(raw) => set({ raw })}
          vars={varLayers}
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
