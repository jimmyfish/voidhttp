/** Import: what a source is, and how far it gets before the review step. */
import { detect, dropFilePaths, type ImportPlan, type Source } from "./common";
import { importPostman, importPostmanEnv } from "./postman";
import { loadOpenApi, type LoadedSpec, type RefLoader } from "./openapi";
import { readHar, type HarFile } from "./har";
import { importNative } from "./native";
import { importCommands } from "./commands";
import { importInsomnia } from "./insomnia";
import { importBrunoFolder, importBrunoJson } from "./bruno";
import { importHoppscotch, importHoppscotchEnv } from "./hoppscotch";

export type Analysis =
  /** a finished plan: Postman, Insomnia, Bruno, Hoppscotch, voidHTTP, pasted commands */
  | { kind: "plan"; plan: ImportPlan }
  /** a spec to build with options (folders from tags or paths) */
  | { kind: "openapi"; spec: LoadedSpec }
  /** captured calls to pick from */
  | { kind: "har"; har: HarFile };

export async function analyze(src: Source, load?: RefLoader): Promise<Analysis> {
  // a folder: a Bruno collection
  if (src.files) return { kind: "plan", plan: importBrunoFolder(src.name, src.files) };
  const hit = detect(src.text);
  if (!hit) throw new Error("Not a Postman, OpenAPI / Swagger, HAR, Insomnia, Bruno, Hoppscotch or voidHTTP file, and no cURL command found.");
  switch (hit.format) {
    case "postman":
      return { kind: "plan", plan: importPostman(hit.doc) };
    case "postman-env":
      return { kind: "plan", plan: importPostmanEnv(hit.doc) };
    case "voidhttp":
      return { kind: "plan", plan: importNative(hit.doc) };
    case "commands": {
      const plan = importCommands(src.text);
      // pasted commands are read by the person; a file or URL is not, so its `-F field=@path` files are dropped
      if (!src.path && !src.url) return { kind: "plan", plan };
      const files = dropFilePaths(plan.collections);
      return { kind: "plan", plan: { ...plan, collections: files.collections, notes: [...files.notes, ...plan.notes] } };
    }
    case "openapi":
    case "swagger":
      return { kind: "openapi", spec: await loadOpenApi(hit.doc, src, load) };
    case "har":
      return { kind: "har", har: readHar(hit.doc) };
    case "insomnia":
      return { kind: "plan", plan: importInsomnia(hit.doc) };
    case "bruno":
      return { kind: "plan", plan: importBrunoJson(hit.doc) };
    case "hoppscotch":
      return { kind: "plan", plan: importHoppscotch(hit.doc) };
    case "hoppscotch-env":
      return { kind: "plan", plan: importHoppscotchEnv(hit.doc) };
  }
}
