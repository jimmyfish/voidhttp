# TODO

Features that [ApiArk](https://github.com/berbicanes/apiark) has and voidHTTP doesn't, checked against their source code (commit on `main` as of 2026-11-29), not just their README. Their README overstates a few things; where the code is thinner than the claim, the note says so.

Left out on purpose: anything on our "Never on the wishlist" list (accounts, cloud sync, team features), their license/pricing code, their marketing website, their Git panel (use your own Git client), translations (UI and README), and AI features (their AI assistant and MCP server). Things we already do better (Kafka, Pub/Sub, network settings, JSON table, masking, `pm.*` compatibility) aren't listed.

Paths in brackets point into the ApiArk repo.

## HTTP requests

- [x] **More auth types.** We had Bearer, Basic and API key. They add:
  - [x] OAuth 2.0: authorization code (with PKCE), client credentials, implicit, password. Local callback server, browser opens for the login. [`apps/desktop/src-tauri/src/oauth/`]
  - [x] Digest
  - [x] AWS Signature v4 (access key, secret, session token, region, service)
  - [x] NTLM (v2 only)
  - [x] JWT Bearer (sign a JWT from a secret or key, configurable header prefix)
  [`apps/desktop/src-tauri/src/models/auth.rs`, `http/auth_handlers.rs`]
- [x] **Auth inheritance.** Auth set on a collection or folder, inherited by its requests (shipped in 0.1.10 with headers and scripts). [`models/collection.rs`: `CollectionDefaults.auth`, `FolderConfig.auth`]
- [x] **Binary body.** Send a file as the raw request body. [`models/request.rs`: `BodyType::Binary`]
- [ ] **Cookie jar you can see and edit.** Per-collection jar, a dialog to view and delete cookies, optional persistence to disk, per-collection switches for send/store/persist. Ours is in memory, shared, and invisible. [`http/cookies.rs`, `components/collection/cookie-jar-dialog.tsx`]
- [x] **Per-request settings.** Timeout, follow redirects, verify TLS per request instead of only app-wide. [`models/request.rs`: `SendRequestParams`]
- [x] **Request description.** A free-text description saved with each request. [`models/collection.rs`: `RequestFile.description`]

## Responses

- [x] **Save response to file.** Download button on the response. [`components/response/response-panel.tsx`]
- [ ] **Response diff.** Snapshot a response, compare two side by side, line diff. We have Runs (flip between earlier responses) but no diff view. [`components/response/response-diff-dialog.tsx`, `lib/diff.ts`]
- [ ] **Timing panel.** Theirs only shows size and transfer speed with a fast/slow rating. A real DNS / connect / TLS / first byte / download breakdown would beat it. [`components/response/timing-panel.tsx`]

## Code generation

- [x] **Generate code beyond cURL.** They ship JavaScript `fetch` and Python `requests` (README implies more). We ship cURL, HTTPie, `fetch`, Python `requests` and Go `net/http`. [`apps/desktop/src/lib/code-generators.ts`, `components/response/code-generation-panel.tsx`]

## Protocols

- [ ] **Server-Sent Events (SSE).** Connect to a `text/event-stream` endpoint, stream events with type, data and id. [`src-tauri/src/sse/client.rs`, `components/sse/sse-view.tsx`]
- [x] **GraphQL subscriptions** over `graphql-ws`, plus Apollo's legacy `subscriptions-transport-ws`. [`hooks/use-graphql-subscription.ts`]

## Testing and scripts

- [x] **Declarative assertions.** An `assert:` block per request, no script needed: `status`, `statusText`, `responseTime`, `sizeBytes`, body paths, with `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `notIn`, `contains`, `notContains`, `exists`, `type`, `length`, `matches`. [`src-tauri/src/scripting/assertions.rs`]
- [x] **Globals.** They keep `ark.globals.set`. Ours warns and drops `pm.globals.set`. [`scripting/engine.rs`]
- [ ] **Collection runner.** Already on our wishlist. Theirs has:
  - [ ] run a whole collection or folder in order
  - [ ] iterations, delay between requests, stop on first failure
  - [ ] data-driven runs from a CSV or JSON file, one iteration per row
  - [ ] results table, export as JUnit XML, HTML or JSON
  [`src-tauri/src/runner/`, `components/runner/`, `lib/export-results.ts`]

## Local tools (no cloud, fits our rules)

- [ ] **Local mock server.** Serve a collection's saved responses from a local port (axum), with simulated latency and an error rate. [`src-tauri/src/mock/server.rs`, `components/mock/mock-server-dialog.tsx`]
- [ ] **Scheduled monitors.** Run a collection on a cron schedule while the app is open, desktop notification on failure, optional webhook. [`src-tauri/src/scheduler/monitor.rs`, `components/scheduler/monitor-dialog.tsx`]
- [ ] **API docs generation.** Render a collection as HTML and Markdown documentation, with a preview. [`src-tauri/src/docs/generator.rs`, `components/docs/docs-preview-dialog.tsx`]

## Storage and files

- [ ] **Secret environment variables.** Variables flagged as secret in the environment file. Ours blank secrets only on export. [`models/environment.rs`: `secrets`]
- [x] **Global environment scope** next to project environments. Ours: an "All projects" part of Variables with its own globals (always on, under each project's) and environments every project can pick. [`models/environment.rs`: `EnvironmentScope`]

## Import and export

- [x] **Import from Insomnia** [`importer/insomnia.rs`]
- [x] **Import from Bruno** (`.bru`) [`importer/bruno.rs`]
- [x] **Import from Hoppscotch** [`importer/hoppscotch.rs`]
- [x] **Export to Insomnia** [`exporter/insomnia.rs`]
- [x] **Export to Bruno** [`exporter/bruno.rs`]

## Outside the desktop app

- [ ] **CLI runner.** `apiark run <collection> --env <name> --data users.csv --iterations N --delay ms --reporter junit|json|cli`, plus `import` and `export`. Needs the collection runner first. Ships as a Rust binary with an npm wrapper. [`apps/cli/`]

## App and UI

- [ ] **Customizable shortcuts.** Rebind and reset any action. Ours are fixed ("can't be changed yet"). [`stores/shortcuts-store.ts`: `setBinding`, `resetBinding`]

## Distribution

- [ ] **Windows and Linux builds.** They ship `.exe`, `.msi`, `.AppImage`, `.deb`, `.rpm`. Our release workflow builds macOS only.
- [ ] **CI docs** for running collections in pipelines (depends on the CLI). [`docs/ci-integration.md`]
