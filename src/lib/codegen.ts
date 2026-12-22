import type { Prepared } from "./http";
import type { RequestOptions } from "../types";
import { ntlmUser, toCurl } from "./curl";
import { baseName } from "./files";
import { headerOf } from "./headerNames";
import { looksJson } from "./jsonc";
import { shellQuote as q } from "./shell";

/**
 * A prepared request (variables, auth and inherited settings applied) as code that sends the same thing:
 * cURL, HTTPie, JavaScript fetch, Python requests or Go net/http. What a language can't do (Digest in fetch,
 * a TLS switch in fetch) becomes a comment line, never a silent difference.
 */
export const CODE_LANGS = [
  { id: "curl", label: "cURL" },
  { id: "httpie", label: "HTTPie" },
  { id: "fetch", label: "JavaScript · fetch" },
  { id: "python", label: "Python · requests" },
  { id: "go", label: "Go · net/http" },
] as const;

// Settings.codeLang reads its type from here too, so a new language is added in one place
export type CodeLang = (typeof CODE_LANGS)[number]["id"];

type Opts = Required<RequestOptions>;
type KV = { key: string; value: string };

export function generateCode(lang: CodeLang, p: Prepared, o: Opts): string {
  switch (lang) {
    case "curl":
      return toCurl(p, o);
    case "httpie":
      return httpie(p, o);
    case "fetch":
      return fetchJs(p, o);
    case "python":
      return python(p, o);
    case "go":
      return goCode(p, o);
  }
}

// ---------- shared ----------

const NO_BODY = new Set(["GET", "HEAD"]);
const isMultipart = (p: Prepared) => p.body?.type === "multipart";
/** Headers as sent: a multipart body's Content-Type carries a boundary the client makes, so a set one is dropped. */
const headersOf = (p: Prepared): KV[] => (isMultipart(p) ? p.headers.filter((h) => h.key.toLowerCase() !== "content-type") : p.headers);
const unique = (rows: KV[]) => new Set(rows.map((r) => r.key)).size === rows.length;
/** The body's JSON when it is JSON (by Content-Type or by look) and parses; undefined otherwise. */
function jsonOf(p: Prepared): { value: unknown } | undefined {
  if (p.body?.type !== "text") return undefined;
  const ct = headerOf(p.headers, "content-type") ?? "";
  if (!/json/i.test(ct) && !(!ct && looksJson(p.body.content))) return undefined;
  try {
    return { value: JSON.parse(p.body.content) };
  } catch {
    return undefined;
  }
}
const secs = (ms: number) => String(Math.round(ms / 100) / 10);
const str = (s: string) => JSON.stringify(s);
/** What the engine applies itself that a language can't: one line saying so. */
const authNote = (p: Prepared, can: ("digest" | "ntlm" | "awsv4")[], lang: string) => {
  const a = p.auth;
  if (!a || can.includes(a.type)) return undefined;
  const name = a.type === "digest" ? "Digest auth" : a.type === "ntlm" ? "NTLM" : "AWS Signature";
  return `${name}: ${lang} has no built-in support, so this sends without it.`;
};

// ---------- HTTPie ----------

function httpie(p: Prepared, o: Opts): string {
  const notes: string[] = [];
  // first line: the command, its switches, the method and the URL; then one line per header and field
  const head = ["http"];
  const b = p.body;
  if (b?.type === "formUrlEncoded") head.push("--form");
  if (b?.type === "multipart") head.push("--multipart");
  if (o.followRedirects) head.push("--follow");
  if (o.insecure) head.push("--verify=no");
  head.push(`--timeout=${secs(o.timeoutMs)}`);
  const a = p.auth;
  if (a?.type === "digest") head.push("-A digest", `-a ${q(`${a.username}:${a.password}`)}`);
  if (a?.type === "ntlm") {
    notes.push("NTLM needs the httpie-ntlm plugin: pip install httpie-ntlm");
    head.push("-A ntlm", `-a ${q(`${ntlmUser(a)}:${a.password}`)}`);
  }
  const note = authNote(p, ["digest", "ntlm"], "HTTPie");
  if (note) notes.push(note);
  head.push(p.method, q(p.url));
  const parts = [head.join(" ")];
  // as in curl, "Name:" with no value drops the header; "Name;" sends it empty
  for (const h of headersOf(p)) parts.push(q(h.value.trim() ? `${h.key}:${h.value}` : `${h.key};`));
  if (b?.type === "formUrlEncoded" || b?.type === "multipart") for (const f of b.fields) parts.push(q("kind" in f && f.kind === "file" ? `${f.key}@${f.value}` : `${f.key}=${f.value}`));
  if (b?.type === "text" && b.content) parts.push(`--raw ${q(b.content)}`);
  if (b?.type === "file" && b.path) parts.push(`< ${q(b.path)}`);
  return [...notes.map((n) => `# ${n}`), parts.join(" \\\n  ")].join("\n");
}

// ---------- JavaScript fetch ----------

function fetchJs(p: Prepared, o: Opts): string {
  const lines: string[] = [];
  const pre: string[] = [];
  const b = NO_BODY.has(p.method) ? null : p.body;
  const needsBlob = b?.type === "file" || (b?.type === "multipart" && b.fields.some((f) => f.kind === "file"));
  if (needsBlob) pre.push(`import { openAsBlob } from "node:fs";`, "");
  const note = authNote(p, [], "fetch");
  if (note) pre.push(`// ${note}`);
  if (o.insecure) pre.push("// voidHTTP skips TLS verification for this request; fetch has no switch for it.");
  if (b?.type === "multipart") {
    pre.push("const form = new FormData();");
    for (const f of b.fields)
      pre.push(f.kind === "file" ? `form.append(${str(f.key)}, await openAsBlob(${str(f.value)}), ${str(baseName(f.value))});` : `form.append(${str(f.key)}, ${str(f.value)});`);
    pre.push("");
  }
  lines.push(`const response = await fetch(${str(p.url)}, {`);
  lines.push(`  method: ${str(p.method)},`);
  const hs = headersOf(p);
  if (hs.length) {
    if (unique(hs)) {
      lines.push("  headers: {");
      for (const h of hs) lines.push(`    ${str(h.key)}: ${str(h.value)},`);
      lines.push("  },");
    } else {
      lines.push("  headers: new Headers([");
      for (const h of hs) lines.push(`    [${str(h.key)}, ${str(h.value)}],`);
      lines.push("  ]),");
    }
  }
  const json = jsonOf(p);
  if (b?.type === "text") lines.push(json ? `  body: JSON.stringify(${indentTail(JSON.stringify(json.value, null, 2), "  ")}),` : `  body: ${str(b.content)},`);
  if (b?.type === "formUrlEncoded") lines.push(`  body: new URLSearchParams([${b.fields.map((f) => `[${str(f.key)}, ${str(f.value)}]`).join(", ")}]),`);
  if (b?.type === "multipart") lines.push("  body: form,");
  if (b?.type === "file" && b.path) lines.push(`  body: await openAsBlob(${str(b.path)}),`);
  if (!o.followRedirects) lines.push(`  redirect: "manual",`);
  lines.push(`  signal: AbortSignal.timeout(${o.timeoutMs}),`);
  lines.push("});", "", "console.log(response.status);", "console.log(await response.text());");
  return [...pre, ...lines].join("\n");
}

/** A multi-line literal placed after some text on a line: its later lines get the line's indent. */
const indentTail = (s: string, ind: string) => s.split("\n").join(`\n${ind}`);

// ---------- Python requests ----------

/** JSON as a Python literal: True / False / None, 4-space indent. */
function pyLiteral(v: unknown, ind = ""): string {
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "number" || typeof v === "string") return JSON.stringify(v);
  const inner = ind + "    ";
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => inner + pyLiteral(x, inner)).join(",\n")},\n${ind}]` : "[]";
  const e = Object.entries(v as Record<string, unknown>);
  return e.length ? `{\n${e.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pyLiteral(x, inner)}`).join(",\n")},\n${ind}}` : "{}";
}
const pyDict = (rows: KV[]) => (rows.length ? `{\n${rows.map((r) => `    ${str(r.key)}: ${str(r.value)},`).join("\n")}\n}` : "{}");
const pyPairs = (rows: KV[]) => `[\n${rows.map((r) => `    (${str(r.key)}, ${str(r.value)}),`).join("\n")}\n]`;

function python(p: Prepared, o: Opts): string {
  const imports = ["import requests"];
  const pre: string[] = [];
  const args = ["url"];
  const a = p.auth;
  if (a?.type === "digest") {
    imports.push("from requests.auth import HTTPDigestAuth");
    args.push(`auth=HTTPDigestAuth(${str(a.username)}, ${str(a.password)})`);
  }
  if (a?.type === "ntlm") {
    imports.push("from requests_ntlm import HttpNtlmAuth  # pip install requests_ntlm");
    args.push(`auth=HttpNtlmAuth(${str(ntlmUser(a))}, ${str(a.password)})`);
  }
  if (a?.type === "awsv4") {
    imports.push("from requests_aws4auth import AWS4Auth  # pip install requests-aws4auth");
    args.push(`auth=AWS4Auth(${[a.accessKey, a.secretKey, a.region, a.service].map(str).join(", ")}${a.sessionToken ? `, session_token=${str(a.sessionToken)}` : ""})`);
  }
  pre.push(`url = ${str(p.url)}`);
  const hs = headersOf(p);
  if (hs.length) {
    pre.push(`headers = ${unique(hs) ? pyDict(hs) : pyPairs(hs)}`);
    args.push("headers=headers");
  }
  const b = NO_BODY.has(p.method) ? null : p.body;
  const json = jsonOf(p);
  if (b?.type === "text") {
    if (json) {
      pre.push(`payload = ${pyLiteral(json.value)}`);
      args.push("json=payload");
    } else {
      pre.push(`payload = ${str(b.content)}`);
      args.push("data=payload");
    }
  }
  if (b?.type === "formUrlEncoded") {
    pre.push(`payload = ${unique(b.fields) ? pyDict(b.fields) : pyPairs(b.fields)}`);
    args.push("data=payload");
  }
  if (b?.type === "multipart") {
    const text = b.fields.filter((f) => f.kind === "text");
    const files = b.fields.filter((f) => f.kind === "file");
    if (text.length) {
      pre.push(`payload = ${unique(text) ? pyDict(text) : pyPairs(text)}`);
      args.push("data=payload");
    }
    if (files.length) {
      pre.push(`files = [\n${files.map((f) => `    (${str(f.key)}, open(${str(f.value)}, "rb")),`).join("\n")}\n]`);
      args.push("files=files");
    }
  }
  if (b?.type === "file" && b.path) args.push(`data=open(${str(b.path)}, "rb")`);
  if (!o.followRedirects) args.push("allow_redirects=False");
  if (o.insecure) args.push("verify=False");
  args.push(`timeout=${secs(o.timeoutMs)}`);
  const m = p.method.toLowerCase();
  const call = ["get", "post", "put", "patch", "delete", "head", "options"].includes(m) ? `requests.${m}(${args.join(", ")})` : `requests.request(${str(p.method)}, ${args.join(", ")})`;
  return [...imports, "", ...pre, "", `response = ${call}`, "print(response.status_code)", "print(response.text)"].join("\n");
}

// ---------- Go net/http ----------

/** A Go string: a raw string when it can be one (no backtick, no CR), else a quoted one. */
const goStr = (s: string) => (!s.includes("`") && !s.includes("\r") && s.includes("\n") ? `\`${s}\`` : JSON.stringify(s));

function goCode(p: Prepared, o: Opts): string {
  const imp = new Set(["fmt", "io", "net/http", "time"]);
  const body: string[] = [];
  const T = "\t";
  const note = authNote(p, [], "net/http");
  if (note) body.push(`${T}// ${note}`);
  const b = NO_BODY.has(p.method) ? null : p.body;
  let reader = "nil";
  let contentType: string | undefined;
  if (b?.type === "text") {
    imp.add("strings");
    const json = jsonOf(p);
    body.push(`${T}payload := strings.NewReader(${goStr(json ? JSON.stringify(json.value, null, 2) : b.content)})`);
    reader = "payload";
  }
  if (b?.type === "formUrlEncoded") {
    imp.add("net/url").add("strings");
    body.push(`${T}form := url.Values{}`);
    for (const f of b.fields) body.push(`${T}form.Add(${str(f.key)}, ${str(f.value)})`);
    reader = "strings.NewReader(form.Encode())";
    if (!headerOf(p.headers, "content-type")) contentType = `"application/x-www-form-urlencoded"`;
  }
  if (b?.type === "multipart") {
    imp.add("bytes").add("mime/multipart");
    body.push(`${T}var buf bytes.Buffer`, `${T}mw := multipart.NewWriter(&buf)`);
    for (const f of b.fields) {
      if (f.kind === "file") {
        imp.add("os").add("path/filepath");
        body.push(
          `${T}{`,
          `${T}${T}f, err := os.Open(${str(f.value)})`,
          `${T}${T}if err != nil {`,
          `${T}${T}${T}panic(err)`,
          `${T}${T}}`,
          `${T}${T}part, _ := mw.CreateFormFile(${str(f.key)}, filepath.Base(f.Name()))`,
          `${T}${T}io.Copy(part, f)`,
          `${T}${T}f.Close()`,
          `${T}}`,
        );
      } else body.push(`${T}mw.WriteField(${str(f.key)}, ${str(f.value)})`);
    }
    body.push(`${T}mw.Close()`);
    reader = "&buf";
    contentType = "mw.FormDataContentType()";
  }
  if (b?.type === "file" && b.path) {
    imp.add("os");
    body.push(`${T}file, err := os.Open(${str(b.path)})`, `${T}if err != nil {`, `${T}${T}panic(err)`, `${T}}`, `${T}defer file.Close()`);
    reader = "file";
  }
  if (body.length) body.push("");
  body.push(`${T}req, err := http.NewRequest(${str(p.method)}, ${str(p.url)}, ${reader})`, `${T}if err != nil {`, `${T}${T}panic(err)`, `${T}}`);
  for (const h of headersOf(p)) body.push(`${T}req.Header.Add(${str(h.key)}, ${str(h.value)})`);
  if (contentType) body.push(`${T}req.Header.Set("Content-Type", ${contentType})`);
  body.push("");
  const client = [`${T}client := &http.Client{`, `${T}${T}Timeout: ${o.timeoutMs % 1000 ? `${o.timeoutMs} * time.Millisecond` : `${o.timeoutMs / 1000} * time.Second`},`];
  if (!o.followRedirects) client.push(`${T}${T}CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },`);
  if (o.insecure) {
    imp.add("crypto/tls");
    client.push(`${T}${T}Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}},`);
  }
  client.push(`${T}}`);
  body.push(...client);
  body.push(
    `${T}resp, err := client.Do(req)`,
    `${T}if err != nil {`,
    `${T}${T}panic(err)`,
    `${T}}`,
    `${T}defer resp.Body.Close()`,
    `${T}out, _ := io.ReadAll(resp.Body)`,
    `${T}fmt.Println(resp.Status)`,
    `${T}fmt.Println(string(out))`,
  );
  const imports = [...imp].sort().map((i) => `${T}${str(i)}`);
  return ["package main", "", "import (", ...imports, ")", "", "func main() {", ...body, "}"].join("\n");
}
