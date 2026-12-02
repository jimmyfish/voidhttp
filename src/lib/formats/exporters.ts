/**
 * Export: each format the Export dialog writes, with what it leaves out, what the dialog warns about, and how the
 * files are made. The dialog only picks where they go and writes them (src/components/ExportModal.tsx).
 */
import type { Collection, Environment, RequestNode, TreeNode } from "../../types";
import { buildScope } from "../vars";
import { flattenInherited } from "../inherit";
import { plural } from "../text";
import { fileStem, requestsOf } from "./common";
import { blankHarEnv, blankValues } from "./scrub";
import { exportNative } from "./native";
import { exportPostman, exportPostmanEnv } from "./postman";
import { exportInsomnia, insomniaLeavesOut } from "./insomnia";
import { brunoLeavesOut, exportBruno } from "./brunoExport";
import { exportOpenApi } from "./openapiExport";
import { exportHar } from "./har";

export type ExportId = "void" | "postman" | "insomnia" | "bruno" | "openapi" | "har";

/** Text with `code` spans and bold names, kept apart from the words, so a request's name is never read as markup. */
export type Rich = (string | { code: string } | { b: string })[];

/** OpenAPI is written as YAML or JSON; the other formats have one way. */
export type SpecAs = "yaml" | "json";

/** The collection about to go out, as the dialog shows it. */
export interface ExportView {
  collection: Collection;
  requests: RequestNode[];
  /** the picked environment, one of the project's or one every project shares */
  active?: Environment;
  /** some request has a script, its own or one from a folder or the collection */
  scripted: boolean;
  exampleCount: number;
}

export function exportView(collection: Collection, active: Environment | undefined): ExportView {
  const requests = requestsOf(collection.children);
  return {
    collection,
    requests,
    active,
    // a folder's or the collection's scripts count: export puts them in front of each request's own
    scripted: requestsOf(flattenInherited(collection).children).some((r) => r.scripts?.pre?.trim() || r.scripts?.post?.trim()),
    exampleCount: requests.reduce((n, r) => n + (r.examples?.length ?? 0), 0),
  };
}

/** What the person picked in the dialog. */
export interface ExportInput {
  collection: Collection;
  /** the environments that go along */
  environments: Environment[];
  /** every environment: any of them may link a secret-named variable to a collection value */
  allEnvironments: Environment[];
  active?: Environment;
  /** values go as they are; otherwise "Blank" */
  keep: boolean;
  examples: boolean;
  as: SpecAs;
  /** the name of the file picked; a folder target ignores it */
  fileName: string;
  /** for HAR's `creator`; asked only by the format that needs it */
  appVersion: () => Promise<string>;
}

/** The collection as a format gets it: examples as picked, values blanked or kept, inherited settings as the format wants them. */
interface Prepared {
  collection: Collection;
  environments: Environment[];
  /** before blanking and flattening: "Blank" for OpenAPI and HAR reads credentials from it */
  base: Collection;
  input: ExportInput;
}

export interface ExportResult {
  /**
   * The files, by path: for a file target, beside the picked file, the picked one first; for a folder target,
   * inside the new folder.
   */
  files: { path: string; text: string }[];
  /** said after the file names when done */
  extra?: string;
}

export interface Exporter {
  id: ExportId;
  title: string;
  desc: Rich;
  /** the save dialog's filter name */
  label: string;
  /** one file, or a new folder inside the folder picked */
  target: "file" | "folder";
  /** the folder picker's title, for a folder target */
  pick?: string;
  /** written as YAML or JSON, as the person picks */
  either?: true;
  ext(as: SpecAs): string;
  /** the end of the suggested file name */
  suffix(as: SpecAs): string;
  /** saved examples can go along */
  examples: boolean;
  /** with examples, what becomes of them; without, why they stay behind */
  examplesNote: string;
  /** the Environments row (OpenAPI's are servers); none when the format fills variables in */
  envs: { label: string; desc: Rich } | null;
  /** what "Blank" does to values */
  blank: string;
  /** a line under the options */
  hint?: Rich;
  /** requests this format has no place for */
  leavesOut(method: string): boolean;
  /** one box each; `left` are the requests it leaves out */
  warnings(v: ExportView, left: RequestNode[]): Rich[];
  /** folder and collection settings written into each request (all but voidHTTP's own file); Bruno keeps Assert tab rows, having assert lines of its own */
  flatten: false | { keepAssertions: boolean };
  run(p: Prepared): ExportResult | Promise<ExportResult>;
}

/** Calls only voidHTTP can make. */
const KINDS: [string, string][] = [
  ["GRPC", "gRPC call"],
  ["WS", "WebSocket"],
  ["SIO", "Socket.IO request"],
  ["KAFKA", "Kafka request"],
  ["MQTT", "MQTT request"],
  ["PUBSUB", "Pub/Sub request"],
];

const onlyHttp = (method: string) => KINDS.some(([m]) => m === method);

/** "1 gRPC call (Get balance)", "2 gRPC calls and 1 WebSocket": what a format leaves out; `app` names the one a method is missing from. */
function leftLabel(list: RequestNode[], app: string): Rich {
  const known = new Set(KINDS.map(([m]) => m));
  const parts = KINDS.map(([m, one]) => {
    const n = list.filter((r) => r.method === m).length;
    return n ? plural(n, one) : "";
  });
  const odd = list.filter((r) => !known.has(r.method)).length;
  if (odd) parts.push(`${plural(odd, "request")} with a method ${app} lacks`);
  const kept = parts.filter(Boolean);
  const text = kept.length > 1 ? `${kept.slice(0, -1).join(", ")} and ${kept[kept.length - 1]}` : kept.join("");
  return list.length === 1 ? [`${text} (`, { b: list[0].name }, ")"] : [text];
}

const isAre = (list: unknown[]) => (list.length === 1 ? "is" : "are");

const one = (path: string, text: string): ExportResult => ({ files: [{ path, text }] });

/** The dialog's six cards, two columns, in this order. Bruno is written as a folder, so it has no extension. */
export const EXPORTERS: Exporter[] = [
  {
    id: "void",
    title: "voidHTTP",
    desc: ["Everything, nothing lost. For backups and other voidHTTP users."],
    label: "voidHTTP export",
    target: "file",
    ext: () => "json",
    suffix: () => ".voidhttp.json",
    examples: true,
    examplesNote: "already masked when saved",
    envs: { label: "Environments", desc: ["Collection variables always go along"] },
    blank: "Names are kept, values are emptied",
    leavesOut: () => false,
    warnings: () => [],
    // only voidHTTP's own file keeps folder and collection settings as such
    flatten: false,
    run: ({ collection, environments, input }) => one(input.fileName, exportNative([collection], environments)),
  },
  {
    id: "postman",
    title: "Postman v2.1",
    desc: ["Opens in Postman, Apidog, Hoppscotch and most other clients."],
    label: "Postman collection",
    target: "file",
    ext: () => "json",
    suffix: () => ".postman_collection.json",
    examples: true,
    examplesNote: "already masked when saved",
    envs: { label: "Environments", desc: ["Written as files beside the collection"] },
    blank: "Names are kept, values are emptied",
    leavesOut: onlyHttp,
    warnings: (_, left) => (left.length ? [[...leftLabel(left, "Postman v2.1"), ` can't be written to Postman v2.1 and ${isAre(left)} left out.`]] : []),
    flatten: { keepAssertions: false },
    run: ({ collection, environments, input }) => ({
      files: [
        { path: input.fileName, text: exportPostman(collection, { examples: input.examples }) },
        // Postman keeps environments in files of their own: written beside the collection
        ...environments.map((e) => ({ path: `${fileStem(e.name)}.postman_environment.json`, text: exportPostmanEnv(e) })),
      ],
    }),
  },
  {
    id: "insomnia",
    title: "Insomnia",
    desc: ["A v5 collection with its environments, for Insomnia 10 and later."],
    label: "Insomnia collection",
    target: "file",
    ext: () => "yaml",
    suffix: () => ".insomnia.yaml",
    // Insomnia and Bruno files get no saved responses from here
    examples: false,
    examplesNote: "Not part of an Insomnia collection",
    envs: { label: "Environments", desc: ["Written into the same file as sub environments"] },
    blank: "Names are kept, values are emptied",
    leavesOut: insomniaLeavesOut,
    warnings: ({ scripted, requests }, left) => {
      const grpc = requests.filter((r) => r.method === "GRPC");
      if (!scripted && !grpc.length && !left.length) return [];
      return [
        [
          ...(scripted ? ["Scripts go along as ", { code: "insomnia.*" }, ". "] : []),
          ...(grpc.length === 1 ? ["The gRPC call (", { b: grpc[0].name }, ") goes along too: Insomnia reads its methods by reflection, or from a ", { code: ".proto" }, " you add there. "] : []),
          ...(grpc.length > 1 ? [`The ${grpc.length} gRPC calls go along too: Insomnia reads their methods by reflection, or from a `, { code: ".proto" }, " you add there. "] : []),
          ...(left.length ? [...leftLabel(left, "Insomnia"), ` can't be written to Insomnia and ${isAre(left)} left out.`] : []),
        ],
      ];
    },
    flatten: { keepAssertions: false },
    run: ({ collection, environments, input }) => one(input.fileName, exportInsomnia(collection, environments)),
  },
  {
    id: "bruno",
    title: "Bruno",
    desc: ["A collection folder of ", { code: ".bru" }, " files. Open it in Bruno."],
    label: "Bruno collection",
    target: "folder",
    pick: "Choose where the Bruno folder goes",
    ext: () => "",
    suffix: () => "/ (a new folder)",
    examples: false,
    examplesNote: "Not written to .bru files",
    envs: { label: "Environments", desc: ["Written to ", { code: "environments/" }, " in the folder"] },
    blank: "Names are kept, values are emptied",
    leavesOut: brunoLeavesOut,
    warnings: ({ scripted }, left) => {
      if (!scripted && !left.length) return [];
      return [
        [
          ...(left.length ? [...leftLabel(left, "Bruno"), " can't be written to ", { code: ".bru" }, ` files and ${isAre(left)} left out. `] : []),
          ...(scripted ? ["Scripts are rewritten from ", { code: "pm" }, " to ", { code: "bru" }, "; lines with no match are commented out."] : []),
        ],
      ];
    },
    // Bruno has assert lines of its own: the Assert tab's rows go there rather than into the script
    flatten: { keepAssertions: true },
    run: ({ collection, environments }) => ({ files: exportBruno(collection, environments) }),
  },
  {
    id: "openapi",
    title: "OpenAPI 3.0",
    desc: ["A spec for Swagger UI, Redoc and code generators."],
    label: "OpenAPI spec",
    target: "file",
    either: true,
    ext: (as) => as,
    suffix: (as) => `.openapi.${as}`,
    examples: true,
    examplesNote: "written as responses by status code",
    envs: { label: "Servers", desc: ["The address in front of each path, filled in from each one, becomes a server"] },
    blank: "Credentials are emptied, addresses are kept",
    hint: [
      "Folder paths become tags. ",
      { code: "{{customerId}}" },
      " and ",
      { code: ":id" },
      " in a path become ",
      { code: "{customerId}" },
      " parameters. Bodies get a schema read from their JSON. Auth becomes a security scheme.",
    ],
    leavesOut: onlyHttp,
    warnings: ({ scripted }, left) =>
      left.length
        ? [[...leftLabel(left, "OpenAPI"), ` can't be described in OpenAPI and ${isAre(left)} left out.`, ...(scripted ? [" Scripts are not part of a spec."] : [])]]
        : scripted
          ? [["Scripts are not part of a spec and are left out."]]
          : [],
    flatten: { keepAssertions: false },
    run: ({ collection, base, input }) => {
      // Blank: credentials emptied, addresses kept, since each environment's address becomes a server
      const envs = input.keep ? input.environments : input.environments.map((e) => ({ ...e, variables: blankHarEnv(base, e.variables) }));
      const out = exportOpenApi(collection, envs, { as: input.as });
      return { ...one(input.fileName, out.text), ...(out.merged ? { extra: ` · ${plural(out.merged, "request")} shared a method and path with another and became extra examples` } : {}) };
    },
  },
  {
    id: "har",
    title: "HAR",
    desc: ["Each request with its latest example as the response."],
    label: "HTTP Archive",
    target: "file",
    ext: () => "har",
    suffix: () => ".har",
    examples: true,
    examplesNote: "already masked when saved",
    envs: null,
    blank: "Names are kept, values are emptied",
    leavesOut: onlyHttp,
    warnings: ({ active }, left) =>
      left.length
        ? [[...leftLabel(left, "HAR"), ` can't be written to HAR and ${isAre(left)} left out.`, ...(active ? [` Variables are filled in from ${active.name}.`] : [])]]
        : [[`Environments are not part of HAR: variables are filled in from ${active ? active.name : "the collection"}.`]],
    flatten: { keepAssertions: false },
    run: async ({ collection, base, input }) => {
      // variables are filled in: the active environment over the collection's own; Blank empties only secret-looking ones
      // and the ones a request uses as a credential, since an address cannot be filled in from an empty value
      const scope = buildScope(collection.variables, input.keep ? input.active?.variables : blankHarEnv(base, input.active?.variables ?? []));
      return one(input.fileName, exportHar(collection, scope, await input.appVersion()).text);
    },
  },
];

/** Examples as picked, values blanked or kept, then the format's own files. */
export async function runExport(e: Exporter, input: ExportInput): Promise<ExportResult> {
  const strip = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => (n.type === "folder" ? { ...n, children: strip(n.children) } : { ...n, examples: input.examples ? n.examples : undefined }));
  const base = { ...input.collection, children: strip(input.collection.children) };
  const kept = input.keep
    ? { collection: base, environments: input.environments }
    : blankValues(
        base,
        input.environments,
        // every environment: any of them may link a secret-named variable to a collection value
        input.allEnvironments.map((x) => x.variables),
      );
  const collection = e.flatten ? flattenInherited(kept.collection, e.flatten) : kept.collection;
  return e.run({ collection, environments: kept.environments, base, input });
}
