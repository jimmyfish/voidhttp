/** Import: what a source is, and how far it gets before the review step. */
import { dropFilePaths, parseDoc, type Analysis, type Any, type FormatId, type ImportFormat, type Source } from "./common";
import type { RefLoader } from "./openapi";
import { commandsFormat } from "./commands";
import { nativeFormat } from "./native";
import { openApiFormat, swaggerFormat } from "./openapi";
import { harFormat } from "./har";
import { postmanEnvFormat, postmanFormat } from "./postman";
import { insomniaFormat } from "./insomnia";
import { brunoFormat } from "./bruno";
import { hoppscotchEnvFormat, hoppscotchFormat } from "./hoppscotch";

export type { Analysis } from "./common";

/**
 * Every format Import reads, in the order a text is tried against them: the first that knows it reads it. Pasted
 * commands are told by the text itself, so they go first; Hoppscotch environments (a name and variables) match the
 * most, so they go last.
 */
const FORMATS: ImportFormat[] = [
  commandsFormat,
  nativeFormat,
  openApiFormat,
  swaggerFormat,
  harFormat,
  postmanFormat,
  postmanEnvFormat,
  insomniaFormat,
  brunoFormat,
  hoppscotchFormat,
  hoppscotchEnvFormat,
];

/** What Import reads, one line per app, as the dialog and the drop overlay list it. `desc` is written like a Note. */
export const READS: { name: string; title: string; desc: string; ext: string; formats: FormatId[] }[] = [
  { name: "Postman", title: "Postman", desc: "Collection v2.0 / v2.1 and environment exports", ext: ".json", formats: ["postman", "postman-env"] },
  { name: "OpenAPI / Swagger", title: "OpenAPI 3 · Swagger 2", desc: "Stoplight, SwaggerHub, Redocly, springdoc, FastAPI", ext: ".json .yaml", formats: ["openapi", "swagger"] },
  { name: "HAR", title: "HAR", desc: "Network capture from Chrome, Safari or Firefox devtools", ext: ".har", formats: ["har"] },
  { name: "Insomnia", title: "Insomnia", desc: "Collection export v4 and v5, environments included", ext: ".json .yaml", formats: ["insomnia"] },
  { name: "Bruno", title: "Bruno", desc: "A collection folder of `.bru` files, or a Bruno JSON export", ext: "folder .json", formats: ["bruno"] },
  { name: "Hoppscotch", title: "Hoppscotch", desc: "Collection and environment exports", ext: ".json", formats: ["hoppscotch", "hoppscotch-env"] },
  { name: "voidHTTP", title: "voidHTTP", desc: "Export from another voidHTTP: gRPC calls, examples, environments", ext: ".json", formats: ["voidhttp"] },
];

const names = READS.map((r) => r.name);
const UNKNOWN = `Not a ${names.slice(0, -1).join(", ")} or ${names[names.length - 1]} file, and no cURL command found.`;

/** What a file or pasted text is, by its content, with the text read as JSON or YAML. */
export function detect(text: string): { format: ImportFormat; doc?: Any } | null {
  let doc: Any;
  for (const f of FORMATS) {
    if (f.byText) {
      if (f.sniff(text)) return { format: f };
      continue;
    }
    // read once, when the first format asks for a document
    doc ??= parseDoc(text) ?? null;
    if (!doc || typeof doc !== "object") return null;
    if (f.sniff(doc)) return { format: f, doc };
  }
  return null;
}

export async function analyze(src: Source, load?: RefLoader): Promise<Analysis> {
  // a folder: the format that reads one (a Bruno collection)
  const folder = FORMATS.find((f) => f.readFolder);
  let res: Analysis;
  if (src.files && folder?.readFolder) {
    res = folder.readFolder(src.name, src.files);
  } else {
    const hit = detect(src.text);
    if (!hit) throw new Error(UNKNOWN);
    res = await hit.format.read(hit.doc, src, load);
  }
  if (res.kind !== "plan") return res;
  // user-pasted commands without a file path or URL are read by the person themselves
  if (res.plan.format === "commands" && !src.path && !src.url) return res;
  const files = dropFilePaths(res.plan.collections);
  const seen = new Set(res.plan.notes.map((n) => n.text));
  const extra = files.notes.filter((n) => !seen.has(n.text));
  if (!extra.length && files.collections === res.plan.collections) return res;
  return { kind: "plan", plan: { ...res.plan, collections: files.collections, notes: [...extra, ...res.plan.notes] } };
}
