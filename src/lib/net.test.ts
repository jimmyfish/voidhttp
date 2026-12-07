import { describe, expect, test } from "bun:test";
import { calls, onInvoke } from "../test/tauri";
import { checkHost, DEFAULT_NET, DNS_PROVIDERS, netSettings } from "./net";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "../store/persist";

describe("netSettings", () => {
  test("nothing saved means everything off", () => {
    expect(netSettings()).toEqual(DEFAULT_NET);
    expect(DEFAULT_NET.secureDns).toBe(false);
    expect(DEFAULT_NET.proxy).toBe("none");
  });

  test("saved fields override the defaults, the rest are filled in", () => {
    expect(netSettings({ secureDns: true, provider: "quad9" })).toEqual({ ...DEFAULT_NET, secureDns: true, provider: "quad9" });
  });

  test("the default provider is one of the listed ones", () => {
    expect(DNS_PROVIDERS.map((p) => p.id as string)).toContain(DEFAULT_NET.provider);
  });
});

describe("checkHost", () => {
  test("applies the settings on screen first, then tests the host", async () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, network: { secureDns: true, proxy: "socks5", proxyAddr: "10.0.0.1:1080" } } });
    const result = { ok: true, ms: 12, steps: [{ name: "DNS", ok: true, detail: "1.2.3.4" }] };
    onInvoke((cmd) => (cmd === "net_configure" ? [] : result));
    expect(await checkHost("example.com")).toEqual(result);
    expect(calls.map((c) => c.cmd)).toEqual(["net_configure", "net_test"]);
    expect(calls[0].args.config).toEqual({ ...DEFAULT_NET, secureDns: true, proxy: "socks5", proxyAddr: "10.0.0.1:1080" });
    expect(calls[1].args).toEqual({ host: "example.com" });
  });

  test("a proxy set to none goes to Rust as empty", async () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS } });
    onInvoke((cmd) => (cmd === "net_configure" ? [] : { ok: true, ms: 1, steps: [] }));
    await checkHost("example.com");
    expect(calls[0].args.config.proxy).toBe("");
  });

  test("settings that could not be applied still let the check run", async () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS } });
    onInvoke((cmd) => {
      if (cmd === "net_configure") throw "bad proxy";
      return { ok: false, ms: 1, steps: [], hint: "check the proxy" };
    });
    expect((await checkHost("example.com")).hint).toBe("check the proxy");
  });
});
