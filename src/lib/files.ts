/** Files for import and export: picked with the native dialogs, read and written by the Rust side. */
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import type { Source } from "./formats/common";

export const IMPORT_EXTENSIONS = ["json", "yaml", "yml", "har"];

export const readTextFile = (path: string) => invoke<string>("read_text_file", { path });
/** A `$ref` file of the spec at `spec`: the Rust side refuses it unless it really sits in the spec's folder. */
export const readRefFile = (spec: string, path: string) => invoke<string>("read_ref_file", { spec, path });
export const writeTextFile = (path: string, contents: string) => invoke<void>("write_text_file", { path, contents });
/** The `.bru` and `.json` files of a Bruno collection folder; the Rust side follows no link out of it. */
export const readBrunoFolder = (path: string) => invoke<{ path: string; text: string }[]>("read_bruno_folder", { path });
/** Writes a new folder `name` inside `parent`; refused when one is there and not empty. Returns its path. */
// any folder-target exporter writes through it; the engine command still carries Bruno's name
export const writeNewFolder = (parent: string, name: string, files: { path: string; text: string }[]) => invoke<string>("write_bruno_folder", { parent, name, files });
const isDir = (path: string) => invoke<boolean>("path_is_dir", { path });

export const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** A path with the home folder shortened to `~`, as the review shows a folder. */
const tilde = (path: string) => path.replace(/^\/(Users|home)\/[^/]+(?=\/|$)/, "~");

/** Reads a file into an import source, keeping its path so `$ref` files beside it can be found. A folder is read as a Bruno collection. */
export async function sourceFromPath(path: string): Promise<Source> {
  if (await isDir(path)) return sourceFromFolder(path);
  return { name: baseName(path), path, text: await readTextFile(path) };
}

/** A Bruno collection folder as an import source. */
export async function sourceFromFolder(path: string): Promise<Source> {
  return { name: tilde(path.replace(/[\\/]+$/, "")), path, text: "", files: await readBrunoFolder(path) };
}

/** The native open dialog for one import file; null when cancelled. */
export async function pickImportFile(): Promise<Source | null> {
  const picked = await open({ multiple: false, filters: [{ name: "Postman, OpenAPI, Swagger, HAR, Insomnia, Bruno, Hoppscotch, voidHTTP", extensions: IMPORT_EXTENSIONS }] });
  return typeof picked === "string" ? sourceFromPath(picked) : null;
}

/** The native open dialog for a Bruno collection folder; null when cancelled. */
export async function pickImportFolder(): Promise<Source | null> {
  const picked = await open({ directory: true, multiple: false, title: "Choose a Bruno collection folder" });
  return typeof picked === "string" ? sourceFromFolder(picked) : null;
}

/** The native open dialog for a folder to put an export in; null when cancelled. */
export async function pickFolder(title: string): Promise<string | null> {
  const picked = await open({ directory: true, multiple: false, canCreateDirectories: true, title });
  return typeof picked === "string" ? picked : null;
}

/** The native save dialog; null when cancelled. */
export async function pickSavePath(defaultName: string, ext: string, label: string): Promise<string | null> {
  return save({ defaultPath: defaultName, filters: [{ name: label, extensions: [ext] }] });
}
