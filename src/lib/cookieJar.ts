import type { TreeNode } from "../types";
import type { CookieKey } from "./cookies";

export const DAY = 24 * 60 * 60e3;
/** ".shopfront.test" -> "shopfront.test": what the add form's Domain field takes */
export const bare = (dom: string) => dom.replace(/^\./, "");
/** one cookie's id in the dialog: what tells it from the others in its jar */
export const idOf = (k: CookieKey) => `${k.domain}\n${k.path}\n${k.name}`;

/** the host of the collection's first request, when its URL has a plain one (no {{variables}}) */
export function firstHost(nodes: TreeNode[]): string {
  for (const n of nodes) {
    if (n.type === "folder") {
      const h = firstHost(n.children);
      if (h) return h;
      continue;
    }
    const url = n.url.trim();
    if (!url) continue;
    try {
      const host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `http://${url}`).hostname.toLowerCase();
      return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(host) ? host : "";
    } catch {
      return "";
    }
  }
  return "";
}
