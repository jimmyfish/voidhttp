import { describe, expect, test } from "bun:test";
import type { Os } from "./platform";
import { basename, detectOs, dirname, isMod, isOtherMod, keyLabel, keyParts, keysIn, osCopy, tildeHome } from "./platform";

// Every function that takes an OS is called with "mac", "windows" and "linux" explicitly, so the result
// never depends on the host these tests run on.
const ALL: Os[] = ["mac", "windows", "linux"];
const OTHERS: Os[] = ["windows", "linux"];

// Real user agents. Tauri's WKWebView has no Version/Safari tokens, and Apple Silicon still says "Intel".
const UA_MAC_WKWEBVIEW = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const UA_MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
// WebView2: Windows 11 still reports "Windows NT 10.0".
const UA_WIN_WEBVIEW2 =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0";
const UA_WIN_ARM64 =
  "Mozilla/5.0 (Windows NT 10.0; ARM64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.110 Safari/537.36 Edg/96.0.1054.62";
const UA_WIN_32BIT =
  "Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
// WebKitGTK reports X11 even under a Wayland session; some builds add the distro or a Safari token.
const UA_LINUX_X11 = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const UA_LINUX_SAFARI = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const UA_LINUX_UBUNTU = "Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const UA_LINUX_ARM = "Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const UA_LINUX_WAYLAND = "Mozilla/5.0 (Wayland; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)";

describe("detectOs", () => {
  test("macOS WKWebView and Safari are mac", () => {
    expect(detectOs(UA_MAC_WKWEBVIEW)).toBe("mac");
    expect(detectOs(UA_MAC_SAFARI)).toBe("mac");
  });

  test("WebView2 on Windows x64, ARM64 and 32-bit is windows", () => {
    expect(detectOs(UA_WIN_WEBVIEW2)).toBe("windows");
    expect(detectOs(UA_WIN_ARM64)).toBe("windows");
    expect(detectOs(UA_WIN_32BIT)).toBe("windows");
  });

  test("WebKitGTK on X11, Wayland, distro-tagged and aarch64 is linux", () => {
    for (const ua of [UA_LINUX_X11, UA_LINUX_SAFARI, UA_LINUX_UBUNTU, UA_LINUX_ARM, UA_LINUX_WAYLAND])
      expect([ua, detectOs(ua)]).toEqual([ua, "linux"]);
  });

  test("anything unknown falls back to linux", () => {
    expect(detectOs("")).toBe("linux");
    expect(detectOs("Bun/1.3.0")).toBe("linux");
    expect(detectOs("Mozilla/5.0 (X11; FreeBSD amd64)")).toBe("linux");
  });
});

const NONE = { metaKey: false, ctrlKey: false };
const META = { metaKey: true, ctrlKey: false };
const CTRL = { metaKey: false, ctrlKey: true };
const BOTH = { metaKey: true, ctrlKey: true };

describe("isMod", () => {
  test("mac: the Cmd key (metaKey)", () => {
    expect(isMod(META, "mac")).toBe(true);
    expect(isMod(CTRL, "mac")).toBe(false);
    expect(isMod(NONE, "mac")).toBe(false);
    expect(isMod(BOTH, "mac")).toBe(true);
  });

  for (const os of OTHERS) {
    test(`${os}: the Ctrl key (ctrlKey)`, () => {
      expect(isMod(CTRL, os)).toBe(true);
      expect(isMod(META, os)).toBe(false);
      expect(isMod(NONE, os)).toBe(false);
      expect(isMod(BOTH, os)).toBe(true);
    });
  }
});

describe("isOtherMod", () => {
  test("mac: the Control key (ctrlKey)", () => {
    expect(isOtherMod(CTRL, "mac")).toBe(true);
    expect(isOtherMod(META, "mac")).toBe(false);
    expect(isOtherMod(NONE, "mac")).toBe(false);
    expect(isOtherMod(BOTH, "mac")).toBe(true);
  });

  for (const os of OTHERS) {
    test(`${os}: the Windows/Super key (metaKey)`, () => {
      expect(isOtherMod(META, os)).toBe(true);
      expect(isOtherMod(CTRL, os)).toBe(false);
      expect(isOtherMod(NONE, os)).toBe(false);
      expect(isOtherMod(BOTH, os)).toBe(true);
    });
  }

  test("a single key is never both the mod and the other mod", () => {
    for (const os of ALL) for (const e of [META, CTRL]) expect(isMod(e, os) && isOtherMod(e, os)).toBe(false);
  });
});

// glyphs -> label off macOS
const LABELS: [string, string][] = [
  // each glyph
  ["⌘K", "Ctrl+K"],
  ["⌃K", "Ctrl+K"],
  ["⌥K", "Alt+K"],
  ["⇧K", "Shift+K"],
  ["⌘↵", "Ctrl+Enter"],
  ["⌃↵", "Ctrl+Enter"],
  ["⌘⌫", "Ctrl+Backspace"],
  ["⌘⌦", "Ctrl+Delete"],
  // punctuation and digit keys
  ["⌘−", "Ctrl+−"],
  ["⌘\\", "Ctrl+\\"],
  ["⌘,", "Ctrl+,"],
  ["⌘1", "Ctrl+1"],
  // always Ctrl, Alt, Shift, key, whatever order the glyphs come in
  ["⇧⌘↵", "Ctrl+Shift+Enter"],
  ["⌘⇧↵", "Ctrl+Shift+Enter"],
  ["⌥⌘A", "Ctrl+Alt+A"],
  ["⇧⌥⌘F", "Ctrl+Alt+Shift+F"],
  ["⌘⌥⇧F", "Ctrl+Alt+Shift+F"],
  ["⇧⌥F", "Alt+Shift+F"],
  // ⌘ and ⌃ together are one Ctrl
  ["⌃⌘K", "Ctrl+K"],
  ["⌘⌃⇧K", "Ctrl+Shift+K"],
  // word keys stay one part
  ["⌃Tab", "Ctrl+Tab"],
  ["⌃⇧Tab", "Ctrl+Shift+Tab"],
  ["⇧⌃Tab", "Ctrl+Shift+Tab"],
  ["⌃Space", "Ctrl+Space"],
  ["⇧F7", "Shift+F7"],
  ["F2", "F2"],
];

describe("keyLabel", () => {
  test("mac: glyphs unchanged", () => {
    for (const [g] of LABELS) expect(keyLabel(g, "mac")).toBe(g);
    expect(keyLabel("", "mac")).toBe("");
  });

  for (const os of OTHERS) {
    test(`${os}: words joined with +`, () => {
      for (const [g, want] of LABELS) expect([g, keyLabel(g, os)]).toEqual([g, want]);
    });
  }

  test("the minus is still U+2212 and the backslash a single backslash", () => {
    for (const os of OTHERS) {
      expect(keyLabel("⌘\u2212", os)).toBe("Ctrl+\u2212");
      expect(keyLabel("⌘\\", os)).toBe(`Ctrl+${String.fromCharCode(92)}`);
      expect(keyLabel("⌘\\", os).length).toBe(6);
    }
  });
});

describe("keyParts", () => {
  test("mac: one part per glyph", () => {
    expect(keyParts("⇧⌘↵", "mac")).toEqual(["⇧", "⌘", "↵"]);
    expect(keyParts("⌥⌘A", "mac")).toEqual(["⌥", "⌘", "A"]);
    expect(keyParts("⌘⌫", "mac")).toEqual(["⌘", "⌫"]);
    expect(keyParts("⌘,", "mac")).toEqual(["⌘", ","]);
    expect(keyParts("⌘\\", "mac")).toEqual(["⌘", "\\"]);
    expect(keyParts("⌘−", "mac")).toEqual(["⌘", "−"]);
  });

  for (const os of OTHERS) {
    test(`${os}: one part per word`, () => {
      expect(keyParts("⇧⌘↵", os)).toEqual(["Ctrl", "Shift", "Enter"]);
      expect(keyParts("⌥⌘A", os)).toEqual(["Ctrl", "Alt", "A"]);
      expect(keyParts("⌘⌫", os)).toEqual(["Ctrl", "Backspace"]);
      expect(keyParts("⇧⌥⌘F", os)).toEqual(["Ctrl", "Alt", "Shift", "F"]);
      expect(keyParts("⌃⌘K", os)).toEqual(["Ctrl", "K"]);
      expect(keyParts("⌃⇧Tab", os)).toEqual(["Ctrl", "Shift", "Tab"]);
      expect(keyParts("⌃Space", os)).toEqual(["Ctrl", "Space"]);
      expect(keyParts("⇧F7", os)).toEqual(["Shift", "F7"]);
      expect(keyParts("F2", os)).toEqual(["F2"]);
      expect(keyParts("⌘−", os)).toEqual(["Ctrl", "−"]);
      expect(keyParts("⌘\\", os)).toEqual(["Ctrl", "\\"]);
      expect(keyParts("⌘,", os)).toEqual(["Ctrl", ","]);
      expect(keyParts("⌘1", os)).toEqual(["Ctrl", "1"]);
    });
  }

  test("parts join back to the label", () => {
    for (const os of OTHERS) for (const [g] of LABELS) expect(keyParts(g, os).join("+")).toBe(keyLabel(g, os));
    for (const [g] of LABELS) expect(keyParts(g, "mac").join("")).toBe(keyLabel(g, "mac"));
  });
});

describe("keysIn", () => {
  const SENTENCES = [
    "Send (⌘↵)",
    "Press ⌘K to search, ⇧⌘↵ to send and ⌘, for settings.",
    "Duplicate: ⌘D / Ctrl+D",
    "Next tab ⌃Tab, previous ⌃⇧Tab.",
    "Zoom out with ⌘−, zoom in with ⌘=.",
    "Toggle the sidebar with ⌘\\ or open tab 1 with ⌘1",
    "Complete with ⌃Space; rename with F2; find usages with ⇧F7.",
  ];

  test("mac: text unchanged", () => {
    for (const s of SENTENCES) expect(keysIn(s, "mac")).toBe(s);
  });

  for (const os of OTHERS) {
    test(`${os}: every shortcut rewritten, prose and punctuation kept`, () => {
      expect(keysIn("Send (⌘↵)", os)).toBe("Send (Ctrl+Enter)");
      expect(keysIn("Press ⌘K to search, ⇧⌘↵ to send and ⌘, for settings.", os)).toBe(
        "Press Ctrl+K to search, Ctrl+Shift+Enter to send and Ctrl+, for settings.",
      );
      expect(keysIn("Duplicate: ⌘D / Ctrl+D", os)).toBe("Duplicate: Ctrl+D / Ctrl+D");
      expect(keysIn("Next tab ⌃Tab, previous ⌃⇧Tab.", os)).toBe("Next tab Ctrl+Tab, previous Ctrl+Shift+Tab.");
      expect(keysIn("Zoom out with ⌘−, zoom in with ⌘=.", os)).toBe("Zoom out with Ctrl+−, zoom in with Ctrl+=.");
      expect(keysIn("Toggle the sidebar with ⌘\\ or open tab 1 with ⌘1", os)).toBe(
        "Toggle the sidebar with Ctrl+\\ or open tab 1 with Ctrl+1",
      );
      expect(keysIn("Complete with ⌃Space; rename with F2; find usages with ⇧F7.", os)).toBe(
        "Complete with Ctrl+Space; rename with F2; find usages with Shift+F7.",
      );
    });

    test(`${os}: a trailing period after a shortcut stays prose`, () => {
      expect(keysIn("Save with ⌘S.", os)).toBe("Save with Ctrl+S.");
      expect(keysIn("Delete with ⌘⌫.", os)).toBe("Delete with Ctrl+Backspace.");
    });

    test(`${os}: text without shortcuts is unchanged`, () => {
      for (const s of ["", "Plain text.", "Ctrl+K already", "F2 alone", "a + b"]) expect(keysIn(s, os)).toBe(s);
    });

    test(`${os}: keysIn of a bare shortcut matches keyLabel`, () => {
      for (const [g] of LABELS) if (g !== "F2") expect([g, keysIn(g, os)]).toEqual([g, keyLabel(g, os)]);
    });
  }
});

// [path, dirname, basename]
const PATHS: [string, string, string][] = [
  ["/Users/capy/api/req.json", "/Users/capy/api", "req.json"],
  ["/home/capy/.config/voidHTTP/x.json", "/home/capy/.config/voidHTTP", "x.json"],
  ["protos/a.proto", "protos", "a.proto"],
  ["C:\\Users\\capy\\protos\\a.proto", "C:\\Users\\capy\\protos", "a.proto"],
  ["C:\\Users\\Capy Bara\\My Docs\\b c.json", "C:\\Users\\Capy Bara\\My Docs", "b c.json"],
  ["D:/forward/slashes.json", "D:/forward", "slashes.json"],
  ["\\\\server\\share\\a.pem", "\\\\server\\share", "a.pem"],
  // mixed separators: split on whichever comes last
  ["C:\\data/sub\\x.json", "C:\\data/sub", "x.json"],
  ["C:/data\\sub/x.json", "C:/data\\sub", "x.json"],
  ["/mnt/c\\stuff\\y.pem", "/mnt/c\\stuff", "y.pem"],
  // no separator
  ["x.json", "", "x.json"],
  ["README", "", "README"],
  // trailing separator: the last segment is empty
  ["/Users/capy/api/", "/Users/capy/api", ""],
  ["C:\\Users\\capy\\", "C:\\Users\\capy", ""],
];

describe("basename", () => {
  test("last segment after / or \\", () => {
    for (const [p, , base] of PATHS) expect([p, basename(p)]).toEqual([p, base]);
  });
  test("empty path", () => {
    expect(basename("")).toBe("");
  });
});

describe("dirname", () => {
  test("everything before the last / or \\", () => {
    for (const [p, dir] of PATHS) expect([p, dirname(p)]).toEqual([p, dir]);
  });
  test("no separator gives empty", () => {
    expect(dirname("")).toBe("");
    expect(dirname("x.json")).toBe("");
  });
  test("dirname + separator + basename rebuilds the path", () => {
    for (const [p, dir, base] of PATHS) {
      if (dir === "") expect(base).toBe(p);
      else expect(p).toBe(dir + p[dir.length] + base);
    }
  });
});

describe("tildeHome", () => {
  test("macOS, Linux and Windows home folders become ~", () => {
    expect(tildeHome("/Users/x")).toBe("~");
    expect(tildeHome("/Users/x/api/a.json")).toBe("~/api/a.json");
    expect(tildeHome("/home/x")).toBe("~");
    expect(tildeHome("/home/x/.config/a.json")).toBe("~/.config/a.json");
    expect(tildeHome("C:\\Users\\x")).toBe("~");
    expect(tildeHome("C:\\Users\\x\\Documents\\a.json")).toBe("~\\Documents\\a.json");
    expect(tildeHome("d:\\Users\\x\\a.json")).toBe("~\\a.json");
    expect(tildeHome("C:\\Users\\Capy Bara\\a.json")).toBe("~\\a.json");
  });

  test("only a whole user segment is replaced", () => {
    // "/Users/xy" is one segment, never "~" followed by "y"
    expect(tildeHome("/Users/xy")).toBe("~");
    expect(tildeHome("/Users/xy/a")).toBe("~/a");
    expect(tildeHome("/Users/x/a")).toBe("~/a");
    expect(tildeHome("/home/xy/a")).toBe("~/a");
    expect(tildeHome("C:\\Users\\xy\\a")).toBe("~\\a");
    // a folder whose name only starts like the home root is left alone
    expect(tildeHome("/Usersx/a")).toBe("/Usersx/a");
    expect(tildeHome("/homes/x/a")).toBe("/homes/x/a");
  });

  test("paths outside a home folder are unchanged", () => {
    for (const p of ["/etc/hosts", "/var/Users/x/a", "/opt/home/x", "D:\\data\\a.json", "relative/a.json", "", "/Users", "/Users/", "/home/"])
      expect([p, tildeHome(p)]).toEqual([p, p]);
  });

  test("a Windows home followed by a forward slash still becomes ~, separator kept as typed", () => {
    // paths joined with "/" onto a Windows home are common; the user segment ends at either separator
    expect(tildeHome("C:\\Users\\x/a.json")).toBe("~/a.json");
    expect(tildeHome("C:\\Users\\x/sub\\a.json")).toBe("~/sub\\a.json");
  });
});

describe("osCopy", () => {
  test("mac: today's words exactly", () => {
    expect(osCopy("mac")).toEqual({
      here: "this Mac",
      store: "the macOS Keychain",
      storeShort: "Keychain",
      fileManager: "Finder",
      reveal: "Show in Finder",
    });
  });

  for (const os of OTHERS) {
    test(`${os}: every word differs from macOS and names no Apple thing`, () => {
      const c = osCopy(os);
      const mac = osCopy("mac");
      for (const k of Object.keys(mac) as (keyof typeof mac)[]) {
        expect([k, c[k].length > 0]).toEqual([k, true]);
        expect([k, c[k] === mac[k]]).toEqual([k, false]);
        for (const word of ["Mac", "Keychain", "Finder"]) expect([k, c[k].includes(word)]).toEqual([k, false]);
      }
    });
  }

  test("windows: PC, Credential Manager, File Explorer", () => {
    const c = osCopy("windows");
    expect(c.here).toBe("this PC");
    expect(c.store).toContain("Credential Manager");
    expect(c.storeShort).toContain("Credential Manager");
    expect(c.fileManager).toContain("Explorer");
    expect(c.reveal).toContain("Explorer");
  });

  test("linux: no Windows words either", () => {
    const c = osCopy("linux");
    for (const v of Object.values(c)) for (const word of ["Windows", "Explorer", "PC"]) expect([v, v.includes(word)]).toEqual([v, false]);
  });

  test("windows and linux words differ from each other", () => {
    expect(osCopy("windows")).not.toEqual(osCopy("linux"));
    expect(osCopy("windows").here).not.toBe(osCopy("linux").here);
    expect(osCopy("windows").store).not.toBe(osCopy("linux").store);
  });
});
