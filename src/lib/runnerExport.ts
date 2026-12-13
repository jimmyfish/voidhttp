/**
 * A finished run written out: JUnit XML for CI dashboards, a plain HTML report to read or send, and JSON for scripts.
 * None of them carries response bodies or headers: those can hold tokens and personal data, and the run already
 * kept them in the app.
 */
import { runSummary } from "./runner";
import type { RunResult, RunState } from "../types";

// characters XML 1.0 can't hold at all, not even escaped
function stripInvalid(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    const ok = c === 0x9 || c === 0xa || c === 0xd || (c >= 0x20 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd) || (c >= 0x10000 && c <= 0x10ffff);
    if (ok) out += ch;
  }
  return out;
}

const xmlText = (s: string) => stripInvalid(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// line breaks and tabs in an attribute would be folded to spaces by any XML reader unless written as references
const xmlAttr = (s: string) =>
  xmlText(s).replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/\n/g, "&#10;").replace(/\r/g, "&#13;").replace(/\t/g, "&#9;");

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const secs = (ms: number | undefined) => ((ms ?? 0) / 1000).toFixed(3);

/** "Folder / Request", or just the request at the top. */
const fullName = (r: RunResult) => (r.folder ? `${r.folder} / ${r.name}` : r.name);

/** The results grouped by iteration, in iteration order. */
function byIteration(run: RunState): { iteration: number; results: RunResult[]; row?: Record<string, string> }[] {
  const groups = new Map<number, RunResult[]>();
  for (const r of run.results) {
    const list = groups.get(r.iteration);
    if (list) list.push(r);
    else groups.set(r.iteration, [r]);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([iteration, results]) => ({ iteration, results, row: run.data?.rows[iteration - 1] }));
}

/** Every reason a result failed, one per line: the send's error, a script that threw, then each failed test. */
function failures(r: RunResult): string[] {
  const out: string[] = [];
  if (r.error) out.push(`Error: ${r.error}`);
  if (r.scriptError) {
    const where = r.scriptError.from ? ` (${r.scriptError.from.name})` : "";
    out.push(`${r.scriptError.src === "pre" ? "Pre-request" : "Post-response"} script${where}: ${r.scriptError.message}${r.scriptError.line ? ` (line ${r.scriptError.line})` : ""}`);
  }
  for (const t of r.tests) if (t.passed === false && !t.skipped) out.push(t.error ? `${t.name}: ${t.error}` : t.name);
  return out;
}

/** The short line a failure leads with. */
function failureMessage(r: RunResult): string {
  if (r.error) return r.error;
  if (r.scriptError) return r.scriptError.message;
  const n = r.tests.filter((t) => t.passed === false && !t.skipped).length;
  return n === 1 ? "1 check failed" : `${n} checks failed`;
}

const logLines = (r: RunResult) => r.logs.map((l) => `[${l.src}${l.from ? ` ${l.from}` : ""}] ${l.level}: ${l.text}`).join("\n");

/** JUnit XML: one test suite per iteration, one test case per send. */
export function runToJUnit(run: RunState, target: string): string {
  const sum = runSummary(run);
  const total = run.results.length;
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  out.push(`<testsuites name="${xmlAttr(target)}" tests="${total}" failures="${sum.failed}" time="${secs(sum.totalMs)}">`);
  for (const g of byIteration(run)) {
    const failed = g.results.filter((r) => !r.passed).length;
    const ms = g.results.reduce((n, r) => n + (r.elapsedMs ?? 0), 0);
    out.push(`  <testsuite name="Iteration ${g.iteration}" tests="${g.results.length}" failures="${failed}" errors="0" skipped="0" time="${secs(ms)}">`);
    if (g.row && run.data) {
      out.push("    <properties>");
      for (const c of run.data.columns) out.push(`      <property name="${xmlAttr(c)}" value="${xmlAttr(g.row[c] ?? "")}"/>`);
      out.push("    </properties>");
    }
    for (const r of g.results) {
      const open = `    <testcase name="${xmlAttr(fullName(r))}" classname="${xmlAttr(target)}" time="${secs(r.elapsedMs)}"`;
      const logs = logLines(r);
      if (r.passed && !logs) {
        out.push(`${open}/>`);
        continue;
      }
      out.push(`${open}>`);
      if (!r.passed) out.push(`      <failure message="${xmlAttr(failureMessage(r))}" type="AssertionError">${xmlText(failures(r).join("\n"))}</failure>`);
      if (logs) out.push(`      <system-out>${xmlText(logs)}</system-out>`);
      out.push("    </testcase>");
    }
    out.push("  </testsuite>");
  }
  out.push("</testsuites>");
  return out.join("\n") + "\n";
}

/** "2026-12-13 14:05:09" in local time. */
function stamp(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const STATUS_WORD: Record<RunState["status"], string> = { running: "Running", done: "Done", stopped: "Stopped" };

const REPORT_CSS = `
body{margin:0;padding:32px;background:#fff;color:#1f2328;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main{max-width:1080px;margin:0 auto}
h1{margin:0 0 4px;font-size:22px;font-weight:600}
h2{margin:32px 0 8px;font-size:16px;font-weight:600}
.meta{margin:0 0 20px;color:#59636e}
.totals{display:flex;gap:24px;margin:0;padding:12px 16px;border:1px solid #d1d9e0;border-radius:8px;background:#f6f8fa}
.totals div{display:flex;flex-direction:column}
.totals dt{color:#59636e;font-size:12px}
.totals dd{margin:0;font-size:18px;font-weight:600}
.vals{margin:0 0 8px;color:#59636e;font-size:13px}
.vals code{color:#1f2328}
table{width:100%;border-collapse:collapse}
th,td{padding:6px 8px;border-bottom:1px solid #d1d9e0;text-align:left;vertical-align:top}
th{color:#59636e;font-size:12px;font-weight:600}
td.num{text-align:right;font-variant-numeric:tabular-nums}
code{font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.pass{color:#1a7f37;font-weight:600}
.fail{color:#cf222e;font-weight:600}
tr.why td{padding-top:0;border-bottom:1px solid #d1d9e0}
tr.has-why td{border-bottom:0}
.why ul{margin:0;padding-left:18px;color:#cf222e;font-size:13px}
.empty{color:#59636e}
`.trim();

/** A plain HTML report: one file, inline CSS, no scripts, every value escaped. */
export function runToHtml(run: RunState, target: string): string {
  const sum = runSummary(run);
  const meta = [
    `<span>Environment: ${html(run.envName ?? "None")}</span>`,
    `<span>Started ${html(stamp(run.startedAt))}</span>`,
    `<span>${html(STATUS_WORD[run.status])}${run.stopMessage ? `: ${html(run.stopMessage)}` : ""}</span>`,
    ...(run.data ? [`<span>Data: ${html(run.data.file)}</span>`] : []),
  ];
  const totals = [
    ["Passed", sum.passed],
    ["Failed", sum.failed],
    ...(sum.notSent ? [["Not sent", sum.notSent] as const] : []),
    ["Iterations", run.iterations],
    ["Total time", `${sum.totalMs} ms`],
  ];
  const body: string[] = [];
  const groups = byIteration(run);
  if (!groups.length) body.push('<p class="empty">No requests were sent.</p>');
  for (const g of groups) {
    body.push(`<h2>Iteration ${g.iteration}</h2>`);
    if (g.row && run.data?.columns.length) {
      body.push(`<p class="vals">${run.data.columns.map((c) => `${html(c)} <code>${html(g.row?.[c] ?? "")}</code>`).join(", ")}</p>`);
    }
    body.push("<table>");
    body.push("<thead><tr><th>Result</th><th>Method</th><th>Name</th><th>Folder</th><th>Status</th><th class=\"num\">Time</th><th>Checks</th></tr></thead>");
    body.push("<tbody>");
    for (const r of g.results) {
      const why = r.passed ? [] : failures(r);
      const ran = r.tests.filter((t) => !t.skipped);
      const checks = ran.length ? `${ran.filter((t) => t.passed).length} / ${ran.length}` : "";
      const status = r.status !== undefined ? `${r.status}${r.statusText ? ` ${r.statusText}` : ""}` : "";
      body.push(
        `<tr${why.length ? ' class="has-why"' : ""}>` +
          `<td class="${r.passed ? "pass" : "fail"}">${r.passed ? "Passed" : "Failed"}</td>` +
          `<td><code>${html(r.method)}</code></td>` +
          `<td>${html(r.name)}</td>` +
          `<td>${html(r.folder)}</td>` +
          `<td>${html(status)}</td>` +
          `<td class="num">${r.elapsedMs !== undefined ? `${r.elapsedMs} ms` : ""}</td>` +
          `<td>${checks}</td>` +
          "</tr>",
      );
      if (why.length) body.push(`<tr class="why"><td></td><td colspan="6"><ul>${why.map((w) => `<li>${html(w)}</li>`).join("")}</ul></td></tr>`);
    }
    body.push("</tbody></table>");
  }
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${html(target)}: run report</title>`,
    `<style>${REPORT_CSS}</style>`,
    "</head>",
    "<body><main>",
    `<h1>${html(target)}</h1>`,
    `<p class="meta">${meta.join(" &middot; ")}</p>`,
    `<dl class="totals">${totals.map(([k, v]) => `<div><dt>${html(String(k))}</dt><dd>${html(String(v))}</dd></div>`).join("")}</dl>`,
    ...body,
    "</main></body>",
    "</html>",
    "",
  ].join("\n");
}

/** The run as pretty JSON, without response bodies or headers. */
export function runToJson(run: RunState, target: string): string {
  const out = {
    target,
    startedAt: new Date(run.startedAt).toISOString(),
    endedAt: run.endedAt !== undefined ? new Date(run.endedAt).toISOString() : null,
    status: run.status,
    environment: run.envName ?? null,
    iterations: run.iterations,
    ...(run.data && { data: { file: run.data.file, columns: run.data.columns } }),
    summary: runSummary(run),
    // everything a result has but the response it kept
    results: run.results.map(({ response: _response, ...rest }) => rest),
  };
  return JSON.stringify(out, null, 2) + "\n";
}

/** "trx-service-run-2026-12-13.xml": the target with "/" and other characters a file name can't hold as "-", then the local date. */
export function exportFileName(target: string, ext: "xml" | "html" | "json", at: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}`;
  const safe = target
    .replace(/\s*[\\/:*?"<>|]+\s*/g, "-")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.\s]+|[-.\s]+$/g, "");
  return `${safe || "run"}-run-${day}.${ext}`;
}
