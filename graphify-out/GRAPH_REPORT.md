# Graph Report - voidHTTP  (2026-12-13)

## Corpus Check
- 327 files · ~699,948 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 149 file(s) not represented in the graph (top: .css 124, .bru 13, (none) 7)
- WARNING: 149 of 555 files seen (27%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 5105 nodes · 15398 edges · 218 communities (174 shown, 44 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 488 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ca72b52d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- SettingsModal.tsx
- GqlSubResponse.tsx
- RequestDef
- openapiExport.ts
- vars.ts
- MqttPane.tsx
- Icon.tsx
- sessions.ts
- sessions.ts
- AuthEditor.tsx
- MqttPane.tsx
- pmComplete.ts
- lib/runner.ts
- MqttPane.tsx
- scrub.ts
- mqtt/tests.rs
- lib/auth.ts
- codegen.ts
- AboutModal.tsx
- SidebarTree.tsx
- changes.ts
- mqtt.rs
- lib/auth.ts
- certs.rs
- Link
- bruno.ts
- mqtt/tests.rs
- highlightLines
- ImportModal.tsx
- Session
- types.ts
- GqlSchemaDocs.tsx
- brunoExport.ts
- About & Build Previews
- grpc.rs
- send.ts
- createSessions
- themes.ts
- exporters.ts
- persist.ts
- NetworkPane.tsx
- kafka.ts
- bruno.ts
- store.rs
- model.ts
- Link
- themes.ts
- values.rs
- types.ts
- runnerExport.ts
- kafka/conn.rs
- Contributing Guide
- Kv
- Quick Open Features Docs
- SidebarTree.tsx
- Code of Conduct & Security
- native.ts
- CertificatesPane.tsx
- Scale Icon (balance scales, README License section)
- Error
- codegen.ts
- children
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- WsResponse.tsx
- UrlInput.tsx
- timed
- useStore
- JsonTable.tsx
- meta
- openapiExport.ts
- CodeArea.tsx
- gRPC Previews
- Enforcement Ladder
- super
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- react
- App.tsx
- Session
- Repo Doc Files
- ExportModal.tsx
- http.ts
- store.ts
- Kv
- insomnia.ts
- Issue Template Config
- har.ts
- uid
- PR Template
- environments
- platform.ts
- Icon.tsx
- TODO
- inherit.ts
- DynamicCodec
- grpc.ts
- sessions.test.ts
- highlightLines
- RequestPane.tsx
- script.ts
- fake.ts
- RunnerPane.tsx
- Icon 44
- Icon 71
- dependencies
- timing.rs
- Apidog Reference
- SessionSpec
- Session
- store.ts
- mqtt/types.rs
- GqlSubResponse.tsx
- values.rs
- Icon 64
- Icon 89
- Store Logo
- Rust Entry Point
- WS Conn Guard
- App Icon SVG
- Cargo Crate
- Themes & Fonts Docs
- Wishlist
- RunnerResults.tsx
- CodeArea.tsx
- assert.ts
- with
- Cmd
- super
- Modals.tsx
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- platform_tests.rs
- AuthReq
- Error
- AboutModal.tsx
- duration
- IconPicker.tsx
- package.json
- Conns
- schema.rs
- codegen.test.ts
- authentication
- UrlInput.tsx
- tabSlide.ts
- scripts
- fold.ts
- scripts
- Timing.tsx
- assert.ts
- CertificatesPane.tsx
- status.rs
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
- Cmd
- bun-env.d.ts
- opts.rs
- CertificateDer
- fake.ts
- vite.config.ts
- Api
- grpc/types.rs
- ReflectError
- files.ts
- findNode
- HistoryEntry
- Step
- headerNames.ts
- Step
- saveResponse.ts
- headerNames.ts
- TimedSessions
- dependencies
- ExportModal.tsx
- vite.config.ts
- opts.rs
- varsFormat.ts
- icons.test.ts
- example
- PhaseName

## God Nodes (most connected - your core abstractions)
1. `useStore` - 176 edges
2. `PhIcon()` - 119 edges
3. `State` - 112 edges
4. `uid()` - 102 edges
5. `react` - 95 edges
6. `CodeArea()` - 73 edges
7. `ico` - 71 edges
8. `newRequest()` - 66 edges
9. `Collection` - 60 edges
10. `RequestPane()` - 59 edges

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
- 1-file cycle: `src-tauri/src/files.rs -> src-tauri/src/files.rs`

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

## Communities (218 total, 44 thin omitted)

### Community 0 - "SettingsModal.tsx"
Cohesion: 0.12
Nodes (26): FileBadge(), HardDrive(), Keyboard(), Network(), RotateCcw(), Timer(), Type(), ZoomIn() (+18 more)

### Community 1 - "GqlSubResponse.tsx"
Cohesion: 0.11
Nodes (59): ArrowDown(), ArrowUp(), Check(), icoLg, Pause(), Plug(), Search(), Trash2() (+51 more)

### Community 2 - "RequestDef"
Cohesion: 0.10
Nodes (26): ScriptOutput, inputOf(), Engine, engine(), fixture(), kv(), openWith(), output() (+18 more)

### Community 3 - "openapiExport.ts"
Cohesion: 0.08
Nodes (36): Build, buildAuth(), buildBody(), buildExamples(), buildOpenApi(), chooseMedia(), collectRefs(), Ctx (+28 more)

### Community 4 - "vars.ts"
Cohesion: 0.10
Nodes (30): BUILT_IN, dynamics(), find(), jsonComment(), openQuote(), rank(), SCOPE_ROLES, at() (+22 more)

### Community 5 - "MqttPane.tsx"
Cohesion: 0.12
Nodes (46): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), SchemaDocs(), SchemaState() (+38 more)

### Community 6 - "Icon.tsx"
Cohesion: 0.07
Nodes (53): Ack, broken_packets_are_errors(), connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect, TooLarge (+45 more)

### Community 7 - "sessions.ts"
Cohesion: 0.07
Nodes (45): grpcCancel(), grpcEndSending(), grpcSend(), invokeGrpc(), connectKafka(), kafkaClose(), kafkaPause(), kafkaProduce() (+37 more)

### Community 8 - "sessions.ts"
Cohesion: 0.06
Nodes (58): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+50 more)

### Community 9 - "AuthEditor.tsx"
Cohesion: 0.16
Nodes (27): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+19 more)

### Community 10 - "MqttPane.tsx"
Cohesion: 0.10
Nodes (28): defaultKafka(), prepareKafka(), produceOf(), clampQos(), connectMqtt(), defaultMqtt(), isMqtt(), mqttClose() (+20 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.03
Nodes (4): DropWhere, State, ExampleRef, ProjectMeta

### Community 12 - "lib/runner.ts"
Cohesion: 0.13
Nodes (22): RFC-4180, readTextFile(), cell(), csvRecords(), isPlainObject(), isRunnable(), NOT_RUN, notRunKind() (+14 more)

### Community 13 - "MqttPane.tsx"
Cohesion: 0.06
Nodes (50): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event(), run(), set_dev_dock_icon() (+42 more)

### Community 14 - "scrub.ts"
Cohesion: 0.08
Nodes (62): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+54 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.07
Nodes (32): ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel(), lists_cover_subdomains() (+24 more)

### Community 16 - "lib/auth.ts"
Cohesion: 0.11
Nodes (33): KeyRound(), Card(), TokenCard(), useNow(), asSent(), AUTH_TYPES, cancelGrant(), DEFAULT_CALLBACK (+25 more)

### Community 17 - "codegen.ts"
Cohesion: 0.09
Nodes (36): authNote(), CODE_LANGS, fetchJs(), generateCode(), goCode(), goStr(), header(), headersOf() (+28 more)

### Community 18 - "AboutModal.tsx"
Cohesion: 0.07
Nodes (52): @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS (+44 more)

### Community 19 - "SidebarTree.tsx"
Cohesion: 0.13
Nodes (38): CopyPlus(), FilePlus(), Folder(), RenameField(), renameTab(), TitleName(), containerIds(), dropTarget() (+30 more)

### Community 20 - "changes.ts"
Cohesion: 0.38
Nodes (9): blankRow(), Change, changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey() (+1 more)

### Community 21 - "mqtt.rs"
Cohesion: 0.07
Nodes (42): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, collect(), CONNECT (+34 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.06
Nodes (7): DEFAULT_TIMEOUT, FETCH_BYTES, FETCH_WAIT_MS, MAX_FAILS, MAX_FRAME, PARTITION_BYTES, PAUSED_TICK

### Community 23 - "certs.rs"
Cohesion: 0.08
Nodes (47): access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached, Creds (+39 more)

### Community 24 - "Link"
Cohesion: 0.07
Nodes (52): ChevronDown(), GitCompareArrows(), HistoryIcon(), when(), canCompare(), Comparable(), CompareButton(), ComparePicker() (+44 more)

### Community 25 - "bruno.ts"
Cohesion: 0.09
Nodes (43): awsOf(), brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems(), convertRequest(), Ctx (+35 more)

### Community 26 - "mqtt/tests.rs"
Cohesion: 0.11
Nodes (54): a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker, broker_hangs_up() (+46 more)

### Community 27 - "highlightLines"
Cohesion: 0.11
Nodes (39): ArrowDownWideNarrow(), ArrowUpNarrowWide(), Filter(), Table2(), Cell(), keyOf(), Marked(), NestedArray() (+31 more)

### Community 28 - "ImportModal.tsx"
Cohesion: 0.08
Nodes (51): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), fetchText(), FileTab() (+43 more)

### Community 29 - "Session"
Cohesion: 0.06
Nodes (55): @tauri-apps/plugin-dialog, Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc() (+47 more)

### Community 30 - "types.ts"
Cohesion: 0.06
Nodes (59): editedTab(), fixture(), grpcDef(), kv(), ImportPlan, ExportInput, ExportView, Prepared (+51 more)

### Community 31 - "GqlSchemaDocs.tsx"
Cohesion: 0.10
Nodes (38): blankJwt(), collectionLevel(), mergeQuery(), SavedResponse, scriptsOf(), grantOf(), ImportTally, jwtAlgOf() (+30 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.07
Nodes (30): bad_header_is_an_error(), build_request(), CLOSE_GRACE, Cmd, Close, Send, echo_and_close(), Handshake (+22 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 35 - "send.ts"
Cohesion: 0.10
Nodes (22): @tauri-apps/api, capEnvironments(), capGrpcResult(), capRows(), SendError, BROKER, Kind, KINDS (+14 more)

### Community 36 - "createSessions"
Cohesion: 0.14
Nodes (29): Cloud(), FileKey(), AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker() (+21 more)

### Community 37 - "themes.ts"
Cohesion: 0.06
Nodes (13): an_openssl_self_signed_server_certificate_is_trusted_once_added(), CERTS, FAILED, MAX_FILE, NO_CERT, NO_KEYRING, NO_KEYRING_DELETE, NOT_A_CERT_KEY (+5 more)

### Community 38 - "exporters.ts"
Cohesion: 0.12
Nodes (27): BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+19 more)

### Community 39 - "persist.ts"
Cohesion: 0.07
Nodes (33): build_multipart(), cancel_request(), ClientKey, ClientOpts, drain(), execute(), FieldKind, File (+25 more)

### Community 40 - "NetworkPane.tsx"
Cohesion: 0.11
Nodes (27): MethodPicker(), SchemaEditor(), time(), CircleCheck(), Link(), ScanSearch(), Server(), NetworkPane() (+19 more)

### Community 41 - "kafka.ts"
Cohesion: 0.08
Nodes (28): b64(), KafkaEvent, KafkaFailure, KEY_TYPES, keyBytes(), PreparedKafka, ProduceRecord, RecordRow (+20 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (37): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+29 more)

### Community 43 - "store.rs"
Cohesion: 0.07
Nodes (57): absolute_unix(), absolute_windows(), dev_config_dir_prefers_env_then_file(), dev_config_dir_unset_or_relative_is_none(), env(), env_file_reads_config_dir(), expand_unix(), expand_unix_without_home_is_as_typed() (+49 more)

### Community 45 - "model.ts"
Cohesion: 0.13
Nodes (32): settingsOf(), tidyInherited(), insertNode(), mapTree(), nodeIds(), placeNode(), removeFromTree(), snapshotTab() (+24 more)

### Community 46 - "Link"
Cohesion: 0.11
Nodes (14): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), Failure, hint_for(), Io (+6 more)

### Community 47 - "themes.ts"
Cohesion: 0.18
Nodes (22): useTheme(), PICKS, SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), findScheme() (+14 more)

### Community 48 - "values.rs"
Cohesion: 0.10
Nodes (24): check_request(), Cmd, Close, Pause, Publish, Pull, Refresh, DEFAULT_ENDPOINT (+16 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (25): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Under the hood: CI, version check, React 19 / zustand 5 / Vite 8 / TS 7, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to (+17 more)

### Community 50 - "runnerExport.ts"
Cohesion: 0.15
Nodes (22): runSummary(), byIteration(), exportFileName(), failureMessage(), failures(), fullName(), html(), logLines() (+14 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.15
Nodes (11): parse_brokers(), ack_event(), chrono_now_ms(), murmur2(), produce_error(), record_event(), show(), Session (+3 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.08
Nodes (27): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data? (+19 more)

### Community 53 - "Kv"
Cohesion: 0.19
Nodes (10): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), to_json() (+2 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.10
Nodes (9): CallGuard, grpc_cancel(), grpc_end(), grpc_invoke(), grpc_send(), GrpcState, MAX_MESSAGE, Call (+1 more)

### Community 55 - "SidebarTree.tsx"
Cohesion: 0.17
Nodes (9): ack_event(), End, Client, Lost, Server, Outgoing, Session, show() (+1 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.09
Nodes (19): jwt(), SaKey, b64url_decode(), google_errors_read_plainly(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back() (+11 more)

### Community 57 - "native.ts"
Cohesion: 0.11
Nodes (25): exportNative(), fill(), importNative(), NATIVE_VERSION, num(), oneOf(), pairs(), rows() (+17 more)

### Community 58 - "CertificatesPane.tsx"
Cohesion: 0.11
Nodes (39): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+31 more)

### Community 59 - "Scale Icon (balance scales, README License section)"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 60 - "Error"
Cohesion: 0.09
Nodes (15): AwsIn, Header, Query, challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), pick(), prefers_sha256_challenge() (+7 more)

### Community 61 - "codegen.ts"
Cohesion: 0.08
Nodes (29): Architecture, certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), Import and export, kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff) (+21 more)

### Community 62 - "children"
Cohesion: 0.11
Nodes (13): Cmd, Close, Publish, Subs, DEFAULT_TIMEOUT, Emit, MAX_IN, mqtt_close() (+5 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.10
Nodes (27): [0.1.6] - 2026-11-16, Added, Assert tab, More auth types: OAuth 2.0, JWT Bearer, Digest, NTLM, AWS Signature, Changed, Fixed, Generate code (cURL, HTTPie, fetch, requests, Go), Globals and shared All-projects environments (+19 more)

### Community 64 - "0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)"
Cohesion: 0.07
Nodes (28): runs-on, steps, strategy, os, runner, target, jobs, build (+20 more)

### Community 65 - "WsResponse.tsx"
Cohesion: 0.18
Nodes (24): StatusLine(), StatusLine(), CornerDownLeft(), StatusLine(), StatusLine(), StatusLine(), useTicker(), AckWait() (+16 more)

### Community 66 - "UrlInput.tsx"
Cohesion: 0.12
Nodes (29): CompleteMenu(), EDGE, GAP, LIST_MAX, Popup, Props, Caret, DELETES (+21 more)

### Community 67 - "timed"
Cohesion: 0.18
Nodes (22): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), body_encoding_round_trips(), digest_answers_the_challenge() (+14 more)

### Community 68 - "useStore"
Cohesion: 0.13
Nodes (48): GqlSubResponsePane(), GrpcResponsePane(), Download(), TriangleAlert(), useLevels(), FAILED, Failed(), KafkaResponsePane() (+40 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (28): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+20 more)

### Community 70 - "meta"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "openapiExport.ts"
Cohesion: 0.11
Nodes (30): Any, HarRow, Node, Workspace, addBody(), addExample(), addParams(), addResponses() (+22 more)

### Community 72 - "CodeArea.tsx"
Cohesion: 0.07
Nodes (66): charWidth(), charWidths, CodeArea(), glyphBox(), glyphBoxes, paintSquiggle(), Props, realRange() (+58 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (26): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+18 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.15
Nodes (22): h(), hex(), authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS (+14 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.12
Nodes (25): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+17 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.11
Nodes (24): Kafka Advertised Listener Error, Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Kafka Produce Record (key, partition, value), Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth, Preview Screen Switcher (data-screen) (+16 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.08
Nodes (18): allSrc, appNames, body, here, iconTsx, missing, names, OWN (+10 more)

### Community 79 - "react"
Cohesion: 0.10
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 80 - "App.tsx"
Cohesion: 0.11
Nodes (24): App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), SIDEBAR_DEFAULT, useTypeTokens(), greeting(), Home() (+16 more)

### Community 81 - "Session"
Cohesion: 0.16
Nodes (4): Fail, run(), Session, topic_path()

### Community 82 - "Repo Doc Files"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "ExportModal.tsx"
Cohesion: 0.11
Nodes (21): Broker, Cluster, Header, KafkaEvent, Close, Connected, Failed, Message (+13 more)

### Community 84 - "http.ts"
Cohesion: 0.10
Nodes (29): EngineAuth, ANSI, decodeForm(), formFlag(), LONG_VALUE, looksForm(), looksJson(), parseCurl() (+21 more)

### Community 85 - "store.ts"
Cohesion: 0.17
Nodes (10): SectionTab, collectionIdOf(), Modal, createPaneUi(), PaneUi, PaneUiActions, RequestSection, ScriptPhase (+2 more)

### Community 86 - "Kv"
Cohesion: 0.12
Nodes (21): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+13 more)

### Community 87 - "insomnia.ts"
Cohesion: 0.07
Nodes (77): importBrunoJson(), authOf(), bodyFrom(), requestFrom(), rootFrom(), rowsOf(), settingsFrom(), exampleFrom() (+69 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.13
Nodes (21): devDependencies, @biomejs/biome@2.6.10, esbuild@0.28.2, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2 (+13 more)

### Community 89 - "har.ts"
Cohesion: 0.12
Nodes (19): requestsOf(), exportHar(), harBody(), harFormat, harHeaders(), HarOptions, harPlan(), harResponse() (+11 more)

### Community 90 - "uid"
Cohesion: 0.07
Nodes (41): yaml, Found, newAssertion(), blankOAuth2(), example(), fixture(), req(), tab() (+33 more)

### Community 91 - "PR Template"
Cohesion: 0.11
Nodes (20): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+12 more)

### Community 92 - "environments"
Cohesion: 0.22
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 93 - "platform.ts"
Cohesion: 0.10
Nodes (23): keyText(), ShortcutsPane(), ghost(), installModalExit(), detectOs(), isMac, keyParts(), KEYS (+15 more)

### Community 94 - "Icon.tsx"
Cohesion: 0.07
Nodes (76): Wait(), CloseUnsavedModal(), Lead(), whereOf(), ArrowLeftToLine(), ArrowRightToLine(), Ban(), Bookmark() (+68 more)

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 96 - "inherit.ts"
Cohesion: 0.14
Nodes (29): ChainedScript, collectionLevel(), ENGINE_ONLY, findFolder(), flattenInherited(), folderLevel(), foldersTo(), headerOnly() (+21 more)

### Community 97 - "DynamicCodec"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 98 - "grpc.ts"
Cohesion: 0.10
Nodes (21): CodeLang, emit(), GrpcEvent, GRPCURL_VALUE, listeners, MethodInfo, ParsedGrpcurl, PreparedCall (+13 more)

### Community 99 - "sessions.test.ts"
Cohesion: 0.11
Nodes (13): GqlSubDriver, MqttEvent, PubsubEvent, WsEvent, reduceGrpc(), reduceKafka(), reduceMqtt(), reducePubsub() (+5 more)

### Community 100 - "highlightLines"
Cohesion: 0.11
Nodes (34): EndRow(), GRPC_LABELS, MessageList(), MessageRow(), SaveExampleButton(), Sub, UnaryBody(), BookmarkPlus() (+26 more)

### Community 101 - "RequestPane.tsx"
Cohesion: 0.07
Nodes (76): react, GrpcRequestPane(), Props, Section, ico, Unplug(), HeadersSection(), ScriptOrder() (+68 more)

### Community 102 - "script.ts"
Cohesion: 0.09
Nodes (26): gqlAsHttp(), applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptContext, ScriptProblem, SNIPPETS (+18 more)

### Community 103 - "fake.ts"
Cohesion: 0.25
Nodes (5): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName

### Community 104 - "RunnerPane.tsx"
Cohesion: 0.10
Nodes (35): BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES, DropImport() (+27 more)

### Community 105 - "Icon 44"
Cohesion: 0.16
Nodes (6): Failure, hint_for(), Io, open(), Opts, T

### Community 106 - "Icon 71"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 107 - "dependencies"
Cohesion: 0.20
Nodes (11): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), CertConfig, certs_configure(), configure(), entry(), handshake(), host_matching_prefers_exact_host_and_set_port(), Pki (+3 more)

### Community 108 - "timing.rs"
Cohesion: 0.08
Nodes (24): urls(), body_end(), Connect, connect_end(), Connect<S>, connect_start(), ConnectLayer, dns_end() (+16 more)

### Community 109 - "Apidog Reference"
Cohesion: 0.25
Nodes (9): Certs, client_id_for(), client_label(), ClientCert, current(), Identity, key_error(), load_identity() (+1 more)

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "mqtt/types.rs"
Cohesion: 0.15
Nodes (14): ConnInfo, MqttEvent, Close, Connected, Failed, Message, Subscribed, Unsubscribed (+6 more)

### Community 114 - "GqlSubResponse.tsx"
Cohesion: 0.15
Nodes (23): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+15 more)

### Community 115 - "values.rs"
Cohesion: 0.24
Nodes (15): check_id(), pubsub_list(), durations_and_times(), subscription_delivery_kinds(), attributes_of(), data_of(), dead_letter_of(), delivery() (+7 more)

### Community 116 - "Icon 64"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 117 - "Icon 89"
Cohesion: 0.15
Nodes (14): DeadLetter, Info, ListItem, Publish, PubsubEvent, Close, Connected, Failed (+6 more)

### Community 118 - "Store Logo"
Cohesion: 0.15
Nodes (13): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+5 more)

### Community 119 - "Rust Entry Point"
Cohesion: 0.22
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 120 - "WS Conn Guard"
Cohesion: 0.20
Nodes (8): css, here, lines, resolveModule(), root, seen, walk(), root

### Community 121 - "App Icon SVG"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 122 - "Cargo Crate"
Cohesion: 0.23
Nodes (13): attrs(), certs_has_passphrase(), certs_set_passphrase(), delete(), err(), failed(), fdo_missing(), get() (+5 more)

### Community 123 - "Themes & Fonts Docs"
Cohesion: 0.21
Nodes (12): GrpcEvent, End, Headers, Message, InvokeRequest, MethodInfo, SchemaInfo, SchemaSource (+4 more)

### Community 125 - "RunnerResults.tsx"
Cohesion: 0.16
Nodes (18): Filter, NotRun(), RunConsole(), RunMeta(), RunnerResults(), Stopped(), resultPassed(), runnableIds() (+10 more)

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "assert.ts"
Cohesion: 0.05
Nodes (62): AssertEditor(), START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual() (+54 more)

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "Cmd"
Cohesion: 0.20
Nodes (15): Cmd, Close, Pause, Produce, Refresh, Seek, kafka_close(), kafka_connect() (+7 more)

### Community 130 - "super"
Cohesion: 0.13
Nodes (9): connect(), parse_address(), address_gets_scheme_and_port(), protos_compile_and_describe(), sample_pool(), describe_error(), root_cause(), Leader (+1 more)

### Community 131 - "Modals.tsx"
Cohesion: 0.17
Nodes (26): CodeModal(), countLabel(), EnvMenu(), Braces(), CircleAlert(), FolderInput(), FolderPlus(), Globe() (+18 more)

### Community 132 - "files.rs"
Cohesion: 0.18
Nodes (10): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Protocols, Responses, Storage and files (+2 more)

### Community 133 - "multiSel.test.ts"
Cohesion: 0.22
Nodes (10): baseUrl, token, user, environments, data, meta, name, subEnvironments (+2 more)

### Community 134 - "RequestPane.tsx"
Cohesion: 0.36
Nodes (8): voidHTTP Phosphor icons sheet, App icons view (every Icon.tsx export at 16px and 24px), window.PHOSPHOR (phosphor-map.js: body, pick, ui, projects), Project icons view (ProjectIcon.tsx picker groups), says() icon source description, Softer icons: Phosphor duotone replaces Lucide, Project icon and colour picker (182 Lucide icons, sections), Icons drawn through Icon.tsx from phosphor.ts generated by phosphor.mjs

### Community 135 - "platform_tests.rs"
Cohesion: 0.39
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 137 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 138 - "AboutModal.tsx"
Cohesion: 0.31
Nodes (9): a_pfx_opens_with_its_passphrase_only(), ca_file_info_names_the_certificate(), certs_inspect_ca(), certs_inspect_client(), CertSummary, FileInfo, info(), pki() (+1 more)

### Community 139 - "duration"
Cohesion: 0.27
Nodes (3): current(), Clients, USER_AGENT

### Community 140 - "IconPicker.tsx"
Cohesion: 0.17
Nodes (19): IconProps, SearchX(), Shuffle(), GROUP_OF, IconPicker(), Mark, matches(), nice() (+11 more)

### Community 141 - "package.json"
Cohesion: 0.25
Nodes (8): a_private_key_is_not_taken_for_a_ca(), certs_in(), file_name(), io_reason(), is_pem(), key_in(), read_certs(), read_file()

### Community 142 - "Conns"
Cohesion: 0.33
Nodes (4): C, ConnGuard, Conns, Conns<C>

### Community 143 - "schema.rs"
Cohesion: 0.24
Nodes (9): grpc_describe(), cached_pool(), compile_protos(), describe(), load_pool(), reflect_impl!, pool_key(), reflect() (+1 more)

### Community 144 - "codegen.test.ts"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 147 - "tabSlide.ts"
Cohesion: 0.43
Nodes (7): installTabSlide(), measure(), pass(), schedule(), sized, watch(), watched

### Community 148 - "scripts"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 149 - "fold.ts"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 150 - "scripts"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 151 - "Timing.tsx"
Cohesion: 0.19
Nodes (16): before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), HINT, LABEL (+8 more)

### Community 152 - "assert.ts"
Cohesion: 0.40
Nodes (4): Checklist, How I tested it, Screenshots, What and why

### Community 153 - "CertificatesPane.tsx"
Cohesion: 0.50
Nodes (4): GraphQL Support, HTTP Requests (methods, auth, bodies, responses), Large Response Guard (512 KB highlight, 4 MB truncate), Response Filter (text / JSONPath)

### Community 154 - "status.rs"
Cohesion: 0.23
Nodes (6): decode_details(), EmbeddedFile, error_details_pool(), ERROR_DETAILS_PROTO, RpcStatus, error_details_decode()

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

### Community 190 - "Step"
Cohesion: 0.33
Nodes (5): FetchJob, fetch_all(), Step, Command, Fetched

### Community 191 - "saveResponse.ts"
Cohesion: 0.33
Nodes (8): baseName(), clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 192 - "headerNames.ts"
Cohesion: 0.48
Nodes (5): HEADER_NAMES, HEADER_VALUES, headerValues(), nameCompletions(), labels()

### Community 194 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2, yaml@2.9.1 (+5 more)

### Community 195 - "ExportModal.tsx"
Cohesion: 0.12
Nodes (21): Envs, ExportModal(), RichText(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile(), pickImportFolder() (+13 more)

### Community 196 - "vite.config.ts"
Cohesion: 0.40
Nodes (4): vite@^8.4.1, vite, devBuild(), git()

### Community 197 - "opts.rs"
Cohesion: 0.14
Nodes (4): Opts, random_client_id(), random_u16(), Target

### Community 202 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 203 - "icons.test.ts"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

### Community 204 - "example"
Cohesion: 0.48
Nodes (3): example(), scalar_example(), well_known_example()

### Community 208 - "PhaseName"
Cohesion: 0.33
Nodes (6): PhaseName, Dns, Download, Tcp, Tls, Wait

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **219 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `T`, `RFC-6455`, `Close` (+214 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1344 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **44 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `http.ts` to `send.ts`, `script.ts`, `codegen.ts`, `store.ts`, `ImportModal.tsx`, `Session`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `T` to the rest of the system?**
  _219 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SettingsModal.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1206896551724138 - nodes in this community are weakly interconnected._
- **Why does `Architecture` connect `codegen.ts` to `types.ts`, `PR Template`, `Contributing Guide`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `GqlSubResponse.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10650281618023553 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `codegen.ts` to `http.ts`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._