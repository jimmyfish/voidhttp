import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import type { HttpResponse } from "../types";
import { baseName } from "./files";
import { COPY } from "./platform";

/** What the save needs from the app's toast: the caller passes the store's, so this file stays off the store. */
export interface SaveToast {
  notify(msg: string, action?: { label: string; run: () => void; icon?: "undo" | "reveal" }): void;
  /** hides the toast, e.g. before Finder takes the focus */
  clear(): void;
}

/** The usual extension for a Content-Type; anything unknown is saved as .bin. */
const EXT: [RegExp, string][] = [
  [/^application\/(.+\+)?json$/, "json"],
  [/^application\/(.+\+)?xml$|^text\/xml$/, "xml"],
  [/^text\/html$/, "html"],
  [/^text\/csv$/, "csv"],
  [/^text\/plain$/, "txt"],
  [/^text\/css$/, "css"],
  [/^(text|application)\/javascript$/, "js"],
  [/^(application|text)\/(x-)?yaml$/, "yaml"],
  [/^application\/pdf$/, "pdf"],
  [/^application\/zip$/, "zip"],
  [/^application\/gzip$/, "gz"],
  [/^image\/png$/, "png"],
  [/^image\/jpeg$/, "jpg"],
  [/^image\/gif$/, "gif"],
  [/^image\/webp$/, "webp"],
  [/^image\/svg\+xml$/, "svg"],
  [/^image\/x-icon$|^image\/vnd\.microsoft\.icon$/, "ico"],
  [/^audio\/mpeg$/, "mp3"],
  [/^video\/mp4$/, "mp4"],
  [/^application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet$/, "xlsx"],
  [/^application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document$/, "docx"],
];

const header = (res: HttpResponse, name: string) => res.headers.find((h) => h.key.toLowerCase() === name)?.value ?? "";

/** Characters a file name can't hold, and leading dots (no hidden files, no `..`). */
const clean = (s: string) => s.replace(/[/\\:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").trim().slice(0, 120);

/** `filename*=UTF-8''…` wins over `filename="…"`, as browsers do. */
function dispositionName(value: string): string {
  const star = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(value);
  if (star) {
    try {
      return decodeURIComponent(star[2].trim().replace(/^"|"$/g, ""));
    } catch {
      // a broken encoding: try the plain one
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(value);
  return plain ? (plain[2] ?? plain[1]).trim() : "";
}

/**
 * The name the save panel starts with: the server's Content-Disposition name, else the last part of the URL path,
 * given the Content-Type's extension when it has none, else `response.<ext>`.
 */
export function responseFileName(res: HttpResponse): string {
  const fromServer = clean(baseName(dispositionName(header(res, "content-disposition"))));
  if (fromServer) return fromServer;
  const mime = header(res, "content-type").split(";")[0].trim().toLowerCase();
  const ext = EXT.find(([re]) => re.test(mime))?.[1] ?? (res.bodyEncoding === "utf8" && mime.startsWith("text/") ? "txt" : "bin");
  let last = "";
  try {
    const segs = new URL(res.url).pathname.split("/").filter(Boolean);
    last = clean(decodeURIComponent(segs[segs.length - 1] ?? ""));
  } catch {
    // not a URL we can read: fall back to response.<ext>
  }
  if (!last) return `response.${ext}`;
  return /\.[a-z0-9]{1,8}$/i.test(last) ? last : `${last}.${ext}`;
}

/** Save panel, then the body as it came (not the Pretty view). A toast offers Show in Finder. */
export async function saveResponseToFile(res: HttpResponse, toast: SaveToast): Promise<void> {
  const path = await save({ defaultPath: responseFileName(res), canCreateDirectories: true });
  if (!path) return;
  try {
    await invoke("write_response_file", { path, body: res.body, encoding: res.bodyEncoding });
    toast.notify(`Saved ${baseName(path)}`, {
      label: COPY.reveal,
      icon: "reveal",
      run: () => {
        toast.clear();
        revealItemInDir(path).catch((e) => toast.notify(`Couldn't open ${COPY.fileManager}: ${e}`));
      },
    });
  } catch (e) {
    toast.notify(`Couldn't save the response: ${e}`);
  }
}
