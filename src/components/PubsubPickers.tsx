import { useState, type ReactNode } from "react";
import { useDismiss } from "./useDismiss";
import { useStore } from "../store";
import type { PubsubDef, RequestTab } from "../types";
import { authOf, pubsubInspect, pubsubList, shortName, type ListArgs, type PubsubInspect, type PubsubListItem } from "../lib/pubsub";
import { resolve } from "../lib/vars";
import { Check, ChevronDown, Cloud, FileKey, RefreshCw, Search, ico } from "./Icon";

// ---------- lists: project, topic, subscription (the gRPC method picker) ----------

type Group = { label: string; items: (PubsubListItem & { tag?: string })[] };
interface Loaded {
  groups: Group[];
  /** a list that could not be read, said in plain words */
  msg?: string;
  foot: ReactNode;
}

/** The list arguments for this tab, variables applied. */
function listArgs(tab: RequestTab, def: PubsubDef, what: ListArgs["what"]): ListArgs {
  const st = useStore.getState();
  const scope = st.scopeFor(tab.id);
  return {
    auth: authOf(def, scope),
    endpoint: resolve(def.endpoint, scope).trim(),
    insecure: st.settings.insecure,
    timeoutMs: st.settings.timeoutMs,
    what,
    project: resolve(tab.request.url, scope).trim(),
    topic: shortName(resolve(def.topic, scope).trim()),
  };
}

const clock = () => new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Why a list came back empty-handed, without the Google boilerplate. */
function listError(e: unknown, what: string, need: string): string {
  const s = String(e);
  if (/PERMISSION_DENIED|403/.test(s)) return `This account may not list ${what} (${need}). Type the name instead.`;
  return `${s}. Type the name instead.`;
}

/** A chevron that opens a searchable list; picking fills the field, typing still works. */
function ListPicker({ label, search, current, load, onPick }: { label: string; search: string; current: string; load: () => Promise<Loaded>; onPick: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const run = () => {
    setLoading(true);
    load()
      .then(setData)
      .catch((e) => setData({ groups: [], msg: String(e), foot: null }))
      .finally(() => setLoading(false));
  };
  const toggle = () => {
    if (!open) {
      setQ("");
      run();
    }
    setOpen(!open);
  };
  const needle = q.trim().toLowerCase();
  const groups = (data?.groups ?? [])
    .map((g) => ({ ...g, items: g.items.filter((i) => !needle || i.name.toLowerCase().includes(needle) || (i.detail ?? "").toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  const pick = (name: string) => {
    onPick(name);
    setOpen(false);
  };
  return (
    <div ref={ref} style={{ display: "contents" }}>
      <button type="button" className="icon-btn" aria-label={label} title={label} aria-haspopup="listbox" aria-expanded={open} onClick={toggle}>
        <ChevronDown {...ico} />
      </button>
      {open && (
        <div className="menu rpc-menu" role="dialog" aria-label={label}>
          <div className="search">
            <Search {...ico} />
            <input
              className="field"
              placeholder={search}
              aria-label={search}
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                // the picker sits in the request form: Enter picks the first match instead of connecting
                if (e.key !== "Enter") return;
                e.preventDefault();
                const first = groups.flatMap((g) => g.items).find((i) => !i.disabled);
                if (first) pick(first.name);
              }}
            />
          </div>
          <div className="rpc-list" role="listbox" aria-label={label}>
            {loading && !data ? (
              <div className="rpc-msg">
                <span className="spinner" />
                Loading…
              </div>
            ) : (
              <>
                {groups.map((g) => (
                  <div key={g.label} role="group" aria-label={g.label}>
                    <div className="rpc-group">{g.label}</div>
                    {g.items.map((i) => {
                      const cur = i.name === current;
                      return (
                        <button
                          key={`${g.label}/${i.name}`}
                          type="button"
                          role="option"
                          aria-selected={cur}
                          aria-current={cur || undefined}
                          disabled={i.disabled}
                          title={i.detail}
                          onClick={() => pick(i.name)}
                        >
                          {cur ? <Check {...ico} /> : <span className="tick-gap" />}
                          <span className="name">{i.name}</span>
                          {(i.tag ?? i.detail) && <span className="rpc-tag">{i.tag ?? i.detail}</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
                {data?.msg && <div className="rpc-msg">{data.msg}</div>}
                {!data?.msg && !groups.length && !loading && <div className="rpc-msg">{needle ? "Nothing matches" : "Nothing to pick from"}</div>}
              </>
            )}
          </div>
          {data?.foot && (
            <div className="rpc-foot">
              {data.foot}
              <button type="button" className="icon-btn" title="Load again" aria-label="Load again" disabled={loading} onClick={run}>
                <RefreshCw {...ico} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Projects: the variable, what the sign-in files name, then what Cloud Resource Manager lists. */
export function ProjectPicker({ tab, def, onPick }: { tab: RequestTab; def: PubsubDef; onPick: (url: string) => void }) {
  const url = tab.request.url;
  const load = async (): Promise<Loaded> => {
    const args = listArgs(tab, def, "projects");
    const groups: Group[] = [];
    if (url.includes("{{")) groups.push({ label: "Variable", items: [{ name: url, tag: args.project || "no value" }] });
    const local: PubsubInspect = await pubsubInspect(args.auth).catch((e) => ({ kind: "", projects: [], error: String(e) }));
    if (local.projects.length) groups.push({ label: "From your sign-in", items: local.projects.map((p) => ({ name: p.id, tag: p.source })) });
    if (def.auth === "emulator") return { groups, foot: null, msg: groups.length ? undefined : "The emulator takes any project ID." };
    const seen = new Set(local.projects.map((p) => p.id));
    try {
      const remote = (await pubsubList(args)).filter((p) => !seen.has(p.name));
      if (remote.length) groups.push({ label: "Cloud Resource Manager", items: remote });
      return {
        groups,
        foot: (
          <>
            <Cloud {...ico} />
            From Cloud Resource Manager · {clock()}
          </>
        ),
      };
    } catch (e) {
      return {
        groups,
        msg: listError(e, "projects", "resourcemanager.projects.get"),
        foot: (
          <>
            <FileKey {...ico} />
            From the credentials file and gcloud config
          </>
        ),
      };
    }
  };
  return <ListPicker label="Pick a project" search="Search projects" current={url} load={load} onPick={onPick} />;
}

export function TopicPicker({ tab, def, onPick }: { tab: RequestTab; def: PubsubDef; onPick: (topic: string) => void }) {
  const load = async (): Promise<Loaded> => {
    const args = listArgs(tab, def, "topics");
    if (!args.project) return { groups: [], msg: "Enter the project ID first.", foot: null };
    try {
      const items = await pubsubList(args);
      return {
        groups: [{ label: args.project, items }],
        foot: (
          <>
            <Cloud {...ico} />
            {items.length === 1 ? "1 topic" : `${items.length} topics`} · {clock()}
          </>
        ),
      };
    } catch (e) {
      return { groups: [], msg: listError(e, "topics", "pubsub.topics.list"), foot: null };
    }
  };
  return <ListPicker label="Pick a topic" search="Search topics" current={def.topic} load={load} onPick={onPick} />;
}

export function SubscriptionPicker({ tab, def, onPick }: { tab: RequestTab; def: PubsubDef; onPick: (sub: string) => void }) {
  const load = async (): Promise<Loaded> => {
    const args = listArgs(tab, def, "subscriptions");
    if (!args.project || !args.topic) return { groups: [], msg: "Enter the project ID and the topic first.", foot: null };
    try {
      const items = await pubsubList(args);
      return {
        groups: [{ label: args.topic, items }],
        msg: items.length ? undefined : `No subscriptions on ${args.topic}.`,
        foot: (
          <>
            <Cloud {...ico} />
            Only Pull subscriptions can be read
          </>
        ),
      };
    } catch (e) {
      return { groups: [], msg: listError(e, "subscriptions", "pubsub.subscriptions.list"), foot: null };
    }
  };
  return <ListPicker label="Pick a subscription" search="Search subscriptions" current={def.subscription} load={load} onPick={onPick} />;
}
