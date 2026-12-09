import "./VarField.css";
import { createContext, useContext, type ReactNode } from "react";
import type { VarLayer } from "../lib/vars";
import { UrlInput, type VarInfo } from "./UrlInput";

/** What a request pane knows about its {{variables}}: the address bar's lookup and layers, for the fields under it. */
export type VarScopeValue = { lookup: (name: string) => VarInfo; vars: VarLayer[]; readOnly?: boolean };

const VarCtx = createContext<VarScopeValue | null>(null);

/** Gives every VarField inside it the request's variables. Outside one (dialogs, collection settings) a VarField is a plain input. */
export function VarScope({ value, children }: { value: VarScopeValue; children: ReactNode }) {
  return <VarCtx.Provider value={value}>{children}</VarCtx.Provider>;
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** extra classes on the box, beside "field" */
  className?: string;
  /** whole-field names to offer as you type, e.g. header keys */
  names?: string[];
  /** focusing the empty field opens the `names` list */
  openOnFocus?: boolean;
  "aria-label"?: string;
};

/**
 * A one-line text field. Inside a VarScope it colours {{variables}}, shows their value on hover and offers
 * them after `{{`, as the address bar does; elsewhere it is the plain input it replaces.
 */
export function VarField({ value, onChange, placeholder, className, names, openOnFocus, ...aria }: Props) {
  const scope = useContext(VarCtx);
  const cls = className ? `field ${className}` : "field";
  // no variables here, but names to offer: the same line without the {{variable}} pills
  if (!scope && names?.length)
    return (
      <UrlInput plain className={`${cls} var-field`} names={names} openOnFocus={openOnFocus} spellCheck={false} value={value} placeholder={placeholder} onChange={onChange} {...aria} />
    );
  if (!scope)
    return <input className={cls} spellCheck={false} autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} {...aria} />;
  return (
    <UrlInput
      plain
      className={`${cls} var-field`}
      lookup={scope.lookup}
      vars={scope.vars}
      names={names}
      openOnFocus={openOnFocus}
      readOnly={scope.readOnly}
      spellCheck={false}
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      {...aria}
    />
  );
}
