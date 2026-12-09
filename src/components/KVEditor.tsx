import "./KVEditor.css";
import { useRef } from "react";
import { Select } from "./Select";
import type { KV, MultipartField } from "../types";
import { kv } from "../lib/model";
import { open } from "@tauri-apps/plugin-dialog";
import { Paperclip, X, ico } from "./Icon";
import { VarField } from "./VarField";

type Row = KV | MultipartField;

interface Props<T extends Row> {
  rows: T[];
  onChange: (rows: T[]) => void;
  /** column heads */
  nameLabel?: string;
  valueLabel?: string;
  /** placeholder of the trailing blank row, e.g. "Add a param" */
  addLabel?: string;
  /** multipart mode: each row can be text or a file path */
  files?: boolean;
  /** names the key column offers as you type (header keys) */
  names?: string[];
  /** values the value column offers for a row's key (a header's fixed values); opens when the empty value is focused */
  values?: (key: string) => string[] | undefined;
}

/** Key/value table. An always-present trailing blank row grows the list as you type. */
export function KVEditor<T extends Row>({ rows, onChange, nameLabel = "Name", valueLabel = "Value", addLabel = "Add a row", files, names, values }: Props<T>) {
  // Stable id for the trailing blank row, so focus survives re-renders.
  const blankRef = useRef<T | null>(null);
  if (!blankRef.current || rows.some((r) => r.id === blankRef.current!.id)) {
    blankRef.current = (files ? { ...kv(), kind: "text" } : kv()) as T;
  }
  const blank = blankRef.current;
  const all = [...rows, blank];

  const update = (i: number, patch: Partial<Row>) => {
    const next = all.map((r, j) => (j === i ? ({ ...r, ...patch } as T) : r));
    // drop the trailing blank unless it was just filled
    const last = next[next.length - 1];
    const touched = last.key || last.value || (files && (last as MultipartField).kind === "file");
    onChange(touched ? next : next.slice(0, -1));
  };
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));

  const pickFile = async (i: number) => {
    const path = await open({ multiple: false, directory: false });
    if (typeof path === "string") update(i, { value: path, kind: "file" } as Partial<MultipartField>);
  };

  return (
    <table className="kv">
      <thead>
        <tr>
          <th className="check">
            <span className="visually-hidden">Enabled</span>
          </th>
          <th>{nameLabel}</th>
          <th>{valueLabel}</th>
          {files && <th style={{ width: 110 }}>Type</th>}
          <th className="del">
            <span className="visually-hidden">Remove</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {all.map((r, i) => {
          const isBlank = i === rows.length;
          const isFile = files && (r as MultipartField).kind === "file";
          return (
            <tr key={r.id} className={isBlank ? "add" : r.enabled ? "" : "off"}>
              <td className="check">
                {!isBlank && (
                  <input type="checkbox" aria-label="Enabled" checked={r.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} />
                )}
              </td>
              <td>
                <VarField
                  aria-label={nameLabel}
                  placeholder={isBlank ? addLabel : nameLabel}
                  names={names}
                  value={r.key}
                  onChange={(key) => update(i, { key })}
                />
              </td>
              <td>
                {isFile ? (
                  <button type="button" className="btn file-pick" onClick={() => pickFile(i)} title={r.value}>
                    <Paperclip {...ico} />
                    <span>{r.value.split(/[\\/]/).pop() || "Choose file…"}</span>
                  </button>
                ) : (
                  <VarField
                    aria-label={valueLabel}
                    placeholder={valueLabel}
                    names={values?.(r.key)}
                    openOnFocus
                    value={r.value}
                    onChange={(value) => update(i, { value })}
                  />
                )}
              </td>
              {files && (
                <td>
                  <Select
                    className="field"
                    aria-label="Field type"
                    value={(r as MultipartField).kind}
                    onChange={(e) => update(i, { kind: e.target.value, value: "" } as Partial<MultipartField>)}
                  >
                    <option value="text">Text</option>
                    <option value="file">File</option>
                  </Select>
                </td>
              )}
              <td className="del">
                {!isBlank && (
                  <button type="button" className="icon-btn" title="Remove" aria-label="Remove row" onClick={() => remove(i)}>
                    <X {...ico} />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Values for the URL path's `:name` segments. Rows come from the URL: names are read-only and
 * there is no add or remove; renaming or removing one happens in the URL.
 */
export function PathVarsEditor({ rows, onChange }: { rows: KV[]; onChange: (rows: KV[]) => void }) {
  return (
    <table className="kv kv--path">
      <thead>
        <tr>
          <th className="check">
            <span className="visually-hidden">Enabled</span>
          </th>
          <th>Name</th>
          <th>Value</th>
          <th className="del">
            <span className="visually-hidden">Remove</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className={r.value ? "" : "is-missing"}>
            <td className="check" />
            <td>
              <span className="kv-key">{r.key}</span>
            </td>
            <td>
              <VarField
                aria-label={`Value of :${r.key}`}
                placeholder="Value"
                value={r.value}
                onChange={(value) => onChange(rows.map((x) => (x.id === r.id ? { ...x, value } : x)))}
              />
            </td>
            <td className="del" />
          </tr>
        ))}
      </tbody>
    </table>
  );
}
