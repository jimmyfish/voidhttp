# Graph Report - voidHTTP  (2026-12-15)

## Corpus Check
- 347 files · ~749,080 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 156 file(s) not represented in the graph (top: .css 131, .bru 13, (none) 7)
- WARNING: 156 of 583 files seen (27%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 5527 nodes · 16933 edges · 223 communities (192 shown, 31 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 574 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `07037efc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ResponsePane.tsx
- KafkaResponse.tsx
- store/runner.test.ts
- newRequest
- ws.rs
- types.ts
- Icon.tsx
- createSessions
- sessions.ts
- cookies.rs
- assert.ts
- pmComplete.ts
- cookies/tests.rs
- MqttPane.tsx
- scrub.ts
- mqtt/tests.rs
- lib/auth.ts
- codegen.ts
- AboutModal.tsx
- SidebarTree.tsx
- sessions.ts
- mqtt.rs
- lib/auth.ts
- certs.rs
- Link
- store.ts
- mqtt/tests.rs
- resolve
- JsonTable.tsx
- RequestPane.tsx
- CookieJarModal.tsx
- GqlSchemaDocs.tsx
- brunoExport.ts
- GqlPane.tsx
- grpc.rs
- CertificatesPane.tsx
- PubsubPickers.tsx
- themes.ts
- choose_example
- ExportModal.tsx
- App.tsx
- Collection
- bruno.ts
- store.rs
- sessions.ts
- bruno.ts
- Link
- platform.ts
- values.rs
- types.ts
- insomnia.ts
- kafka/conn.rs
- Contributing Guide
- inherit.ts
- Quick Open Features Docs
- SidebarTree.tsx
- Code of Conduct & Security
- native.ts
- mock_start
- Scale Icon (balance scales, README License section)
- Error
- codegen.ts
- children
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- GqlSubResponse.tsx
- bundle.mjs
- varComplete.ts
- ResponseBody.tsx
- JsonTable.tsx
- meta
- matched
- CodeArea.tsx
- gRPC Previews
- Enforcement Ladder
- activity.ts
- vars.ts
- Base Preview Shell
- Scripts Preview
- react
- run_call
- Session
- Repo Doc Files
- ExportModal.tsx
- formats/common.ts
- MockPane.tsx
- Kv
- run
- Issue Template Config
- hoppscotch.ts
- HttpState
- PR Template
- environments
- serialize
- Timing.tsx
- TODO
- react
- DynamicCodec
- http.rs
- themes.ts
- highlightLines
- Icon.tsx
- pmComplete.ts
- scope
- runnerExport.ts
- Icon 44
- Icon 71
- dependencies
- Conns
- Apidog Reference
- store/runner.ts
- Session
- store.ts
- RequestDef
- RequestBody
- mock/tests.rs
- Icon 64
- Parser
- Store Logo
- Rust Entry Point
- names
- App Icon SVG
- Cargo Crate
- Themes & Fonts Docs
- Wishlist
- .new
- CodeArea.tsx
- MqttPane.tsx
- with
- exporters.ts
- PubsubEvent
- ConnectLayer
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- PingVoid.tsx
- AuthReq
- Error
- AboutModal.tsx
- NetworkPane.tsx
- openapiExport.ts
- package.json
- GqlSchemaDocs.tsx
- arc
- codegen.test.ts
- authentication
- UrlInput.tsx
- timing.rs
- scripts
- fold.ts
- scripts
- ImportModal.tsx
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
- codeSelection.ts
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
- UrlInput.tsx
- Home.tsx
- MockOutcome
- curl.ts
- dependencies
- RequestPane.tsx
- row
- opts.rs
- Packet
- tabSlide.ts
- useStore
- Cmd
- varsFormat.ts
- values.rs
- TimedSessions
- super
- duration
- RunnerResults.tsx
- run_over
- send_once
- Session
- mark
- lib/runner.ts
- baseName
- mock.rs
- brunoAssert.ts
- store/mock.test.ts
- Exporter
- Slot
- vite.config.ts
- example
- PhaseName
- storeSelectors.test.ts

## God Nodes (most connected - your core abstractions)
1. `useStore` - 193 edges
2. `State` - 124 edges
3. `PhIcon()` - 121 edges
4. `uid()` - 104 edges
5. `react` - 101 edges
6. `newRequest()` - 76 edges
7. `ico` - 76 edges
8. `CodeArea()` - 73 edges
9. `createSessions()` - 67 edges
10. `Collection` - 65 edges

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
- 1-file cycle: `src-tauri/src/files.rs -> src-tauri/src/files.rs`
- 1-file cycle: `src-tauri/src/store.rs -> src-tauri/src/store.rs`
- 2-file cycle: `src-tauri/src/cookies.rs -> src-tauri/src/http.rs -> src-tauri/src/cookies.rs`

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

## Communities (223 total, 31 thin omitted)

### Community 0 - "ResponsePane.tsx"
Cohesion: 0.13
Nodes (49): GqlSubResponsePane(), GRPC_LABELS, GrpcResponsePane(), SaveExampleButton(), StatusLine(), Sub, UnaryBody(), BookmarkPlus() (+41 more)

### Community 1 - "KafkaResponse.tsx"
Cohesion: 0.09
Nodes (74): MessageList(), MessageRow(), ArrowDown(), ArrowUp(), Clock(), Copy(), CornerDownLeft(), icoLg (+66 more)

### Community 2 - "store/runner.test.ts"
Cohesion: 0.06
Nodes (49): applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptOutput, ScriptProblem, SNIPPETS, done (+41 more)

### Community 3 - "newRequest"
Cohesion: 0.09
Nodes (24): tab(), req(), exportHar(), harBody(), HarFile, harFormat, harHeaders(), HarOptions (+16 more)

### Community 4 - "ws.rs"
Cohesion: 0.11
Nodes (17): bad_header_is_an_error(), build_request(), CLOSE_GRACE, echo_and_close(), Handshake, handshake_headers_are_kept_and_extras_added(), header_list(), is_handshake_header() (+9 more)

### Community 5 - "types.ts"
Cohesion: 0.10
Nodes (18): editedTab(), fixture(), grpcDef(), kv(), SendError, ActivityDoc, BodyMode, Inherited (+10 more)

### Community 6 - "Icon.tsx"
Cohesion: 0.08
Nodes (36): Opts, Ack, broken_packets_are_errors(), connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect (+28 more)

### Community 7 - "createSessions"
Cohesion: 0.09
Nodes (38): fixture(), req(), b64(), connectKafka(), defaultKafka(), isKafka(), kafkaClose(), KafkaFailure (+30 more)

### Community 8 - "sessions.ts"
Cohesion: 0.06
Nodes (57): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, object() (+49 more)

### Community 9 - "cookies.rs"
Cohesion: 0.08
Nodes (25): BAD_DOMAIN, bare(), CookieKey, CookieRow, cookies_clear(), cookies_delete(), cookies_forget(), cookies_list() (+17 more)

### Community 10 - "assert.ts"
Cohesion: 0.12
Nodes (36): AssertEditor(), START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual() (+28 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.03
Nodes (6): DropWhere, State, Example, ExampleRef, SavedRef, VoidScore

### Community 12 - "cookies/tests.rs"
Cohesion: 0.08
Nodes (23): API, AUTH, err_bad_domain(), err_empty_domain(), err_empty_name(), err_expires_in_the_past(), err_expires_not_a_date(), err_max_age_not_a_number() (+15 more)

### Community 13 - "MqttPane.tsx"
Cohesion: 0.11
Nodes (33): app_globals_are_read_last(), async_tests_settle(), chai_edges(), console_is_capped(), errors_carry_the_line(), FAKE, faker_names_resolve_and_load_only_on_use(), globals_are_read_and_kept() (+25 more)

### Community 14 - "scrub.ts"
Cohesion: 0.08
Nodes (63): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+55 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.07
Nodes (32): ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel(), lists_cover_subdomains() (+24 more)

### Community 16 - "lib/auth.ts"
Cohesion: 0.09
Nodes (52): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+44 more)

### Community 17 - "codegen.ts"
Cohesion: 0.09
Nodes (37): authNote(), CODE_LANGS, CodeLang, fetchJs(), generateCode(), goCode(), goStr(), header() (+29 more)

### Community 18 - "AboutModal.tsx"
Cohesion: 0.09
Nodes (48): @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, BuildPanel(), Code(), HEADERS, LicenseJson(), Status() (+40 more)

### Community 19 - "SidebarTree.tsx"
Cohesion: 0.08
Nodes (58): ClientRow(), CookieLine(), DomainHead(), FIRST_RUN_PICKS, greeting(), Home(), ProjectCard(), Ban() (+50 more)

### Community 20 - "sessions.ts"
Cohesion: 0.06
Nodes (51): SectionTab, capEnvironments(), capGrpcResult(), capRows(), BROKER, isSession(), isStreaming(), Kind (+43 more)

### Community 21 - "mqtt.rs"
Cohesion: 0.07
Nodes (42): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, collect(), CONNECT (+34 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.06
Nodes (7): DEFAULT_TIMEOUT, FETCH_BYTES, FETCH_WAIT_MS, MAX_FAILS, MAX_FRAME, PARTITION_BYTES, PAUSED_TICK

### Community 23 - "certs.rs"
Cohesion: 0.08
Nodes (43): key_pem(), access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached (+35 more)

### Community 24 - "Link"
Cohesion: 0.08
Nodes (50): ChevronLeft(), ChevronsUpDown(), Equal(), GitCompareArrows(), HistoryIcon(), when(), canCompare(), Comparable() (+42 more)

### Community 25 - "store.ts"
Cohesion: 0.08
Nodes (51): blankRow(), Change, changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey() (+43 more)

### Community 26 - "mqtt/tests.rs"
Cohesion: 0.08
Nodes (69): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+61 more)

### Community 27 - "resolve"
Cohesion: 0.11
Nodes (29): gqlSubDriver(), GqlSubProtocol, parseJson(), PreparedGqlSub, prepareGqlSub(), RFC-6455, gqlAsHttp(), prepareGrpc() (+21 more)

### Community 28 - "JsonTable.tsx"
Cohesion: 0.12
Nodes (38): ArrowDownWideNarrow(), ArrowUpNarrowWide(), Table2(), Cell(), keyOf(), Marked(), NestedArray(), ObjectRows() (+30 more)

### Community 29 - "RequestPane.tsx"
Cohesion: 0.10
Nodes (52): GrpcRequestPane(), MethodPicker(), Props, SchemaEditor(), Section, time(), CircleCheck(), CircleStop() (+44 more)

### Community 30 - "CookieJarModal.tsx"
Cohesion: 0.15
Nodes (26): bare(), CookieJarModal(), firstHost(), idOf(), message(), notify(), Eye(), EyeOff() (+18 more)

### Community 31 - "GqlSchemaDocs.tsx"
Cohesion: 0.09
Nodes (45): col(), collectionLevel(), exampleFrom(), SavedResponse, scriptsOf(), ImportTally, dir(), col() (+37 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "GqlPane.tsx"
Cohesion: 0.26
Nodes (14): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), subProtocol(), wsAddress() (+6 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 35 - "CertificatesPane.tsx"
Cohesion: 0.14
Nodes (28): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), FilePick(), KEY_FILES, PFX_FILES, pickOne() (+20 more)

### Community 36 - "PubsubPickers.tsx"
Cohesion: 0.10
Nodes (35): Cloud(), FileKey(), clock(), Group, listArgs(), listError(), ListPicker(), Loaded (+27 more)

### Community 37 - "themes.ts"
Cohesion: 0.06
Nodes (13): an_openssl_self_signed_server_certificate_is_trusted_once_added(), CERTS, FAILED, MAX_FILE, NO_CERT, NO_KEYRING, NO_KEYRING_DELETE, NOT_A_CERT_KEY (+5 more)

### Community 38 - "choose_example"
Cohesion: 0.16
Nodes (11): match_route(), path_score(), Plan, Example, Inject, Miss, NoExample, Off (+3 more)

### Community 39 - "ExportModal.tsx"
Cohesion: 0.18
Nodes (21): Envs, ExportModal(), RichText(), baseName(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile() (+13 more)

### Community 40 - "App.tsx"
Cohesion: 0.07
Nodes (41): App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), SIDEBAR_DEFAULT, useTypeTokens(), Braces(), FolderOpen() (+33 more)

### Community 41 - "Collection"
Cohesion: 0.09
Nodes (35): ExportInput, Prepared, NativeFile, TagColor, VarContext, VarSources, count(), dataOf() (+27 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (37): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+29 more)

### Community 43 - "store.rs"
Cohesion: 0.05
Nodes (68): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event(), run(), set_dev_dock_icon() (+60 more)

### Community 44 - "sessions.ts"
Cohesion: 0.07
Nodes (34): @tauri-apps/api, GqlSubDriver, KafkaEvent, MqttEvent, PubsubEvent, connectSio(), isSio(), maskAuth() (+26 more)

### Community 45 - "bruno.ts"
Cohesion: 0.07
Nodes (49): BruBlock, listEntries(), parseBru(), awsOf(), brunoFormat, brunoPlan(), bySeq(), convertAuth() (+41 more)

### Community 46 - "Link"
Cohesion: 0.16
Nodes (8): Failure, hint_for(), Io, Link, Stream, Ws, open_link(), T

### Community 47 - "platform.ts"
Cohesion: 0.07
Nodes (51): BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES, DropImport() (+43 more)

### Community 48 - "values.rs"
Cohesion: 0.10
Nodes (24): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+16 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (25): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Under the hood: CI, version check, React 19 / zustand 5 / Vite 8 / TS 7, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to (+17 more)

### Community 50 - "insomnia.ts"
Cohesion: 0.08
Nodes (45): yaml@2.9.1, yaml, AUTH_NAME, hoistVars(), convertAuth(), convertBody(), convertNodes(), convertRequest() (+37 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.18
Nodes (8): FetchJob, ack_event(), record_event(), fetch_all(), Session, Step, Command, Fetched

### Community 52 - "Contributing Guide"
Cohesion: 0.08
Nodes (27): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data? (+19 more)

### Community 53 - "inherit.ts"
Cohesion: 0.10
Nodes (37): fetchText(), example(), fixture(), req(), ExportView, cancel(), send(), ChainedScript (+29 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.10
Nodes (9): CallGuard, grpc_cancel(), grpc_end(), grpc_invoke(), grpc_send(), GrpcState, MAX_MESSAGE, Call (+1 more)

### Community 55 - "SidebarTree.tsx"
Cohesion: 0.16
Nodes (9): ack_event(), End, Client, Lost, Server, Outgoing, Session, show() (+1 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.09
Nodes (17): jwt(), SaKey, b64url_decode(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back(), live_request() (+9 more)

### Community 57 - "native.ts"
Cohesion: 0.17
Nodes (28): blankAuth(), blankJwt(), blankOAuth2(), exportNative(), fill(), importNative(), NATIVE_VERSION, num() (+20 more)

### Community 58 - "mock_start"
Cohesion: 0.17
Nodes (13): mock_start(), mock_stop(), mock_update(), MockEvent, Hit, Stopped, MockHit, MockRoute (+5 more)

### Community 59 - "Scale Icon (balance scales, README License section)"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 60 - "Error"
Cohesion: 0.10
Nodes (17): AwsIn, Header, Query, challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), h(), pick() (+9 more)

### Community 61 - "codegen.ts"
Cohesion: 0.08
Nodes (29): Architecture, certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), Import and export, kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff) (+21 more)

### Community 62 - "children"
Cohesion: 0.12
Nodes (13): Cmd, Close, Publish, Subs, DEFAULT_TIMEOUT, Emit, MAX_IN, mqtt_close() (+5 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.10
Nodes (27): [0.1.6] - 2026-11-16, Added, Assert tab, More auth types: OAuth 2.0, JWT Bearer, Digest, NTLM, AWS Signature, Changed, Fixed, Generate code (cURL, HTTPie, fetch, requests, Go), Globals and shared All-projects environments (+19 more)

### Community 64 - "0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)"
Cohesion: 0.07
Nodes (28): runs-on, steps, strategy, os, runner, target, jobs, build (+20 more)

### Community 65 - "GqlSubResponse.tsx"
Cohesion: 0.12
Nodes (34): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+26 more)

### Community 66 - "bundle.mjs"
Cohesion: 0.17
Nodes (10): css, here, lines, resolveModule(), root, seen, walk(), esbuild@0.28.2 (+2 more)

### Community 67 - "varComplete.ts"
Cohesion: 0.16
Nodes (18): Props, CompleteContext, BUILT_IN, dynamics(), find(), jsonComment(), openQuote(), rank() (+10 more)

### Community 68 - "ResponseBody.tsx"
Cohesion: 0.12
Nodes (29): ChevronUp(), CircleHelp(), Filter(), BodyViewer(), EXAMPLES, Filtered, filters, markMatches() (+21 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.13
Nodes (25): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+17 more)

### Community 70 - "meta"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "matched"
Cohesion: 0.18
Nodes (18): choose_example(), a_single_graphql_route_answers_without_operation_name(), choose_example_by_header_name_case_insensitive(), choose_example_takes_the_pick(), choose_example_unknown_header_falls_back_to_pick(), choose_example_without_examples_is_none(), equal_static_counts_fall_back_to_route_order(), from() (+10 more)

### Community 72 - "CodeArea.tsx"
Cohesion: 0.07
Nodes (65): charWidth(), charWidths, CodeArea(), glyphBox(), glyphBoxes, paintSquiggle(), realRange(), boundary() (+57 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (26): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+18 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.14
Nodes (20): authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS, hmac_md5(), hmac_md5_rfc2202() (+12 more)

### Community 75 - "activity.ts"
Cohesion: 0.11
Nodes (27): ActivityHeat(), fmtDay(), fmtMonth(), plural(), WEEKDAYS, ACTIVITY_KEEP_DAYS, addSend(), dayKey() (+19 more)

### Community 76 - "vars.ts"
Cohesion: 0.13
Nodes (13): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName, Budget, dynamic(), FAKE (+5 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.11
Nodes (24): Kafka Advertised Listener Error, Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Kafka Produce Record (key, partition, value), Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth, Preview Screen Switcher (data-screen) (+16 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.08
Nodes (18): allSrc, appNames, body, here, iconTsx, missing, names, OWN (+10 more)

### Community 79 - "react"
Cohesion: 0.10
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 80 - "run_call"
Cohesion: 0.13
Nodes (14): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), to_json() (+6 more)

### Community 81 - "Session"
Cohesion: 0.16
Nodes (5): Fail, run(), Session, PubsubRequest, topic_path()

### Community 82 - "Repo Doc Files"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "ExportModal.tsx"
Cohesion: 0.11
Nodes (21): Broker, Cluster, Header, KafkaEvent, Close, Connected, Failed, Message (+13 more)

### Community 84 - "formats/common.ts"
Cohesion: 0.06
Nodes (50): Any, ImportFormat, parseDoc(), HarRow, fixture(), Node, fixture(), Workspace (+42 more)

### Community 85 - "MockPane.tsx"
Cohesion: 0.06
Nodes (70): zustand, ChevronRight(), base64Bytes(), bodyText(), clock(), Detail(), Filter, IDLE (+62 more)

### Community 86 - "Kv"
Cohesion: 0.12
Nodes (21): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+13 more)

### Community 87 - "run"
Cohesion: 0.21
Nodes (9): check(), check_finds_syntax_errors_without_running(), check_script(), endless_loop_is_stopped(), endless_promise_jobs_are_stopped(), fail(), opts(), run() (+1 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.14
Nodes (19): devDependencies, @biomejs/biome@2.6.10, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2, @vitejs/plugin-react@^6.3.1 (+11 more)

### Community 89 - "hoppscotch.ts"
Cohesion: 0.13
Nodes (36): mergeQuery(), reqVarLines(), scriptTag(), arr(), descriptionOf(), grantOf(), jwtAlgOf(), requestsOf() (+28 more)

### Community 90 - "HttpState"
Cohesion: 0.13
Nodes (12): body_encoding_round_trips(), BodyEncoding, Base64, Utf8, cancel_request(), ClientKey, HttpResponse, HttpState (+4 more)

### Community 91 - "PR Template"
Cohesion: 0.11
Nodes (20): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+12 more)

### Community 92 - "environments"
Cohesion: 0.22
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 93 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 94 - "Timing.tsx"
Cohesion: 0.20
Nodes (16): CornerDownRight(), before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), HINT (+8 more)

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 96 - "react"
Cohesion: 0.12
Nodes (26): react, @tauri-apps/plugin-dialog, CodeModal(), countLabel(), EnvMenu(), Check(), ChevronDown(), ico (+18 more)

### Community 97 - "DynamicCodec"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 98 - "http.rs"
Cohesion: 0.13
Nodes (27): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), describe_error(), digest_answers_the_challenge() (+19 more)

### Community 99 - "themes.ts"
Cohesion: 0.18
Nodes (23): useTheme(), PICKS, SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), findScheme() (+15 more)

### Community 100 - "highlightLines"
Cohesion: 0.19
Nodes (18): EndRow(), esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns() (+10 more)

### Community 101 - "Icon.tsx"
Cohesion: 0.09
Nodes (64): AboutModal(), CloseUnsavedModal(), Lead(), whereOf(), ArrowLeftToLine(), ArrowRightToLine(), Bookmark(), CheckCheck() (+56 more)

### Community 102 - "pmComplete.ts"
Cohesion: 0.12
Nodes (25): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+17 more)

### Community 103 - "scope"
Cohesion: 0.26
Nodes (12): load_fills_the_store_a_provider_holds(), receive(), scope(), scoped_domain_cookie_reaches_subdomains(), scoped_persist_saves_set_cookie(), scoped_provider_sees_later_hand_edits(), scoped_providers_use_their_own_jar(), scoped_send_off_sends_nothing() (+4 more)

### Community 104 - "runnerExport.ts"
Cohesion: 0.14
Nodes (23): RunMeta(), runSummary(), byIteration(), failureMessage(), failures(), fullName(), html(), logLines() (+15 more)

### Community 105 - "Icon 44"
Cohesion: 0.16
Nodes (6): Failure, hint_for(), Io, open(), Opts, T

### Community 106 - "Icon 71"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 107 - "dependencies"
Cohesion: 0.20
Nodes (11): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), CertConfig, certs_configure(), configure(), entry(), handshake(), host_matching_prefers_exact_host_and_set_port(), Pki (+3 more)

### Community 108 - "Conns"
Cohesion: 0.11
Nodes (17): C, Cmd, Close, Send, ConnGuard, Conns, Conns<C>, run() (+9 more)

### Community 109 - "Apidog Reference"
Cohesion: 0.25
Nodes (9): Certs, client_id_for(), client_label(), ClientCert, current(), Identity, key_error(), load_identity() (+1 more)

### Community 110 - "store/runner.ts"
Cohesion: 0.14
Nodes (21): NotRun(), RunConsole(), RunnerResults(), isRunnable(), notRunKind(), resultPassed(), rootNodes(), runnableIds() (+13 more)

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "RequestDef"
Cohesion: 0.09
Nodes (24): ParsedGrpcurl, PreparedKafka, GqlDef, GrpcEnd, GrpcMessage, KafkaBroker, KafkaCluster, KafkaDef (+16 more)

### Community 114 - "RequestBody"
Cohesion: 0.22
Nodes (9): FieldKind, File, Text, MultipartField, RequestBody, File, FormUrlEncoded, Multipart (+1 more)

### Community 115 - "mock/tests.rs"
Cohesion: 0.20
Nodes (25): a_base64_example_goes_out_as_bytes(), a_disabled_route_is_a_404_off(), a_route_without_examples_is_a_501_noex(), cors_off_adds_no_allow_origin(), cors_preflight_is_204_and_not_a_hit(), dechunk(), error_rate_100_injects_the_error_status(), example() (+17 more)

### Community 116 - "Icon 64"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 118 - "Store Logo"
Cohesion: 0.15
Nodes (13): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+5 more)

### Community 119 - "Rust Entry Point"
Cohesion: 0.24
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 120 - "names"
Cohesion: 0.16
Nodes (13): change_with_persist_saves(), clear_dotted_domain_keeps_host_only(), clear_one_domain_only(), delete_by_keys(), delete_unknown_key_is_harmless(), forget_drops_jar_and_file(), invalid_line_with_replace_leaves_original(), key() (+5 more)

### Community 121 - "App Icon SVG"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 122 - "Cargo Crate"
Cohesion: 0.23
Nodes (13): attrs(), certs_has_passphrase(), certs_set_passphrase(), delete(), err(), failed(), fdo_missing(), get() (+5 more)

### Community 123 - "Themes & Fonts Docs"
Cohesion: 0.21
Nodes (12): GrpcEvent, End, Headers, Message, InvokeRequest, MethodInfo, SchemaInfo, SchemaSource (+4 more)

### Community 125 - ".new"
Cohesion: 0.17
Nodes (8): default_jar_is_never_written(), forget_unknown_jar_is_ok(), no_persist_neither_reads_nor_writes(), persist_off_without_file_is_ok(), persist_on_writes_the_jar_file(), set_dir_enables_saving(), TempDir, unsafe_jar_ids_are_never_written()

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "MqttPane.tsx"
Cohesion: 0.14
Nodes (23): NumField(), QosSeg(), AuthEditor(), MqttRequestPane(), Props, SchemeChip(), Section, SettingsEditor() (+15 more)

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "exporters.ts"
Cohesion: 0.10
Nodes (29): BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), oneLine(), textBlock() (+21 more)

### Community 130 - "PubsubEvent"
Cohesion: 0.15
Nodes (14): DeadLetter, Info, ListItem, Publish, PubsubEvent, Close, Connected, Failed (+6 more)

### Community 132 - "files.rs"
Cohesion: 0.18
Nodes (10): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Protocols, Responses, Storage and files (+2 more)

### Community 133 - "multiSel.test.ts"
Cohesion: 0.22
Nodes (10): baseUrl, token, user, environments, data, meta, name, subEnvironments (+2 more)

### Community 134 - "RequestPane.tsx"
Cohesion: 0.36
Nodes (8): voidHTTP Phosphor icons sheet, App icons view (every Icon.tsx export at 16px and 24px), window.PHOSPHOR (phosphor-map.js: body, pick, ui, projects), Project icons view (ProjectIcon.tsx picker groups), says() icon source description, Softer icons: Phosphor duotone replaces Lucide, Project icon and colour picker (182 Lucide icons, sections), Icons drawn through Icon.tsx from phosphor.ts generated by phosphor.mjs

### Community 135 - "PingVoid.tsx"
Cohesion: 0.25
Nodes (17): Dice5(), Phase, PingVoid(), StatusOfDay(), kindColor(), anotherStatus(), landOutcome(), localDayNo() (+9 more)

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 137 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 138 - "AboutModal.tsx"
Cohesion: 0.31
Nodes (9): a_pfx_opens_with_its_passphrase_only(), ca_file_info_names_the_certificate(), certs_inspect_ca(), certs_inspect_client(), CertSummary, FileInfo, info(), pki() (+1 more)

### Community 139 - "NetworkPane.tsx"
Cohesion: 0.19
Nodes (18): Globe(), Link(), NetworkPane(), YOURS, apply(), checkHost(), DEFAULT_NET, DNS_PROVIDERS (+10 more)

### Community 140 - "openapiExport.ts"
Cohesion: 0.15
Nodes (25): addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi(), FLOW (+17 more)

### Community 141 - "package.json"
Cohesion: 0.25
Nodes (8): a_private_key_is_not_taken_for_a_ca(), certs_in(), file_name(), io_reason(), is_pem(), key_in(), read_certs(), read_file()

### Community 142 - "GqlSchemaDocs.tsx"
Cohesion: 0.10
Nodes (40): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+32 more)

### Community 143 - "arc"
Cohesion: 0.17
Nodes (11): connect(), parse_address(), grpc_describe(), cached_pool(), compile_protos(), load_pool(), reflect_impl!, pool_key() (+3 more)

### Community 144 - "codegen.test.ts"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 147 - "timing.rs"
Cohesion: 0.12
Nodes (14): urls(), fresh_tls_connection(), ms(), Phase, plain_http_is_all_tcp(), reused_connection_has_only_the_exchange(), run(), t() (+6 more)

### Community 148 - "scripts"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 149 - "fold.ts"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 150 - "scripts"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 151 - "ImportModal.tsx"
Cohesion: 0.09
Nodes (46): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), FileTab(), Head() (+38 more)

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

### Community 190 - "UrlInput.tsx"
Cohesion: 0.10
Nodes (34): CompleteMenu(), EDGE, GAP, LIST_MAX, Popup, Props, Caret, DELETES (+26 more)

### Community 191 - "Home.tsx"
Cohesion: 0.10
Nodes (38): CircleAlert(), FolderPlus(), IconProps, LibraryBig(), Plus(), SearchX(), Shuffle(), GROUP_OF (+30 more)

### Community 192 - "MockOutcome"
Cohesion: 0.29
Nodes (6): MockOutcome, Inject, Miss, Noex, Off, Ok

### Community 193 - "curl.ts"
Cohesion: 0.15
Nodes (16): ANSI, decodeForm(), formFlag(), LONG_VALUE, looksForm(), looksJson(), parseCurl(), ParsedCurl (+8 more)

### Community 194 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2 (+4 more)

### Community 195 - "RequestPane.tsx"
Cohesion: 0.09
Nodes (24): clientStreams(), emit(), findMethod(), grpcCancel(), grpcEndSending(), GrpcEvent, grpcSend(), GRPCURL_VALUE (+16 more)

### Community 196 - "row"
Cohesion: 0.25
Nodes (7): bad_domain_with_replace_leaves_original(), clear_touches_one_jar_only(), domain_attribute_overrides_domain_argument(), persisted_jar_loads_back_with_session_cookies(), row(), set_dotted_domain_makes_a_domain_cookie(), set_with_expires_lists_unix_ms()

### Community 198 - "Packet"
Cohesion: 0.23
Nodes (18): every_packet_round_trips(), Packet, Auth, ConnAck, Connect, Disconnect, PingReq, PingResp (+10 more)

### Community 199 - "tabSlide.ts"
Cohesion: 0.43
Nodes (7): installTabSlide(), measure(), pass(), schedule(), sized, watch(), watched

### Community 200 - "useStore"
Cohesion: 0.13
Nodes (52): MessageEditor(), Send(), Unplug(), WandSparkles(), WrapText(), AuthEditor(), KafkaRequestPane(), Props (+44 more)

### Community 201 - "Cmd"
Cohesion: 0.20
Nodes (15): Cmd, Close, Pause, Produce, Refresh, Seek, kafka_close(), kafka_connect() (+7 more)

### Community 202 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 203 - "values.rs"
Cohesion: 0.26
Nodes (14): pubsub_list(), durations_and_times(), subscription_delivery_kinds(), attributes_of(), data_of(), dead_letter_of(), delivery(), duration_label() (+6 more)

### Community 205 - "super"
Cohesion: 0.16
Nodes (9): parse_brokers(), chrono_now_ms(), murmur2(), produce_error(), show(), Leader, broker_lists(), murmur2_matches_the_java_client() (+1 more)

### Community 206 - "duration"
Cohesion: 0.20
Nodes (6): impersonate(), token_email(), Clients, google_error(), USER_AGENT, google_errors_read_plainly()

### Community 207 - "RunnerResults.tsx"
Cohesion: 0.31
Nodes (13): CircleX(), Download(), FileJson(), BodyView(), Filter, ResultDetail(), ResultRow(), RunList() (+5 more)

### Community 208 - "run_over"
Cohesion: 0.30
Nodes (6): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), ConnAck

### Community 209 - "send_once"
Cohesion: 0.14
Nodes (13): build_multipart(), ClientOpts, drain(), execute(), mime_of(), normalize_url(), read_body_file(), send_once() (+5 more)

### Community 211 - "mark"
Cohesion: 0.19
Nodes (8): body_end(), connect_end(), Connect<S>, connect_start(), dns_end(), dns_start(), headers(), mark()

### Community 212 - "lib/runner.ts"
Cohesion: 0.23
Nodes (11): RFC-4180, cell(), csvRecords(), isPlainObject(), NOT_RUN, parseCsv(), parseJson(), RunnerItem (+3 more)

### Community 213 - "baseName"
Cohesion: 0.29
Nodes (8): COPY, clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 214 - "mock.rs"
Cohesion: 0.10
Nodes (19): allow_origin(), answer(), EXAMPLE_HEADER, from_example(), header_list(), INJECTED, json_error(), lan_ip() (+11 more)

### Community 215 - "brunoAssert.ts"
Cohesion: 0.26
Nodes (11): normalPath(), pathAsJs(), assertFromBruno(), assertSubject(), assertToBruno(), assertToPmTest(), assertValue(), BRU_RULE (+3 more)

### Community 216 - "store/mock.test.ts"
Cohesion: 0.27
Nodes (8): example(), fixture(), kv(), req(), server(), startOn(), until(), MockHit

### Community 232 - "vite.config.ts"
Cohesion: 0.40
Nodes (4): vite@^8.4.1, vite, devBuild(), git()

### Community 233 - "example"
Cohesion: 0.48
Nodes (3): example(), scalar_example(), well_known_example()

### Community 234 - "PhaseName"
Cohesion: 0.33
Nodes (6): PhaseName, Dns, Download, Tcp, Tls, Wait

### Community 243 - "storeSelectors.test.ts"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **233 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `RFC-4180`, `T`, `AuthorizationCode` (+228 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1383 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Architecture` connect `codegen.ts` to `types.ts`, `PR Template`, `Contributing Guide`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `RFC-4180` to the rest of the system?**
  _233 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ResponsePane.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1262699564586357 - nodes in this community are weakly interconnected._
- **Why does `prepare()` connect `resolve` to `GqlSchemaDocs.tsx`, `sessions.ts`, `inherit.ts`, `ImportModal.tsx`, `codegen.ts`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Should `KafkaResponse.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08795845504706264 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `codegen.ts` to `resolve`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._