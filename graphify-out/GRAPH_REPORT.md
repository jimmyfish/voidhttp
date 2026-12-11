# Graph Report - voidHTTP  (2026-12-12)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 4927 nodes · 14805 edges · 190 communities (162 shown, 28 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 477 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5e7d75a4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- tls_config
- openapi.ts
- MQTT Packet Codec
- openapiExport.ts
- net.rs
- WsPane.tsx
- Icon.tsx
- formats/common.ts
- sessions.ts
- PubsubEvent
- Transfer/Shortcuts/Certs Previews
- pmComplete.ts
- Kafka Protocol Calls
- MqttPane.tsx
- useStore
- mqtt/tests.rs
- http.rs
- Conns
- Release Workflow
- pubsub/auth.rs
- App Store Actions
- mqtt.rs
- lib/auth.ts
- certs.rs
- Link
- store.rs
- KafkaResponse.tsx
- highlightLines
- README Icons & Prelude
- Session
- sio.rs
- GqlSchemaDocs.tsx
- brunoExport.ts
- About & Build Previews
- grpc.rs
- App Icon & Window SVGs
- oauth.rs
- themes.ts
- curl.ts
- persist.ts
- pubsub.rs
- scrub.ts
- bruno.ts
- src/auth.rs
- insomnia.ts
- Cache Workflow
- Session
- Tauri Config
- values.rs
- types.ts
- pubsub/tests.rs
- kafka/conn.rs
- Contributing Guide
- Changelog Releases
- Quick Open Features Docs
- SidebarTree.tsx
- Code of Conduct & Security
- Kafka/WS/SIO Previews
- schema.rs
- Scale Icon (balance scales, README License section)
- Error
- codegen.ts
- children
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- script.rs
- Bug Report Template
- Feature Request Template
- ResponseDiff.tsx
- JsonTable.tsx
- meta
- KafkaEvent
- PR Checklist
- gRPC Previews
- Enforcement Ladder
- Packet
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- react
- KV
- native.ts
- Repo Doc Files
- ExportModal.tsx
- changes.test.ts
- ntlm.rs
- Kv
- Kafka Preview
- Issue Template Config
- Tauri Capabilities
- App Icon 128 & 150
- PR Template
- environments
- aws.rs
- App.tsx
- TODO
- Icon 310
- Agent Instructions
- Public App Icon
- Icon 128@2x
- Icon Master PNG
- Icon 107
- Icon 142
- Icon 284
- Icon 30
- Icon 44
- Icon 71
- dependencies
- Preview Themes Script
- Apidog Reference
- History & Masking Docs
- Session
- store.ts
- mqtt/types.rs
- Tauri Build Script
- Icon 32
- Icon 64
- Icon 89
- Store Logo
- Rust Entry Point
- WS Conn Guard
- App Icon SVG
- Cargo Crate
- Themes & Fonts Docs
- Wishlist
- send.test.ts
- CodeArea.tsx
- har.ts
- with
- script.ts
- Collection
- phosphor.mjs
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- platform_tests.rs
- AuthReq
- TimedSessions
- AboutModal.tsx
- DynamicCodec
- collection
- package.json
- icons.test.ts
- run_over
- codegen.test.ts
- authentication
- UrlInput.tsx
- headers
- scripts
- fold.ts
- scripts
- tauri.windows.conf.json
- assert.ts
- CertificatesPane.tsx
- varComplete.ts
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

## God Nodes (most connected - your core abstractions)
1. `useStore` - 167 edges
2. `PhIcon()` - 119 edges
3. `State` - 107 edges
4. `uid()` - 100 edges
5. `react` - 93 edges
6. `CodeArea()` - 73 edges
7. `ico` - 69 edges
8. `newRequest()` - 62 edges
9. `RequestPane()` - 59 edges
10. `createSessions()` - 58 edges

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

## Communities (190 total, 28 thin omitted)

### Community 0 - "tls_config"
Cohesion: 0.04
Nodes (113): App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), SIDEBAR_DEFAULT, useTypeTokens(), BuildTag(), CloseUnsavedModal() (+105 more)

### Community 1 - "openapi.ts"
Cohesion: 0.07
Nodes (103): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+95 more)

### Community 2 - "MQTT Packet Codec"
Cohesion: 0.04
Nodes (79): blankRow(), changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey(), same() (+71 more)

### Community 3 - "openapiExport.ts"
Cohesion: 0.04
Nodes (75): yaml, commandsFormat, importCommands(), nameOf(), splitCommands(), Analysis, Any, clearKeyFile() (+67 more)

### Community 4 - "net.rs"
Cohesion: 0.07
Nodes (80): GqlSubResponsePane(), EndRow(), GRPC_LABELS, GrpcResponsePane(), MessageList(), MessageRow(), SaveExampleButton(), StatusLine() (+72 more)

### Community 5 - "WsPane.tsx"
Cohesion: 0.06
Nodes (56): START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual(), hasPath() (+48 more)

### Community 6 - "Icon.tsx"
Cohesion: 0.06
Nodes (59): Ack, bad(), broken_packets_are_errors(), ConnAck, connack_reason(), Connect, connect_bytes_match_the_spec(), decode() (+51 more)

### Community 7 - "formats/common.ts"
Cohesion: 0.05
Nodes (64): @tauri-apps/api, gqlSubDriver(), grpcEndSending(), grpcSend(), b64(), connectKafka(), kafkaClose(), KafkaEvent (+56 more)

### Community 8 - "sessions.ts"
Cohesion: 0.06
Nodes (58): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+50 more)

### Community 9 - "PubsubEvent"
Cohesion: 0.09
Nodes (70): importBrunoJson(), authOf(), bodyFrom(), requestFrom(), rootFrom(), rowsOf(), settingsFrom(), exampleFrom() (+62 more)

### Community 10 - "Transfer/Shortcuts/Certs Previews"
Cohesion: 0.07
Nodes (59): @tauri-apps/plugin-dialog, AssertEditor(), CircleCheck(), Paperclip(), Unplug(), renameTab(), TitleName(), AuthEditor() (+51 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.03
Nodes (4): DropWhere, State, ExampleRef, SavedRef

### Community 12 - "Kafka Protocol Calls"
Cohesion: 0.08
Nodes (56): react, CodeModal(), countLabel(), EnvMenu(), Ban(), Braces(), Check(), ChevronDown() (+48 more)

### Community 13 - "MqttPane.tsx"
Cohesion: 0.06
Nodes (44): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event(), run(), set_dev_dock_icon() (+36 more)

### Community 14 - "useStore"
Cohesion: 0.09
Nodes (60): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+52 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.07
Nodes (32): ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel(), lists_cover_subdomains() (+24 more)

### Community 16 - "http.rs"
Cohesion: 0.09
Nodes (52): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+44 more)

### Community 17 - "Conns"
Cohesion: 0.06
Nodes (52): authNote(), CODE_LANGS, fetchJs(), generateCode(), goCode(), goStr(), header(), headersOf() (+44 more)

### Community 18 - "Release Workflow"
Cohesion: 0.09
Nodes (46): @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson() (+38 more)

### Community 19 - "pubsub/auth.rs"
Cohesion: 0.11
Nodes (50): FIRST_RUN_PICKS, greeting(), Home(), ProjectCard(), CopyPlus(), Ellipsis(), FilePlus(), FileText() (+42 more)

### Community 20 - "App Store Actions"
Cohesion: 0.11
Nodes (48): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), MessageEditor(), Send() (+40 more)

### Community 21 - "mqtt.rs"
Cohesion: 0.07
Nodes (42): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, collect(), CONNECT (+34 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.05
Nodes (22): Cmd, Close, Pause, Produce, Refresh, Seek, DEFAULT_TIMEOUT, FETCH_BYTES (+14 more)

### Community 23 - "certs.rs"
Cohesion: 0.08
Nodes (45): access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached, Creds (+37 more)

### Community 24 - "Link"
Cohesion: 0.09
Nodes (41): ChevronsUpDown(), ChevronUp(), Equal(), GitCompareArrows(), canCompare(), Comparable(), ComparePicker(), CompareView() (+33 more)

### Community 25 - "store.rs"
Cohesion: 0.08
Nodes (42): newAssertion(), BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+34 more)

### Community 26 - "KafkaResponse.tsx"
Cohesion: 0.16
Nodes (38): a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker, broker_hangs_up() (+30 more)

### Community 27 - "highlightLines"
Cohesion: 0.10
Nodes (45): ArrowDownWideNarrow(), ArrowUpNarrowWide(), CircleHelp(), Filter(), Table2(), Cell(), keyOf(), Marked() (+37 more)

### Community 28 - "README Icons & Prelude"
Cohesion: 0.10
Nodes (47): Folder(), Layers(), HeadersSection(), InheritedAuth(), InheritedHeaders(), LevelLink(), LevelStep(), ScriptOrder() (+39 more)

### Community 29 - "Session"
Cohesion: 0.08
Nodes (45): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+37 more)

### Community 30 - "sio.rs"
Cohesion: 0.09
Nodes (41): Found, ImportPlan, ExportInput, ExportResult, ExportView, KINDS, leftLabel(), Prepared (+33 more)

### Community 31 - "GqlSchemaDocs.tsx"
Cohesion: 0.10
Nodes (39): blankJwt(), blankOAuth2(), oauth2Of(), grantOf(), ImportTally, jwtAlgOf(), loopbackCallback(), convertAuth() (+31 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.07
Nodes (30): bad_header_is_an_error(), build_request(), CLOSE_GRACE, Cmd, Close, Send, echo_and_close(), Handshake (+22 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 35 - "App Icon & Window SVGs"
Cohesion: 0.09
Nodes (42): GrpcRequestPane(), MethodPicker(), Props, SchemaEditor(), Section, time(), FileCode(), Lock() (+34 more)

### Community 36 - "oauth.rs"
Cohesion: 0.12
Nodes (39): Cloud(), FileKey(), AuthEditor(), Props, PubsubRequestPane(), ReadEditor(), Section, SettingsEditor() (+31 more)

### Community 37 - "themes.ts"
Cohesion: 0.06
Nodes (13): an_openssl_self_signed_server_certificate_is_trusted_once_added(), CERTS, FAILED, MAX_FILE, NO_CERT, NO_KEYRING, NO_KEYRING_DELETE, NOT_A_CERT_KEY (+5 more)

### Community 38 - "curl.ts"
Cohesion: 0.10
Nodes (14): urls(), fresh_tls_connection(), ms(), Phase, plain_http_is_all_tcp(), reused_connection_has_only_the_exchange(), run(), t() (+6 more)

### Community 39 - "persist.ts"
Cohesion: 0.09
Nodes (19): body_encoding_round_trips(), BodyEncoding, Base64, Utf8, cancel_request(), ClientKey, form_pairs_are_encoded(), HttpRequest (+11 more)

### Community 40 - "pubsub.rs"
Cohesion: 0.09
Nodes (28): GEN, FAKE_NAMES, FakeName, gqlAsHttp(), base64Utf8(), CONTENT_TYPES, effectiveOptions(), prepare() (+20 more)

### Community 41 - "scrub.ts"
Cohesion: 0.11
Nodes (36): BruBlock, awsOf(), brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems(), convertRequest() (+28 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (37): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+29 more)

### Community 43 - "src/auth.rs"
Cohesion: 0.12
Nodes (31): absolute_unix(), absolute_windows(), env(), expand_unix(), expand_unix_without_home_is_as_typed(), expand_windows(), expand_windows_without_home_is_as_typed(), home_unix_reads_home() (+23 more)

### Community 44 - "insomnia.ts"
Cohesion: 0.06
Nodes (31): GQL_CLOSE_NAMES, GqlSubDriver, GqlSubProtocol, parseJson(), PreparedGqlSub, prepareGqlSub(), SUBPROTOCOL, RFC-6455 (+23 more)

### Community 45 - "Cache Workflow"
Cohesion: 0.12
Nodes (26): isGrpc(), cancel(), BROKER, isGqlSubscription(), isSession(), isStreaming(), Kind, KINDS (+18 more)

### Community 46 - "Session"
Cohesion: 0.10
Nodes (14): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), Failure, hint_for(), Io (+6 more)

### Community 47 - "Tauri Config"
Cohesion: 0.13
Nodes (32): findFolder(), settingsOf(), tidyInherited(), insertNode(), mapTree(), nodeIds(), placeNode(), removeFromTree() (+24 more)

### Community 48 - "values.rs"
Cohesion: 0.10
Nodes (24): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+16 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (25): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Under the hood: CI, version check, React 19 / zustand 5 / Vite 8 / TS 7, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to (+17 more)

### Community 50 - "pubsub/tests.rs"
Cohesion: 0.10
Nodes (27): example(), fixture(), req(), tab(), col(), dir(), req(), fixture() (+19 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.11
Nodes (16): FetchJob, parse_brokers(), ack_event(), chrono_now_ms(), murmur2(), produce_error(), record_event(), show() (+8 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.08
Nodes (27): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data? (+19 more)

### Community 53 - "Changelog Releases"
Cohesion: 0.11
Nodes (17): connect(), parse_address(), grpc_describe(), cached_pool(), compile_protos(), describe(), load_pool(), reflect_impl! (+9 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.10
Nodes (9): CallGuard, grpc_cancel(), grpc_end(), grpc_invoke(), grpc_send(), GrpcState, MAX_MESSAGE, Call (+1 more)

### Community 55 - "SidebarTree.tsx"
Cohesion: 0.16
Nodes (10): ack_event(), End, Client, Lost, Server, Outgoing, Session, show() (+2 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.09
Nodes (17): jwt(), SaKey, b64url_decode(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back(), live_request() (+9 more)

### Community 57 - "Kafka/WS/SIO Previews"
Cohesion: 0.15
Nodes (29): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+21 more)

### Community 58 - "schema.rs"
Cohesion: 0.10
Nodes (25): ghost(), installModalExit(), detectOs(), keyParts(), KEYS, MODS, ORDER, Os (+17 more)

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

### Community 65 - "script.rs"
Cohesion: 0.10
Nodes (19): zustand, CodeLang, dataOf(), loadState(), migrateTab(), migrateTabs(), persistStore(), persist() (+11 more)

### Community 66 - "Bug Report Template"
Cohesion: 0.13
Nodes (26): CompleteMenu(), Caret, DELETES, Entry, esc(), getCaret(), inTok(), lo() (+18 more)

### Community 67 - "Feature Request Template"
Cohesion: 0.12
Nodes (27): addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi(), FLOW (+19 more)

### Community 68 - "ResponseDiff.tsx"
Cohesion: 0.11
Nodes (21): SectionTab, capEnvironments(), capGrpcResult(), capRows(), collectionIdOf(), emptyData(), liveData(), Inflight (+13 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.13
Nodes (25): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+17 more)

### Community 70 - "meta"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "KafkaEvent"
Cohesion: 0.17
Nodes (22): app_data_dir(), copy_atomic(), doc_path(), load_response(), load_state(), local_dir(), LOCAL_DOCS, migrate_to_vault() (+14 more)

### Community 72 - "PR Checklist"
Cohesion: 0.15
Nodes (24): charWidth(), charWidths, CodeArea(), glyphBox(), glyphBoxes, paintSquiggle(), Props, realRange() (+16 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (26): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+18 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.15
Nodes (22): h(), hex(), authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS (+14 more)

### Community 75 - "Packet"
Cohesion: 0.17
Nodes (24): HarReview(), FileJson(), FolderOpen(), Check3(), FileCard(), Frame(), NoteText(), useTarget() (+16 more)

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

### Community 80 - "KV"
Cohesion: 0.16
Nodes (22): useTheme(), SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), DEFAULT_SCHEME, findScheme() (+14 more)

### Community 81 - "native.ts"
Cohesion: 0.17
Nodes (5): Fail, run(), Session, PubsubRequest, topic_path()

### Community 82 - "Repo Doc Files"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "ExportModal.tsx"
Cohesion: 0.11
Nodes (21): Broker, Cluster, Header, KafkaEvent, Close, Connected, Failed, Message (+13 more)

### Community 84 - "changes.test.ts"
Cohesion: 0.16
Nodes (21): Envs, ExportModal(), RichText(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile(), pickImportFolder() (+13 more)

### Community 85 - "ntlm.rs"
Cohesion: 0.15
Nodes (16): defaultPick(), exportHar(), harBody(), HarFile, harFormat, harHeaders(), HarOptions, harPlan() (+8 more)

### Community 86 - "Kv"
Cohesion: 0.12
Nodes (21): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+13 more)

### Community 87 - "Kafka Preview"
Cohesion: 0.11
Nodes (10): Connect, connect_end(), Connect<S>, connect_start(), ConnectLayer, dns_end(), dns_start(), mark() (+2 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.13
Nodes (21): devDependencies, @biomejs/biome@2.6.10, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2, vite@^8.4.1 (+13 more)

### Community 89 - "Tauri Capabilities"
Cohesion: 0.13
Nodes (15): build_multipart(), ClientOpts, drain(), execute(), mime_of(), normalize_url(), read_body_file(), send_once() (+7 more)

### Community 90 - "App Icon 128 & 150"
Cohesion: 0.13
Nodes (20): clampQos(), connectMqtt(), defaultMqtt(), isMqtt(), mqttClose(), MqttFailure, mqttPublish(), mqttSubscriptions() (+12 more)

### Community 91 - "PR Template"
Cohesion: 0.11
Nodes (20): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+12 more)

### Community 92 - "environments"
Cohesion: 0.22
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 93 - "aws.rs"
Cohesion: 0.18
Nodes (17): BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES, DropImport() (+9 more)

### Community 94 - "App.tsx"
Cohesion: 0.20
Nodes (17): Link(), Server(), NetworkPane(), YOURS, apply(), checkHost(), DEFAULT_NET, DNS_PROVIDERS (+9 more)

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 96 - "Icon 310"
Cohesion: 0.29
Nodes (17): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+9 more)

### Community 97 - "Agent Instructions"
Cohesion: 0.19
Nodes (10): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), to_json() (+2 more)

### Community 98 - "Public App Icon"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

### Community 99 - "Icon 128@2x"
Cohesion: 0.23
Nodes (16): useCodeFold(), foldFill(), FoldRange, foldRanges(), FoldSeg, foldView(), isComment(), lead() (+8 more)

### Community 100 - "Icon Master PNG"
Cohesion: 0.22
Nodes (15): esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns(), KEYWORDS (+7 more)

### Community 101 - "Icon 107"
Cohesion: 0.21
Nodes (17): random_client_id(), live(), live_broker(), live_denied_and_bad_port(), live_last_will(), live_password(), live_retained_and_session_takeover(), live_tcp_v311() (+9 more)

### Community 102 - "Icon 142"
Cohesion: 0.15
Nodes (13): ConnInfo, MqttEvent, Close, Connected, Failed, Message, Subscribed, Unsubscribed (+5 more)

### Community 103 - "Icon 284"
Cohesion: 0.19
Nodes (15): BUILT_IN, dynamics(), find(), jsonComment(), openQuote(), rank(), SCOPE_ROLES, at() (+7 more)

### Community 104 - "Icon 30"
Cohesion: 0.24
Nodes (15): pubsub_list(), durations_and_times(), subscription_delivery_kinds(), ListItem, attributes_of(), data_of(), dead_letter_of(), delivery() (+7 more)

### Community 105 - "Icon 44"
Cohesion: 0.16
Nodes (6): Failure, hint_for(), Io, open(), Opts, T

### Community 106 - "Icon 71"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 107 - "dependencies"
Cohesion: 0.17
Nodes (12): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), CertConfig, certs_configure(), certs_set_passphrase(), configure(), entry(), handshake(), host_matching_prefers_exact_host_and_set_port() (+4 more)

### Community 108 - "Preview Themes Script"
Cohesion: 0.28
Nodes (3): Conn, Leader, Session

### Community 109 - "Apidog Reference"
Cohesion: 0.25
Nodes (9): Certs, client_id_for(), client_label(), ClientCert, current(), Identity, key_error(), load_identity() (+1 more)

### Community 110 - "History & Masking Docs"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "mqtt/types.rs"
Cohesion: 0.13
Nodes (15): dependencies, @faker-js/faker@10.6.0, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2 (+7 more)

### Community 114 - "Tauri Build Script"
Cohesion: 0.29
Nodes (12): deleteEdit(), editAll(), isWord(), matchesOf(), mergeSels(), nextMatch(), Sel, SelEdit (+4 more)

### Community 115 - "Icon 32"
Cohesion: 0.24
Nodes (13): boundary(), codeRows(), edgeText(), lineHeight(), paintBoxes(), paintSelection(), pointAt(), rowEdge() (+5 more)

### Community 116 - "Icon 64"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 117 - "Icon 89"
Cohesion: 0.18
Nodes (12): DeadLetter, Info, PubsubEvent, Close, Connected, Failed, Message, Notice (+4 more)

### Community 118 - "Store Logo"
Cohesion: 0.15
Nodes (13): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+5 more)

### Community 119 - "Rust Entry Point"
Cohesion: 0.24
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 120 - "WS Conn Guard"
Cohesion: 0.17
Nodes (10): css, here, lines, resolveModule(), root, seen, walk(), esbuild@0.28.2 (+2 more)

### Community 121 - "App Icon SVG"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 122 - "Cargo Crate"
Cohesion: 0.28
Nodes (12): attrs(), certs_has_passphrase(), delete(), err(), failed(), fdo_missing(), get(), no_provider() (+4 more)

### Community 123 - "Themes & Fonts Docs"
Cohesion: 0.21
Nodes (12): GrpcEvent, End, Headers, Message, InvokeRequest, MethodInfo, SchemaInfo, SchemaSource (+4 more)

### Community 125 - "send.test.ts"
Cohesion: 0.23
Nodes (6): decode_details(), EmbeddedFile, error_details_pool(), ERROR_DETAILS_PROTO, RpcStatus, error_details_decode()

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "har.ts"
Cohesion: 0.21
Nodes (4): current(), token_email(), Clients, USER_AGENT

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "script.ts"
Cohesion: 0.29
Nodes (9): baseName(), COPY, clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile() (+1 more)

### Community 131 - "phosphor.mjs"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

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
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 137 - "TimedSessions"
Cohesion: 0.33
Nodes (4): C, ConnGuard, Conns, Conns<C>

### Community 138 - "AboutModal.tsx"
Cohesion: 0.31
Nodes (9): a_pfx_opens_with_its_passphrase_only(), ca_file_info_names_the_certificate(), certs_inspect_ca(), certs_inspect_client(), CertSummary, FileInfo, info(), pki() (+1 more)

### Community 139 - "DynamicCodec"
Cohesion: 0.22
Nodes (9): FieldKind, File, Text, MultipartField, RequestBody, File, FormUrlEncoded, Multipart (+1 more)

### Community 140 - "collection"
Cohesion: 0.29
Nodes (7): EDGE, GAP, LIST_MAX, Popup, Props, Completion, CompletionItem

### Community 141 - "package.json"
Cohesion: 0.25
Nodes (8): a_private_key_is_not_taken_for_a_ca(), certs_in(), file_name(), io_reason(), is_pem(), key_in(), read_certs(), read_file()

### Community 143 - "run_over"
Cohesion: 0.48
Nodes (3): example(), scalar_example(), well_known_example()

### Community 144 - "codegen.test.ts"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 148 - "scripts"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 149 - "fold.ts"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 150 - "scripts"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 151 - "tauri.windows.conf.json"
Cohesion: 0.33
Nodes (6): PhaseName, Dns, Download, Tcp, Tls, Wait

### Community 152 - "assert.ts"
Cohesion: 0.40
Nodes (4): Checklist, How I tested it, Screenshots, What and why

### Community 153 - "CertificatesPane.tsx"
Cohesion: 0.50
Nodes (4): GraphQL Support, HTTP Requests (methods, auth, bodies, responses), Large Response Guard (512 KB highlight, 4 MB truncate), Response Filter (text / JSONPath)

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

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **218 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `RFC-6455`, `Close`, `Connected` (+213 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1281 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `pubsub.rs` to `ResponseDiff.tsx`, `Packet`, `insomnia.ts`, `Cache Workflow`, `codegen.ts`, `Session`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `RFC-6455` to the rest of the system?**
  _218 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `tls_config` be split into smaller, more focused modules?**
  _Cohesion score 0.04317233154442457 - nodes in this community are weakly interconnected._
- **Why does `Architecture` connect `codegen.ts` to `types.ts`, `PR Template`, `Contributing Guide`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06519246519246519 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `codegen.ts` to `pubsub.rs`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._