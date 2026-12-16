import type { InputHTMLAttributes } from "react";
import { Search, ico } from "./Icon";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className"> & { value: string; onChange: (v: string) => void };

/** The search box with the magnifier inside (.search in styles.css): the sidebar, Shortcuts, the schema docs, HAR review, the Settings pickers. */
export function SearchField({ value, onChange, ...input }: Props) {
  return (
    <div className="search">
      <Search {...ico} />
      <input className="field" {...input} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
