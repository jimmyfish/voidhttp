<div align="center">

<img src="app-icon.svg" alt="voidHTTP icon" width="96" height="96" />

# voidHTTP

A local-only API client for macOS, Windows and Linux. No account, no cloud sync, no telemetry.<br />
HTTP, GraphQL, gRPC, WebSocket, Socket.IO, Kafka, MQTT and Google Cloud Pub/Sub, with a Rust core.

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24c8db?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Rust](https://img.shields.io/badge/Rust-core-b7410e?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![License](https://img.shields.io/badge/license-Apache%202.0%20%2B%20Commons%20Clause-5b8ff8?style=flat-square)](LICENSE)

<img src="docs/assets/voidhttp-window.svg" alt="voidHTTP in split view: collections in the sidebar, a POST request with a JSON body and variables on the left, a 201 Created JSON response on the right" width="100%" />

</div>

## <img src="docs/assets/icons/sparkles.svg" width="24" height="24" align="top" alt="" /> What it does that others don't

- **Your Postman scripts run as they are.** `pm.*` pre-request and post-response scripts, tests and the old `tests["…"]` / `postman.setEnvironmentVariable` style. Insomnia, Bruno and Hoppscotch scripts are rewritten to `pm.*` on import, and Bruno export rewrites them back to `bru`. Scripts run in a QuickJS sandbox with no network, file or app access.
- **Kafka without touching your consumers.** Reads go straight to each partition leader, with no consumer group and no committed offsets, so no rebalance and no lost records for your services. Start from latest, earliest, a time, or a partition and offset. Produce with murmur2 partitioning like the Java client.
- **Pub/Sub without stealing messages.** Read through a temporary subscription that is deleted on Disconnect, or peek an existing subscription and hand every message back. Sign in with a key file, ADC, impersonation, a token or the emulator.
- **MQTT 3.1.1 and 5.0 with the broker's answers shown.** Granted QoS per subscription, PUBACK / PUBREC / PUBCOMP reason codes per publish, and the full CONNACK.
- **Failed sends say where they failed.** The timing waterfall (DNS, TCP, TLS, waiting, download) also covers failures, so "timed out" becomes "timed out during the TLS handshake".
- **Corporate network tools for every protocol.** DNS over HTTPS with fallback to the system resolver for intranet names, SOCKS5 / HTTP proxy, custom CAs, mutual TLS with passphrases in the OS keychain, and a connection check that tests each step with your settings.
- **Compare responses.** Diff a response against an earlier run or a saved example, line by line, with JSON key order ignored if you want.
- **Saved examples are masked.** Tokens, cookies and personal data (email, phone, NIK, account numbers) are found by name and masked before the example is saved.
- **JSON as a table.** Show any array in a response as a sortable, searchable table and copy it as TSV for a spreadsheet.
- **Assertions without code.** Assert tab rows like *Body `$.id` matches `^cus_`* run even with scripts off, and export to Postman and Insomnia as `pm.test`.
- **Imports are not trusted.** File paths in imported bodies are dropped, `$ref` and Bruno reads stay inside the folder you picked, and the review step counts the scripts an import brings.
- **Variables tell you where they come from.** Hover any `{{name}}` for its value and its layer (environment, collection, globals, all projects). A missing one is red and links to the dialog that adds it.

Also: collection and folder auth, headers and scripts that requests inherit; OAuth 2.0, JWT, Digest, NTLM and AWS SigV4; gRPC from reflection or `.proto` files with no `protoc`; GraphQL schema docs and subscriptions; cURL / grpcurl paste and code generation.

**Import and export:** Postman v2.x, OpenAPI 3 / Swagger 2, Insomnia v4 / v5, Bruno, HAR and voidHTTP files. Hoppscotch, cURL and grpcurl import only.

**Shortcuts:** `⌘/` in the app lists them all. `⌘P` quick open, `⌘⇧P` actions, `⌘↵` send. Ctrl in place of ⌘ on Windows and Linux.

## <img src="docs/assets/icons/download.svg" width="24" height="24" align="top" alt="" /> First launch

**macOS.** The app is ad-hoc signed (no Apple Developer ID yet), so macOS blocks it on first launch. Clear the quarantine flag once:

```sh
xattr -cr /Applications/voidHTTP.app
```

**Windows** (x64 or Arm64). The setup `.exe` isn't code-signed, so SmartScreen stops it the first time: click **More info**, then **Run anyway**. It installs for your user only and fetches WebView2 if Windows doesn't have it.

**Linux** (x86_64). Use the `.deb`, the `.rpm` or the `.AppImage`. Saving a certificate passphrase needs a Secret Service keyring running: GNOME Keyring, KWallet or KeePassXC.

The app updates itself after that, on every platform.

## <img src="docs/assets/icons/flask-conical.svg" width="24" height="24" align="top" alt="" /> Try it

In voidHTTP, open Import, choose URL, and paste:

```
https://raw.githubusercontent.com/jimmyfish/voidhttp/master/docs/examples/moonbase-api.yaml
```

You get 15 requests against an echo server, with bodies, auth and saved examples.

## <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data?

- `~/.config/voidhttp/` (or `$XDG_CONFIG_HOME/voidhttp/`) on macOS and Linux, `%APPDATA%\voidhttp\` on Windows: `workspace.json`, `history.json` and `responses/`, all plain JSON. Copy the folder to move to another machine.
- Open tabs and layout: `session.json` in the app data folder: `~/Library/Application Support/io.github.jimmyfish.voidhttp/` on macOS, `%APPDATA%\io.github.jimmyfish.voidhttp\` on Windows, `~/.local/share/io.github.jimmyfish.voidhttp/` on Linux.
- Client certificate passphrases: the macOS Keychain, Windows Credential Manager (kept on that PC, never roamed) or the Secret Service keyring on Linux. Never in a file.
- Dev builds (`bun tauri dev`) use the same folders, unless `CONFIG_DIR` is set in the environment or in `.env`: then that folder is the vault.

## <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it

Needs [Rust](https://rustup.rs), [Bun](https://bun.sh) and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
bun install
bun run tauri dev      # run the app with hot reload
bun run check          # version check, typecheck, Biome lint, frontend tests
```

CI also runs `cargo clippy -- -D warnings` and `cargo test` in `src-tauri`. Live tests (gRPC, MQTT, Pub/Sub) are skipped by default: `cargo test -- --ignored live_`, setup notes in `mqtt/tests.rs` and `pubsub/tests.rs`.

<details>
<summary><b>Where things live</b></summary>

```
src-tauri/src/http.rs     HTTP engine: reqwest, pooled clients, cancellation, multipart, binary bodies
src-tauri/src/timing.rs   where a send's time went: DNS, TCP, TLS, waiting and download
src-tauri/src/auth.rs     Digest, NTLMv2, AWS SigV4, JWT signing, OAuth 2.0 grants (auth/)
src-tauri/src/grpc.rs     gRPC engine: tonic, prost-reflect, reflection, protox, streams (grpc/)
src-tauri/src/ws.rs       WebSocket engine
src-tauri/src/sio.rs      Socket.IO on the WebSocket engine: Engine.IO 3/4
src-tauri/src/kafka.rs    Kafka client: rskafka wire protocol, reads without a consumer group (kafka/)
src-tauri/src/mqtt.rs     MQTT 3.1.1 and 5.0 over TCP, TLS and WebSocket (mqtt/)
src-tauri/src/pubsub.rs   Google Cloud Pub/Sub over REST (pubsub/)
src-tauri/src/certs.rs    the one rustls setup: CAs, client certificates, Keychain passphrases
src-tauri/src/net.rs      DoH, SOCKS5 / HTTP proxy, connection check
src-tauri/src/store.rs    atomic JSON persistence
src-tauri/src/files.rs    import/export file and Bruno folder access
src/store.ts, src/store/  app state (zustand)
src/types.ts, src/types/  the data model
src/lib/                  variables, request prep, auth, protocols, cURL, JSONPath, masking, themes
src/lib/formats/          import and export formats
src/components/           UI
```

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

</details>

## <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Not planned

Accounts, cloud sync, shared workspaces, live co-editing, hosted mocks or monitors. Keep your OpenAPI file and exported collections in Git instead.

Planned: `pm.sendRequest`, GraphQL autocomplete, Kafka consumer groups and Schema Registry, gRPC-Web, a collection runner.

## <img src="docs/assets/icons/scale.svg" width="24" height="24" align="top" alt="" /> License and contributing

[Apache 2.0 with the Commons Clause](LICENSE): free to use, read, change and fork for anything, including work; not to sell voidHTTP itself. Keep [LICENSE](LICENSE) and [NOTICE](NOTICE) in copies.

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md). Changes are in [CHANGELOG.md](CHANGELOG.md).
