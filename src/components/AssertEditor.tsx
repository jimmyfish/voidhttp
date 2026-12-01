import "./AssertEditor.css";
import { useState } from "react";
import type { AssertRule, AssertTarget, Assertion, ScriptTest } from "../types";
import { RULES, TARGETS, TYPES, hasPath, newAssertion, noValue, unitOf } from "../lib/assert";
import { Select } from "./Select";
import { CircleCheck, CircleX, X, ico } from "./Icon";

/** What a new row starts as, by target: the usual check for each. */
const START: Record<AssertTarget, [AssertRule, string]> = {
  status: ["eq", "200"],
  statusText: ["eq", ""],
  time: ["lt", ""],
  size: ["lt", ""],
  header: ["exists", ""],
  body: ["eq", ""],
};

/**
 * The Assert tab: checks on the response as rows of data, no script. Each row says what it reads
 * (target, plus a header name or JSONPath), how it compares (rule) and with what (expected), and what
 * the last send actually had.
 */
export function AssertEditor({ rows, onChange, results }: { rows: Assertion[]; onChange: (rows: Assertion[]) => void; results?: ScriptTest[] }) {
  const [added, setAdded] = useState<string>();
  const update = (id: string, patch: Partial<Assertion>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const add = (target: AssertTarget, rule?: AssertRule, value?: string) => {
    const [r, v] = START[target];
    const row = newAssertion(target, rule ?? r, value ?? v);
    setAdded(row.id);
    onChange([...rows, row]);
  };

  return (
    <>
      <table className="kv as-table">
        <thead>
          <tr>
            <th className="check">
              <span className="visually-hidden">Enabled</span>
            </th>
            <th className="as-target">Target</th>
            <th>Path or name</th>
            <th className="as-rule">Rule</th>
            <th>Expected</th>
            <th className="as-last-cell">Last send</th>
            <th className="del">
              <span className="visually-hidden">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const res = results?.find((t) => t.assert === r.id);
            const unit = unitOf(r.target);
            const focus = r.id === added;
            return (
              <tr key={r.id} className={r.enabled ? "" : "off"}>
                <td className="check">
                  <input type="checkbox" aria-label="Enabled" checked={r.enabled} onChange={(e) => update(r.id, { enabled: e.target.checked })} />
                </td>
                <td>
                  <Select
                    className="field"
                    aria-label="Target"
                    value={r.target}
                    onChange={(e) => {
                      const target = e.target.value as AssertTarget;
                      update(r.id, { target, ...(!hasPath(target) && { path: "" }) });
                    }}
                  >
                    {TARGETS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </td>
                <td>
                  {hasPath(r.target) ? (
                    <input
                      className="field"
                      spellCheck={false}
                      autoFocus={focus}
                      aria-label={r.target === "header" ? "Header name" : "JSONPath"}
                      placeholder={r.target === "header" ? "Content-Type" : "$ (the whole body)"}
                      value={r.path}
                      onChange={(e) => update(r.id, { path: e.target.value })}
                    />
                  ) : (
                    <span className="as-none" aria-hidden="true" />
                  )}
                </td>
                <td>
                  <Select className="field" aria-label="Rule" value={r.rule} onChange={(e) => update(r.id, { rule: e.target.value as AssertRule })}>
                    {RULES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </Select>
                </td>
                <td>
                  {noValue(r.rule) ? (
                    <span className="as-none" aria-hidden="true" />
                  ) : r.rule === "type" ? (
                    <Select className="field" aria-label="Expected type" value={r.value.trim().toLowerCase()} onChange={(e) => update(r.id, { value: e.target.value })}>
                      {!(TYPES as readonly string[]).includes(r.value.trim().toLowerCase()) && <option value={r.value.trim().toLowerCase()}>Pick a type</option>}
                      {TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <span className={unit ? "unit-field" : "as-value"}>
                      <input
                        className="field"
                        spellCheck={false}
                        autoFocus={focus && !hasPath(r.target)}
                        aria-label="Expected"
                        placeholder={r.rule === "in" || r.rule === "notIn" ? "a, b, c" : r.rule === "matches" ? "^cus_" : "Expected"}
                        value={r.value}
                        onChange={(e) => update(r.id, { value: e.target.value })}
                      />
                      {unit && <span className="unit">{unit}</span>}
                    </span>
                  )}
                </td>
                <td className="as-last-cell">
                  {!r.enabled ? (
                    <span className="as-last as-skip">Off</span>
                  ) : res ? (
                    <span className={`as-last ${res.passed ? "is-ok" : "is-fail"}`} title={res.passed ? "Passed on the last send" : (res.error ?? "Failed on the last send")}>
                      {res.passed ? <CircleCheck {...ico} /> : <CircleX {...ico} />}
                      <span>{res.actual ?? res.error}</span>
                    </span>
                  ) : null}
                </td>
                <td className="del">
                  <button type="button" className="icon-btn" title="Remove" aria-label="Remove row" onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
                    <X {...ico} />
                  </button>
                </td>
              </tr>
            );
          })}
          <tr className="add">
            <td className="check" />
            <td>
              <Select className="field as-pick" aria-label="Add a check" value="" onChange={(e) => e.target.value && add(e.target.value as AssertTarget)}>
                <option value="">Add a check</option>
                {TARGETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </td>
            <td />
            <td />
            <td />
            <td className="as-last-cell" />
            <td className="del" />
          </tr>
        </tbody>
      </table>
      {rows.length ? (
        <p className="kv-note">
          Checked after every send, after the post-response script. Body paths are JSONPath, like <code>$.data[0].id</code>. Expected values can use{" "}
          <code>{"{{variables}}"}</code>.
        </p>
      ) : (
        <>
          <p className="kv-note">
            Check the response without writing a script. Results show in the response's Tests tab next to any <code>pm.test</code>.
          </p>
          <p className="kv-note">
            <button type="button" className="link" onClick={() => add("status", "eq", "200")}>
              Add “Status code equals 200”
            </button>
          </p>
        </>
      )}
    </>
  );
}
