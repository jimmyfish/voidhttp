import "./Home.css";
import { Fragment, useRef, useState } from "react";
import { useStore } from "../store";
import type { ProjectMeta } from "../types";
import { countRequests } from "../lib/model";
import { ago } from "../lib/time";
import { ProjectTile, tileStyle } from "./ProjectIcon";
import { Braces, Ellipsis, FileText, Folder, Import, Pencil, Plus, Trash2, ico, icoLg } from "./Icon";
import { RowMenu, openAtPointer, type MenuItem, type MenuState } from "./RowMenu";
import { StatusOfDay } from "./StatusOfDay";
import { PingVoid } from "./PingVoid";
import { ActivityHeat } from "./ActivityHeat";

const greeting = (h: number) => (h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");

/** The tiles on the first-run "New project" panel: the New project dialog's own picks, icon + one of the 6 colours. */
const FIRST_RUN_PICKS: [string, number][] = [
  ["landmark", 1],
  ["store", 4],
  ["rocket", 3],
  ["cloud", 5],
  ["package", 6],
  ["user-round", 2],
];

/** Home: greeting, today's playful cards and request heatmap, and your projects. */
export function Home() {
  const projects = useStore((s) => s.projects);
  // re-render when any project's data changes
  useStore((s) => s.stash);
  useStore((s) => s.collections);
  useStore((s) => s.environments);
  const st = useStore.getState(); // actions only

  const rows = projects.map((p) => ({ meta: p, data: st.projectData(p.id) }));
  // creation order: cards keep their place instead of jumping each time a project is opened
  const byCreated = [...rows].sort((a, b) => a.meta.createdAt - b.meta.createdAt);

  const date = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const first = projects.length === 0;

  const remove = (id: string, name: string) =>
    st.openModal({
      kind: "confirm",
      title: `Delete “${name}”?`,
      message: "Its collections, environments, history and open tabs are deleted. This cannot be undone.",
      onConfirm: () => st.deleteProject(id),
    });

  return (
    <main className="home">
      <div className="home-inner">
        <header className="hm-hero">
          <div>
            <h1>{first ? "Welcome to voidHTTP" : greeting(new Date().getHours())}</h1>
            <p className="hm-sub">
              {first ? `${date}. Make a project to keep collections, environments and history together.` : date}
            </p>
          </div>
          {!first && (
            <div className="home-actions">
              <button type="button" className="btn" onClick={() => st.openModal({ kind: "import" })}>
                <Import {...ico} />
                Import
              </button>
              <button type="button" className="btn btn--primary" onClick={() => st.openModal({ kind: "project" })}>
                <Plus {...ico} />
                New project
              </button>
            </div>
          )}
        </header>

        {first ? (
          <section className="hm-start" aria-label="Get started">
            <button type="button" className="hm-way" onClick={() => st.openModal({ kind: "project" })}>
              <span className="hm-picks" aria-hidden="true">
                {FIRST_RUN_PICKS.map(([icon, color]) => (
                  <ProjectTile key={icon} icon={icon} color={color} />
                ))}
              </span>
              <strong>New project</strong>
              <span>Pick an icon and a colour, then add collections, environments and requests.</span>
            </button>
            <button type="button" className="hm-way hm-way--import" onClick={() => st.openModal({ kind: "import" })}>
              <span className="hm-formats" aria-hidden="true">
                {["Postman", "OpenAPI", "Swagger", "HAR", "cURL"].map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </span>
              <strong>Import</strong>
              <span>Bring requests over from Postman, OpenAPI or Swagger, HAR, cURL or a voidHTTP export. Or drop a file anywhere on the window.</span>
            </button>
          </section>
        ) : (
          <section aria-labelledby="h-projects">
            <div className="hm-sec-head">
              <h2 id="h-projects">Projects</h2>
              <span className="hm-count">{projects.length}</span>
            </div>
            <div className="projects">
              {byCreated.map(({ meta, data }) => (
                <ProjectCard
                  key={meta.id}
                  meta={meta}
                  collections={data.collections.map((c) => c.name)}
                  requests={data.collections.reduce((n, c) => n + countRequests(c.children), 0)}
                  environments={data.environments.length}
                  onOpen={() => st.openProject(meta.id)}
                  onEdit={() => st.openModal({ kind: "project", projectId: meta.id })}
                  onDelete={() => remove(meta.id, meta.name)}
                />
              ))}
              <button type="button" className="project-card project-card--new" onClick={() => st.openModal({ kind: "project" })}>
                <Plus {...icoLg} />
                <span>New project</span>
              </button>
            </div>
          </section>
        )}

        {/* the work first: projects (or the two ways in) right under the greeting, the playful cards after */}
        {first ? (
          // first run: the two playful cards, no heatmap
          <section className="hm-fun" aria-label="While you're here">
            <StatusOfDay />
            <PingVoid />
          </section>
        ) : (
          <section className="hm-fun" aria-label="Today">
            <StatusOfDay />
            <PingVoid />
            <ActivityHeat />
          </section>
        )}
      </div>
    </main>
  );
}

/** One project: open it from anywhere on the card; Edit and Delete live in its "…" menu. */
function ProjectCard(p: {
  meta: ProjectMeta;
  collections: string[];
  requests: number;
  environments: number;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuState>(false);
  const items: MenuItem[] = [
    { label: "Edit project…", icon: <Pencil {...ico} />, run: p.onEdit },
    "sep",
    { label: "Delete…", icon: <Trash2 {...ico} />, run: p.onDelete, danger: true },
  ];
  const names = p.collections.join(", ");
  return (
    <Fragment>
      <div className="project-card" style={tileStyle(p.meta.color)} onContextMenu={openAtPointer(setMenu)}>
        <button type="button" className="project-open" aria-label={`Open ${p.meta.name}`} onClick={p.onOpen} />
        <div className="pc-top">
          <ProjectTile icon={p.meta.icon} color={p.meta.color} />
          <span className="pc-title">
            <span className="proj-name">{p.meta.name}</span>
            <span className="proj-when">Opened {ago(p.meta.openedAt)}</span>
          </span>
        </div>
        <button
          ref={moreRef}
          type="button"
          className="icon-btn card-more"
          title="More actions"
          aria-label={`More actions for ${p.meta.name}`}
          aria-haspopup="menu"
          aria-expanded={!!menu}
          onClick={() => setMenu(!menu)}
        >
          <Ellipsis {...ico} />
        </button>
        <span className="proj-cols" title={names || undefined}>
          {names || "No collections yet"}
        </span>
        <div className="proj-facts">
          <span title="Collections">
            <Folder {...ico} />
            <b>{p.collections.length}</b>
          </span>
          <span title="Requests">
            <FileText {...ico} />
            <b>{p.requests}</b>
          </span>
          <span title="Environments">
            <Braces {...ico} />
            <b>{p.environments}</b>
          </span>
        </div>
      </div>
      {menu && <RowMenu anchor={moreRef} label={`${p.meta.name} actions`} items={items} onClose={() => setMenu(false)} at={menu} />}
    </Fragment>
  );
}
