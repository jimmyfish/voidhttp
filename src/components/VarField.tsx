import "./VarField.css";
import { createContext, useContext, type ReactNode } from "react";
import { DYNAMIC, GLOBALS_ID, resolve, sourceOf, type VarLayer } from "../lib/vars";
import { isSecretKey } from "../lib/mask";
import { useScope, useStore } from "../store";
import { UrlInput, type VarInfo } from "./UrlInput";

/** What a request pane knows about its {{variables}}: the address bar's lookup and layers, for the fields under it. */
export type VarScopeValue = { lookup: (name: string) => VarInfo; vars: VarLayer[]; readOnly?: boolean };

const VarCtx = createContext<VarScopeValue | null>(null);

/** The request's variables, inside a VarScope (the code editor's hover card asks it too); null outside one. */
export const useVarScope = () => useContext(VarCtx);

/** The address bar's lookup for a tab: what the hover card over a {{name}} says, the one every field and editor shows. */
export function useVarLookup(tabId: string): (name: string) => VarInfo {
  const { scope, layers, env, col: varCol } = useScope(tabId);
  const st = useStore.getState(); // actions only
  // once per name per render: the address bar asks for every {{token}}, and a URL may repeat one many times
  const looked = new Map<string, VarInfo>();
  const lookupOnce = (name: string): VarInfo => {
    // where a {{name}} in the address bar gets its value; the environment overrides the collection, the collection the
    // project's globals, those the globals every project shares
    const hit = sourceOf(name, layers);
    // a tooltip shows the value: a small budget keeps a variable that grows on expansion cheap
    if (hit)
      return {
        kind: "value",
        value: resolve(hit.v.value, scope, 0, 1 << 12),
        source: hit.layer.source,
        secret: isSecretKey(name),
        onEdit: () => st.openModal({ kind: "environments", select: hit.layer.id }),
      };
    if (DYNAMIC.includes(name)) return { kind: "dynamic" };
    // no environment and no collection: it can still go in the project's globals
    const target = env ?? varCol ?? { id: GLOBALS_ID, name: "Globals" };
    return {
      kind: "missing",
      addLabel: `Add to ${target.name}`,
      onAdd: () => st.openModal({ kind: "environments", select: target.id, addVar: name }),
    };
  };
  return (name) => {
    const known = looked.get(name);
    if (known) return known;
    const info = lookupOnce(name);
    looked.set(name, info);
    return info;
  };
}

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
