/** Projects: opening, closing and switching them (the open one sits at the top of the state), and imports into one. */
import type { ProjectData } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { capEnvironments, capRows } from "../lib/formats/common";
import { emptyData, liveData, type GetState, type SetState } from "./common";
import { stopInflight } from "./inflight";

export type ProjectActions = Pick<State, "projectData" | "openProject" | "goHome" | "closeProject" | "createProject" | "updateProject" | "deleteProject" | "applyImport">;

export function createProjects(set: SetState, get: GetState): ProjectActions {
  /** Closing or deleting a project stops the mock servers of its collections. */
  const stopMocksOf = (id: string) => {
    const s = get();
    const cols = s.currentProjectId === id ? s.collections : (s.stash[id]?.collections ?? []);
    for (const c of cols) if (s.mocks[c.id]) void s.stopMock(c.id);
  };

  return {
    projectData(id) {
      const s = get();
      return s.currentProjectId === id ? liveData(s) : (s.stash[id] ?? emptyData());
    },

    openProject(id) {
      const s = get();
      if (!s.projects.some((p) => p.id === id)) return;
      let swap: Partial<State> = {};
      if (s.currentProjectId !== id) {
        const stash = { ...s.stash };
        if (s.currentProjectId) stash[s.currentProjectId] = liveData(s);
        const next = stash[id] ?? emptyData();
        delete stash[id];
        swap = { ...next, stash, currentProjectId: id };
      }
      set({
        ...swap,
        view: "project",
        openProjectIds: s.openProjectIds.includes(id) ? s.openProjectIds : [...s.openProjectIds, id],
        projects: s.projects.map((p) => (p.id === id ? { ...p, openedAt: Date.now() } : p)),
      });
      if (get().tabs.length === 0) get().newTab();
    },

    goHome() {
      set({ view: "home" });
    },

    closeProject(id) {
      const s = get();
      const openProjectIds = s.openProjectIds.filter((p) => p !== id);
      stopMocksOf(id);
      set({ openProjectIds });
      // closing only hides the tab; the project and its data stay
      if (s.view === "project" && s.currentProjectId === id) {
        const next = openProjectIds[openProjectIds.length - 1];
        if (next) get().openProject(next);
        else set({ view: "home" });
      }
    },

    createProject({ name, icon, color }) {
      const id = uid();
      const now = Date.now();
      set((s) => ({
        projects: [...s.projects, { id, name, icon, color, createdAt: now, openedAt: now }],
        stash: { ...s.stash, [id]: emptyData() },
      }));
      return id;
    },

    updateProject(id, patch) {
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
    },

    deleteProject(id) {
      const s = get();
      if (s.currentProjectId === id) for (const t of s.tabs) stopInflight(t);
      // a runner keeps going in a stashed project too: stop any run the deleted project has
      for (const t of s.currentProjectId === id ? s.tabs : (s.stash[id]?.tabs ?? [])) if (t.kind === "runner" && t.run?.status === "running") s.stopRun(t.id);
      stopMocksOf(id);
      const stash = { ...s.stash };
      delete stash[id];
      const openProjectIds = s.openProjectIds.filter((p) => p !== id);
      set({
        projects: s.projects.filter((p) => p.id !== id),
        stash,
        openProjectIds,
        ...(s.currentProjectId === id ? { ...emptyData(), currentProjectId: null } : {}),
      });
      if (s.currentProjectId === id && s.view === "project") {
        const next = openProjectIds[openProjectIds.length - 1];
        if (next) get().openProject(next);
        else set({ view: "home" });
      }
    },

    applyImport(projectId, imported, importedEnvs, message) {
      const collections = capRows(imported);
      const environments = capEnvironments(importedEnvs);
      const s = get();
      if (s.currentProjectId !== projectId || s.view !== "project") get().openProject(projectId);
      set((st) => ({ collections: [...st.collections, ...collections], environments: [...st.environments, ...environments] }));
      const cIds = new Set(collections.map((c) => c.id));
      const eIds = new Set(environments.map((e) => e.id));
      const strip = <T extends Pick<ProjectData, "collections" | "environments" | "activeEnvironmentId">>(d: T): T => ({
        ...d,
        collections: d.collections.filter((c) => !cIds.has(c.id)),
        environments: d.environments.filter((e) => !eIds.has(e.id)),
        activeEnvironmentId: d.activeEnvironmentId && eIds.has(d.activeEnvironmentId) ? null : d.activeEnvironmentId,
      });
      get().notify(message, {
        label: "Undo",
        run: () => {
          const st = get();
          if (st.currentProjectId === projectId) set(strip(liveData(st)));
          else if (st.stash[projectId]) set({ stash: { ...st.stash, [projectId]: strip(st.stash[projectId]) } });
          set({ toast: null, toastAction: null });
        },
      });
    },
  };
}
