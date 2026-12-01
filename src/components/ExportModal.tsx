import "./ExportModal.css";
import { useState, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { envOf, useStore } from "../store";
import type { Environment, RequestNode } from "../types";
import { TriangleAlert, X, ico } from "./Icon";
import { blankHarEnv, blankValues, fileStem, requestsOf } from "../lib/formats/common";
import { exportOpenApi } from "../lib/formats/openapiExport";
import { exportNative } from "../lib/formats/native";
import { exportPostman, exportPostmanEnv } from "../lib/formats/postman";
import { exportHar } from "../lib/formats/har";
import { exportInsomnia, insomniaLeavesOut } from "../lib/formats/insomnia";
import { brunoLeavesOut, exportBruno } from "../lib/formats/bruno";
import { baseName, pickFolder, pickSavePath, writeBrunoFolder, writeTextFile } from "../lib/files";
import { buildScope } from "../lib/vars";
import { flattenInherited } from "../lib/inherit";

type Format = "void" | "postman" | "insomnia" | "bruno" | "openapi" | "har";
type Envs = "none" | "active" | "all";

/** Six shorter cards in two columns. Bruno is written as a folder, so it has no extension. */
const FORMATS: { id: Format; title: string; desc: ReactNode; ext: string; suffix: string; label: string }[] = [
  {
    id: "void",
    title: "voidHTTP",
    desc: "Everything, nothing lost. For backups and other voidHTTP users.",
    ext: "json",
    suffix: ".voidhttp.json",
    label: "voidHTTP export",
  },
  {
    id: "postman",
    title: "Postman v2.1",
    desc: "Opens in Postman, Apidog, Hoppscotch and most other clients.",
    ext: "json",
    suffix: ".postman_collection.json",
    label: "Postman collection",
  },
  {
    id: "insomnia",
    title: "Insomnia",
    desc: "A v5 collection with its environments, for Insomnia 10 and later.",
    ext: "yaml",
    suffix: ".insomnia.yaml",
    label: "Insomnia collection",
  },
  {
    id: "bruno",
    title: "Bruno",
    desc: (
      <>
        A collection folder of <code>.bru</code> files. Open it in Bruno.
      </>
    ),
    ext: "",
    suffix: "/ (a new folder)",
    label: "Bruno collection",
  },
  {
    id: "openapi",
    title: "OpenAPI 3.0",
    desc: "A spec for Swagger UI, Redoc and code generators.",
    ext: "yaml",
    suffix: ".openapi.yaml",
    label: "OpenAPI spec",
  },
  {
    id: "har",
    title: "HAR",
    desc: "Each request with its latest example as the response.",
    ext: "har",
    suffix: ".har",
    label: "HTTP Archive",
  },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const KINDS: [string, string][] = [
  ["GRPC", "gRPC call"],
  ["WS", "WebSocket"],
  ["SIO", "Socket.IO request"],
  ["KAFKA", "Kafka request"],
  ["MQTT", "MQTT request"],
  ["PUBSUB", "Pub/Sub request"],
];

/** "1 gRPC call (Get balance)", "2 gRPC calls and 1 WebSocket": what a format leaves out. */
function leftLabel(list: RequestNode[]): ReactNode {
  const known = new Set(KINDS.map(([m]) => m));
  const parts = KINDS.map(([m, one]) => {
    const n = list.filter((r) => r.method === m).length;
    return n ? plural(n, one) : "";
  });
  const odd = list.filter((r) => !known.has(r.method)).length;
  if (odd) parts.push(`${plural(odd, "request")} with a method Bruno lacks`);
  const kept = parts.filter(Boolean);
  const text = kept.length > 1 ? `${kept.slice(0, -1).join(", ")} and ${kept[kept.length - 1]}` : kept.join("");
  return list.length === 1 ? (
    <>
      {text} (<b>{list[0].name}</b>)
    </>
  ) : (
    text
  );
}

export function ExportModal({ collectionId, onClose }: { collectionId: string; onClose: () => void }) {
  const s = useStore.getState();
  const collection = s.collections.find((c) => c.id === collectionId);
  // the picked environment, one of the project's or one every project shares
  const active = envOf(s, s.activeEnvironmentId);
  const [format, setFormat] = useState<Format>("void");
  const [envs, setEnvs] = useState<Envs>(active ? "active" : "none");
  const [keep, setKeep] = useState(false);
  const [examples, setExamples] = useState(true);
  const [as, setAs] = useState<"yaml" | "json">("yaml");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!collection) return null;
  const reqs = requestsOf(collection.children);
  // what each format has no place for
  const leftOut = reqs.filter((r) =>
    format === "insomnia" ? insomniaLeavesOut(r.method) : format === "bruno" ? brunoLeavesOut(r.method) : format !== "void" && KINDS.some(([m]) => m === r.method),
  );
  const left = leftOut.length;
  const grpcCalls = reqs.filter((r) => r.method === "GRPC");
  const exampleCount = reqs.reduce((n, r) => n + (r.examples?.length ?? 0), 0);
  // a folder's or the collection's scripts count: export puts them in front of each request's own
  const scripted = requestsOf(flattenInherited(collection).children).some((r) => r.scripts?.pre?.trim() || r.scripts?.post?.trim());
  // Insomnia and Bruno files get no saved responses from here
  const noExamples = format === "insomnia" || format === "bruno";
  const found = FORMATS.find((f) => f.id === format)!;
  // OpenAPI is written as YAML or JSON
  const fmt = format === "openapi" ? { ...found, ext: as, suffix: `.openapi.${as}` } : found;
  const stem = fileStem(collection.name);
  const fileName = stem + fmt.suffix;
  const chosenEnvs: Environment[] = envs === "all" ? s.environments : envs === "active" && active ? [active] : [];

  const run = async () => {
    setError("");
    // Bruno: a new folder inside the one picked; the rest: one file
    const path = format === "bruno" ? await pickFolder("Choose where the Bruno folder goes") : await pickSavePath(fileName, fmt.ext, fmt.label);
    if (!path) return;
    setBusy(true);
    try {
      const strip = (nodes: typeof collection.children): typeof collection.children =>
        nodes.map((n) => (n.type === "folder" ? { ...n, children: strip(n.children) } : { ...n, examples: examples ? n.examples : undefined }));
      const base = { ...collection, children: strip(collection.children) };
      const kept = keep ? { collection: base, environments: chosenEnvs } : blankValues(base, chosenEnvs, s.environments.map((e) => e.variables)) /* every environment: any of them may link a secret-named variable to a collection value */;
      // only voidHTTP's own file keeps folder and collection settings as such; the rest get them on each request
      // Bruno has assert lines of its own: the Assert tab's rows go there rather than into the script
      const safe = format === "void" ? kept : { ...kept, collection: flattenInherited(kept.collection, { keepAssertions: format === "bruno" }) };
      const written: string[] = [baseName(path)];
      let extra = "";
      if (format === "void") {
        await writeTextFile(path, exportNative([safe.collection], safe.environments));
      } else if (format === "insomnia") {
        await writeTextFile(path, exportInsomnia(safe.collection, safe.environments, { examples }));
      } else if (format === "bruno") {
        await writeBrunoFolder(path, stem, exportBruno(safe.collection, safe.environments));
        written[0] = `${stem}/`;
      } else if (format === "postman") {
        await writeTextFile(path, exportPostman(safe.collection, { examples }));
        // Postman keeps environments in files of their own: written beside the collection
        const dir = path.slice(0, path.length - baseName(path).length);
        for (const e of safe.environments) {
          const p = `${dir}${fileStem(e.name)}.postman_environment.json`;
          await writeTextFile(p, exportPostmanEnv(e));
          written.push(baseName(p));
        }
      } else if (format === "openapi") {
        // Blank: credentials emptied, addresses kept, since each environment's address becomes a server
        const envs = keep ? chosenEnvs : chosenEnvs.map((e) => ({ ...e, variables: blankHarEnv(base, e.variables) }));
        const out = exportOpenApi(safe.collection, envs, { as });
        await writeTextFile(path, out.text);
        if (out.merged) extra = ` · ${plural(out.merged, "request")} shared a method and path with another and became extra examples`;
      } else {
        // variables are filled in: the active environment over the collection's own; Blank empties only secret-looking ones
        // and the ones a request uses as a credential, since an address cannot be filled in from an empty value
        const scope = buildScope(safe.collection.variables, keep ? active?.variables : blankHarEnv(base, active?.variables ?? []));
        await writeTextFile(path, exportHar(safe.collection, scope, await getVersion().catch(() => "")).text);
      }
      s.notify(`Exported “${collection.name}” to ${written.join(", ")}${extra}`);
      onClose();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog xf" role="dialog" aria-modal="true" aria-labelledby="xf-exp">
        <div className="xf-head">
          <h3 id="xf-exp">Export {collection.name}</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X {...ico} />
          </button>
        </div>
        <div className="xf-body">
          <div className="xf-fmts xf-fmts--2" role="radiogroup" aria-label="Format">
            {FORMATS.map((f) => (
              <label key={f.id} className="xf-fmt">
                <input type="radio" name="xf-fmt" value={f.id} checked={format === f.id} onChange={() => setFormat(f.id)} />
                <b>{f.title}</b>
                <span className="desc">{f.desc}</span>
                <code>{f.id === "openapi" ? `.${as}` : f.id === "bruno" ? "folder" : `.${f.ext}`}</code>
              </label>
            ))}
          </div>
          {format === "insomnia" && (scripted || grpcCalls.length > 0 || left > 0) && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>
                {scripted && (
                  <>
                    Scripts go along as <code>insomnia.*</code>.{" "}
                  </>
                )}
                {grpcCalls.length === 1 && (
                  <>
                    The gRPC call (<b>{grpcCalls[0].name}</b>) goes along too: Insomnia reads its methods by reflection, or from a <code>.proto</code> you add there.{" "}
                  </>
                )}
                {grpcCalls.length > 1 && (
                  <>
                    The {grpcCalls.length} gRPC calls go along too: Insomnia reads their methods by reflection, or from a <code>.proto</code> you add there.{" "}
                  </>
                )}
                {left > 0 && (
                  <>
                    {leftLabel(leftOut)} can't be written to Insomnia and {left === 1 ? "is" : "are"} left out.
                  </>
                )}
              </span>
            </div>
          )}
          {format === "bruno" && (scripted || left > 0) && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>
                {left > 0 && (
                  <>
                    {leftLabel(leftOut)} can't be written to <code>.bru</code> files and {left === 1 ? "is" : "are"} left out.{" "}
                  </>
                )}
                {scripted && (
                  <>
                    Scripts are rewritten from <code>pm</code> to <code>bru</code>; lines with no match are commented out.
                  </>
                )}
              </span>
            </div>
          )}
          {(format === "postman" || format === "har" || format === "openapi") && left > 0 && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>
                {leftLabel(leftOut)} {format === "openapi" ? "can't be described in OpenAPI" : `can't be written to ${format === "har" ? "HAR" : "Postman v2.1"}`} and {left === 1 ? "is" : "are"} left out.
                {format === "openapi" && scripted && " Scripts are not part of a spec."}
                {format === "har" && active && ` Variables are filled in from ${active.name}.`}
              </span>
            </div>
          )}
          {format === "openapi" && !left && scripted && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>Scripts are not part of a spec and are left out.</span>
            </div>
          )}
          {format === "har" && !left && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>Environments are not part of HAR: variables are filled in from {active ? active.name : "the collection"}.</span>
            </div>
          )}
          <div className="set-list xf-opts xf-opts-full">
            {format === "openapi" && (
              <div className="set-item">
                <div className="set-text">
                  <span className="set-label">Written as</span>
                  <span className="desc">Both open in every OpenAPI tool</span>
                </div>
                <div className="seg" role="group" aria-label="Written as">
                  <button type="button" aria-pressed={as === "yaml"} onClick={() => setAs("yaml")}>
                    YAML
                  </button>
                  <button type="button" aria-pressed={as === "json"} onClick={() => setAs("json")}>
                    JSON
                  </button>
                </div>
              </div>
            )}
            {format !== "har" && (
              <div className="set-item">
                <div className="set-text">
                  <span className="set-label">{format === "openapi" ? "Servers" : "Environments"}</span>
                  <span className="desc">
                    {format === "openapi" ? (
                      <>
                        The address in front of each path, filled in from each one, becomes a server
                      </>
                    ) : format === "postman" ? (
                      "Written as files beside the collection"
                    ) : format === "insomnia" ? (
                      "Written into the same file as sub environments"
                    ) : format === "bruno" ? (
                      <>
                        Written to <code>environments/</code> in the folder
                      </>
                    ) : (
                      "Collection variables always go along"
                    )}
                  </span>
                </div>
                <div className="seg" role="group" aria-label="Environments">
                  <button type="button" aria-pressed={envs === "none"} onClick={() => setEnvs("none")}>
                    None
                  </button>
                  {active && (
                    <button type="button" aria-pressed={envs === "active"} onClick={() => setEnvs("active")}>
                      {active.name}
                    </button>
                  )}
                  {s.environments.length > (active ? 1 : 0) && (
                    <button type="button" aria-pressed={envs === "all"} onClick={() => setEnvs("all")}>
                      All {s.environments.length}
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="set-item">
              <div className="set-text">
                <span className="set-label">Variable values</span>
                <span className="desc">{keep ? "Values go along as they are" : format === "openapi" ? "Credentials are emptied, addresses are kept" : "Names are kept, values are emptied"}</span>
              </div>
              <div className="seg" role="group" aria-label="Variable values">
                <button type="button" aria-pressed={!keep} onClick={() => setKeep(false)}>
                  Blank
                </button>
                <button type="button" aria-pressed={keep} onClick={() => setKeep(true)}>
                  Keep
                </button>
              </div>
            </div>
            <div className="set-item">
              <div className="set-text">
                <label className="set-label" htmlFor="xf-exx">
                  Saved examples
                </label>
                <span className="desc">
                  {!exampleCount
                    ? "None saved in this collection"
                    : format === "insomnia"
                      ? "Not part of an Insomnia collection"
                      : format === "bruno"
                        ? "Not written to .bru files"
                        : format === "openapi"
                      ? `${plural(exampleCount, "example")}, written as responses by status code`
                      : `${plural(exampleCount, "example")}, already masked when saved`}
                </span>
              </div>
              <input id="xf-exx" type="checkbox" className="switch" checked={examples && !noExamples} disabled={!exampleCount || noExamples} onChange={(e) => setExamples(e.target.checked)} />
            </div>
          </div>
          {format === "openapi" && (
            <p className="xf-hint">
              Folder paths become tags. <code>{"{{customerId}}"}</code> and <code>:id</code> in a path become <code>{"{customerId}"}</code> parameters. Bodies get a schema read from their JSON. Auth becomes a security scheme.
            </p>
          )}
          {keep && (
            <div className="xf-warn">
              <TriangleAlert {...ico} />
              <span>Values can hold tokens and passwords. Share this file only with people who may see them.</span>
            </div>
          )}
          {error && (
            <p className="xf-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="xf-foot">
          <span className="note">
            <code>{fileName}</code>
          </span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" disabled={busy} aria-busy={busy} onClick={run}>
            {format === "bruno" ? "Choose folder…" : "Export…"}
          </button>
        </div>
      </div>
    </div>
  );
}
