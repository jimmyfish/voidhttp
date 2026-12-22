import { beforeEach, describe, expect, test } from "bun:test";
import { defaultKafka } from "../lib/kafka";
import { kv, newRequest } from "../lib/model";
import { defaultMqtt } from "../lib/mqtt";
import { variablesUsed } from "../lib/runner";
import { switchMethod } from "../lib/switchMethod";
import { fakeReady, resolve } from "../lib/vars";
import { useStore } from "../store";
import { DEFAULT_SETTINGS } from "./persist";

function resetStore() {
  useStore.setState({
    loaded: false,
    projects: [],
    currentProjectId: null,
    openProjectIds: [],
    view: "home",
    stash: {},
    collections: [],
    environments: [],
    activeEnvironmentId: null,
    globals: [],
    appGlobals: [],
    appEnvironments: [],
    history: [],
    tabs: [],
    activeTabId: null,
    settings: { ...DEFAULT_SETTINGS, confirmCloseUnsaved: false },
    toast: null,
    toastAction: null,
    modal: null,
  });
}

describe("switchMethod clears stale protocol bags", () => {
  test("switching from KAFKA to GET clears kafka so variablesUsed reports no ghost variables", () => {
    const kafkaReq = newRequest({
      method: "KAFKA",
      url: "https://{{host}}/orders",
      kafka: { ...defaultKafka(), topic: "{{kafkaTopic}}", password: "{{kafkaPass}}" },
    });

    const switched = { ...kafkaReq, ...switchMethod(kafkaReq, "GET") };
    expect(switched.method).toBe("GET");
    expect(switched.kafka).toBeUndefined();

    const used = variablesUsed([switched]);
    expect(used.has("host")).toBe(true);
    expect(used.has("kafkaTopic")).toBe(false);
    expect(used.has("kafkaPass")).toBe(false);
  });

  test("switching from MQTT to GET clears mqtt so variablesUsed reports no ghost variables", () => {
    const mqttReq = newRequest({
      method: "MQTT",
      url: "https://{{host}}/sensors",
      mqtt: { ...defaultMqtt(), topic: "{{mqttTopic}}", password: "{{mqttPass}}" },
    });

    const switched = { ...mqttReq, ...switchMethod(mqttReq, "GET") };
    expect(switched.method).toBe("GET");
    expect(switched.mqtt).toBeUndefined();

    const used = variablesUsed([switched]);
    expect(used.has("host")).toBe(true);
    expect(used.has("mqttTopic")).toBe(false);
    expect(used.has("mqttPass")).toBe(false);
  });
});

describe("notify toast timer reset", () => {
  beforeEach(() => resetStore());

  test("firing the same toast message twice resets the dismiss timer", () => {
    const origSetTimeout = globalThis.setTimeout;
    const origClearTimeout = globalThis.clearTimeout;
    let now = 0;
    let nextId = 1;
    const timers = new Map<number, { fireAt: number; fn: () => void }>();

    const advance = (ms: number) => {
      now += ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, t]) => t.fireAt <= now)
          .sort((a, b) => a[1].fireAt - b[1].fireAt)[0];
        if (!due) break;
        timers.delete(due[0]);
        due[1].fn();
      }
    };

    globalThis.setTimeout = ((fn: () => void, ms = 0) => {
      const id = nextId++;
      timers.set(id, { fireAt: now + ms, fn });
      return id as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout;

    globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout> | undefined) => {
      if (id !== undefined) timers.delete(id as unknown as number);
    }) as typeof clearTimeout;

    try {
      useStore.getState().notify("Saved");
      expect(useStore.getState().toast).toBe("Saved");

      // Re-fire the same message before the first 3500ms timer expires
      advance(2500);
      expect(useStore.getState().toast).toBe("Saved");
      useStore.getState().notify("Saved");

      // Past the first timer's 3500ms deadline, the second toast must still be visible
      advance(1500);
      expect(useStore.getState().toast).toBe("Saved");

      // Past the second timer's 3500ms deadline (2500 + 3500 = 6000ms), it dismisses
      advance(2500);
      expect(useStore.getState().toast).toBeNull();
    } finally {
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
    }
  });
});

describe("deleteProject closed-tab cleanup", () => {
  beforeEach(() => resetStore());

  test("deleting a project clears its closed-tab stack so reopenTab does not resurrect tabs", () => {
    const pid = useStore.getState().createProject({ name: "Temp", icon: "folder", color: 0 });
    useStore.getState().openProject(pid);

    useStore.getState().newTab(newRequest({ name: "Closed Request", url: "https://api.test/secret" }));
    const closedTabId = useStore.getState().activeTabId!;
    useStore.getState().closeTabsNow([closedTabId]);
    expect(useStore.getState().lastClosedTab()).toBe("Closed Request");

    useStore.getState().deleteProject(pid);

    // Inspecting the deleted project's key must find an empty closed-tab stack
    useStore.setState({ currentProjectId: pid, tabs: [], activeTabId: null });
    expect(useStore.getState().lastClosedTab()).toBeUndefined();
    useStore.getState().reopenTab();
    expect(useStore.getState().tabs).toEqual([]);
  });
});

describe("fakeReady", () => {
  test("detects $random in nested request fields and loads faker", async () => {
    const req = newRequest({
      method: "POST",
      url: "https://api.test/users",
      headers: [kv("X-Email", "{{$randomEmail}}")],
    });

    await fakeReady(req, new Map());
    const resolved = resolve("{{$randomEmail}}", new Map());
    expect(resolved).not.toBe("{{$randomEmail}}");
    expect(resolved).toContain("@");
  });

  test("handles large request bodies without failing", async () => {
    const largeBody = "a".repeat(2 * 1024 * 1024);
    const req = newRequest({
      method: "POST",
      url: "https://api.test/upload",
      headers: [kv("X-User", "{{$randomFirstName}}")],
      body: { mode: "text", raw: largeBody, form: [], multipart: [] },
    });

    await expect(fakeReady(req, new Map())).resolves.toBeUndefined();
  });

  test("detects $random in scope variables", async () => {
    const req = newRequest({ url: "https://api.test/{{user}}" });
    const scope = new Map([["user", "{{$randomFirstName}}"]]);

    await expect(fakeReady(req, scope)).resolves.toBeUndefined();
    expect(resolve("{{$randomFirstName}}", scope)).not.toBe("{{$randomFirstName}}");
  });
});
