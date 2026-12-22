import { createContext } from "react";
import type { Collection, ExampleRef, SavedRef } from "../types";
import { findNode, type DropWhere } from "../lib/model";

export type DragItem =
  /** count: how many rows a multi-select drag carries (the ghost shows it) */
  | { kind: "node"; collectionId: string; nodeId: string; name: string; method?: string; count?: number }
  | { kind: "collection"; collectionId: string; name: string };
export type Drop = { collectionId: string; targetId: string; where: DropWhere };

/** Drag state shared by every row of the tree: which rows are lifted, where they would land, and how to start a drag. */
export const DragCtx = createContext<{ dragIds: string[]; drop: Drop | null; start: (e: React.MouseEvent, item: DragItem) => void }>({
  dragIds: [],
  drop: null,
  start: () => undefined,
});

/**
 * The sidebar selection: requests and folders (never collections). A plain click selects one row without showing it
 * (the open tab's row already reads as current); ⌘-click or ⇧-click make it `multi`, and only then do rows tint.
 */
export type Sel = { ids: Set<string>; multi: boolean; anchor: string | null };
export const NO_SEL: Sel = { ids: new Set(), multi: false, anchor: null };

export const SelCtx = createContext<{
  sel: Sel;
  /** a click on a row: true when it only changed the selection (the row must not open or toggle) */
  click: (e: React.MouseEvent, id: string, isCollection: boolean) => boolean;
  /** select just this row, quietly (a right-click or drag outside the selection) */
  only: (id: string) => void;
  clear: () => void;
  /** the selected rows as they act: tree order, a row inside a selected folder left out */
  refs: () => SavedRef[];
}>({ sel: NO_SEL, click: () => false, only: () => undefined, clear: () => undefined, refs: () => [] });

export const nodeOf = (collections: Collection[], r: SavedRef) => findNode(collections.find((c) => c.id === r.collectionId)?.children ?? [], r.nodeId);

/**
 * Which collections and folders are open, kept here (not per row) so ⌥→ / ⌥← can open or close them all.
 * A collection starts open, a folder closed.
 */
export const OpenCtx = createContext<{ isOpen: (id: string, byDefault: boolean) => boolean; setOpen: (id: string, open: boolean) => void }>({
  isOpen: (_, d) => d,
  setOpen: () => undefined,
});

/**
 * Active tab's saved request/example and the precomputed set of ancestor folder IDs holding it,
 * computed once in Sidebar so individual tree nodes don't subscribe to the store or scan subtrees.
 */
export const ActiveCtx = createContext<{
  activeNodeId?: string;
  activeEx?: ExampleRef;
  activeAncestors: ReadonlySet<string>;
}>({
  activeAncestors: new Set(),
});

/** Focus a row's clickable body once it has rendered (after a rename, or a collapse that hid the focused row). */
export const focusRow = (id: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.tree .row[data-id="${CSS.escape(id)}"] > button.row-main`)?.focus());
