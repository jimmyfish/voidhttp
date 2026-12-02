/**
 * Bruno export: a new collection folder of `.bru` files. Scripts are rewritten from `pm` to `bru`; Assert tab rows
 * become `assert` lines where Bruno has the check, and `pm.test` lines in the post-response script where it has not.
 */
import type { Auth, Collection, Environment, KV, OAuth2Auth, RequestNode, TreeNode } from "../../types";
import { pathVarNames } from "../model";
import { isGql } from "../graphql";
import { AUTH_NAME, withDefaults } from "../auth";
import { assertionAsPmTest } from "../assert";
import { dictBlock, HTTP, oneLine, textBlock, type BruEntry } from "./bruLang";
import { assertToBruno } from "./brunoAssert";
import { pmToBru } from "./scripts";

/** Requests a `.bru` file can't hold here: anything but HTTP (with Bruno's methods) and GraphQL. */
export const brunoLeavesOut = (method: string) => method !== "GQL" && !HTTP.includes(method.toLowerCase());

/** Names that sit in a Bruno folder already, or that Bruno skips. */
const RESERVED = ["folder", "collection", "environments", "node_modules", "bruno"];

/** A file or folder name: no characters a file system refuses, not hidden, not taken in its folder (case ignored). */
function safeName(name: string, taken: Set<string>): string {
  const base =
    name
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
      .replace(/^[.\s]+|[.\s]+$/g, "")
      .slice(0, 120) || "untitled";
  let n = base;
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base} (${i})`;
  taken.add(n.toLowerCase());
  return n;
}

const bruRows = (rows: KV[]): BruEntry[] => rows.map((r) => ({ key: r.key, value: r.value, enabled: r.enabled }));

const on = (rows: Record<string, string>): BruEntry[] => Object.entries(rows).map(([key, value]) => ({ key, value, enabled: true }));

/** Bruno's `auth:oauth2` block: the fields its grant uses, as Bruno writes them. */
function bruOAuth2(a: OAuth2Auth): string {
  const browser = a.grant === "authorization_code" || a.grant === "implicit";
  return dictBlock(
    "auth:oauth2",
    on({
      grant_type: a.grant,
      ...(browser && { callback_url: a.callbackUrl, authorization_url: a.authUrl }),
      ...(a.grant !== "implicit" && { access_token_url: a.tokenUrl, refresh_token_url: "" }),
      ...(a.grant === "password" && { username: a.username, password: a.password }),
      client_id: a.clientId,
      ...(a.grant !== "implicit" && { client_secret: a.clientSecret }),
      scope: a.scope,
      ...(browser && { state: "" }),
      ...(a.grant === "authorization_code" && { pkce: String(a.pkce) }),
      ...(a.grant !== "implicit" && { credentials_placement: a.clientAuth === "body" ? "body" : "basic_auth_header" }),
      credentials_id: "credentials",
      token_placement: a.in === "query" ? "url" : "header",
      ...(a.in === "query" ? { token_query_key: "access_token" } : { token_header_prefix: a.prefix }),
      auto_fetch_token: String(a.auto),
      auto_refresh_token: String(a.auto),
    }),
  );
}

/** The auth mode, its block, and a line for the `docs` block when Bruno has no such auth. */
function bruAuth(a: Auth): { mode: string; block?: string; lost?: string } {
  switch (a.type) {
    // Bruno has the same idea: the request takes its folder's or collection's auth
    case "inherit":
      return { mode: "inherit" };
    case "none":
      return { mode: "none" };
    case "bearer":
      return { mode: "bearer", block: dictBlock("auth:bearer", [{ key: "token", value: a.token, enabled: true }]) };
    case "basic":
      return {
        mode: "basic",
        block: dictBlock("auth:basic", [
          { key: "username", value: a.username, enabled: true },
          { key: "password", value: a.password, enabled: true },
        ]),
      };
    case "apikey":
      return {
        mode: "apikey",
        block: dictBlock("auth:apikey", [
          { key: "key", value: a.key, enabled: true },
          { key: "value", value: a.value, enabled: true },
          { key: "placement", value: a.in === "query" ? "queryparams" : "header", enabled: true },
        ]),
      };
    case "oauth2":
      return { mode: "oauth2", block: bruOAuth2(withDefaults(a)) };
    case "digest":
      return { mode: "digest", block: dictBlock("auth:digest", on({ username: a.username, password: a.password })) };
    case "ntlm":
      // Bruno's NTLM has no workstation
      return { mode: "ntlm", block: dictBlock("auth:ntlm", on({ username: a.username, password: a.password, domain: a.domain ?? "" })) };
    case "awsv4": {
      // Bruno signs into headers only
      const w = withDefaults(a);
      return {
        mode: "awsv4",
        block: dictBlock("auth:awsv4", on({ accessKeyId: w.accessKey, secretAccessKey: w.secretKey, sessionToken: w.sessionToken, service: w.service, region: w.region, profileName: "" })),
      };
    }
    case "jwt":
      return { mode: "none", lost: `${AUTH_NAME.jwt} (${a.alg}) is left out: Bruno has no JWT auth. Sign the token in a pre-request script, or send it as a Bearer token.` };
  }
}

/** One request as a `.bru` file. */
export function requestToBru(r: RequestNode, seq: number): string {
  const gql = isGql(r);
  const b = r.body;
  const mode = gql ? "graphql" : b.mode === "form" ? "formUrlEncoded" : b.mode === "multipart" ? "multipartForm" : b.mode === "binary" ? "file" : b.mode;
  const auth = bruAuth(r.auth);
  const blocks = [
    dictBlock("meta", [
      { key: "name", value: oneLine(r.name), enabled: true },
      { key: "type", value: gql ? "graphql" : "http", enabled: true },
      { key: "seq", value: String(seq), enabled: true },
    ]),
    dictBlock(gql ? "post" : r.method.toLowerCase(), [
      { key: "url", value: oneLine(r.url), enabled: true },
      { key: "body", value: mode, enabled: true },
      { key: "auth", value: auth.mode, enabled: true },
    ]),
  ];
  if (r.params.length) blocks.push(dictBlock("params:query", bruRows(r.params)));
  const names = pathVarNames(r.url);
  if (names.length) blocks.push(dictBlock("params:path", names.map((key) => ({ key, value: r.pathVars?.find((p) => p.key === key)?.value ?? "", enabled: true }))));
  if (r.headers.length) blocks.push(dictBlock("headers", bruRows(r.headers)));
  if (auth.block) blocks.push(auth.block);
  if (gql) {
    blocks.push(textBlock("body:graphql", r.gql?.query ?? ""));
    if (r.gql?.variables.trim()) blocks.push(textBlock("body:graphql:vars", r.gql.variables));
  } else if (b.mode === "json" || b.mode === "xml" || b.mode === "text") blocks.push(textBlock(`body:${b.mode}`, b.raw));
  else if (b.mode === "form") blocks.push(dictBlock("body:form-urlencoded", bruRows(b.form)));
  else if (b.mode === "multipart") blocks.push(dictBlock("body:multipart-form", b.multipart.map((f) => ({ key: f.key, value: f.kind === "file" ? `@file(${f.value})` : f.value, enabled: f.enabled }))));
  else if (b.mode === "binary" && b.file?.path) blocks.push(dictBlock("body:file", [{ key: "file", value: `@file(${b.file.path}) @contentType(${b.file.type || "application/octet-stream"})`, enabled: true }]));
  if (r.scripts?.pre?.trim()) blocks.push(textBlock("script:pre-request", pmToBru(r.scripts.pre).code));
  // Assert tab rows: Bruno assert lines where Bruno has the check, pm.test lines after the script where it has not
  const asserts = (r.assertions ?? []).map((a) => ({ a, line: assertToBruno(a) }));
  const extra = asserts.filter((x) => !x.line).map((x) => assertionAsPmTest(x.a));
  const post = [r.scripts?.post?.trim() ? r.scripts.post : "", extra.length ? `// from the Assert tab\n${extra.join("\n")}` : ""].filter(Boolean).join("\n\n");
  if (post) blocks.push(textBlock("script:post-response", pmToBru(post).code));
  const lines = asserts.flatMap((x) => (x.line ? [x.line] : []));
  if (lines.length) blocks.push(dictBlock("assert", lines));
  const docs = [r.description, auth.lost].filter(Boolean).join("\n\n");
  if (docs) blocks.push(textBlock("docs", docs));
  return blocks.join("\n\n") + "\n";
}

/**
 * The files of a new Bruno collection folder, by path inside it: `bruno.json`, collection variables in
 * `collection.bru`, folders as folders with a `folder.bru`, requests as `.bru` files, environments in `environments/`.
 */
export function exportBruno(c: Collection, envs: Environment[]): { path: string; text: string }[] {
  const files: { path: string; text: string }[] = [
    { path: "bruno.json", text: JSON.stringify({ version: "1", name: c.name, type: "collection", ignore: ["node_modules", ".git"] }, null, 2) + "\n" },
  ];
  if (c.variables.length) files.push({ path: "collection.bru", text: dictBlock("vars:pre-request", bruRows(c.variables)) + "\n" });
  const walk = (nodes: TreeNode[], dir: string) => {
    const taken = new Set(RESERVED);
    let seq = 0;
    for (const n of nodes) {
      if (n.type === "folder") {
        const name = safeName(n.name, taken);
        const path = dir + name;
        files.push({ path: `${path}/folder.bru`, text: dictBlock("meta", [{ key: "name", value: oneLine(n.name), enabled: true }, { key: "seq", value: String(++seq), enabled: true }]) + "\n" });
        walk(n.children, `${path}/`);
      } else if (!brunoLeavesOut(n.method)) files.push({ path: `${dir}${safeName(n.name, taken)}.bru`, text: requestToBru(n, ++seq) });
    }
  };
  walk(c.children, "");
  const taken = new Set<string>();
  for (const e of envs) files.push({ path: `environments/${safeName(e.name, taken)}.bru`, text: dictBlock("vars", bruRows(e.variables)) + "\n" });
  return files;
}
