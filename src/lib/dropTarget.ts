/**
 * Places in the window that take a dropped file themselves (a binary body) instead of Import.
 * DropImport asks here first: a drop over a registered element goes to it, anywhere else opens Import.
 */
export interface DropTarget {
  el: HTMLElement;
  /** a file is held over the element (paths from the drag's start), or left it */
  over: (paths: string[] | null) => void;
  drop: (paths: string[]) => void;
}

const targets = new Set<DropTarget>();

export function addDropTarget(t: DropTarget): () => void {
  targets.add(t);
  return () => {
    targets.delete(t);
  };
}

/** The registered element under a point of the drag event, in CSS pixels. Hidden ones (zero size) never match. */
export function dropTargetAt(x: number, y: number): DropTarget | undefined {
  for (const t of targets) {
    const r = t.el.getBoundingClientRect();
    if (r.width && r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return t;
  }
  return undefined;
}
