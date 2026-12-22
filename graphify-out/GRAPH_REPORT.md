# Graph Report - voidHTTP  (2026-12-21)

## Corpus Check
- 430 files · ~771,208 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 156 file(s) not represented in the graph (top: .css 131, .bru 13, (none) 7)
- WARNING: 156 of 666 files seen (23%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 6028 nodes · 18507 edges · 272 communities (201 shown, 71 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 676 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5410bc74`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lib/auth.ts
- creds.rs
- ResponseBody.tsx
- useMultiCursor.ts
- uid
- bruno.ts
- packet/mod.rs
- tree.ts
- instant
- cookies.rs
- assert.ts
- pmComplete.ts
- cookies/tests.rs
- sessions.ts
- mask.ts
- net/mod.rs
- postman.ts
- codegen.ts
- AboutModal.tsx
- SidebarTree.tsx
- grpc.ts
- ws.rs
- kafka.rs
- auth/token.rs
- Link
- native.ts
- mqtt/tests.rs
- openapiExport.ts
- JsonTable.tsx
- react
- CookieJarModal.tsx
- voidHTTP Kafka Preview
- brunoExport.ts
- ico
- grpc.rs
- R
- server.rs
- keychain.rs
- http/tests.rs
- App.tsx
- sessions.test.ts
- timing.rs
- bruno.ts
- platform_tests.rs
- lib/runner.ts
- scrub.ts
- build-fake.mjs
- gqlSub.ts
- session/tests.rs
- types.ts
- formats/common.ts
- kafka/conn.rs
- Contributing Guide
- react
- parse
- session/mod.rs
- pubsub/tests.rs
- types.ts
- insomnia.ts
- Scale Icon (balance scales, README License section)
- Error
- codegen.ts
- duration
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- pubsub.rs
- bundle.mjs
- load.rs
- activity.ts
- JsonTable.tsx
- voidHTTP GraphQL Preview
- mock/tests.rs
- Icon.tsx
- gRPC Previews
- Enforcement Ladder
- RunnerResults.tsx
- themes.ts
- values.rs
- Scripts Preview
- react
- runnerExport.ts
- HttpState
- Repo Doc Files
- kafka/session.rs
- formats/common.ts
- Parser
- Kv
- platform.ts
- Issue Template Config
- start
- highlightLines
- PR Template
- verify.rs
- arc
- call.rs
- TODO
- PingVoid.tsx
- pubsub/session.rs
- PubsubPane.tsx
- names
- packet/tests.rs
- grpc/tests.rs
- MockPane.tsx
- ResponsePane.tsx
- curl.ts
- schema.rs
- Icon 71
- script/tests.rs
- vite.config.ts
- Apidog Reference
- pmComplete.ts
- Session
- store.ts
- grpc.rs
- script.rs
- link.rs
- Icon 64
- http/types.rs
- Store Logo
- Timing.tsx
- engine
- App Icon SVG
- store.rs
- fsutil/tests.rs
- Wishlist
- GqlSubResponse.tsx
- CodeArea.tsx
- timing_tests.rs
- with
- store.ts
- main.tsx
- status.rs
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- SettingsModal.tsx
- AuthReq
- grpc/codec.rs
- certs/tests.rs
- GqlSchemaDocs.tsx
- oauth/tests.rs
- RequestPane.tsx
- fake.ts
- scope
- authentication
- UrlInput.tsx
- Collection
- scripts
- fold.ts
- scripts
- menu.rs
- assert.ts
- CertificatesPane.tsx
- Modals.tsx
- status.rs
- bodyfile.rs
- ws.rs
- bundle.mjs
- uid
- Timing.tsx
- run_call
- vars.ts
- model.ts
- net.ts
- GqlSubResponse.tsx
- saveResponse.ts
- Modals.tsx
- varsFormat.ts
- phosphor-map.js
- .produce
- codeSelection.ts
- Cmd
- bun-env.d.ts
- http.rs
- opts.rs
- CertificateDer
- fake.ts
- vite.config.ts
- TimedSessions
- grpc/types.rs
- ReflectError
- files.ts
- findNode
- HistoryEntry
- Step
- headerNames.ts
- serialize
- MqttPane.tsx
- choose_example
- Kv
- .new
- run_over
- Trace
- grpc/types.rs
- parse.rs
- bodyfile.rs
- http.ts
- row
- codegen.test.ts
- KafkaResponse.tsx
- jsonc.ts
- sio/mod.rs
- MockOutcome
- load_identity
- probe.rs
- brunoAssert.ts
- baseName
- varsFormat.ts
- jwt.rs
- mock.rs
- Architecture
- stripUserinfo
- KafkaEvent
- .timing
- json
- bundle.mjs
- paneUi.ts
- PhaseName
- ReflectError
- Exporter
- kafka/tests.rs
- Slot
- ExampleRef
- SavedRef
- RunnerRef
- sio/session.rs
- platform.ts
- mqtt.ts
- dependencies
- ExportModal.tsx

## God Nodes (most connected - your core abstractions)
1. `useStore` - 200 edges
2. `State` - 123 edges
3. `PhIcon()` - 121 edges
4. `react` - 114 edges
5. `uid()` - 111 edges
6. `newRequest()` - 87 edges
7. `ico` - 82 edges
8. `Collection` - 68 edges
9. `RequestDef` - 63 edges
10. `kv()` - 61 edges

## Surprising Connections (you probably didn't know these)
- `Sending an HTTP request` --references--> `prepare()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/http.ts
- `<img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)` --references--> `get()`  [INFERRED]
  README.md → src-tauri/src/script/prelude.js
- `<img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)` --references--> `remove()`  [INFERRED]
  README.md → src-tauri/src/script/prelude.js
- `<img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)` --references--> `upsert()`  [INFERRED]
  README.md → src-tauri/src/script/prelude.js
- `data()` --indirect_call--> `v()`  [INFERRED]
  src-tauri/src/script/prelude.js → src/lib/formats/hoppscotch.ts

## Import Cycles
- 1-file cycle: `src-tauri/src/store.rs -> src-tauri/src/store.rs`
- 1-file cycle: `src-tauri/src/certs/keychain.rs -> src-tauri/src/certs/keychain.rs`
- 2-file cycle: `src/components/ResponseKit.tsx -> src/components/StreamKit.tsx -> src/components/ResponseKit.tsx`
- 2-file cycle: `src/store/settingsTabs.ts -> src/store/tabs.ts -> src/store/settingsTabs.ts`
- 2-file cycle: `src-tauri/src/net/doh.rs -> src-tauri/src/net/mod.rs -> src-tauri/src/net/doh.rs`
- 2-file cycle: `src-tauri/src/pubsub.rs -> src-tauri/src/pubsub/api.rs -> src-tauri/src/pubsub.rs`
- 2-file cycle: `src-tauri/src/grpc/call.rs -> src-tauri/src/grpc/status.rs -> src-tauri/src/grpc/call.rs`
- 2-file cycle: `src-tauri/src/grpc.rs -> src-tauri/src/grpc/call.rs -> src-tauri/src/grpc.rs`
- 2-file cycle: `src-tauri/src/grpc.rs -> src-tauri/src/grpc/schema.rs -> src-tauri/src/grpc.rs`
- 2-file cycle: `src-tauri/src/kafka.rs -> src-tauri/src/kafka/conn.rs -> src-tauri/src/kafka.rs`
- 2-file cycle: `src-tauri/src/mqtt.rs -> src-tauri/src/mqtt/connect.rs -> src-tauri/src/mqtt.rs`
- 2-file cycle: `src-tauri/src/mqtt.rs -> src-tauri/src/mqtt/opts.rs -> src-tauri/src/mqtt.rs`
- 2-file cycle: `src-tauri/src/mqtt/packet/codec.rs -> src-tauri/src/mqtt/packet/mod.rs -> src-tauri/src/mqtt/packet/codec.rs`
- 2-file cycle: `src-tauri/src/mqtt/packet/mod.rs -> src-tauri/src/mqtt/packet/reason.rs -> src-tauri/src/mqtt/packet/mod.rs`
- 2-file cycle: `src-tauri/src/pubsub/auth/mod.rs -> src-tauri/src/pubsub/auth/token.rs -> src-tauri/src/pubsub/auth/mod.rs`
- 2-file cycle: `src-tauri/src/pubsub/auth/creds.rs -> src-tauri/src/pubsub/auth/mod.rs -> src-tauri/src/pubsub/auth/creds.rs`
- 2-file cycle: `src-tauri/src/cookies.rs -> src-tauri/src/cookies/persist.rs -> src-tauri/src/cookies.rs`
- 3-file cycle: `src/lib/graphql.ts -> src/lib/model.ts -> src/lib/kinds.ts -> src/lib/graphql.ts`
- 3-file cycle: `src-tauri/src/grpc.rs -> src-tauri/src/grpc/schema.rs -> src-tauri/src/grpc/call.rs -> src-tauri/src/grpc.rs`
- 3-file cycle: `src-tauri/src/mqtt.rs -> src-tauri/src/mqtt/connect.rs -> src-tauri/src/mqtt/link.rs -> src-tauri/src/mqtt.rs`

## Hyperedges (group relationships)
- **Build channel awareness (DEV tag, About build card, updates off in dev)** — _hallmark_preview_build_build_tag, _hallmark_preview_build_about_build_card, _hallmark_preview_build_dev_updates_disabled [EXTRACTED 1.00]
- **Live-connection protocol engines sharing per-tab task + IPC Channel model** — docs_architecture_live_connections, docs_architecture_kafka_engine, docs_architecture_mqtt_engine, docs_architecture_grpc_engine, docs_architecture_sio_engine, readme_websocket [EXTRACTED 1.00]
- **MQTT session lifecycle (connect, subscribe, publish/ack, will, takeover)** — _hallmark_preview_mqtt_connect_connack_view, _hallmark_preview_mqtt_topic_subscriptions, _hallmark_preview_mqtt_message_stream, _hallmark_preview_mqtt_last_will, _hallmark_preview_mqtt_session_taken_over [EXTRACTED 1.00]
- **voidHTTP import/export interchange formats** — _hallmark_preview_transfer_postman_collection_format, _hallmark_preview_transfer_openapi_swagger_format, _hallmark_preview_transfer_har_format, _hallmark_preview_transfer_voidhttp_native_format [EXTRACTED 1.00]
- **Request reachability path: DNS -> proxy -> TLS trust** — _hallmark_preview_network_secure_dns, _hallmark_preview_network_proxy, _hallmark_preview_network_connection_check, _hallmark_preview_certificates_ca_trust, _hallmark_preview_certificates_client_certs_mtls [INFERRED 0.75]
- **In-app update flow surfaces (chip, popover, Settings pane, About cards)** — _hallmark_preview_updates_update_chip, _hallmark_preview_updates_update_popover, _hallmark_preview_updates_settings_updates_pane, _hallmark_preview_about_update_state_cards [INFERRED 0.85]
- **Phosphor duotone icon pipeline (rule, changelog switch, icon sheet, centring, preview sprite)** — contributing_icon_rule, changelog_phosphor_duotone_icons, _hallmark_preview_icons, _hallmark_preview_icons_nudge, _hallmark_preview_index_phosphor_sprite [INFERRED 0.85]
- **Live protocol clients run in Rust sharing Network and Certificates settings** — contributing_requests_run_in_rust, changelog_kafka, changelog_mqtt, changelog_pubsub, changelog_websocket_socketio, changelog_network_and_certificates [INFERRED 0.85]
- **Shared network/TLS layer applied to every request kind** — docs_architecture_net_module, docs_architecture_certs_module, readme_network_settings, readme_certificate_settings, docs_architecture_http_request_flow [INFERRED 0.85]
- **Untrusted import defenses (principle, sandboxed scripts, import hardening, format importers)** — contributing_imported_data_untrusted, changelog_import_security_hardening, changelog_quickjs_scripts_sandbox, changelog_import_formats [INFERRED 0.85]
- **Untrusted-import and secret-protection defenses** — readme_untrusted_imports, readme_secret_blanking, readme_quickjs_sandbox, docs_architecture_import_export_pipeline, security_in_scope, readme_masking [INFERRED 0.85]
- **Connect, live stream, ack and close pattern** — _hallmark_preview_websocket_connect_disconnect_lifecycle, _hallmark_preview_websocket_message_stream, _hallmark_preview_socketio_emit_with_ack, _hallmark_preview_kafka_produce_record [INFERRED 0.85]
- **Preview tokenizers that port into src/lib/highlight.ts** — _hallmark_preview_grpc_json_line_tokenizer, _hallmark_preview_scripts_js_line_tokenizer, _hallmark_preview_graphql_gql_line_tokenizer [INFERRED 0.85]
- **Protocol request kinds sharing the method menu** — _hallmark_preview_index_method_menu, _hallmark_preview_grpc_grpc_request_line, _hallmark_preview_websocket_connect_disconnect_lifecycle, _hallmark_preview_graphql_graphql_request, _hallmark_preview_socketio_namespace_field, _hallmark_preview_kafka_kafka_request_line [INFERRED 0.85]
- **Settings dialog panes previewed (Network, Certificates, Shortcuts)** — _hallmark_preview_shortcuts_settings_dialog, _hallmark_preview_shortcuts_shortcuts_pane, _hallmark_preview_network, _hallmark_preview_certificates [INFERRED 0.85]
- **Request/response workflow shown in window illustration** — docs_assets_voidhttp_window_collections_sidebar, docs_assets_voidhttp_window_request_tabs, docs_assets_voidhttp_window_environment_selector, docs_assets_voidhttp_window_url_bar_variables, docs_assets_voidhttp_window_request_editor, docs_assets_voidhttp_window_response_viewer [INFERRED 0.85]

## Communities (272 total, 71 thin omitted)

### Community 0 - "lib/auth.ts"
Cohesion: 0.10
Nodes (34): KeyRound(), Card(), TokenCard(), useNow(), asSent(), AUTH_TYPES, DEFAULT_CALLBACK, EngineAuth (+26 more)

### Community 1 - "creds.rs"
Cohesion: 0.14
Nodes (30): adc_path(), Creds, Impersonated, ServiceAccount, User, file_of(), gcloud_dir(), gcloud_project() (+22 more)

### Community 2 - "ResponseBody.tsx"
Cohesion: 0.12
Nodes (30): CircleHelp(), Filter(), TableTrail(), BodyViewer(), EXAMPLES, Filtered, filters, markMatches() (+22 more)

### Community 3 - "useMultiCursor.ts"
Cohesion: 0.06
Nodes (80): CodeArea(), CodeLang, Props, useCompletion(), Args, useDrawnCursor(), Args, Folds (+72 more)

### Community 4 - "uid"
Cohesion: 0.08
Nodes (34): tab(), req(), col(), dir(), env(), example(), req(), collection() (+26 more)

### Community 5 - "bruno.ts"
Cohesion: 0.05
Nodes (70): AUTH_NAME, BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut() (+62 more)

### Community 6 - "packet/mod.rs"
Cohesion: 0.06
Nodes (38): Opts, random_client_id(), Target, MAX_STR, Ack, ConnAck, Connect, Disconnect (+30 more)

### Community 7 - "tree.ts"
Cohesion: 0.05
Nodes (82): renameTab(), blankRow(), changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey() (+74 more)

### Community 8 - "instant"
Cohesion: 0.09
Nodes (33): authorize_url(), browser_grant(), FRAGMENT_PAGE, read_request_line(), respond(), respond_html(), SIGN_IN_WAIT, oauth2_cancel() (+25 more)

### Community 9 - "cookies.rs"
Cohesion: 0.10
Nodes (15): CookieKey, CookieRow, CookieScope, Inner, Jar, JarFile, Jars, file_in() (+7 more)

### Community 10 - "assert.ts"
Cohesion: 0.10
Nodes (34): START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual(), hasPath() (+26 more)

### Community 12 - "cookies/tests.rs"
Cohesion: 0.08
Nodes (23): API, AUTH, err_bad_domain(), err_empty_domain(), err_empty_name(), err_expires_in_the_past(), err_expires_not_a_date(), err_max_age_not_a_number() (+15 more)

### Community 13 - "sessions.ts"
Cohesion: 0.07
Nodes (50): CodeLang, b64(), connectKafka(), kafkaClose(), KafkaFailure, kafkaPause(), kafkaProduce(), kafkaRefresh() (+42 more)

### Community 14 - "mask.ts"
Cohesion: 0.15
Nodes (26): allRequests(), ExampleModal(), key(), statusName(), applyMasks(), COOKIE_ATTRS, COOKIE_FLAGS, findSensitive() (+18 more)

### Community 15 - "net/mod.rs"
Cohesion: 0.08
Nodes (21): bootstrap(), custom_group(), doh_resolver(), Provider, PROVIDERS, system_lookup(), v4(), ALWAYS_DIRECT (+13 more)

### Community 16 - "postman.ts"
Cohesion: 0.08
Nodes (44): collectionLevel(), exampleFrom(), mergeQuery(), SavedResponse, ImportTally, jwtAlgOf(), loopbackCallback(), mapCollection() (+36 more)

### Community 17 - "codegen.ts"
Cohesion: 0.17
Nodes (24): authNote(), fetchJs(), generateCode(), goCode(), goStr(), headersOf(), httpie(), indentTail() (+16 more)

### Community 18 - "AboutModal.tsx"
Cohesion: 0.08
Nodes (50): @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson() (+42 more)

### Community 19 - "SidebarTree.tsx"
Cohesion: 0.09
Nodes (57): ClientRow(), CookieLine(), DomainHead(), FIRST_RUN_PICKS, ProjectCard(), Braces(), CopyPlus(), Ellipsis() (+49 more)

### Community 20 - "grpc.ts"
Cohesion: 0.09
Nodes (16): Schemes, emit(), GRPCURL_VALUE, listeners, MethodInfo, ParsedGrpcurl, PreparedCall, SchemaInfo (+8 more)

### Community 21 - "ws.rs"
Cohesion: 0.06
Nodes (29): build_request(), CLOSE_GRACE, Cmd, Close, Send, Handshake, header_list(), is_handshake_header() (+21 more)

### Community 22 - "kafka.rs"
Cohesion: 0.13
Nodes (23): Cmd, Close, Pause, Produce, Refresh, Seek, DEFAULT_TIMEOUT, kafka_close() (+15 more)

### Community 23 - "auth/token.rs"
Cohesion: 0.15
Nodes (18): USER_AGENT, AuthError, access_token(), cache(), cache_key(), Cached, Fetch, fetch() (+10 more)

### Community 24 - "Link"
Cohesion: 0.07
Nodes (53): ChevronLeft(), ChevronUp(), Equal(), GitCompareArrows(), when(), canCompare(), Comparable(), ComparePicker() (+45 more)

### Community 25 - "native.ts"
Cohesion: 0.09
Nodes (39): newAssertion(), blankAuth(), blankJwt(), BODY_MODES, clampInt(), exportNative(), fill(), importNative() (+31 more)

### Community 26 - "mqtt/tests.rs"
Cohesion: 0.11
Nodes (54): a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker, broker_hangs_up() (+46 more)

### Community 27 - "openapiExport.ts"
Cohesion: 0.11
Nodes (29): uniqueName(), addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi() (+21 more)

### Community 28 - "JsonTable.tsx"
Cohesion: 0.12
Nodes (37): spansOf(), ArrowDownWideNarrow(), ArrowUpNarrowWide(), Table2(), Cell(), keyOf(), NestedArray(), ObjectRows() (+29 more)

### Community 29 - "react"
Cohesion: 0.07
Nodes (43): react, useVarHover(), EDGE, Ban(), UrlTab(), PathVarsEditor(), Props, Row (+35 more)

### Community 30 - "CookieJarModal.tsx"
Cohesion: 0.13
Nodes (30): CookieJarModal(), message(), notify(), CircleAlert(), Eye(), EyeOff(), message(), useCookieJar() (+22 more)

### Community 31 - "voidHTTP Kafka Preview"
Cohesion: 0.11
Nodes (24): Kafka Advertised Listener Error, Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Kafka Produce Record (key, partition, value), Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth, Preview Screen Switcher (data-screen) (+16 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "ico"
Cohesion: 0.19
Nodes (24): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+16 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 36 - "server.rs"
Cohesion: 0.14
Nodes (12): allow_origin(), answer(), from_example(), json_error(), logged_body(), no_route(), plan(), Planned (+4 more)

### Community 37 - "keychain.rs"
Cohesion: 0.08
Nodes (18): attrs(), delete(), err(), failed(), FAILED, fdo_missing(), get(), NO_KEYRING (+10 more)

### Community 38 - "http/tests.rs"
Cohesion: 0.21
Nodes (17): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+9 more)

### Community 39 - "App.tsx"
Cohesion: 0.07
Nodes (40): @tauri-apps/api, App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), MENU, SIDEBAR_DEFAULT, SPLIT_PANES (+32 more)

### Community 40 - "sessions.test.ts"
Cohesion: 0.06
Nodes (36): GrpcEvent, KafkaEvent, PubsubEvent, Reduced, reduceGrpc(), reduceKafka(), reduceMqtt(), reducePubsub() (+28 more)

### Community 41 - "timing.rs"
Cohesion: 0.16
Nodes (14): body_end(), connect_end(), connect_start(), dns_end(), dns_start(), headers(), Hop, hop() (+6 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (40): concurrency, cancel-in-progress, group, run, if, runs-on, steps, jobs (+32 more)

### Community 43 - "platform_tests.rs"
Cohesion: 0.12
Nodes (35): absolute_unix(), absolute_windows(), dev_config_dir_prefers_env_then_file(), dev_config_dir_unset_or_relative_is_none(), env(), env_file_reads_config_dir(), expand_unix(), expand_unix_without_home_is_as_typed() (+27 more)

### Community 44 - "lib/runner.ts"
Cohesion: 0.16
Nodes (18): RFC-4180, readTextFile(), kindName(), cell(), csvRecords(), isPlainObject(), isRunnable(), notRunKind() (+10 more)

### Community 45 - "scrub.ts"
Cohesion: 0.21
Nodes (28): addressLike(), blankHarEnv(), blankKv(), blankLit(), blankSecretJson(), blankSecretKv(), blankSecretXml(), blankValues() (+20 more)

### Community 46 - "build-fake.mjs"
Cohesion: 0.25
Nodes (6): @faker-js/faker@10.6.0, @faker-js/faker, KEEP, missing, root, trimmed

### Community 47 - "gqlSub.ts"
Cohesion: 0.10
Nodes (29): GqlQueryEditor(), Op, OperationPicker(), resolveForCheck(), via(), SchemaState(), WrapText(), errorsOf() (+21 more)

### Community 48 - "session/tests.rs"
Cohesion: 0.06
Nodes (23): C, Cmd, connect_with_cancel(), ConnectOutcome, Cancelled, Failed, Ready, ConnGuard (+15 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (25): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Under the hood: CI, version check, React 19 / zustand 5 / Vite 8 / TS 7, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to (+17 more)

### Community 50 - "formats/common.ts"
Cohesion: 0.05
Nodes (64): yaml, HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), fetchText() (+56 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.07
Nodes (15): FetchJob, FETCH_BYTES, FETCH_WAIT_MS, PARTITION_BYTES, PAUSED_TICK, ack_event(), chrono_now_ms(), produce_error() (+7 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.07
Nodes (30): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Two halves, index.html SPA Entry, #root Mount Element, Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist (+22 more)

### Community 53 - "react"
Cohesion: 0.07
Nodes (48): CompleteMenu(), GAP, LIST_MAX, Popup, Props, Caret, DELETES, Entry (+40 more)

### Community 54 - "parse"
Cohesion: 0.14
Nodes (13): decode(), Packet, parse(), put_bin(), put_str(), put_varint(), Reader, Reader<'a> (+5 more)

### Community 55 - "session/mod.rs"
Cohesion: 0.07
Nodes (15): random_u16(), Session, ack_event(), End, Client, Lost, Server, Outgoing (+7 more)

### Community 56 - "pubsub/tests.rs"
Cohesion: 0.10
Nodes (16): b64url_decode(), durations_and_times(), google_errors_read_plainly(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back(), live_request() (+8 more)

### Community 57 - "types.ts"
Cohesion: 0.03
Nodes (137): zustand, fixture(), grpcDef(), kv(), example(), fixture(), req(), httpReq() (+129 more)

### Community 58 - "insomnia.ts"
Cohesion: 0.07
Nodes (78): blankOAuth2(), oauth2Of(), hoistVars(), arr(), grantOf(), requestsOf(), str(), convertAuth() (+70 more)

### Community 59 - "Scale Icon (balance scales, README License section)"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 60 - "Error"
Cohesion: 0.09
Nodes (15): AwsIn, Header, Query, challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), pick(), prefers_sha256_challenge() (+7 more)

### Community 61 - "codegen.ts"
Cohesion: 0.14
Nodes (18): certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff), net.rs (DNS / DoH via hickory, SOCKS5/HTTP proxy, net_test), sio.rs Engine (Engine.IO / Socket.IO on ws.rs) (+10 more)

### Community 62 - "duration"
Cohesion: 0.08
Nodes (30): Cmd, Close, Publish, Subs, conn_info(), connect_and_run(), Handshake, handshake() (+22 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.10
Nodes (27): [0.1.6] - 2026-11-16, Added, Assert tab, More auth types: OAuth 2.0, JWT Bearer, Digest, NTLM, AWS Signature, Changed, Fixed, Generate code (cURL, HTTPie, fetch, requests, Go), Globals and shared All-projects environments (+19 more)

### Community 64 - "0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)"
Cohesion: 0.07
Nodes (27): runs-on, steps, strategy, os, runner, target, jobs, build (+19 more)

### Community 65 - "pubsub.rs"
Cohesion: 0.11
Nodes (22): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+14 more)

### Community 66 - "bundle.mjs"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

### Community 67 - "load.rs"
Cohesion: 0.13
Nodes (17): certs_inspect_ca(), certs_inspect_client(), certs_in(), CertSummary, file_name(), FileInfo, info(), io_reason() (+9 more)

### Community 68 - "activity.ts"
Cohesion: 0.18
Nodes (24): ActivityHeat(), fmtDay(), fmtMonth(), plural(), WEEKDAYS, ACTIVITY_KEEP_DAYS, addSend(), dayKey() (+16 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (27): FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH, MAX_FOLDER_FILES, MAX_READ, MAX_WRITE_FILES, own_data_dirs(), plain_part() (+19 more)

### Community 70 - "voidHTTP GraphQL Preview"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "mock/tests.rs"
Cohesion: 0.16
Nodes (17): a_single_graphql_route_answers_without_operation_name(), choose_example_without_examples_is_none(), dechunk(), equal_static_counts_fall_back_to_route_order(), from(), gql_route(), graphql_routes_are_told_apart_by_operation_name(), matched() (+9 more)

### Community 72 - "Icon.tsx"
Cohesion: 0.08
Nodes (68): CloseUnsavedModal(), whereOf(), Highlight(), runsOf(), Span, ArrowLeftToLine(), ArrowRightToLine(), Bookmark() (+60 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (27): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+19 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.16
Nodes (22): h(), hex(), authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS (+14 more)

### Community 75 - "RunnerResults.tsx"
Cohesion: 0.18
Nodes (24): AssertEditor(), GrpcMethodPicker(), time(), GrpcSchemaEditor(), CircleCheck(), CircleX(), FileCode(), FileJson() (+16 more)

### Community 76 - "themes.ts"
Cohesion: 0.17
Nodes (24): useTheme(), PICKS, SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), DEFAULT_SCHEME (+16 more)

### Community 77 - "values.rs"
Cohesion: 0.21
Nodes (18): pubsub_list(), Fail, Session, subscription_delivery_kinds(), ListItem, attributes_of(), data_of(), dead_letter_of() (+10 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.08
Nodes (18): allSrc, appNames, body, here, iconTsx, missing, names, OWN (+10 more)

### Community 79 - "react"
Cohesion: 0.09
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 80 - "runnerExport.ts"
Cohesion: 0.14
Nodes (23): RunMeta(), runSummary(), byIteration(), exportFileName(), failureMessage(), failures(), fullName(), html() (+15 more)

### Community 81 - "HttpState"
Cohesion: 0.16
Nodes (10): ClientKey, HttpState, cookies_clear(), cookies_delete(), cookies_forget(), cookies_list(), cookies_persist(), cookies_set() (+2 more)

### Community 82 - "Repo Doc Files"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "kafka/session.rs"
Cohesion: 0.11
Nodes (6): Leader, open_broker(), Session, Broker, Cluster, PartitionInfo

### Community 84 - "formats/common.ts"
Cohesion: 0.07
Nodes (40): Any, descriptionOf(), HarRow, Node, Workspace, Build, buildAuth(), buildBody() (+32 more)

### Community 86 - "Kv"
Cohesion: 0.12
Nodes (21): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+13 more)

### Community 87 - "platform.ts"
Cohesion: 0.12
Nodes (18): ghost(), installModalExit(), detectOs(), keyParts(), KEYS, MODS, ORDER, Os (+10 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.12
Nodes (23): devDependencies, @biomejs/biome@2.6.10, esbuild@0.28.2, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2 (+15 more)

### Community 89 - "start"
Cohesion: 0.29
Nodes (21): a_base64_example_goes_out_as_bytes(), a_disabled_route_is_a_404_off(), a_route_without_examples_is_a_501_noex(), cors_off_adds_no_allow_origin(), cors_preflight_is_204_and_not_a_hit(), error_rate_100_injects_the_error_status(), example(), graphql_is_served_by_the_body_operation_name() (+13 more)

### Community 90 - "highlightLines"
Cohesion: 0.20
Nodes (17): esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns(), KEYWORDS (+9 more)

### Community 91 - "PR Template"
Cohesion: 0.12
Nodes (17): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+9 more)

### Community 92 - "verify.rs"
Cohesion: 0.21
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 93 - "arc"
Cohesion: 0.29
Nodes (4): CallTiming, connect(), parse_address(), address_gets_scheme_and_port()

### Community 94 - "call.rs"
Cohesion: 0.17
Nodes (8): root_cause(), apply_metadata(), code_name(), emit_message(), metadata_list(), run_call(), run_timed(), describe_error()

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 96 - "PingVoid.tsx"
Cohesion: 0.26
Nodes (16): Dice5(), Phase, PingVoid(), StatusOfDay(), anotherStatus(), landOutcome(), localDayNo(), OUTCOMES (+8 more)

### Community 97 - "pubsub/session.rs"
Cohesion: 0.13
Nodes (4): PULL_MAX, run(), Session, PubsubRequest

### Community 98 - "PubsubPane.tsx"
Cohesion: 0.24
Nodes (18): Cloud(), AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker(), Loaded (+10 more)

### Community 99 - "names"
Cohesion: 0.15
Nodes (13): change_with_persist_saves(), clear_dotted_domain_keeps_host_only(), clear_one_domain_only(), delete_by_keys(), delete_unknown_key_is_harmless(), forget_drops_jar_and_file(), invalid_line_with_replace_leaves_original(), key() (+5 more)

### Community 100 - "packet/tests.rs"
Cohesion: 0.14
Nodes (4): every_packet_round_trips(), full_props(), MAX, round()

### Community 101 - "grpc/tests.rs"
Cohesion: 0.20
Nodes (11): find_method(), parse_message(), to_json(), compile_protos(), describe(), live_reflection_and_calls(), local_proto_compiles_and_takes_the_message(), messages_round_trip_through_json() (+3 more)

### Community 102 - "MockPane.tsx"
Cohesion: 0.09
Nodes (43): CodeModal(), countLabel(), EnvMenu(), ChevronDown(), ChevronRight(), CircleDot(), CodeXml(), Copy() (+35 more)

### Community 103 - "ResponsePane.tsx"
Cohesion: 0.14
Nodes (44): GqlSubResponsePane(), GRPC_LABELS, GrpcResponsePane(), Sub, UnaryBody(), Download(), Plug(), useLevels() (+36 more)

### Community 104 - "curl.ts"
Cohesion: 0.14
Nodes (18): ANSI, decodeForm(), formFlag(), isValidJson(), LONG_VALUE, looksForm(), parseCurl(), ParsedCurl (+10 more)

### Community 105 - "schema.rs"
Cohesion: 0.23
Nodes (8): MAX_MESSAGE, cached_pool(), load_pool(), reflect_impl!, MAX_POOLS, pool_key(), PoolCache, reflect()

### Community 106 - "Icon 71"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 107 - "script/tests.rs"
Cohesion: 0.15
Nodes (31): app_globals_are_read_last(), async_tests_settle(), chai_edges(), console_is_capped(), endless_loop_is_stopped(), endless_promise_jobs_are_stopped(), errors_carry_the_line(), faker_image_data_uri_works_in_quickjs() (+23 more)

### Community 109 - "Apidog Reference"
Cohesion: 0.19
Nodes (11): Certs, certs_configure(), CERTS, certs_set_passphrase(), client_id_for(), client_label(), current(), key_error() (+3 more)

### Community 110 - "pmComplete.ts"
Cohesion: 0.12
Nodes (26): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), inStringOrComment() (+18 more)

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "grpc.rs"
Cohesion: 0.19
Nodes (8): CallGuard, grpc_cancel(), grpc_describe(), grpc_end(), grpc_invoke(), grpc_send(), GrpcState, Call

### Community 114 - "script.rs"
Cohesion: 0.16
Nodes (14): check(), check_script(), fail(), fake(), FAKE_BR, MEMORY_LIMIT, opts(), PRELUDE (+6 more)

### Community 115 - "link.rs"
Cohesion: 0.15
Nodes (7): Failure, hint_for(), Link, Stream, Ws, open_link(), MAX_IN

### Community 116 - "Icon 64"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 117 - "http/types.rs"
Cohesion: 0.14
Nodes (13): FieldKind, File, Text, HttpRequest, HttpResponse, MultipartField, RequestBody, File (+5 more)

### Community 118 - "Store Logo"
Cohesion: 0.15
Nodes (13): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+5 more)

### Community 119 - "Timing.tsx"
Cohesion: 0.19
Nodes (17): CornerDownRight(), before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), failMessage() (+9 more)

### Community 120 - "engine"
Cohesion: 0.18
Nodes (9): http_connect(), MAX_CONNECT_HEAD, parse_proxy(), Proxy, ProxyKind, Http, Socks5, http_connect_tunnel() (+1 more)

### Community 121 - "App Icon SVG"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 122 - "store.rs"
Cohesion: 0.11
Nodes (29): run(), set_dev_dock_icon(), app_data_dir(), copy_atomic(), dev_config_dir(), DEV_CONFIG_VAR, doc_path(), load_response() (+21 more)

### Community 123 - "fsutil/tests.rs"
Cohesion: 0.24
Nodes (12): private_dir(), a_blocking_write_leaves_exactly_the_bytes_and_no_temp_file(), a_blocking_write_replaces_what_was_there(), an_async_write_leaves_exactly_the_bytes_and_no_temp_file(), many_async_writes_to_one_file_all_succeed_and_one_wins_whole(), many_blocking_writes_from_threads_all_succeed_and_one_wins_whole(), names(), private_dir_is_owner_only_on_unix() (+4 more)

### Community 125 - "GqlSubResponse.tsx"
Cohesion: 0.08
Nodes (57): closeLabel(), EndRow(), EventList(), InitFailed(), maskedPayload(), openSection(), Row, rowsOf() (+49 more)

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "timing_tests.rs"
Cohesion: 0.37
Nodes (10): collect(), emit_sends_one_timing_event_only(), is_open(), phase(), phase_names(), stamp_reply(), streamed_drops_download_and_closes_wait(), streamed_without_headers_leaves_wait_open() (+2 more)

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "store.ts"
Cohesion: 0.05
Nodes (72): cancelGrant(), reopenGrant(), tokenKeyFor(), capEnvironments(), capGrpcResult(), capRows(), clientStreams(), findMethod() (+64 more)

### Community 130 - "main.tsx"
Cohesion: 0.43
Nodes (7): installTabSlide(), measure(), pass(), schedule(), sized, watch(), watched

### Community 131 - "status.rs"
Cohesion: 0.22
Nodes (6): decode_details(), EmbeddedFile, error_details_pool(), ERROR_DETAILS_PROTO, RpcStatus, error_details_decode()

### Community 132 - "files.rs"
Cohesion: 0.18
Nodes (10): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Protocols, Responses, Storage and files (+2 more)

### Community 133 - "multiSel.test.ts"
Cohesion: 0.22
Nodes (10): baseUrl, token, user, environments, data, meta, name, subEnvironments (+2 more)

### Community 134 - "RequestPane.tsx"
Cohesion: 0.36
Nodes (8): voidHTTP Phosphor icons sheet, App icons view (every Icon.tsx export at 16px and 24px), window.PHOSPHOR (phosphor-map.js: body, pick, ui, projects), Project icons view (ProjectIcon.tsx picker groups), says() icon source description, Softer icons: Phosphor duotone replaces Lucide, Project icon and colour picker (182 Lucide icons, sections), Icons drawn through Icon.tsx from phosphor.ts generated by phosphor.mjs

### Community 135 - "SettingsModal.tsx"
Cohesion: 0.05
Nodes (70): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), FilePick(), KEY_FILES, PFX_FILES, pickOne() (+62 more)

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 137 - "grpc/codec.rs"
Cohesion: 0.20
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 138 - "certs/tests.rs"
Cohesion: 0.18
Nodes (14): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), configure(), entry(), handshake(), host_matching_prefers_exact_host_and_set_port() (+6 more)

### Community 140 - "GqlSchemaDocs.tsx"
Cohesion: 0.11
Nodes (38): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+30 more)

### Community 141 - "oauth/tests.rs"
Cohesion: 0.16
Nodes (12): callback_bind(), pkce_pair(), authorize_url_carries_pkce_and_extras(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), OAuthOut, outcome_is_tagged_on_the_wire(), pkce_challenge_is_s256_of_verifier() (+4 more)

### Community 142 - "RequestPane.tsx"
Cohesion: 0.08
Nodes (79): WorkBody(), GqlSubSettings(), GrpcMessageEditor(), GrpcRequestPane(), Props, Section, Send(), HeadersSection() (+71 more)

### Community 143 - "fake.ts"
Cohesion: 0.17
Nodes (7): fake(), faker, GEN, BUNDLE, LOCALE, FAKE_NAMES, FakeName

### Community 144 - "scope"
Cohesion: 0.26
Nodes (12): load_fills_the_store_a_provider_holds(), receive(), scope(), scoped_domain_cookie_reaches_subdomains(), scoped_persist_saves_set_cookie(), scoped_provider_sees_later_hand_edits(), scoped_providers_use_their_own_jar(), scoped_send_off_sends_nothing() (+4 more)

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 147 - "Collection"
Cohesion: 0.13
Nodes (20): Found, ImportPlan, ExportInput, ExportResult, ExportView, KINDS, leftLabel(), Prepared (+12 more)

### Community 148 - "scripts"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 149 - "fold.ts"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 150 - "scripts"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 151 - "menu.rs"
Cohesion: 0.17
Nodes (6): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event()

### Community 152 - "assert.ts"
Cohesion: 0.40
Nodes (4): Checklist, How I tested it, Screenshots, What and why

### Community 153 - "CertificatesPane.tsx"
Cohesion: 0.50
Nodes (4): GraphQL Support, HTTP Requests (methods, auth, bodies, responses), Large Response Guard (512 KB highlight, 4 MB truncate), Response Filter (text / JSONPath)

### Community 154 - "Modals.tsx"
Cohesion: 0.12
Nodes (36): BookmarkPlus(), Check(), Folder(), FolderPlus(), IconProps, LibraryBig(), Plus(), Shuffle() (+28 more)

### Community 155 - "status.rs"
Cohesion: 0.67
Nodes (4): headers, headers, name, value

### Community 156 - "bodyfile.rs"
Cohesion: 0.50
Nodes (4): scripts, scripts, afterResponse, preRequest

### Community 157 - "ws.rs"
Cohesion: 0.67
Nodes (4): Square310x310Logo (voidHTTP App Icon, 310x310), Void Slash Emblem (concentric dark-blue void rings crossed by white slash), voidHTTP Brand Identity (blue gradient rounded-square app tile), Windows Store Square310x310 Tile Asset (Tauri bundle icon)

### Community 158 - "bundle.mjs"
Cohesion: 0.50
Nodes (3): bundle, targets, $schema

### Community 162 - "vars.ts"
Cohesion: 0.67
Nodes (3): voidHTTP App Icon (128x128@2x), Blue Gradient Rounded-Square Icon Container (macOS-style squircle, soft edges), Void / Empty-Set Slash Motif (concentric dark vortex crossed by white diagonal bar)

### Community 163 - "model.ts"
Cohesion: 0.67
Nodes (3): voidHTTP App Icon (icon.png), Soft-Edge Blue Gradient Brand Style, Void / Null Glyph Motif

### Community 164 - "net.ts"
Cohesion: 0.67
Nodes (3): Square107x107Logo (voidHTTP app icon, 107x107), voidHTTP Void Symbol Logo Mark, Windows Store Square Tile Asset

### Community 165 - "GqlSubResponse.tsx"
Cohesion: 1.00
Nodes (3): voidHTTP App Icon (Square142x142Logo, Windows Store tile), Brand Style: blue gradient rounded-square tile (soft edges), Void Slash Logo Motif (white diagonal slash over concentric blue circles, empty-set/null symbol)

### Community 166 - "saveResponse.ts"
Cohesion: 0.67
Nodes (3): voidHTTP App Icon (Square284x284Logo), Void Slash Brand Mark (concentric void rings crossed by slash), Windows Store Square284x284 Logo Asset

### Community 167 - "Modals.tsx"
Cohesion: 0.67
Nodes (3): Square30x30Logo (voidHTTP Windows tile icon, 30x30), Tauri-generated Windows Store (appx) square logo icon set, voidHTTP brand mark: white slashed-circle (empty-set/void) glyph on blue rounded square

### Community 168 - "varsFormat.ts"
Cohesion: 0.67
Nodes (3): Square44x44Logo.png (Windows Store tile icon), Tauri Windows/UWP App Icon Set, voidHTTP Brand Mark (blue rounded square with white void/slash glyph)

### Community 169 - "phosphor-map.js"
Cohesion: 0.67
Nodes (3): Square71x71Logo (voidHTTP app icon, 71x71), voidHTTP logo mark: white slashed circle (empty-set / void symbol) on blue rounded square, Windows Store / UWP square tile asset (Tauri bundle icon set)

### Community 174 - "http.rs"
Cohesion: 0.11
Nodes (13): mime_of(), build_multipart(), cancel_request(), drain(), execute(), normalize_url(), read_body_file(), Received (+5 more)

### Community 190 - "serialize"
Cohesion: 0.39
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 191 - "MqttPane.tsx"
Cohesion: 0.14
Nodes (24): WandSparkles(), SettingsEditor(), QosSeg(), AuthEditor(), Props, SchemeChip(), Section, SettingsEditor() (+16 more)

### Community 192 - "choose_example"
Cohesion: 0.22
Nodes (11): choose_example(), match_route(), operation_name(), path_score(), segments(), choose_example_by_header_name_case_insensitive(), choose_example_takes_the_pick(), choose_example_unknown_header_falls_back_to_pick() (+3 more)

### Community 193 - "Kv"
Cohesion: 0.08
Nodes (25): header_list(), Kv, DeadLetter, Info, Publish, PubsubEvent, Close, Connected (+17 more)

### Community 194 - ".new"
Cohesion: 0.18
Nodes (8): default_jar_is_never_written(), forget_unknown_jar_is_ok(), no_persist_neither_reads_nor_writes(), persist_off_without_file_is_ok(), persist_on_writes_the_jar_file(), set_dir_enables_saving(), TempDir, unsafe_jar_ids_are_never_written()

### Community 195 - "run_over"
Cohesion: 0.13
Nodes (11): dial(), dial_hint(), DialError, Io, not_tls(), Conn, Failure, hint_for() (+3 more)

### Community 196 - "Trace"
Cohesion: 0.20
Nodes (6): Connect, ConnectLayer, run(), Scope, scoped(), Trace

### Community 197 - "grpc/types.rs"
Cohesion: 0.17
Nodes (13): GrpcEvent, End, Headers, Message, Timing, InvokeRequest, MethodInfo, SchemaInfo (+5 more)

### Community 198 - "parse.rs"
Cohesion: 0.24
Nodes (6): BAD_DOMAIN, bare(), domain_ok(), parse_line(), row(), row_domain()

### Community 199 - "bodyfile.rs"
Cohesion: 0.18
Nodes (11): compress_fake(), main(), body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours() (+3 more)

### Community 200 - "http.ts"
Cohesion: 0.10
Nodes (14): Sending an HTTP request, gqlAsHttp(), base64Utf8(), CONTENT_TYPES, effectiveOptions(), prepare(), SendError, toWire() (+6 more)

### Community 202 - "row"
Cohesion: 0.29
Nodes (7): bad_domain_with_replace_leaves_original(), clear_touches_one_jar_only(), domain_attribute_overrides_domain_argument(), persisted_jar_loads_back_with_session_cookies(), row(), set_dotted_domain_makes_a_domain_cookie(), set_with_expires_lists_unix_ms()

### Community 203 - "codegen.test.ts"
Cohesion: 0.14
Nodes (12): CODE_LANGS, aws, binary, digest, formPost, gen(), jsonPost, multipart (+4 more)

### Community 204 - "KafkaResponse.tsx"
Cohesion: 0.07
Nodes (70): EventRow(), MessageRow(), ArrowDown(), ArrowUp(), CornerDownLeft(), Pause(), TriangleAlert(), AckRow() (+62 more)

### Community 205 - "jsonc.ts"
Cohesion: 0.26
Nodes (12): dropTrailingCommas(), jsoncProblem(), JsonProblem, LineEdit, parseJsoncLoose(), scanComment(), scanString(), scanVar() (+4 more)

### Community 206 - "sio/mod.rs"
Cohesion: 0.25
Nodes (7): Cmd, Close, Emit, sio_close(), sio_connect(), sio_emit(), SioState

### Community 207 - "MockOutcome"
Cohesion: 0.33
Nodes (6): MockOutcome, Inject, Miss, Noex, Off, Ok

### Community 208 - "load_identity"
Cohesion: 0.24
Nodes (7): load_identity(), CertFormat, Pem, Pfx, ClientCert, Identity, provider()

### Community 209 - "probe.rs"
Cohesion: 0.24
Nodes (8): current(), net_test(), NetCheck, NetStep, parse_target(), step(), STEP_TIMEOUT, targets()

### Community 210 - "brunoAssert.ts"
Cohesion: 0.24
Nodes (10): RULE_TO_CHAI, assertFromBruno(), assertSubject(), assertToPmTest(), assertValue(), BRU_RULE, CHECK, CHECK_TYPE (+2 more)

### Community 211 - "baseName"
Cohesion: 0.33
Nodes (8): baseName(), clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 212 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 213 - "jwt.rs"
Cohesion: 0.23
Nodes (13): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+5 more)

### Community 214 - "mock.rs"
Cohesion: 0.12
Nodes (19): EXAMPLE_HEADER, INJECTED, lan_ip(), MAX_LOGGED_BODY, mock_start(), mock_stop(), mock_update(), MockEvent (+11 more)

### Community 215 - "Architecture"
Cohesion: 0.22
Nodes (10): Architecture, Import and export, Network and TLS, State and persistence, State and Persistence (zustand, debounced 400 ms, atomic writes), Updates, Release Process (tag push, release.yml, draft release), Tauri Updater Signing Key (TAURI_SIGNING_PRIVATE_KEY secrets) (+2 more)

### Community 216 - "stripUserinfo"
Cohesion: 0.29
Nodes (10): basicKept(), credentialsOf(), decode(), keptCredentials(), onlyVars(), parseTemplateUrl(), rustTrim(), stripUserinfo() (+2 more)

### Community 217 - "KafkaEvent"
Cohesion: 0.20
Nodes (10): KafkaEvent, Close, Connected, Failed, Message, Notice, Paused, Seeked (+2 more)

### Community 218 - ".timing"
Cohesion: 0.33
Nodes (8): urls(), fresh_tls_connection(), ms(), plain_http_is_all_tcp(), reused_connection_has_only_the_exchange(), t(), timeout_in_tls_leaves_tls_open(), trace()

### Community 219 - "json"
Cohesion: 0.42
Nodes (3): example(), scalar_example(), well_known_example()

### Community 220 - "bundle.mjs"
Cohesion: 0.29
Nodes (7): css, here, lines, resolveModule(), root, seen, walk()

### Community 221 - "paneUi.ts"
Cohesion: 0.29
Nodes (6): SectionTab, createPaneUi(), PaneUi, PaneUiActions, RequestSection, ScriptPhase

### Community 222 - "PhaseName"
Cohesion: 0.25
Nodes (8): Phase, PhaseName, Dns, Download, Tcp, Tls, Wait, Timing

### Community 223 - "ReflectError"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 225 - "kafka/tests.rs"
Cohesion: 0.47
Nodes (5): parse_brokers(), murmur2(), broker_lists(), murmur2_matches_the_java_client(), text_or_base64()

### Community 268 - "sio/session.rs"
Cohesion: 0.08
Nodes (26): endpoint(), ACK, BINARY_ACK, BINARY_EVENT, CONNECT, CONNECT_ERROR, decode(), DISCONNECT (+18 more)

### Community 270 - "platform.ts"
Cohesion: 0.10
Nodes (38): @tauri-apps/plugin-dialog, BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES (+30 more)

### Community 278 - "mqtt.ts"
Cohesion: 0.11
Nodes (28): FAILED, defaultGql(), gqlFromJson(), gqlPayload(), defaultGrpc(), defaultKafka(), clampQos(), connectMqtt() (+20 more)

### Community 280 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2 (+5 more)

### Community 284 - "ExportModal.tsx"
Cohesion: 0.16
Nodes (20): Envs, ExportModal(), RichText(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile(), pickImportFolder() (+12 more)

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **253 isolated node(s):** `AuthorizationCode`, `Implicit`, `ClientCredentials`, `Password`, `RefreshToken` (+248 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1512 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **71 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Architecture` connect `Architecture` to `http.ts`, `types.ts`, `Contributing Guide`, `codegen.ts`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **What connects `AuthorizationCode`, `Implicit`, `ClientCredentials` to the rest of the system?**
  _253 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lib/auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09745293466223699 - nodes in this community are weakly interconnected._
- **Why does `prepare()` connect `http.ts` to `store.ts`, `GqlSchemaDocs.tsx`, `gqlSub.ts`, `formats/common.ts`, `types.ts`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `creds.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.1408199643493761 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `http.ts` to `Architecture`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._