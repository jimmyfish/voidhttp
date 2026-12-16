# Graph Report - voidHTTP  (2026-12-16)

## Corpus Check
- 385 files · ~757,302 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 156 file(s) not represented in the graph (top: .css 131, .bru 13, (none) 7)
- WARNING: 156 of 621 files seen (25%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 5827 nodes · 17584 edges · 289 communities (186 shown, 103 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 670 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `71835ce4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lib/auth.ts
- WsResponse.tsx
- types.ts
- useDrawnCursor.ts
- ws.rs
- bruno.ts
- packet.rs
- store.ts
- sessions.ts
- cookies.rs
- assert.ts
- pmComplete.ts
- cookies/tests.rs
- MqttPane.tsx
- scrub.ts
- net.rs
- postman.ts
- curl.ts
- AboutModal.tsx
- model.ts
- Session
- SioEvent
- lib/auth.ts
- certs.rs
- Link
- mqtt/tests.rs
- gqlSub.ts
- JsonTable.tsx
- GrpcPane.tsx
- CookieJarModal.tsx
- voidHTTP Kafka Preview
- brunoExport.ts
- Collection
- grpc.rs
- CertificatesPane.tsx
- run_timed
- keychain.rs
- http/tests.rs
- ExportModal.tsx
- MockPane.tsx
- timing.rs
- bruno.ts
- platform_tests.rs
- sessions.ts
- insomnia.ts
- run_over
- session/tests.rs
- types.ts
- formats/common.ts
- kafka/conn.rs
- Contributing Guide
- lib/runner.ts
- har.ts
- SidebarTree.tsx
- pubsub/tests.rs
- ref_bun_test
- themes.ts
- Scale Icon (balance scales, README License section)
- Error
- codegen.ts
- mqtt.rs
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- pubsub.rs
- bundle.mjs
- Modals.tsx
- kinds.ts
- JsonTable.tsx
- voidHTTP GraphQL Preview
- mock/tests.rs
- Icon.tsx
- gRPC Previews
- Enforcement Ladder
- MqttPane.tsx
- inherit.ts
- native.ts
- Scripts Preview
- react
- runnerExport.ts
- start
- Repo Doc Files
- ExportModal.tsx
- formats/common.ts
- MockPane.tsx
- Kv
- Issue Template Config
- KafkaResponse.tsx
- highlightLines
- PR Template
- verify.rs
- arc
- Error
- TODO
- Session
- PubsubPane.tsx
- lib.rs
- packet/tests.rs
- Value
- pmComplete.ts
- ResponsePane.tsx
- RunnerResults.tsx
- hoppscotch.ts
- Icon 71
- ws_connect
- vars.ts
- Apidog Reference
- CodeArea.tsx
- Session
- store.ts
- grpc.rs
- saveResponse.ts
- formatBytes
- Icon 64
- uid
- Store Logo
- bodyfile.rs
- platform.ts
- App Icon SVG
- store.rs
- fsutil/tests.rs
- Wishlist
- StreamKit.tsx
- CodeArea.tsx
- App.tsx
- with
- mock_start
- main.tsx
- status.rs
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- SettingsModal.tsx
- AuthReq
- R
- certs/tests.rs
- Conns
- GqlSchemaDocs.tsx
- RequestPane.tsx
- fake.ts
- EngineAuth
- authentication
- UrlInput.tsx
- brunoExport.ts
- scripts
- fold.ts
- scripts
- ConnGuard<'_, C>
- assert.ts
- CertificatesPane.tsx
- grpc/types.rs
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
- MockOutcome
- grpc/types.rs
- ReflectError
- files.ts
- findNode
- HistoryEntry
- Step
- headerNames.ts
- serialize
- match_route
- Reply
- .new
- opts.rs
- kafka/conn.rs
- ws.ts
- mqtt/types.rs
- scope
- Grant
- Parser
- MqttResponse.tsx
- menu.rs
- jwt.rs
- mock.rs
- PubsubResponse.tsx
- PingVoid.tsx
- ReflectError
- schema.rs
- sio/tests.rs
- RunnerPane.tsx
- PubsubEvent
- names
- dependencies
- row
- bundle.mjs
- vite.config.ts

## God Nodes (most connected - your core abstractions)
1. `useStore` - 194 edges
2. `PhIcon()` - 121 edges
3. `State` - 120 edges
4. `react` - 108 edges
5. `uid()` - 104 edges
6. `newRequest()` - 78 edges
7. `ico` - 76 edges
8. `createSessions()` - 66 edges
9. `Collection` - 65 edges
10. `RequestDef` - 60 edges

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
- 1-file cycle: `src-tauri/src/certs/keychain.rs -> src-tauri/src/certs/keychain.rs`
- 2-file cycle: `src-tauri/src/cookies.rs -> src-tauri/src/http.rs -> src-tauri/src/cookies.rs`
- 2-file cycle: `src-tauri/src/certs.rs -> src-tauri/src/certs/load.rs -> src-tauri/src/certs.rs`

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

## Communities (289 total, 103 thin omitted)

### Community 0 - "lib/auth.ts"
Cohesion: 0.08
Nodes (53): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+45 more)

### Community 1 - "WsResponse.tsx"
Cohesion: 0.15
Nodes (22): MessageList(), MessageRow(), ArrowDown(), ArrowUp(), Clock(), ListFilter(), copyJson(), DirFilter() (+14 more)

### Community 2 - "types.ts"
Cohesion: 0.04
Nodes (86): @tauri-apps/api, fetchText(), gqlAsHttp(), base64Utf8(), cancel(), CONTENT_TYPES, effectiveOptions(), prepare() (+78 more)

### Community 3 - "useDrawnCursor.ts"
Cohesion: 0.09
Nodes (47): Args, useDrawnCursor(), Args, useFolds(), goToProblem(), Problem, useSquiggle(), useSyntaxProblem() (+39 more)

### Community 4 - "ws.rs"
Cohesion: 0.07
Nodes (26): ACK, BINARY_ACK, BINARY_EVENT, CONNECT, CONNECT_ERROR, decode(), DISCONNECT, encode() (+18 more)

### Community 5 - "bruno.ts"
Cohesion: 0.08
Nodes (41): awsOf(), brunoFormat, brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems(), convertRequest() (+33 more)

### Community 6 - "packet.rs"
Cohesion: 0.07
Nodes (54): Ack, broken_packets_are_errors(), connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect, TooLarge (+46 more)

### Community 7 - "store.ts"
Cohesion: 0.05
Nodes (79): zustand, SectionTab, forgetCookies(), capEnvironments(), findFolder(), settingsOf(), tidyInherited(), isSession() (+71 more)

### Community 8 - "sessions.ts"
Cohesion: 0.11
Nodes (35): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), ClientAuth, Body (+27 more)

### Community 9 - "cookies.rs"
Cohesion: 0.08
Nodes (25): BAD_DOMAIN, bare(), CookieKey, CookieRow, cookies_clear(), cookies_delete(), cookies_forget(), cookies_list() (+17 more)

### Community 10 - "assert.ts"
Cohesion: 0.09
Nodes (44): AssertEditor(), START, assertionAsPmTest(), assertName(), Body, checkAssertions(), deepEqual(), hasPath() (+36 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.03
Nodes (6): DropWhere, VoidRound, State, ExampleRef, RunnerRef, VoidScore

### Community 12 - "cookies/tests.rs"
Cohesion: 0.09
Nodes (23): API, AUTH, err_bad_domain(), err_empty_domain(), err_empty_name(), err_expires_in_the_past(), err_expires_not_a_date(), err_max_age_not_a_number() (+15 more)

### Community 13 - "MqttPane.tsx"
Cohesion: 0.10
Nodes (40): app_globals_are_read_last(), async_tests_settle(), chai_edges(), console_is_capped(), endless_loop_is_stopped(), endless_promise_jobs_are_stopped(), errors_carry_the_line(), fail() (+32 more)

### Community 14 - "scrub.ts"
Cohesion: 0.06
Nodes (80): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+72 more)

### Community 15 - "net.rs"
Cohesion: 0.06
Nodes (35): ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), GENERATION, generation(), http_connect() (+27 more)

### Community 16 - "postman.ts"
Cohesion: 0.11
Nodes (30): jwtUsesSecret(), scriptsOf(), ImportTally, jwtAlgOf(), loopbackCallback(), convertAuth(), convertBody(), convertExamples() (+22 more)

### Community 17 - "curl.ts"
Cohesion: 0.06
Nodes (56): authNote(), CODE_LANGS, fetchJs(), generateCode(), goCode(), goStr(), headersOf(), httpie() (+48 more)

### Community 18 - "AboutModal.tsx"
Cohesion: 0.08
Nodes (50): @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson() (+42 more)

### Community 19 - "model.ts"
Cohesion: 0.11
Nodes (39): FileOutput(), FilePlus(), RenameField(), renameTab(), TitleName(), containerIds(), dropTarget(), navKeys() (+31 more)

### Community 20 - "Session"
Cohesion: 0.24
Nodes (15): pubsub_list(), durations_and_times(), subscription_delivery_kinds(), ListItem, attributes_of(), data_of(), dead_letter_of(), delivery() (+7 more)

### Community 21 - "SioEvent"
Cohesion: 0.09
Nodes (23): Cmd, Close, Emit, handle(), Next, Close, Go, run() (+15 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.05
Nodes (21): Cmd, Close, Pause, Produce, Refresh, Seek, DEFAULT_TIMEOUT, FETCH_BYTES (+13 more)

### Community 23 - "certs.rs"
Cohesion: 0.07
Nodes (48): USER_AGENT, access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached (+40 more)

### Community 24 - "Link"
Cohesion: 0.08
Nodes (48): ChevronLeft(), ChevronsUpDown(), ChevronUp(), Equal(), GitCompareArrows(), when(), ComparePicker(), CompareView() (+40 more)

### Community 26 - "mqtt/tests.rs"
Cohesion: 0.11
Nodes (54): a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker, broker_hangs_up() (+46 more)

### Community 27 - "gqlSub.ts"
Cohesion: 0.10
Nodes (46): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), SchemaState(), useTabSchema() (+38 more)

### Community 28 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (39): spansOf(), ArrowDownWideNarrow(), ArrowUpNarrowWide(), Filter(), Table2(), Cell(), keyOf(), NestedArray() (+31 more)

### Community 29 - "GrpcPane.tsx"
Cohesion: 0.11
Nodes (28): GrpcRequestPane(), Props, Section, clientStreams(), emit(), findMethod(), GRPCURL_VALUE, listeners (+20 more)

### Community 30 - "CookieJarModal.tsx"
Cohesion: 0.15
Nodes (27): bare(), CookieJarModal(), firstHost(), idOf(), message(), notify(), CircleAlert(), Eye() (+19 more)

### Community 31 - "voidHTTP Kafka Preview"
Cohesion: 0.11
Nodes (24): Kafka Advertised Listener Error, Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Kafka Produce Record (key, partition, value), Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth, Preview Screen Switcher (data-screen) (+16 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "Collection"
Cohesion: 0.12
Nodes (20): Found, CodeLang, ExportInput, ExportView, Prepared, NativeFile, InheritedHeader, VarContext (+12 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 35 - "CertificatesPane.tsx"
Cohesion: 0.08
Nodes (58): CERT_FILES, ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES, pickOne(), CookieLine() (+50 more)

### Community 36 - "run_timed"
Cohesion: 0.14
Nodes (18): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), run_timed() (+10 more)

### Community 37 - "keychain.rs"
Cohesion: 0.08
Nodes (19): certs_has_passphrase(), attrs(), delete(), err(), failed(), FAILED, fdo_missing(), get() (+11 more)

### Community 38 - "http/tests.rs"
Cohesion: 0.22
Nodes (17): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+9 more)

### Community 39 - "ExportModal.tsx"
Cohesion: 0.09
Nodes (27): Envs, ExportModal(), RichText(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile(), pickImportFolder() (+19 more)

### Community 40 - "MockPane.tsx"
Cohesion: 0.11
Nodes (33): WorkBody(), ChevronRight(), CircleDot(), base64Bytes(), bodyText(), clock(), Detail(), Filter (+25 more)

### Community 41 - "timing.rs"
Cohesion: 0.06
Nodes (36): urls(), body_end(), Connect, connect_end(), connect_start(), ConnectLayer, dns_end(), dns_start() (+28 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (37): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+29 more)

### Community 43 - "platform_tests.rs"
Cohesion: 0.12
Nodes (33): absolute_unix(), absolute_windows(), dev_config_dir_prefers_env_then_file(), dev_config_dir_unset_or_relative_is_none(), env(), env_file_reads_config_dir(), expand_unix(), expand_unix_without_home_is_as_typed() (+25 more)

### Community 44 - "sessions.ts"
Cohesion: 0.04
Nodes (92): FAILED, Schemes, GqlSubDriver, defaultGql(), gqlFromJson(), gqlPayload(), defaultGrpc(), grpcCancel() (+84 more)

### Community 45 - "insomnia.ts"
Cohesion: 0.12
Nodes (46): importBrunoJson(), authOf(), bodyFrom(), requestFrom(), rowsOf(), settingsFrom(), hoistVars(), mergeQuery() (+38 more)

### Community 46 - "run_over"
Cohesion: 0.30
Nodes (6): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), ConnAck

### Community 48 - "session/tests.rs"
Cohesion: 0.11
Nodes (13): Cmd, an_open_connection_is_found_until_its_guard_drops(), close_delivers_a_close_and_until_close_returns(), other_bytes_show_as_standard_base64(), sending_on_a_connection_whose_receiver_is_gone_says_it_is_closed(), TestCmd, Close, Send (+5 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (22): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to, 0.1.11 (2026-12-03) (+14 more)

### Community 50 - "formats/common.ts"
Cohesion: 0.09
Nodes (44): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), FileTab(), Head() (+36 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.09
Nodes (18): example(), scalar_example(), well_known_example(), FetchJob, parse_brokers(), ack_event(), chrono_now_ms(), murmur2() (+10 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.06
Nodes (38): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Architecture, Import and export, Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Network and TLS, Sending an HTTP request, State and persistence (+30 more)

### Community 53 - "lib/runner.ts"
Cohesion: 0.11
Nodes (35): RFC-4180, RunnerPane(), useDataFile(), NotRun(), isGqlSubscription(), cell(), csvRecords(), isPlainObject() (+27 more)

### Community 54 - "har.ts"
Cohesion: 0.14
Nodes (16): exportHar(), harBody(), HarFile, harFormat, harHeaders(), HarOptions, harPlan(), harResponse() (+8 more)

### Community 55 - "SidebarTree.tsx"
Cohesion: 0.18
Nodes (8): ack_event(), End, Client, Lost, Server, Outgoing, Session, SubRequest

### Community 56 - "pubsub/tests.rs"
Cohesion: 0.08
Nodes (22): jwt(), SaKey, b64url_decode(), google_errors_read_plainly(), inspect_reads_a_key_file_without_going_online(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live() (+14 more)

### Community 57 - "ref_bun_test"
Cohesion: 0.05
Nodes (53): blankRow(), Change, changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey() (+45 more)

### Community 58 - "themes.ts"
Cohesion: 0.18
Nodes (23): useTheme(), PICKS, SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), findScheme() (+15 more)

### Community 59 - "Scale Icon (balance scales, README License section)"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 60 - "Error"
Cohesion: 0.14
Nodes (10): challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), h(), pick(), prefers_sha256_challenge(), rfc2617_example(), rfc7616_sha256_example() (+2 more)

### Community 61 - "codegen.ts"
Cohesion: 0.14
Nodes (18): certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff), net.rs (DNS / DoH via hickory, SOCKS5/HTTP proxy, net_test), sio.rs Engine (Engine.IO / Socket.IO on ws.rs) (+10 more)

### Community 62 - "mqtt.rs"
Cohesion: 0.11
Nodes (12): Cmd, Close, Publish, Subs, DEFAULT_TIMEOUT, Emit, MAX_IN, mqtt_close() (+4 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.10
Nodes (27): [0.1.6] - 2026-11-16, Added, Assert tab, More auth types: OAuth 2.0, JWT Bearer, Digest, NTLM, AWS Signature, Changed, Fixed, Generate code (cURL, HTTPie, fetch, requests, Go), Globals and shared All-projects environments (+19 more)

### Community 64 - "0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)"
Cohesion: 0.07
Nodes (28): runs-on, steps, strategy, os, runner, target, jobs, build (+20 more)

### Community 65 - "pubsub.rs"
Cohesion: 0.10
Nodes (22): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+14 more)

### Community 66 - "bundle.mjs"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

### Community 67 - "Modals.tsx"
Cohesion: 0.12
Nodes (34): BookmarkPlus(), Check(), FolderInput(), FolderPlus(), IconProps, LibraryBig(), Shuffle(), GROUP_OF (+26 more)

### Community 68 - "kinds.ts"
Cohesion: 0.08
Nodes (34): ActivityHeat(), fmtDay(), fmtMonth(), plural(), WEEKDAYS, ACTIVITY_KEEP_DAYS, addSend(), dayKey() (+26 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.13
Nodes (23): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+15 more)

### Community 70 - "voidHTTP GraphQL Preview"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "mock/tests.rs"
Cohesion: 0.17
Nodes (20): choose_example(), a_single_graphql_route_answers_without_operation_name(), choose_example_by_header_name_case_insensitive(), choose_example_takes_the_pick(), choose_example_unknown_header_falls_back_to_pick(), choose_example_without_examples_is_none(), equal_static_counts_fall_back_to_route_order(), from() (+12 more)

### Community 72 - "Icon.tsx"
Cohesion: 0.10
Nodes (66): CloseUnsavedModal(), Lead(), whereOf(), runsOf(), ArrowLeftToLine(), ArrowRightToLine(), Ban(), Bookmark() (+58 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (27): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+19 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.17
Nodes (20): authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS, hmac_md5(), hmac_md5_rfc2202() (+12 more)

### Community 75 - "MqttPane.tsx"
Cohesion: 0.12
Nodes (26): QosSeg(), AuthEditor(), MqttRequestPane(), Props, PropsEditor(), SchemeChip(), Section, SettingsEditor() (+18 more)

### Community 76 - "inherit.ts"
Cohesion: 0.13
Nodes (33): InheritedAuth(), assertionsAsScript(), ChainedScript, collectionLevel(), ENGINE_ONLY, flattenInherited(), folderLevel(), foldersTo() (+25 more)

### Community 77 - "native.ts"
Cohesion: 0.14
Nodes (32): blankAuth(), blankJwt(), blankOAuth2(), exportNative(), fill(), importNative(), NATIVE_VERSION, nativeFormat (+24 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.08
Nodes (18): allSrc, appNames, body, here, iconTsx, missing, names, OWN (+10 more)

### Community 79 - "react"
Cohesion: 0.09
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 80 - "runnerExport.ts"
Cohesion: 0.15
Nodes (22): runSummary(), byIteration(), exportFileName(), failureMessage(), failures(), fullName(), html(), logLines() (+14 more)

### Community 81 - "start"
Cohesion: 0.31
Nodes (20): a_base64_example_goes_out_as_bytes(), a_disabled_route_is_a_404_off(), a_route_without_examples_is_a_501_noex(), cors_off_adds_no_allow_origin(), cors_preflight_is_204_and_not_a_hit(), error_rate_100_injects_the_error_status(), example(), graphql_is_served_by_the_body_operation_name() (+12 more)

### Community 82 - "Repo Doc Files"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "ExportModal.tsx"
Cohesion: 0.09
Nodes (24): Conn, Leader, Session, Broker, Cluster, Header, KafkaEvent, Close (+16 more)

### Community 84 - "formats/common.ts"
Cohesion: 0.07
Nodes (46): Any, parseDoc(), HarRow, Node, fixture(), Workspace, Build, buildAuth() (+38 more)

### Community 85 - "MockPane.tsx"
Cohesion: 0.09
Nodes (38): buildMockItems(), examplesOf(), LIVE, liveKind(), MOCK_DEFAULTS, MOCK_HEADER, MOCK_LOG_MAX, MockEvent (+30 more)

### Community 86 - "Kv"
Cohesion: 0.13
Nodes (19): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+11 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.12
Nodes (23): devDependencies, @biomejs/biome@2.6.10, esbuild@0.28.2, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2 (+15 more)

### Community 89 - "KafkaResponse.tsx"
Cohesion: 0.19
Nodes (18): AckRow(), ACKS, Connection(), FAILED, Failed(), keyText(), RecordList(), RecordRow() (+10 more)

### Community 90 - "highlightLines"
Cohesion: 0.19
Nodes (18): EndRow(), esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns() (+10 more)

### Community 91 - "PR Template"
Cohesion: 0.11
Nodes (20): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+12 more)

### Community 92 - "verify.rs"
Cohesion: 0.12
Nodes (4): added_cert_fits(), AddedCertVerifier, NoVerify, TimedSessions

### Community 93 - "arc"
Cohesion: 0.13
Nodes (7): CallTiming, connect(), parse_address(), address_gets_scheme_and_port(), describe_error(), root_cause(), current()

### Community 94 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 97 - "Session"
Cohesion: 0.17
Nodes (5): Fail, run(), Session, PubsubRequest, topic_path()

### Community 98 - "PubsubPane.tsx"
Cohesion: 0.20
Nodes (19): Cloud(), FileKey(), AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker() (+11 more)

### Community 100 - "packet/tests.rs"
Cohesion: 0.15
Nodes (7): matches(), matching(), every_packet_round_trips(), full_props(), matching(), MAX, round()

### Community 101 - "Value"
Cohesion: 0.24
Nodes (13): collect(), emit_sends_one_timing_event_only(), is_open(), phase(), phase_names(), stamp_reply(), streamed_drops_download_and_closes_wait(), streamed_without_headers_leaves_wait_open() (+5 more)

### Community 102 - "pmComplete.ts"
Cohesion: 0.12
Nodes (25): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+17 more)

### Community 103 - "ResponsePane.tsx"
Cohesion: 0.08
Nodes (70): GqlSubResponsePane(), GRPC_LABELS, GrpcResponsePane(), SaveExampleButton(), Sub, UnaryBody(), ChevronDown(), Copy() (+62 more)

### Community 104 - "RunnerResults.tsx"
Cohesion: 0.17
Nodes (23): MethodPicker(), SchemaEditor(), time(), CircleCheck(), CircleX(), Download(), FileCode(), FileJson() (+15 more)

### Community 105 - "hoppscotch.ts"
Cohesion: 0.12
Nodes (30): collectionLevel(), exampleFrom(), reqVarLines(), SavedResponse, descriptionOf(), grantOf(), requestsOf(), convertAuth() (+22 more)

### Community 106 - "Icon 71"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 107 - "ws_connect"
Cohesion: 0.15
Nodes (13): Cmd, Close, Send, run(), ws_close(), ws_connect(), ws_send(), WsEvent (+5 more)

### Community 108 - "vars.ts"
Cohesion: 0.10
Nodes (28): CodeModal(), countLabel(), EnvMenu(), UrlTab(), useMenuButton(), Props, useVarLookup(), VarCtx (+20 more)

### Community 109 - "Apidog Reference"
Cohesion: 0.08
Nodes (33): CertConfig, CertFormat, Pem, Pfx, Certs, certs_configure(), CERTS, certs_inspect_ca() (+25 more)

### Community 110 - "CodeArea.tsx"
Cohesion: 0.07
Nodes (68): CodeArea(), CodeLang, Props, useCompletion(), Folds, Args, MultiRefs, useMultiCursor() (+60 more)

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "grpc.rs"
Cohesion: 0.07
Nodes (9): CallGuard, DynamicCodec, DynamicDecoder, DynamicEncoder, grpc_cancel(), grpc_end(), GrpcState, MAX_MESSAGE (+1 more)

### Community 114 - "saveResponse.ts"
Cohesion: 0.33
Nodes (8): baseName(), clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 115 - "formatBytes"
Cohesion: 0.27
Nodes (16): StatusLine(), StatusLine(), StatusLine(), StatusLine(), StatusLine(), FailedStatus(), LiveTag(), useTicker() (+8 more)

### Community 116 - "Icon 64"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 117 - "uid"
Cohesion: 0.05
Nodes (47): entry(), example(), fixture(), req(), tab(), block(), col(), dir() (+39 more)

### Community 118 - "Store Logo"
Cohesion: 0.15
Nodes (13): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+5 more)

### Community 119 - "bodyfile.rs"
Cohesion: 0.19
Nodes (11): compress_fake(), main(), body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours() (+3 more)

### Community 120 - "platform.ts"
Cohesion: 0.16
Nodes (14): detectOs(), keyParts(), KEYS, MODS, ORDER, OsCopy, osCopy(), BOTH (+6 more)

### Community 121 - "App Icon SVG"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 122 - "store.rs"
Cohesion: 0.14
Nodes (26): app_data_dir(), copy_atomic(), dev_config_dir(), DEV_CONFIG_VAR, doc_path(), load_response(), load_state(), local_dir() (+18 more)

### Community 123 - "fsutil/tests.rs"
Cohesion: 0.24
Nodes (14): save(), private_dir(), a_blocking_write_leaves_exactly_the_bytes_and_no_temp_file(), a_blocking_write_replaces_what_was_there(), an_async_write_leaves_exactly_the_bytes_and_no_temp_file(), many_async_writes_to_one_file_all_succeed_and_one_wins_whole(), many_blocking_writes_from_threads_all_succeed_and_one_wins_whole(), names() (+6 more)

### Community 125 - "StreamKit.tsx"
Cohesion: 0.11
Nodes (36): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+28 more)

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "App.tsx"
Cohesion: 0.09
Nodes (28): App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), MENU, SIDEBAR_DEFAULT, useTypeTokens(), BuildTag() (+20 more)

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "mock_start"
Cohesion: 0.22
Nodes (10): lan_ip(), mock_start(), mock_stop(), mock_update(), MockEvent, Hit, Stopped, MockStarted (+2 more)

### Community 130 - "main.tsx"
Cohesion: 0.21
Nodes (11): ghost(), installModalExit(), Os, OS, installTabSlide(), measure(), pass(), schedule() (+3 more)

### Community 131 - "status.rs"
Cohesion: 0.23
Nodes (6): decode_details(), EmbeddedFile, error_details_pool(), ERROR_DETAILS_PROTO, RpcStatus, error_details_decode()

### Community 132 - "files.rs"
Cohesion: 0.18
Nodes (10): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Protocols, Responses, Storage and files (+2 more)

### Community 133 - "multiSel.test.ts"
Cohesion: 0.22
Nodes (10): baseUrl, token, user, environments, data, meta, name, subEnvironments (+2 more)

### Community 134 - "RequestPane.tsx"
Cohesion: 0.20
Nodes (13): voidHTTP Phosphor icons sheet, App icons view (every Icon.tsx export at 16px and 24px), window.PHOSPHOR (phosphor-map.js: body, pick, ui, projects), Project icons view (ProjectIcon.tsx picker groups), says() icon source description, Theme apply (VoidThemes schemes, Auto/Light/Dark), Under the hood: CI, version check, React 19 / zustand 5 / Vite 8 / TS 7, Colour schemes from Ghostty theme files / searchable theme picker (+5 more)

### Community 135 - "SettingsModal.tsx"
Cohesion: 0.07
Nodes (47): CaRow(), CertificatesPane(), Highlight(), Span, CodeXml(), FileBadge(), HardDrive(), Network() (+39 more)

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 138 - "certs/tests.rs"
Cohesion: 0.19
Nodes (16): certs_in(), a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), a_private_key_is_not_taken_for_a_ca(), an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), configure(), entry() (+8 more)

### Community 139 - "Conns"
Cohesion: 0.42
Nodes (4): C, ConnGuard, Conns, Conns<C>

### Community 140 - "GqlSchemaDocs.tsx"
Cohesion: 0.06
Nodes (60): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+52 more)

### Community 142 - "RequestPane.tsx"
Cohesion: 0.09
Nodes (59): react, ico, HeadersSection(), InheritedHeaders(), LevelLink(), LevelStep(), ScriptOrder(), InheritPane() (+51 more)

### Community 143 - "fake.ts"
Cohesion: 0.17
Nodes (7): fake(), faker, GEN, BUNDLE, LOCALE, FAKE_NAMES, FakeName

### Community 144 - "EngineAuth"
Cohesion: 0.22
Nodes (7): AwsIn, Header, Query, EngineAuth, Awsv4, Digest, Ntlm

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 147 - "brunoExport.ts"
Cohesion: 0.10
Nodes (31): AUTH_NAME, BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut() (+23 more)

### Community 148 - "scripts"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 149 - "fold.ts"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 150 - "scripts"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 152 - "assert.ts"
Cohesion: 0.40
Nodes (4): Checklist, How I tested it, Screenshots, What and why

### Community 153 - "CertificatesPane.tsx"
Cohesion: 0.50
Nodes (4): GraphQL Support, HTTP Requests (methods, auth, bodies, responses), Large Response Guard (512 KB highlight, 4 MB truncate), Response Filter (text / JSONPath)

### Community 154 - "grpc/types.rs"
Cohesion: 0.32
Nodes (7): MethodInfo, SchemaInfo, SchemaSource, Protos, Reflection, ServiceInfo, Target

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
Cohesion: 0.07
Nodes (37): GrpcEvent, End, Headers, Message, Timing, build_multipart(), cancel_request(), ClientKey (+29 more)

### Community 180 - "MockOutcome"
Cohesion: 0.33
Nodes (6): MockOutcome, Inject, Miss, Noex, Off, Ok

### Community 190 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 191 - "match_route"
Cohesion: 0.40
Nodes (5): match_route(), path_score(), segments(), disabled_routes_are_still_returned(), no_routes_match_nothing()

### Community 192 - "Reply"
Cohesion: 0.40
Nodes (3): dechunk(), parse(), Reply

### Community 193 - ".new"
Cohesion: 0.17
Nodes (8): default_jar_is_never_written(), forget_unknown_jar_is_ok(), no_persist_neither_reads_nor_writes(), persist_off_without_file_is_ok(), persist_on_writes_the_jar_file(), set_dir_enables_saving(), TempDir, unsafe_jar_ids_are_never_written()

### Community 194 - "opts.rs"
Cohesion: 0.14
Nodes (4): Opts, random_client_id(), random_u16(), Target

### Community 195 - "kafka/conn.rs"
Cohesion: 0.11
Nodes (15): dial(), dial_hint(), DialError, Io, not_tls(), Failure, hint_for(), open() (+7 more)

### Community 196 - "ws.ts"
Cohesion: 0.50
Nodes (3): CLOSE_NAMES, Pair, RFC-6455

### Community 197 - "mqtt/types.rs"
Cohesion: 0.17
Nodes (14): ConnInfo, MqttEvent, Close, Connected, Failed, Message, Subscribed, Unsubscribed (+6 more)

### Community 199 - "scope"
Cohesion: 0.26
Nodes (12): load_fills_the_store_a_provider_holds(), receive(), scope(), scoped_domain_cookie_reaches_subdomains(), scoped_persist_saves_set_cookie(), scoped_provider_sees_later_hand_edits(), scoped_providers_use_their_own_jar(), scoped_send_off_sends_nothing() (+4 more)

### Community 200 - "Grant"
Cohesion: 0.33
Nodes (6): Grant, AuthorizationCode, ClientCredentials, Implicit, Password, RefreshToken

### Community 203 - "Parser"
Cohesion: 0.12
Nodes (22): Read, child(), children(), CMP, compile(), equal(), evaluate(), Expr (+14 more)

### Community 204 - "MqttResponse.tsx"
Cohesion: 0.15
Nodes (23): CornerDownLeft(), icoLg, AckRow(), CloseRow(), Connection(), ConnectionView(), FAILED, Failed() (+15 more)

### Community 206 - "menu.rs"
Cohesion: 0.16
Nodes (6): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event()

### Community 213 - "jwt.rs"
Cohesion: 0.18
Nodes (17): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+9 more)

### Community 214 - "mock.rs"
Cohesion: 0.10
Nodes (27): BodyEncoding, Base64, Utf8, allow_origin(), answer(), EXAMPLE_HEADER, from_example(), header_list() (+19 more)

### Community 215 - "PubsubResponse.tsx"
Cohesion: 0.16
Nodes (18): Pause(), Plug(), AckRow(), attrText(), Connection(), dataText(), Failed(), MessageList() (+10 more)

### Community 228 - "PingVoid.tsx"
Cohesion: 0.27
Nodes (16): Dice5(), Phase, PingVoid(), StatusOfDay(), kindColor(), anotherStatus(), landOutcome(), localDayNo() (+8 more)

### Community 232 - "ReflectError"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 259 - "schema.rs"
Cohesion: 0.25
Nodes (8): grpc_describe(), cached_pool(), compile_protos(), describe(), load_pool(), reflect_impl!, pool_key(), reflect()

### Community 268 - "sio/tests.rs"
Cohesion: 0.18
Nodes (8): endpoint(), fill_placeholders(), collect(), endpoints(), join_emit_ack_disconnect(), live_server(), packets(), v2_connect_error()

### Community 270 - "RunnerPane.tsx"
Cohesion: 0.12
Nodes (29): BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES, FileX() (+21 more)

### Community 276 - "PubsubEvent"
Cohesion: 0.16
Nodes (13): DeadLetter, Info, Publish, PubsubEvent, Close, Connected, Failed, Message (+5 more)

### Community 277 - "names"
Cohesion: 0.16
Nodes (13): change_with_persist_saves(), clear_dotted_domain_keeps_host_only(), clear_one_domain_only(), delete_by_keys(), delete_unknown_key_is_harmless(), forget_drops_jar_and_file(), invalid_line_with_replace_leaves_original(), key() (+5 more)

### Community 280 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, @faker-js/faker@10.6.0, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2 (+9 more)

### Community 282 - "row"
Cohesion: 0.25
Nodes (7): bad_domain_with_replace_leaves_original(), clear_touches_one_jar_only(), domain_attribute_overrides_domain_argument(), persisted_jar_loads_back_with_session_cookies(), row(), set_dotted_domain_makes_a_domain_cookie(), set_with_expires_lists_unix_ms()

### Community 283 - "bundle.mjs"
Cohesion: 0.15
Nodes (11): css, here, lines, resolveModule(), root, seen, walk(), KEEP (+3 more)

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **231 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `Close`, `Send`, `Close` (+226 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1527 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **103 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `v()` connect `hoppscotch.ts` to `insomnia.ts`, `react`?**
  _High betweenness centrality (0.358) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `Close` to the rest of the system?**
  _231 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lib/auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07506584723441616 - nodes in this community are weakly interconnected._
- **Why does `data()` connect `react` to `hoppscotch.ts`?**
  _High betweenness centrality (0.356) - this node is a cross-community bridge._
- **Should `types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03897019925938988 - nodes in this community are weakly interconnected._
- **Why does `str()` connect `insomnia.ts` to `bruno.ts`, `hoppscotch.ts`, `postman.ts`, `formats/common.ts`, `formats/common.ts`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._