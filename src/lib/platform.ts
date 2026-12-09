// The OS the app runs on, and the small differences that follow from it: the shortcut modifier
// (⌘ on macOS, Ctrl on Windows and Linux), how a shortcut is written, path separators, and the
// words that name the OS's own things (Finder, the Keychain). Same shape as ypacapy's.

export type Os = "mac" | "windows" | "linux";

/** The OS from a user agent string: Mac → mac, Windows → windows, anything else → linux. */
export function detectOs(ua: string): Os {
  if (/Mac/.test(ua)) return "mac";
  if (/Windows/.test(ua)) return "windows";
  return "linux";
}

export const OS: Os = detectOs(typeof navigator === "undefined" ? "" : navigator.userAgent);
export const isMac: boolean = OS === "mac";

/** The primary shortcut modifier: ⌘ on macOS, Ctrl on Windows/Linux. */
export function isMod(e: { metaKey: boolean; ctrlKey: boolean }, os: Os = OS): boolean {
  return os === "mac" ? e.metaKey : e.ctrlKey;
}

/** The other one, for handlers that reject it: Ctrl on macOS, Meta (Win/Super) elsewhere. */
export function isOtherMod(e: { metaKey: boolean; ctrlKey: boolean }, os: Os = OS): boolean {
  return os === "mac" ? e.ctrlKey : e.metaKey;
}

const MODS: Record<string, "Ctrl" | "Alt" | "Shift"> = { "⌘": "Ctrl", "⌃": "Ctrl", "⌥": "Alt", "⇧": "Shift" };
const KEYS: Record<string, string> = { "↵": "Enter", "⌫": "Backspace", "⌦": "Delete", "⎋": "Esc" };
const ORDER = ["Ctrl", "Alt", "Shift"] as const;

/**
 * A macOS shortcut ("⇧⌘↵") as parts for <kbd> rendering. macOS: one part per glyph.
 * Elsewhere: ["Ctrl", "Shift", "Enter"]; ⌘ and ⌃ both become Ctrl. A word key ("Tab", "Space", "F7")
 * stays one part.
 */
export function keyParts(glyphs: string, os: Os = OS): string[] {
  const chars = [...glyphs];
  if (os === "mac") return chars;
  const mods = new Set<string>();
  const keys: string[] = [];
  let word = "";
  for (const c of chars) {
    if (MODS[c]) mods.add(MODS[c]);
    else if (KEYS[c]) keys.push(KEYS[c]);
    else word += c;
  }
  if (word) keys.push(word);
  return [...ORDER.filter((m) => mods.has(m)), ...keys];
}

/** A macOS shortcut label for this OS. macOS: unchanged. Elsewhere: "⇧⌘↵" → "Ctrl+Shift+Enter", "⌘," → "Ctrl+,". */
export function keyLabel(glyphs: string, os: Os = OS): string {
  return os === "mac" ? glyphs : keyParts(glyphs, os).join("+");
}

/**
 * Every macOS shortcut inside a sentence, rewritten for this OS: "Send (⌘↵)" → "Send (Ctrl+Enter)".
 * A shortcut is a run of modifier glyphs followed by one key (a character, ↵, ⌫, Tab, Space, F1–F12).
 */
export function keysIn(text: string, os: Os = OS): string {
  if (os === "mac") return text;
  return text.replace(/[⌘⌃⌥⇧]+(?:Tab|Space|F\d{1,2}|[↵⌫⌦⎋]|[^\s⌘⌃⌥⇧])/gu, (m) => keyLabel(m, os));
}

const lastSep = (path: string) => Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));

/** Last path segment, splitting on / and \ . */
export function basename(path: string): string {
  return path.slice(lastSep(path) + 1);
}

/** Everything before the last / or \ ("" if none). */
export function dirname(path: string): string {
  const i = lastSep(path);
  return i < 0 ? "" : path.slice(0, i);
}

/** The home folder as ~, as a file manager or a terminal shows it: /Users/me, /home/me and C:\Users\me. */
export function tildeHome(path: string): string {
  return path.replace(/^(?:\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:[\\/][Uu]sers[\\/][^\\/]+)(?=[/\\]|$)/, "~");
}

/** The words that name this OS's things. macOS keeps the app's existing words exactly. */
export type OsCopy = {
  /** "this Mac" in a sentence: "a file on this Mac". */
  here: string;
  /** The secret store in a sentence: "Saved in the macOS Keychain, not in the workspace." */
  store: string;
  /** The secret store as a short value: "Saved in Keychain". */
  storeShort: string;
  /** The file manager by name: "Couldn't open Finder". */
  fileManager: string;
  /** The button or toast action that shows a file in the file manager. */
  reveal: string;
};

export function osCopy(os: Os = OS): OsCopy {
  if (os === "windows")
    return {
      here: "this PC",
      store: "Windows Credential Manager",
      storeShort: "Credential Manager",
      fileManager: "File Explorer",
      reveal: "Show in Explorer",
    };
  if (os === "linux")
    return {
      here: "this computer",
      store: "your system keyring",
      storeShort: "keyring",
      fileManager: "the file manager",
      reveal: "Show in folder",
    };
  return {
    here: "this Mac",
    store: "the macOS Keychain",
    storeShort: "Keychain",
    fileManager: "Finder",
    reveal: "Show in Finder",
  };
}

/** This OS's words, once. */
export const COPY: OsCopy = osCopy();
