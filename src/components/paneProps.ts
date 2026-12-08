import type { ReactNode } from "react";
import type { RequestTab } from "../types";
import type { Level } from "../lib/inherit";
import type { VarLayer } from "../lib/vars";
import type { VarInfo } from "./UrlInput";

/** What RequestPane hands every protocol's request pane. */
export interface PaneProps {
  tab: RequestTab;
  grow: number;
  lookup: (name: string) => VarInfo;
  /** the tab's variable layers, for the address bar's {{ list */
  vars: VarLayer[];
  /** {{vars}} in the address (URL, brokers, project ID) with no value */
  missing: string[];
  /** where the request lives, for the title row */
  path: string;
  /** Save and its state, shared with HTTP requests */
  saveControls: ReactNode;
}

/** A pane with the method menu: picking another method switches the tab. */
export interface SwitchProps {
  /** switch the tab to another method */
  onKind: (method: string) => void;
}

/** A pane whose request takes auth and headers from its collection and folders. */
export interface InheritProps {
  authEditor: ReactNode;
  /** the collection and folders it takes auth and headers from, computed once by RequestPane */
  levels: Level[];
}
