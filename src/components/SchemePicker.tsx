import "./SchemePicker.css";
import type { CSSProperties } from "react";
import { useStore } from "../store";
import { SetPicker, type PickItem } from "./SetPicker";
import { BUILTIN, SCHEMES, isDark, schemeInk, schemeSwatch, type BuiltinId } from "../lib/themes";

/** Every scheme the picker can offer, built-in first, with the lightness that decides its slot. */
const PICKS = [
  ...(Object.keys(BUILTIN) as BuiltinId[]).map((id) => ({ id, name: BUILTIN[id].name, family: "voidHTTP", dark: BUILTIN[id].dark as boolean })),
  ...SCHEMES.map((s) => ({ id: s.id, name: s.name, family: s.family, dark: isDark(s) })),
];

/** A scheme's chip: three lines of code in its own colours on its own background, as the editor would colour them. */
function SchemeChip({ id }: { id: string }) {
  const [bg, green, yellow, blue, red] = schemeSwatch(id);
  const style = { "--sw-bg": bg, "--sw-fg": schemeInk(id), "--sw-1": green, "--sw-2": yellow, "--sw-3": blue, "--sw-4": red } as CSSProperties;
  return (
    <span className="scheme-chip" aria-hidden="true" style={style}>
      <span>
        <b className="k" />
        <b className="t" />
      </span>
      <span>
        <b className="t2" />
        <b className="s" />
      </span>
      <span>
        <b className="n" />
        <b className="e" />
      </span>
    </span>
  );
}

/**
 * One colour scheme slot: the scheme's chip and a searchable menu of the schemes of that slot's tone
 * (light schemes for the light slot, dark for the dark), grouped by family. A saved pick of the other tone,
 * from before the menu filtered, stays listed. The highlighted scheme shows on the whole app until Enter,
 * a click, or Escape (which puts the saved one back). Preview: .hallmark/preview/themepicker.html.
 */
export function SchemeRow(p: { id: string; label: string; desc: string; tone: "light" | "dark"; value: string; onChange: (id: string) => void }) {
  const setPeek = useStore((s) => s.setThemePeek);
  // every word must hit the name or the family: "mono", "gruv", "pro spec"
  const items = (q: string): PickItem[] => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return PICKS.filter((x) => (x.dark === (p.tone === "dark") || x.id === p.value) && words.every((w) => `${x.name} ${x.family}`.toLowerCase().includes(w))).map(
      (x) => ({ value: x.id, label: x.name, group: x.family, lead: <SchemeChip id={x.id} /> }),
    );
  };

  return (
    <div className="set-item">
      <div className="set-text">
        <span className="set-label">{p.label}</span>
        <span className="desc">{p.desc}</span>
      </div>
      <div className="set-ctl">
        <SchemeChip id={p.value} />
        <SetPicker
          id={p.id}
          label={p.label}
          menuLabel={`Pick a ${p.tone} scheme`}
          face={<span className="name">{PICKS.find((x) => x.id === p.value)?.name ?? BUILTIN["void-light"].name}</span>}
          value={p.value}
          items={items}
          search="Search themes"
          empty="No scheme matches"
          onPick={p.onChange}
          onPeek={setPeek}
        />
      </div>
    </div>
  );
}
