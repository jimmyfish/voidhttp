<div align="center">

<img src="app-icon.svg" alt="voidHTTP icon" width="128" height="128" />

# voidHTTP

**Antisocial by design. Speaks API, avoids people.**

No account. No cloud. No telemetry. No 400 MB of bundled Chromium.
Just you, your requests, and a very fast Rust core.

<sub><i>Introvert friendly: never phones home, never asks you to sign in, never wants to "sync up".</i></sub>

[![Latest release](https://img.shields.io/github/v/release/jimmyfish/voidhttp?style=for-the-badge&logo=github&label=release&color=2e67e5)](https://github.com/jimmyfish/voidhttp/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/jimmyfish/voidhttp/release.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=build)](https://github.com/jimmyfish/voidhttp/actions/workflows/release.yml)
[![Downloads](https://img.shields.io/github/downloads/jimmyfish/voidhttp/total?style=for-the-badge&logo=apple&logoColor=white&color=0b1f55)](https://github.com/jimmyfish/voidhttp/releases)

[![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20%2B%20Intel-000000?style=flat-square&logo=apple&logoColor=white)](https://github.com/jimmyfish/voidhttp/releases/latest)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24c8db?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Rust](https://img.shields.io/badge/Rust-core-b7410e?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![License](https://img.shields.io/badge/license-Apache%202.0%20%2B%20Commons%20Clause-5b8ff8?style=flat-square)](LICENSE)
[![Telemetry](https://img.shields.io/badge/telemetry-none,%20zero,%20nada-01804a?style=flat-square)](#why-another-api-client)
[![Introvert friendly](https://img.shields.io/badge/introvert-friendly-9b59b6?style=flat-square)](#why-another-api-client)
[![Social battery](https://img.shields.io/badge/social%20battery-not%20required-34495e?style=flat-square)](#why-another-api-client)

[**Download**](https://github.com/jimmyfish/voidhttp/releases/latest) · [What it does](#what-it-does) · [Shortcuts](#shortcuts) · [Hack on it](#hack-on-it) · [Changelog](CHANGELOG.md)

<br />

<img src="docs/assets/voidhttp-window.svg" alt="voidHTTP in split view: collections in the sidebar, a POST request with a JSON body and variables on the left, a 201 Created JSON response on the right" width="100%" />

</div>

---

## <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?

Because you opened your API client to send *one* GET request and it asked you to log in, sync to the cloud, and update a 400 MB Electron bundle first. We've all been there. It's not cute.

voidHTTP goes the other way:

- <img src="docs/assets/icons/feather.svg" width="18" height="18" align="top" alt="" /> **Tiny.** It uses the webview your OS already ships (WebKit on macOS) instead of dragging along its own Chromium and Node.
- <img src="docs/assets/icons/hard-drive.svg" width="18" height="18" align="top" alt="" /> **Local. Like, actually local.** No account, no cloud sync, no telemetry. Your stuff is plain JSON on your disk. Back it up, grep it, commit it, it's yours.
- <img src="docs/assets/icons/zap.svg" width="18" height="18" align="top" alt="" /> **Fast.** Requests run in Rust (`reqwest` + `rustls`). That means no CORS drama, pooled connections, and a UI that never freezes while it waits on your slow staging server.
- <img src="docs/assets/icons/arrow-right-left.svg" width="18" height="18" align="top" alt="" /> **Speaks Postman.** Imports your collections, environments *and* `pm.*` scripts, so switching over takes about one coffee. Coming from Insomnia, Bruno or Hoppscotch? Same deal, their scripts get rewritten to `pm.*` on the way in.
- <img src="docs/assets/icons/users.svg" width="18" height="18" align="top" alt="" /> **Introvert friendly.** No team invites, no workspace members, no "Kevin from QA is viewing this request". It's a party of one, and the party is great.

## <img src="docs/assets/icons/download.svg" width="24" height="24" align="top" alt="" /> Get it

1. Grab the `.dmg` for your Mac (Apple Silicon or Intel) from the [latest release](https://github.com/jimmyfish/voidhttp/releases/latest).
2. Drag voidHTTP into Applications.
3. The app is ad-hoc signed (no Apple Developer ID yet, those cost money), so macOS will side-eye it on first launch. Calm it down once with:

   ```sh
   xattr -cr /Applications/voidHTTP.app
   ```

After that, the app updates itself. You'll see a little chip when a new version lands.

**Want something to poke at?** Import the demo API, a made-up grocery delivery service on the Moon. In voidHTTP, open Import, choose URL, and paste:

```
https://raw.githubusercontent.com/jimmyfish/voidhttp/master/docs/examples/moonbase-api.yaml
```

You get 15 requests in 5 folders, with JSON, form and multipart bodies, bearer auth, and saved examples (including what happens when the moon cheese runs out). Every request goes to an echo server, so Send always works. The file is [docs/examples/moonbase-api.yaml](docs/examples/moonbase-api.yaml).

## <img src="docs/assets/icons/sparkles.svg" width="24" height="24" align="top" alt="" /> What it does

### <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace

- **Projects** each get their own collections, environments and history. Open ones sit as tabs in the title strip; Home greets you with this week's numbers, shows each project as a card with a 7-day spark and its counts, then the last 7 days across all projects (requests sent, success rate, median response time, status mix) and your most recent requests. All of it is computed from local history, obviously.
- **Request tabs** with the response stacked below or split beside. Drag the divider until it feels right. Drag a tab along the strip to reorder it; pinned tabs stay in front.
- **Collections** with nested folders, drag-to-reorder, collection variables and inline rename. One button collapses every collection and folder, and expands them again.
- **Environments** with `{{variables}}`, a colour tag each so you never fire at prod by accident, and a picker right in the tabs bar, tinted with the active environment's colour, showing each environment's variable count, with Manage environments at the bottom. Nested variables work, and so do `{{$guid}}`, `{{$timestamp}}`, `{{$isoTimestamp}}`, `{{$randomInt}}` and Postman's faker set (`{{$randomFirstName}}`, `{{$randomEmail}}`, `{{$randomCity}}` and 110 more, English only). Type `{{` in a request body, a message editor or a script string for a list of them, with where each value comes from. There each `{{name}}` shows in the variable colour (one with no value red with a wavy underline), and hovering it shows its value and where it comes from. In the address bar each `{{variable}}` and `:path` variable shows as a pill; hover one for its value and where it came from. A missing one is red, and its name in the "Unresolved" hint under Send is a link that opens the Variables dialog with it ready to add.
- **Globals** per project, in the Variables dialog (⌘E): every request in the project sees them, and collection variables and environments override them.
- **Variables for all projects.** The bottom of the Variables dialog is "All projects": globals every request in every project sees (a project's own globals, collection variables and environments override them), and environments every project can pick from its environment picker, under its own. On Home, ⌘E opens just that part.
- **Edit variables your way**: as a table, as JSON, or as `.env` lines.

### <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly

- All the methods, URL ↔ query params kept in sync, headers, and auth: Bearer, Basic, API key, OAuth 2.0 (authorization code with PKCE, client credentials, password, implicit; the token is fetched and refreshed for you on Send), JWT Bearer (signed on every send), Digest, NTLM and AWS Signature v4.
- **Set it once, up top.** Collections and folders have their own auth, headers and scripts (… › Collection settings / Folder settings). New requests start on **Inherit from parent**, so the token you set on the collection just works everywhere. A folder can override it, a request can override that. The Auth tab tells you exactly what will be sent and from where, and the Headers tab lists what's inherited.
- **Bodies:** JSON (with `//` comments, stripped before sending, you're welcome), text, XML, `x-www-form-urlencoded`, `multipart/form-data` with text and file fields, and binary: one file sent byte for byte, chosen or dropped on the body. If that file moves, the body says so and lists the files of the same type in its folder, so a renamed one is a click away.
- **Responses:** status, time, size, headers, pretty JSON, raw view, and image preview.
- **Where did the time go?** Click the response time for a waterfall: DNS, TCP, TLS, waiting (TTFB) and download, plus the server address, protocol and TLS version, and whether the connection was reused. A failed send shows the phase it died in, so "timed out" turns into "timed out during the TLS handshake".
- **Filter the response** with plain text (jump between matches) or a JSONPath query starting with `$` (Goessner / jsonpath-plus dialect, filters included). Copy grabs only what you filtered.
- **Per-request settings.** A request's Settings tab can give it its own timeout, follow redirects and skip TLS verification; anything not changed there follows Settings › Requests.
- **Describe a request.** A description under the request's title (Add description / Edit description beside the folder path) says what it does and what it needs. It folds to one line, and it travels with Postman, Insomnia, Bruno, Hoppscotch and OpenAPI files.
- **Save a response to a file.** The download button beside Copy saves the body exactly as it came (not the Pretty view), images and other binary bodies included. The save panel starts with the server's `Content-Disposition` name, or the last part of the URL with the right extension (`cus_8f2c41.json`).
- **See a JSON response as a table.** Pretty | Raw | Table on REST, GraphQL and gRPC unary responses (live message lists stay lists). The rows come from the biggest array in the body, or any other array or object you pick, including `$.data[*].items` (every item of every row in one table). Sort by a column, open nested objects and arrays under their row or as their own table, search to keep only matching rows, and copy the table as tab-separated text for a spreadsheet.
- **Huge responses won't melt your laptop:** highlighting turns off above 512 KB and rendering is truncated above 4 MB.
- **Paste a cURL** into the address bar and it becomes a request. Copy as cURL goes the other way.
- **Generate code.** *Generate code…* in the Send menu turns the request into cURL, HTTPie, JavaScript `fetch`, Python `requests` or Go `net/http`, with its inherited auth and headers, variables, token, timeout, redirects and TLS setting. Pick another environment for the code without changing the workspace's.
- Shared in-memory cookie jar, and a Cancel button for when the server just… doesn't.

### <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)

Each HTTP and gRPC request can have a **pre-request** script (runs before Send) and a **post-response** script (runs when the response lands), written with Postman's `pm` API.

- `pm.environment`, `pm.collectionVariables`, `pm.globals` and `pm.variables` (`get`, `set`, `unset`, `replaceIn`). Changes save to the active environment (a project's own or one for all projects), the request's collection or the project's globals; `pm.variables` also reads the globals for all projects, last.
- Tweak the outgoing request: `pm.request.url`, `.method`, `.headers` (`add`, `upsert`, `remove`) and a text body.
- `pm.test` with `pm.expect` (chai-ish: `equal`, `eql`, `include`, `match`, `property`, `keys`, `length`, `above`/`below`, `a`/`an` and friends) plus `pm.response.to.have.status` / `.header`. Old-school `tests["…"]`, `responseBody` and `postman.setEnvironmentVariable` still work too.
- Results show in the **Tests** tab (pass/fail, with the failing assertion and its line) and the **Console** tab (`console.log`, variable changes, errors). If the send itself fails, what the pre-request script logged shows under the error.
- Type `pm.` or `console.` for a list of what is there, with signatures, fitted to pre-request or post-response and to HTTP or gRPC. Any dot opens it: `res.` after `const res = pm.response`, string and list methods on what the API hands back, and otherwise names the script already uses after a dot. ⌃Space asks for it anywhere. Inside a string, `{{` lists the variables and dynamic names, and `pm.environment.get("` (or `collectionVariables`, `globals`, `variables`) lists the names that scope holds.
- Brackets and quotes close themselves (`(` `[` `{` `'` `"` `` ` ``), wrap a selection, step over a closer that is already there, and Backspace removes an empty pair. JSON and GraphQL editors do it too, with double quotes.
- A broken pre-request script stops the send and points at the line. In a hurry? Hit **Send without scripts**. Don't trust scripts at all? Settings › Requests turns them off.
- **Sandboxed hard:** scripts run in an isolated QuickJS box with no network, no file and no app access, capped at 10 seconds and 64 MB. Post-response scripts see the first 8 MB of the body, and the Console keeps the first 1,000 lines.
- **Folder and collection scripts** run around every request inside: collection first, then each folder, then the request's own. Tests and Console say which folder a line came from.
- **Assert tab, no script needed:** rows like *Status code equals 201*, *Body `$.id` matches `^cus_`* or *Header `Content-Type` contains `json`*. Check the status code, status text, response time, body size, a header, or anything in the body by JSONPath, with equals, greater/less than, at least/at most, one of, contains, exists, is type, has length, matches, and their opposites. Expected values can use `{{variables}}`. The rows run after the post-response script, even with scripts turned off, and their results land in the same **Tests** tab. Each row also shows what the last send actually got. Postman and Insomnia exports turn them into `pm.test` lines.
- **Not yet:** `pm.sendRequest`, `require()` libraries (lodash, CryptoJS…) and cookies.

### <img src="docs/assets/icons/waypoints.svg" width="20" height="20" align="top" alt="" /> GraphQL

Pick **GraphQL** in the method menu and drop in the endpoint. Query on the left (highlighting, Beautify, `#` comments with `⌘/`), variables as JSON on the right (`{{variables}}` and `//` comments welcome). Several operations in one document? An Operation picker chooses which one Send fires.

Under the hood it's just an HTTP POST of `{ query, operationName, variables }`, so params, headers, auth, scripts, history, examples and Copy as cURL all work like normal.

- **Docs panel:** fetches the schema by introspection (using your headers and auth) and lets you browse types, fields, arguments, enums and deprecations, with search. Server has introspection off? Load an introspection JSON file instead. Schemas are cached per endpoint for the session.
- **Errors that hide behind `200 OK`** get counted next to the status and listed above the body, with path, `extensions.code`, and a link to the line in your query.
- **Subscriptions:** pick a `subscription` operation and Send becomes **Subscribe**. It opens a WebSocket (the request URL as `ws://` or `wss://`, or a Subscription URL of its own) and speaks `graphql-ws`, or Apollo's older `subscriptions-transport-ws` if you pick Legacy. Events stream in as rows showing their `data`, with an error count on any that carry errors. **All messages** shows the protocol traffic too (`connection_init`, `subscribe`, `ping`/`pong`). Headers and auth go on the upgrade request. A **Connection payload** in Settings goes in `connection_init`, for servers that read auth there. Pre-request scripts run before Subscribe; assertions don't apply to a stream.
- When the server says no, you see where: a refused upgrade, a `4401` close before `connection_ack` (with links to Settings and Auth), or GraphQL errors for the subscription itself, with a link to the line in your query.
- Not yet: schema-aware autocomplete.

### <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC

Pick **gRPC**. Methods come from server reflection (v1, falling back to v1alpha) or from `.proto` files compiled right in the app. No `protoc` install, no tears.

- Unary, server, client and bidirectional streaming. Messages are JSON, and **Fill example** builds one from the schema.
- Metadata (keys ending in `-bin` take base64), TLS or plaintext per request, and decoded error details (`google.rpc.ErrorInfo`, `BadRequest`…).
- History, and Copy as grpcurl. Paste a grpcurl command into the address bar to import it. Paste a cURL into a gRPC tab and it flips back to HTTP.
- **Scripts**, with Postman's gRPC `pm` names. The pre-request script runs once before Invoke and can change `pm.request.metadata` and the message (`pm.request.messages.idx(0).data`; on a client or bidi stream, the first message). The post-response script runs once when the call ends, cancelled ones too, with `pm.response.statusCode`, `metadata`, `trailers`, `responseTime` and every received message in `pm.response.messages`. Check it with `pm.response.to.have.statusCode(0)`, `.metadata(…)`, `.trailer(…)`, `.message({…})`, or `pm.response.messages.to.include({…})`. Collection and folder scripts run around it too.

### <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket

Pick **WebSocket**, enter a `ws://` or `wss://` URL (`{{variables}}`, params, headers and auth apply to the upgrade), and hit Connect.

- Send text or JSON one message at a time while incoming ones stream into a live list. Click a row to expand it; binary frames show as hex.
- Subprotocols and a keep-alive ping interval live under Settings.
- The **Handshake** tab shows the upgrade request and the server's reply. A refused upgrade shows its HTTP status and body.
- Sessions land in history with all their messages.

### <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO

Pick **Socket.IO**, enter the server URL and a namespace (leave it empty and the URL's path is the namespace, same as socket.io-client).

- Speaks Socket.IO 3 & 4 (Engine.IO 4) *and* Socket.IO 2 (Engine.IO 3). Pick the version, the mount path and handshake auth JSON in Settings (`{{variables}}` work there).
- **Emit** an event with one text or JSON argument. Turn on **Wait for ack** to see the server's ack threaded under the emit, or a note if it ghosts you.
- Incoming events show their name and every argument (binary attachments as base64). Filter the list by event name.
- The Handshake tab shows the Engine.IO open packet, the namespace join and the upgrade. A refused join shows the server's `connect_error` and its data.
- WebSocket transport only. If a server or proxy only allows long-polling, the upgrade fails and the app tells you so.

### <img src="docs/assets/icons/radio-tower.svg" width="20" height="20" align="top" alt="" /> Kafka

Pick **Kafka**, enter the bootstrap brokers (`host:port`, comma-separated, `{{variables}}` welcome) and a topic, and hit Connect.

- **Reads without a consumer group.** Every partition is read straight from its leader and no offset is ever committed, so your services keep every record and nobody triggers a rebalance.
- Start from the latest or earliest record, the last 100 per partition, a point in time, or one partition at an offset. Change it any time from the list's **From** menu.
- **Produce** a record with a key, headers and a Text or JSON value. The key can be a String, JSON, Base64 or Hex (so Java `LongSerializer` keys work too). Partition is Auto by default and hashes the key with murmur2, like the Java client, or you pick one.
- The broker's answer shows under each produce: the partition and offset it was stored at, or why it wasn't. Acks (none, leader, all) and compression (gzip, lz4, snappy, zstd) are under Settings.
- Filter the list by partition or by text in the key or value, pause it while records keep arriving, and copy records as JSON. Binary keys and values show as hex.
- The **Topic** tab shows the cluster, its brokers and controller, and every partition's leader, replicas, in-sync replicas and offsets. Under-replicated partitions are flagged.
- **Auth:** SASL PLAIN, SCRAM-SHA-256 and SCRAM-SHA-512, plus TLS. Network and certificate settings below apply to every broker.
- When something breaks, it says what: a refused login, a missing topic (with the topics that do exist), or a broker that advertises an address your Mac can't reach (the classic Docker and private-VPC trap).

### <img src="docs/assets/icons/router.svg" width="20" height="20" align="top" alt="" /> MQTT

Pick **MQTT**, enter the broker URL and hit Connect. The scheme picks the transport: `mqtt://` (TCP), `mqtts://` (TLS), `ws://` or `wss://` (WebSocket, path `/mqtt` unless you give one). MQTT 5.0 or 3.1.1, your call.

- **One connection subscribes and publishes.** The **Topics** tab is a list of filters (`+` one level, `#` the rest, `$share/group/…` for shared subscriptions), each with its QoS and an on/off switch. While connected, flip a row and it subscribes or unsubscribes right away.
- Each row says what the broker granted (`Granted QoS 1 · asked 2`) or why it said no (`0x87 Not authorized`). MQTT 5 rows also have No local, Retain as published and what happens to retained messages.
- **Publish** a Text or JSON payload at QoS 0, 1 or 2, retained or not. MQTT 5 adds content type, payload format, response topic, correlation data, message expiry and user properties.
- The broker's answer shows under each publish: PUBACK for QoS 1, PUBREC → PUBCOMP for QoS 2, with the reason code when it isn't plain Success (`0x10 No matching subscribers`).
- Received messages show their topic, QoS and a **retained** tag; open one for its properties and the filter it matched. Filter the list by topic or text, pause it, copy messages as JSON. Binary payloads show as hex.
- The **Connection** tab shows what went out in CONNECT and what the broker said back in CONNACK: session present, keep alive, maximum QoS, receive maximum, packet size and the rest of its limits.
- **Last Will** (with an MQTT 5 delay), client ID (random when empty), clean start, session expiry and keep alive all have a home.
- When it breaks, it says what: wrong password, a broker that only speaks 3.1.1, TLS on a plain port, a WebSocket path that isn't there, or another client kicking you off by using the same client ID.

### <img src="docs/assets/icons/cloud.svg" width="20" height="20" align="top" alt="" /> Google Cloud Pub/Sub

Pick **Pub/Sub**, enter the project ID and a topic (or pick them from a list), and hit Connect. One connection publishes and reads.

- **Sign in** with a service account key file, Application Default Credentials (`gcloud auth application-default login`), a pasted access token, or the local emulator. Key and ADC can also **act as a service account** (impersonation), for teams that may not download keys. Key files are kept by path only.
- **Pick from lists.** The project field offers the project named in your key or ADC file, your gcloud config project and every project Cloud Resource Manager lets you see; the topic and subscription fields list what's in the project. Typing always works, for accounts that may not list.
- **Read without stealing messages.** Pub/Sub subscribers compete for messages, so the Read tab makes you choose: **Temporary** (voidHTTP makes its own subscription on the topic and deletes it on Disconnect; the default), **Peek** (pull from an existing subscription on demand and hand every message straight back), **Consume** (read and ack, like a real subscriber, with a warning), or **Publish only**.
- **Publish** Text or JSON data with an ordering key and attributes. The message ID Pub/Sub gave shows under each publish.
- Received messages show their message ID, ordering key, attributes, publish time and, on subscriptions with a dead-letter policy, the delivery attempt. Filter the list by text, pause it, copy messages as JSON.
- The **Topic** tab shows the topic's retention, schema, encryption and labels, and every subscription on it: Pull, Push, BigQuery or Cloud Storage, ack deadline, filter and dead-letter topic.
- Regional endpoints, ack deadline and list size are under Settings. Network and certificate settings below apply.
- When it breaks, it says what: a key that was deleted or disabled, a topic that isn't in the project, or an account that may not make the temporary subscription (with Peek one click away).

### <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples

- **History** keeps the last 200 requests per project, each response stored on disk exactly as it arrived. Bodies over the size limit (1 MB by default) keep just status and headers.
- **Runs:** flip between earlier responses of the same request right in the response pane.
- **Compare:** put a response next to an earlier run or a saved example and see what changed, line by line (unified or side by side), with the changed words marked and the headers that differ listed. JSON key order can be ignored.
- **Examples:** save a response (or a finished gRPC call, with metadata, messages and trailers) under a saved request. Tokens, cookies and personal data (email, phone, NIK, account numbers…) get spotted by name and masked in the saved copy, so you can share without leaking.

### <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export

Bring stuff in from a file (picker or just drag it onto the window), a URL, or pasted text. Every import shows a review step first: what's being added, and what got changed on the way in. No surprises.

| Format | Import | Export |
| --- | --- | --- |
| voidHTTP export (`.voidhttp.json`): collections and environments, nothing lost | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> |
| Postman Collection v2.0 / v2.1 and Postman environments | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> folder and collection auth and scripts stay where they are, requests without auth of their own inherit them; GraphQL bodies become GraphQL requests | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> v2.1, environments written beside it |
| OpenAPI 3.x and Swagger 2 (JSON or YAML) | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> folders from tags or paths, `{{baseUrl}}` from the first server, response examples, `$ref` into nearby files or URLs | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> OpenAPI 3.0.3 as YAML or JSON; folders become tags, saved examples become responses, environment addresses become servers |
| HAR | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> you pick which captured calls become requests | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> each request with its latest saved example as the response |
| Insomnia v4 (JSON or YAML) and v5 (YAML), environments included | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> base environment becomes collection variables, sub environments become environments; folder auth, headers and scripts stay on the folder for its requests to inherit; `insomnia.*` scripts read as `pm.*`; `{% response %}` tags become empty variables; gRPC and WebSocket requests come along | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> one v5 YAML file, environments as sub environments; gRPC and WebSocket go along, Socket.IO, Kafka, MQTT and Pub/Sub are left out |
| Bruno: a collection folder of `.bru` files, or a Bruno JSON export | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> folder and collection auth, headers and scripts stay where they are, `auth: inherit` takes them; scripts rewritten from `bru` to `pm`; `assert` lines become Assert tab rows (the few with no matching rule become `pm.test` checks); a request's `docs` block becomes its description (folder and collection ones are dropped); secret environment values come in empty | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> a new folder: `bruno.json`, folders with `folder.bru`, one `.bru` per request, `environments/`; scripts rewritten from `pm` to `bru`; Assert tab rows as `assert` lines; HTTP and GraphQL only |
| Hoppscotch collections and environments | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> `<<variable>>` becomes `{{variable}}`, `pw.*` scripts rewritten to `pm.*`, collection and folder auth and headers stay where they are for requests set to inherit, saved responses become examples | |
| cURL and grpcurl commands, one or many | <img src="docs/assets/icons/check.svg" width="16" height="16" align="top" alt="" /> | |

On export, choose which environments tag along (none, the active one, or all). Secrets get blanked unless you say keep them, and examples can be left out.

<details>
<summary><img src="docs/assets/icons/shield-check.svg" width="18" height="18" align="top" alt="" /> <b>Imports are treated as sketchy by default</b></summary>

<br />

Someone sent you a collection? Cool. voidHTTP still doesn't trust it:

- A file path inside an imported multipart field or binary body is dropped, and the review step tells you which. Pick the file again yourself before sending. An imported collection can't choose which of your local files gets uploaded.
- OpenAPI `$ref` files are read only from the spec's folder or below (symlinks resolved), and only `.json`, `.yaml` and `.yml`, never from hidden folders or voidHTTP's own data.
- A Bruno folder is read only inside the folder you picked: links are never followed, hidden folders and `node_modules` are skipped, only `.bru` and `.json` files are read, and the file count and total size are capped. Nothing in the folder is changed.
- Bruno export writes a new folder inside the one you pick, and refuses if a folder of that name is already there and not empty.
- Blanking secrets also catches passwords in URLs (`https://user:pass@host`), secret-looking query params, and secret fields inside JSON variable values.
- Huge imports are capped (rows per table, requests and folders per import) so the editor and sidebar stay snappy.
- Imported scripts would run on every send, so the review step counts them, and Settings › Requests › Run scripts can switch them all off.

</details>

### <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours

- **Light, dark, or follow the OS**, with a separate colour scheme for each: Ayu, Atom One, Everforest, Gruvbox, Monokai, Dracula, Darcula and Solarized families, straight from Ghostty theme files. The picker is searchable and offers light schemes for the light slot and dark ones for the dark.
- **Fonts:** pick the UI and code fonts from what's installed, each with its own size.
- **Compact mode:** fewer icons, methods as little coloured dots.
- **Soft wrap** for request and response bodies.
- **Requests:** timeout, follow redirects, skip TLS verification, whether to keep responses in history, and the biggest body worth keeping.

<details>
<summary><img src="docs/assets/icons/wrench.svg" width="18" height="18" align="top" alt="" /> <b>Network and certificate settings for corporate-VPN survivors</b></summary>

<br />

All of these work for HTTP, WebSocket, Socket.IO, Kafka, MQTT, Pub/Sub and gRPC alike, and all are off by default.

- **Secure DNS (DNS over HTTPS)** via Cloudflare, Google, Quad9, AdGuard, or your own DoH URL. Optionally fall back to the system resolver when DoH draws a blank (hello, intranet names on a VPN), and list domains that should always use the system resolver.
- **Proxy:** SOCKS5 or HTTP, with optional `user:pass@`, plus a skip list. `localhost`, `127.0.0.1` and `::1` always go direct.
- **Connection check:** looks up, connects to and (for HTTPS) handshakes with a host using the settings on screen, step by step, so you can see exactly where it breaks.
- **CA certificates** (`.pem`) trusted on top of the public CAs, for dev servers with self-signed or company certs.
- **Client certificates** for mutual TLS (CRT + KEY or PFX), matched by host and port. Passphrases live in the macOS Keychain. Files stay where they are; only their paths are saved.

</details>

## <img src="docs/assets/icons/keyboard.svg" width="24" height="24" align="top" alt="" /> Shortcuts

Hands off the mouse.

Every shortcut is also listed in **Settings › Shortcuts** (`⌘/Ctrl + /`). They can't be changed yet.

| Key | What happens |
| --- | --- |
| `⌘/Ctrl + P` | Quick open: fuzzy-search requests, examples and open tabs in the current project by name, folder or URL (`post login` filters by method) |
| `⌘/Ctrl + Shift + P` | Run an action (or type `>` in quick open): send, save as, zoom, theme, import, settings… each with its shortcut |
| `⌘/Ctrl + Enter` | Send (or Invoke a gRPC call). On an open client or bidi stream, send the next message. Connect a WebSocket, Socket.IO, Kafka, MQTT or Pub/Sub server, or send/emit/produce/publish once it's open |
| `⌘/Ctrl + .` | Cancel the request in flight |
| `⌘/Ctrl + S` | Save to collection |
| `⌘/Ctrl + Shift + S` | Save as a new request |
| `⌘/Ctrl + L` | Jump to the URL |
| `⌘/Ctrl + F` | Jump to the response filter |
| `⌘/Ctrl + T` | New tab |
| `⌘/Ctrl + W` | Close the open dialog, otherwise the active tab |
| `⌘/Ctrl + Shift + T` | Reopen the last closed tab |
| `⌘/Ctrl + Shift + ]` / `[` | Next / previous tab (`Ctrl + Tab` / `Ctrl + Shift + Tab` work too) |
| `⌘/Ctrl + 1` … `8` | Go to that tab; `⌘/Ctrl + 9` goes to the last one |
| `⌘/Ctrl + Shift + F` | Search the sidebar (`↓` moves into the list) |
| `↑` `↓` `Enter` | Move through the sidebar and open the item |
| `→` `←` | Expand or collapse a collection, folder or example list; with `Alt` / `⌥`, all of them |
| `F2` / `⌘/Ctrl + D` / `⌘/Ctrl + Backspace` | Rename / duplicate / delete the focused sidebar item |
| `⌘/Ctrl + E` | Open or close the Variables dialog |
| `Alt/⌥ + E` | Switch environment |
| `⌘/Ctrl + \` | Show or hide the sidebar |
| `⌘/Ctrl + K` | Response below or beside the request |
| `F7` / `Shift + F7` | Next / previous change while comparing responses |
| `⌘/Ctrl + +` / `-` / `0` | Zoom in / out / back to 100% |
| `⌘/Ctrl + O` | Import |
| `⌘/Ctrl + ,` | Settings |
| `⌘/Ctrl + /` | Comment or uncomment lines in a JSON, script or GraphQL editor; anywhere else, open the shortcut list |
| `⌘/Ctrl + Shift + W` | Close window |
| Middle-click a tab | Close it (pinned tabs stay open) |

## <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data?

Right here, in plain JSON:

- **`~/.config/voidhttp/`** (or `$XDG_CONFIG_HOME/voidhttp/`) holds `workspace.json` (settings, plus every project's collections and environments), `history.json`, and `responses/`. New laptop? Copy this folder to the same path there. Done.
- **Per-device state** (open projects and tabs, layout) lives in `session.json` in the app data dir: `~/Library/Application Support/io.github.jimmyfish.voidhttp/` on macOS.

Upgrading from an older version? On first launch, any older data found in the app data dir gets copied into `~/.config/voidhttp/` once, and the originals stay put as a backup. A workspace saved before projects existed becomes one project on first load.

Running `bun tauri dev`? Debug builds keep their own data in `~/.config/voidHTTP_dev/` and `dev/` inside the app data dir, so your real workspace stays untouched.

## <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it

You'll need [Rust](https://rustup.rs), [Bun](https://bun.sh), and the [Tauri v2 system dependencies](https://v2.tauri.app/start/prerequisites/). On macOS, the Xcode Command Line Tools are enough.

```sh
bun install
bun run tauri dev      # run the app with hot reload
bun run tauri build    # build the release bundle (.app / .dmg / .msi / .AppImage)
bun run typecheck      # TypeScript check only
```

- New icon? `bunx tauri icon app-icon.svg` regenerates the lot.
- Live tests are skipped by default. The gRPC one hits the public test server grpcb.in; run them with `cargo test -- --ignored live_` inside `src-tauri`. The MQTT and Pub/Sub ones want a local Mosquitto (`MQTT_LIVE=<host>`) or the Pub/Sub emulator (`PUBSUB_LIVE=<host:port>`); setup notes sit above the tests in `mqtt/tests.rs` and `pubsub/tests.rs`.

<details>
<summary><img src="docs/assets/icons/map.svg" width="18" height="18" align="top" alt="" /> <b>Where things live</b></summary>

<br />

```
src-tauri/src/http.rs     HTTP engine: reqwest, pooled clients, cancellation, multipart, binary bodies
src-tauri/src/timing.rs   where a send's time went: DNS, TCP, TLS, waiting and download, for the timing waterfall
src-tauri/src/bodyfile.rs a binary body's file: size and type, and what is in its folder when it goes missing
src-tauri/src/auth.rs     auth the engine applies: Digest, NTLMv2, AWS SigV4, JWT signing, OAuth 2.0 grants and the loopback callback (auth/)
src-tauri/src/grpc.rs     gRPC engine: tonic, dynamic messages (prost-reflect), reflection, protox, streams
src-tauri/src/ws.rs       WebSocket engine: tokio-tungstenite over rustls, one live socket per tab
src-tauri/src/sio.rs      Socket.IO client on the WebSocket engine: Engine.IO 3/4, namespace join, emits, acks
src-tauri/src/kafka.rs    Kafka client: rskafka's wire protocol over our own connections, reads without a consumer group, produce
src-tauri/src/mqtt.rs     MQTT client: 3.1.1 and 5.0 over TCP, TLS and WebSocket, live subscriptions, QoS 0/1/2 (packets in mqtt/packet.rs)
src-tauri/src/pubsub.rs   Google Cloud Pub/Sub client: REST over reqwest, temporary / peek / consume reads, publish (sign-in in pubsub/auth.rs)
src-tauri/src/certs.rs    the one rustls setup: public + custom CAs, client certificates, Keychain passphrases
src-tauri/src/net.rs      secure DNS (hickory, DoH), SOCKS5 / HTTP proxy, connection check
src-tauri/src/store.rs    atomic JSON persistence in ~/.config/voidhttp and the app data dir
src-tauri/src/files.rs    read and write import/export files and Bruno folders (64 MB read limit, atomic writes, no links followed)
src-tauri/src/fonts.rs    installed system fonts for Settings
src-tauri/src/util.rs     small shared helpers: base64url, ~ in pasted paths
src/store.ts              app state (zustand): wires the slices in src/store/ together
src/store/                tabs, send (HTTP and GraphQL), live sessions (gRPC, sockets, Kafka, MQTT, Pub/Sub), OAuth 2.0 tokens, settings tabs, persistence
src/types.ts              the data model; workspace, auth, script and protocol types in src/types/
src/lib/                  vars, request preparation, auth (OAuth 2.0 tokens, JWT), GraphQL (wire body, introspection), gRPC calls and schemas, WebSocket, Socket.IO, Kafka, MQTT, Pub/Sub, network settings, cURL, JSONPath, masking, themes
src/lib/formats/          import and export: Postman, OpenAPI / Swagger, HAR, Insomnia, Bruno, Hoppscotch, voidHTTP, pasted commands
src/components/           UI
```

The longer story is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

</details>

## <img src="docs/assets/icons/lightbulb.svg" width="24" height="24" align="top" alt="" /> On the wishlist

Not built yet, but on the radar: `pm.sendRequest`, GraphQL autocomplete, Socket.IO long-polling, Kafka consumer groups and Schema Registry (Avro / Protobuf), AWS IAM for MSK, MQTT 5 enhanced auth and topic aliases, Pub/Sub streaming pull, schemas and Workload Identity Federation, gRPC-Web, and a collection runner.

Want one of these sooner? Open an issue and make some noise.

## <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist

Every so often someone asks: *"Can my backend team and I design the API contract together in here? Live? With comments?"*

No. Not "not yet". Not "maybe in v2". **No.**

voidHTTP is local by design. It is an introvert. It will never have:

- accounts, sign-in, or "invite your team"
- cloud sync, shared workspaces, or a "share link"
- real-time co-editing, comments, mentions, or presence avatars
- hosted mocks, monitors, or an "API design platform" hiding behind a login wall

This isn't because we can't build it, and it isn't about server bills. **We just don't want to.** An API client that wants you on a team plan is the exact app voidHTTP was built to get away from. Your requests, tokens and half-finished endpoints stay on your machine, with you, where they belong.

**Still need to work with other humans?** You already have the tools:

- **Your API contract belongs in your repo**, as an OpenAPI file, reviewed in pull requests like the rest of your code. voidHTTP imports it whenever you like.
- **Your collections are plain JSON.** Export a `.voidhttp.json`, a Postman v2.1 file, an Insomnia v5 file, a Bruno folder or an OpenAPI 3.0 spec (YAML or JSON), commit it, and send it however you want. Git is the collaboration feature.

Issues asking for team or cloud features get closed with a friendly link to this section. Nothing personal. We just need some alone time.

## <img src="docs/assets/icons/users.svg" width="24" height="24" align="top" alt="" /> Come build with us

Bug reports, wild ideas and pull requests are all welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Every version's changes are in [CHANGELOG.md](CHANGELOG.md).

Found a security hole? Please don't post it publicly. Report it privately as described in [SECURITY.md](SECURITY.md).

## <img src="docs/assets/icons/scale.svg" width="24" height="24" align="top" alt="" /> License

voidHTTP is source-available under the [Apache License 2.0 with the Commons Clause](LICENSE). In human words: build cool stuff with it, have fun, just don't resell it.

- <img src="docs/assets/icons/check.svg" width="18" height="18" align="top" alt="" /> **Go ahead:** use it for free, for anything. Hobby projects, weekend hacks, your day job, your company's API, your own paid SaaS: test them all with voidHTTP, no strings attached. Read the source, tweak it, fork it, share your fork.
- <img src="docs/assets/icons/paperclip.svg" width="18" height="18" align="top" alt="" /> **Please do:** keep the [LICENSE](LICENSE) and [NOTICE](NOTICE) files in every copy and fork. NOTICE credits this repo.
- <img src="docs/assets/icons/ban.svg" width="18" height="18" align="top" alt="" /> **Don't:** sell voidHTTP itself. No rebranded copies, no paid forks, no "voidHTTP in the cloud" subscription, no paid support plans for it. If people would mainly be paying for voidHTTP, it's off the table.

Because of the Commons Clause, voidHTTP isn't "open source" by the OSI definition. Need a different arrangement? Open an issue and ask.

<div align="center">
<br />
<sub>Made with coffee, Rust, and a mild grudge against bloated API clients.</sub>
</div>
