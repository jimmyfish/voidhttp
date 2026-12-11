import { beforeEach, describe, expect, test } from "bun:test";
import "../test/tauri";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "./persist";
import { findNode, newRequest, toRequestDef } from "../lib/model";
import type { Collection, KV, RequestNode, RequestTab, SettingsTab } from "../types";

const kv = (key: string, value: string): KV => ({ id: `${key}=${value}`, key, value, enabled: true });

/**
 * Shop (header X-Col) holds Get user (r1) and List users (r2).
 * Tabs, in order:
 *   t1: Get user, edited (unsaved)
 *   t2: List users, clean
 *   t3: a scratch tab with typing, never saved (dirty, no savedRef)
 *   s1: Shop's settings, edited (unsaved)
 */
function fixture(confirmCloseUnsaved?: boolean) {
  const r1: RequestNode = { ...newRequest({ id: "r1", name: "Get user", url: "https://api.test/users/1" }), type: "request" };
  const r2: RequestNode = { ...newRequest({ id: "r2", name: "List users", url: "https://api.test/users" }), type: "request" };
  const col: Collection = { id: "c1", name: "Shop", variables: [], headers: [kv("X-Col", "col")], children: [r1, r2] };
  const t1: RequestTab = {
    kind: "request",
    id: "t1",
    dirty: true,
    request: { ...toRequestDef(r1), url: "https://api.test/users/2" },
    savedRef: { collectionId: "c1", nodeId: "r1" },
  };
  const t2: RequestTab = { kind: "request", id: "t2", dirty: false, request: toRequestDef(r2), savedRef: { collectionId: "c1", nodeId: "r2" } };
  const t3: RequestTab = { kind: "request", id: "t3", dirty: true, request: newRequest({ id: "scratch", url: "https://typed.test" }) };
  const s1: SettingsTab = { kind: "settings", id: "s1", name: "Shop", settings: { collectionId: "c1" }, draft: { headers: [kv("X-Col", "col"), kv("X-New", "1")] }, dirty: true };
  useStore.setState({
    loaded: false,
    currentProjectId: "p1",
    collections: [col],
    tabs: [t1, t2, t3, s1],
    activeTabId: "t1",
    settings: { ...DEFAULT_SETTINGS, confirmCloseUnsaved },
    modal: null,
    toast: null,
    toastAction: null,
  });
}

const st = () => useStore.getState();
const ids = () => st().tabs.map((t) => t.id);
const tab = (id: string) => st().tabs.find((t) => t.id === id);
const savedNode = (id: string) => findNode(st().collections[0].children, id) as RequestNode;

beforeEach(() => fixture());

describe("closeTab", () => {
  test("an unsaved tab asks first and stays open", () => {
    st().closeTab("t1");
    expect(st().modal).toEqual({ kind: "closeUnsaved", ids: ["t1"] });
    expect(ids()).toContain("t1");
  });

  test("an unsaved settings tab asks first too", () => {
    st().closeTab("s1");
    expect(st().modal).toEqual({ kind: "closeUnsaved", ids: ["s1"] });
    expect(ids()).toContain("s1");
  });

  test("the setting set explicitly on asks the same", () => {
    fixture(true);
    st().closeTab("t1");
    expect(st().modal).toEqual({ kind: "closeUnsaved", ids: ["t1"] });
  });

  test("with the setting off an unsaved tab closes at once", () => {
    fixture(false);
    st().closeTab("t1");
    expect(st().modal).toBeNull();
    expect(ids()).not.toContain("t1");
  });

  test("a clean tab closes at once", () => {
    st().closeTab("t2");
    expect(st().modal).toBeNull();
    expect(ids()).toEqual(["t1", "t3", "s1"]);
  });

  test("a scratch tab that was never saved closes at once", () => {
    st().closeTab("t3");
    expect(st().modal).toBeNull();
    expect(ids()).not.toContain("t3");
  });
});

describe("closeTabs", () => {
  test("any unsaved tab among them asks once for the open ones and closes nothing", () => {
    st().closeTabs(["t1", "t2", "gone"], "t3");
    expect(st().modal).toEqual({ kind: "closeUnsaved", ids: ["t1", "t2"], focus: "t3" });
    expect(ids()).toEqual(["t1", "t2", "t3", "s1"]);
  });

  test("with none unsaved they close at once and focus moves", () => {
    st().closeTabs(["t2", "t3"], "s1");
    expect(st().modal).toBeNull();
    expect(ids()).toEqual(["t1", "s1"]);
    expect(st().activeTabId).toBe("s1");
  });

  test("with the setting off unsaved tabs close at once", () => {
    fixture(false);
    st().closeTabs(["t1", "s1"], "t2");
    expect(st().modal).toBeNull();
    expect(ids()).toEqual(["t2", "t3"]);
    expect(st().activeTabId).toBe("t2");
  });
});

describe("closeTabsNow", () => {
  test("closes unsaved tabs without asking", () => {
    st().closeTabsNow(["t1", "s1"]);
    expect(st().modal).toBeNull();
    expect(ids()).toEqual(["t2", "t3"]);
  });

  test("the focus tab becomes active when it is still open", () => {
    st().closeTabsNow(["t1"], "s1");
    expect(st().activeTabId).toBe("s1");
  });

  test("a focus tab that was closed too is not made active", () => {
    st().closeTabsNow(["t1", "t2"], "t2");
    expect(ids()).toEqual(["t3", "s1"]);
    expect(st().activeTabId).not.toBe("t2");
    expect(ids()).toContain(st().activeTabId!);
  });

  test("closing every tab leaves one blank tab in the strip", () => {
    st().closeTabsNow(["t1", "t2", "t3", "s1"]);
    const [only, ...rest] = st().tabs;
    expect(rest).toEqual([]);
    expect(only.kind).toBe("request");
    expect((only as RequestTab).savedRef).toBeUndefined();
    expect(only.dirty).toBe(false);
    expect(st().activeTabId).toBe(only.id);
  });
});

describe("saveAndCloseTabs", () => {
  test("a saved request is written to its node and its tab closes", () => {
    const edited = (tab("t1") as RequestTab).request;
    st().saveAndCloseTabs(["t1"], ["t1"]);
    expect(toRequestDef(savedNode("r1"))).toEqual(toRequestDef(edited));
    expect(savedNode("r1").url).toBe("https://api.test/users/2");
    expect(ids()).not.toContain("t1");
    expect(st().modal).toBeNull();
  });

  test("a settings tab is saved to its collection and closes", () => {
    st().saveAndCloseTabs(["s1"], ["s1"]);
    expect(st().collections[0].headers?.map((h) => h.key)).toEqual(["X-Col", "X-New"]);
    expect(ids()).not.toContain("s1");
  });

  test("an unsaved tab left out of `save` closes without saving; the rest close too", () => {
    st().saveAndCloseTabs(["t1", "t2", "s1"], ["s1"], "t3");
    expect(ids()).toEqual(["t3"]);
    // r1 was not saved
    expect(savedNode("r1").url).toBe("https://api.test/users/1");
    expect(st().activeTabId).toBe("t3");
  });

  test("a request whose saved node was deleted opens Save request and stays open", () => {
    const col = st().collections[0];
    useStore.setState({ collections: [{ ...col, children: col.children.filter((n) => n.id !== "r1") }] });
    st().saveAndCloseTabs(["t1", "t2"], ["t1"]);
    expect(st().modal?.kind).toBe("save");
    expect(ids()).toContain("t1");
    expect(ids()).not.toContain("t2");
  });
});
