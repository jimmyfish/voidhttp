import type { Tab } from "../types";
import { methodLabel } from "../lib/model";
import { Bookmark, Folder, Layers, Play, Server, ico } from "./Icon";

/** The leading icon or method badge for any tab (tabs bar, Quick Open, close-unsaved dialog). */
export function TabGlyph({ tab, mockOn }: { tab: Tab; mockOn?: boolean }) {
  if (tab.kind === "settings") {
    return tab.settings.folderId ? <Folder {...ico} className="ico tab-kind" /> : <Layers {...ico} className="ico tab-kind" />;
  }
  if (tab.kind === "runner") return <Play {...ico} className="ico tab-kind run-kind" />;
  if (tab.kind === "mock") return <Server {...ico} className={`ico tab-kind mk-kind${mockOn ? " is-on" : ""}`} />;
  if (tab.example) return <Bookmark {...ico} className="ico ex-ico" />;
  return <span className={`m m-${tab.request.method}`}>{methodLabel(tab.request.method)}</span>;
}
