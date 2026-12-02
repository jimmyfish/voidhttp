import { useState } from "react";
import { noteLines } from "../lib/updater";
import { ChevronDown, ico } from "./Icon";

/** Notes longer than this fold behind "Show all n changes". */
const NOTES_SHOWN = 3;

/**
 * Release notes, shared by About and Settings > Updates: the first few changes, the rest behind "Show all n changes"
 * in a list that scrolls. Styles: .rel-notes in src/styles.css (beside .upd-notes).
 */
export function ReleaseNotes({ notes }: { notes?: string }) {
  const lines = noteLines(notes);
  const [open, setOpen] = useState(false);
  if (!lines.length) return null;
  const more = lines.length > NOTES_SHOWN;
  return (
    <div className="rel-notes" data-open={open || undefined}>
      <ul className="upd-notes">
        {(open ? lines : lines.slice(0, NOTES_SHOWN)).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {more && (
        <button type="button" className="upd-link rel-notes-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show less" : `Show all ${lines.length} changes`}
          <ChevronDown {...ico} />
        </button>
      )}
    </div>
  );
}
