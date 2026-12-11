import "./Icon.css";
import type { JSX, SVGProps } from "react";
import { PH, type PhName } from "./phosphor";

/** Icons: Phosphor, duotone weight (MIT, the notice is in phosphor.ts), on its 256 grid, as ypacapy draws them; ×, +, ✓,
 *  the sidebar toggles, check-check, equal, list-filter and menu are line drawings in its style. The exports keep the
 *  Lucide names voidHTTP used before. The app mark is voidHTTP's own. */
export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref" | "children" | "name"> & { size?: number | string };
export type IconType = (props: IconProps) => JSX.Element;

// one component draws every icon; the <g> stops .ico's stroke (a line icon's default) from reaching Phosphor's
// filled shapes. The drawings are fixed strings from phosphor.ts, never user input.
export function PhIcon({ name, size = 24, ...rest }: IconProps & { name: PhName }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 256 256" {...rest}>
      <g fill="none" stroke="none" dangerouslySetInnerHTML={{ __html: PH[name] }} />
    </svg>
  );
}

export const ArrowDown: IconType = (p) => <PhIcon {...p} name="arrow-down" />;
export const ArrowLeftToLine: IconType = (p) => <PhIcon {...p} name="arrow-left-to-line" />;
export const ArrowRight: IconType = (p) => <PhIcon {...p} name="arrow-right" />;
export const ArrowRightToLine: IconType = (p) => <PhIcon {...p} name="arrow-right-to-line" />;
export const ArrowDownWideNarrow: IconType = (p) => <PhIcon {...p} name="arrow-down-wide-narrow" />;
export const ArrowUp: IconType = (p) => <PhIcon {...p} name="arrow-up" />;
export const ArrowUpNarrowWide: IconType = (p) => <PhIcon {...p} name="arrow-up-narrow-wide" />;
export const Ban: IconType = (p) => <PhIcon {...p} name="ban" />;
export const Bookmark: IconType = (p) => <PhIcon {...p} name="bookmark" />;
export const BookmarkPlus: IconType = (p) => <PhIcon {...p} name="bookmark-plus" />;
export const Braces: IconType = (p) => <PhIcon {...p} name="braces" />;
export const Bug: IconType = (p) => <PhIcon {...p} name="bug" />;
export const CheckCheck: IconType = (p) => <PhIcon {...p} name="check-check" />;
export const ChevronDown: IconType = (p) => <PhIcon {...p} name="chevron-down" />;
export const ChevronLeft: IconType = (p) => <PhIcon {...p} name="chevron-left" />;
export const ChevronRight: IconType = (p) => <PhIcon {...p} name="chevron-right" />;
export const ChevronUp: IconType = (p) => <PhIcon {...p} name="chevron-up" />;
export const ChevronsDownUp: IconType = (p) => <PhIcon {...p} name="chevrons-down-up" />;
export const ChevronsUpDown: IconType = (p) => <PhIcon {...p} name="chevrons-up-down" />;
export const CircleHelp: IconType = (p) => <PhIcon {...p} name="circle-help" />;
export const Clock: IconType = (p) => <PhIcon {...p} name="clock" />;
export const CircleArrowDown: IconType = (p) => <PhIcon {...p} name="circle-arrow-down" />;
export const CircleCheck: IconType = (p) => <PhIcon {...p} name="circle-check" />;
export const CircleAlert: IconType = (p) => <PhIcon {...p} name="circle-alert" />;
export const CircleX: IconType = (p) => <PhIcon {...p} name="circle-x" />;
export const CircleStop: IconType = (p) => <PhIcon {...p} name="circle-stop" />;
export const CircleDashed: IconType = (p) => <PhIcon {...p} name="circle-dashed" />;
export const CircleDot: IconType = (p) => <PhIcon {...p} name="circle-dot" />;
export const Check: IconType = (p) => <PhIcon {...p} name="check" />;
export const CodeXml: IconType = (p) => <PhIcon {...p} name="code-xml" />;
export const Copy: IconType = (p) => <PhIcon {...p} name="copy" />;
export const CopyPlus: IconType = (p) => <PhIcon {...p} name="copy-plus" />;
export const CopyX: IconType = (p) => <PhIcon {...p} name="copy-x" />;
export const CornerDownLeft: IconType = (p) => <PhIcon {...p} name="corner-down-left" />;
export const CornerDownRight: IconType = (p) => <PhIcon {...p} name="corner-down-right" />;
export const Cloud: IconType = (p) => <PhIcon {...p} name="cloud" />;
export const Download: IconType = (p) => <PhIcon {...p} name="download" />;
export const Ellipsis: IconType = (p) => <PhIcon {...p} name="ellipsis" />;
export const Equal: IconType = (p) => <PhIcon {...p} name="equal" />;
export const ExternalLink: IconType = (p) => <PhIcon {...p} name="external-link" />;
export const Eye: IconType = (p) => <PhIcon {...p} name="eye" />;
export const EyeOff: IconType = (p) => <PhIcon {...p} name="eye-off" />;
export const FileBadge: IconType = (p) => <PhIcon {...p} name="file-badge" />;
export const FileCode: IconType = (p) => <PhIcon {...p} name="file-code" />;
export const FileJson: IconType = (p) => <PhIcon {...p} name="file-json" />;
export const FileKey: IconType = (p) => <PhIcon {...p} name="file-key" />;
export const FileOutput: IconType = (p) => <PhIcon {...p} name="file-output" />;
export const FilePenLine: IconType = (p) => <PhIcon {...p} name="file-pen-line" />;
export const FilePlus: IconType = (p) => <PhIcon {...p} name="file-plus" />;
export const FileText: IconType = (p) => <PhIcon {...p} name="file-text" />;
export const FileUp: IconType = (p) => <PhIcon {...p} name="file-up" />;
export const FileX: IconType = (p) => <PhIcon {...p} name="file-x" />;
export const Filter: IconType = (p) => <PhIcon {...p} name="filter" />;
export const Folder: IconType = (p) => <PhIcon {...p} name="folder" />;
export const FolderInput: IconType = (p) => <PhIcon {...p} name="folder-input" />;
export const FolderOpen: IconType = (p) => <PhIcon {...p} name="folder-open" />;
export const FolderPlus: IconType = (p) => <PhIcon {...p} name="folder-plus" />;
export const GitCompareArrows: IconType = (p) => <PhIcon {...p} name="git-compare-arrows" />;
// About: the Support us note
export const HandHeart: IconType = (p) => <PhIcon {...p} name="hand-heart" />;
export const HardDrive: IconType = (p) => <PhIcon {...p} name="hard-drive" />;
export const Globe: IconType = (p) => <PhIcon {...p} name="globe" />;
export const HistoryIcon: IconType = (p) => <PhIcon {...p} name="history" />;
export const House: IconType = (p) => <PhIcon {...p} name="house" />;
export const Info: IconType = (p) => <PhIcon {...p} name="info" />;
export const KeyRound: IconType = (p) => <PhIcon {...p} name="key-round" />;
export const Import: IconType = (p) => <PhIcon {...p} name="import" />;
export const Keyboard: IconType = (p) => <PhIcon {...p} name="keyboard" />;
export const Link: IconType = (p) => <PhIcon {...p} name="link" />;
export const Layers: IconType = (p) => <PhIcon {...p} name="layers" />;
export const LibraryBig: IconType = (p) => <PhIcon {...p} name="library-big" />;
export const ListFilter: IconType = (p) => <PhIcon {...p} name="list-filter" />;
export const ListX: IconType = (p) => <PhIcon {...p} name="list-x" />;
export const LoaderCircle: IconType = (p) => <PhIcon {...p} name="loader-circle" />;
export const Lock: IconType = (p) => <PhIcon {...p} name="lock" />;
export const LockOpen: IconType = (p) => <PhIcon {...p} name="lock-open" />;
export const Menu: IconType = (p) => <PhIcon {...p} name="menu" />;
export const PanelBottom: IconType = (p) => <PhIcon {...p} name="panel-bottom" />;
export const PanelLeftClose: IconType = (p) => <PhIcon {...p} name="panel-left-close" />;
export const PanelLeftOpen: IconType = (p) => <PhIcon {...p} name="panel-left-open" />;
export const PanelRight: IconType = (p) => <PhIcon {...p} name="panel-right" />;
export const Pause: IconType = (p) => <PhIcon {...p} name="pause" />;
export const Play: IconType = (p) => <PhIcon {...p} name="play" />;
export const Pin: IconType = (p) => <PhIcon {...p} name="pin" />;
export const PinOff: IconType = (p) => <PhIcon {...p} name="pin-off" />;
export const Plug: IconType = (p) => <PhIcon {...p} name="plug" />;
export const Paperclip: IconType = (p) => <PhIcon {...p} name="paperclip" />;
export const Pencil: IconType = (p) => <PhIcon {...p} name="pencil" />;
export const Network: IconType = (p) => <PhIcon {...p} name="network" />;
export const Plus: IconType = (p) => <PhIcon {...p} name="plus" />;
export const RefreshCw: IconType = (p) => <PhIcon {...p} name="refresh-cw" />;
export const RotateCcw: IconType = (p) => <PhIcon {...p} name="rotate-ccw" />;
export const Scale: IconType = (p) => <PhIcon {...p} name="scale" />;
export const Save: IconType = (p) => <PhIcon {...p} name="save" />;
export const ScanSearch: IconType = (p) => <PhIcon {...p} name="scan-search" />;
export const Search: IconType = (p) => <PhIcon {...p} name="search" />;
export const SearchX: IconType = (p) => <PhIcon {...p} name="search-x" />;
export const Send: IconType = (p) => <PhIcon {...p} name="send" />;
export const SendHorizontal: IconType = (p) => <PhIcon {...p} name="send-horizontal" />;
export const ShieldOff: IconType = (p) => <PhIcon {...p} name="shield-off" />;
export const Shuffle: IconType = (p) => <PhIcon {...p} name="shuffle" />;
export const Server: IconType = (p) => <PhIcon {...p} name="server" />;
export const Settings2: IconType = (p) => <PhIcon {...p} name="settings-2" />;
export const SlidersHorizontal: IconType = (p) => <PhIcon {...p} name="sliders-horizontal" />;
export const SunMoon: IconType = (p) => <PhIcon {...p} name="sun-moon" />;
export const Table2: IconType = (p) => <PhIcon {...p} name="table-2" />;
export const Timer: IconType = (p) => <PhIcon {...p} name="timer" />;
export const Trash2: IconType = (p) => <PhIcon {...p} name="trash-2" />;
export const TriangleAlert: IconType = (p) => <PhIcon {...p} name="triangle-alert" />;
export const Type: IconType = (p) => <PhIcon {...p} name="type" />;
export const Undo2: IconType = (p) => <PhIcon {...p} name="undo-2" />;
export const Unplug: IconType = (p) => <PhIcon {...p} name="unplug" />;
export const WandSparkles: IconType = (p) => <PhIcon {...p} name="wand-sparkles" />;
export const WrapText: IconType = (p) => <PhIcon {...p} name="wrap-text" />;
export const X: IconType = (p) => <PhIcon {...p} name="x" />;
export const ZoomIn: IconType = (p) => <PhIcon {...p} name="zoom-in" />;
export const ZoomOut: IconType = (p) => <PhIcon {...p} name="zoom-out" />;
export const Radio: IconType = (p) => <PhIcon {...p} name="radio" />;
/** GitHub's mark, Phosphor's own (About) */
export const Github: IconType = (p) => <PhIcon {...p} name="github" />;

/** Spread on any icon: <Plus {...ico} /> */
export const ico = { size: 16, className: "ico", "aria-hidden": true } as const;
export const icoLg = { size: 22, className: "ico ico-lg", "aria-hidden": true } as const;

/** The app mark: the same two rings as the app icon. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6" fill="none" strokeWidth="2" style={{ stroke: "var(--color-accent)" }} />
      <circle cx="8" cy="8" r="2.25" fill="none" strokeWidth="1.5" style={{ stroke: "var(--color-ok)" }} />
    </svg>
  );
}
