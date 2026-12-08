# Graph Report - voidHTTP  (2026-12-08)

## Corpus Check
- 289 files · ~597,337 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 138 file(s) not represented in the graph (top: .css 113, .bru 13, (none) 7)
- WARNING: 138 of 527 files seen (26%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 4595 nodes · 13279 edges · 187 communities (164 shown, 23 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 450 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e9bb7b15`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- certs.rs
- openapi.ts
- MQTT Packet Codec
- openapiExport.ts
- net.rs
- ResponsePane.tsx
- KafkaResponse.tsx
- ImportModal.tsx
- lib.rs
- store.rs
- Transfer/Shortcuts/Certs Previews
- insomnia.ts
- Kafka Protocol Calls
- MqttPane.tsx
- assert.ts
- mqtt/tests.rs
- AboutModal.tsx
- SidebarTree.tsx
- Release Workflow
- auth.rs
- App Store Actions
- mqtt.rs
- lib/auth.ts
- vars.ts
- files.rs
- store.ts
- WsResponse.tsx
- GqlSubResponse.tsx
- README Icons & Prelude
- Session
- GqlPane.tsx
- QuickOpen.tsx
- inherit.ts
- About & Build Previews
- grpc.rs
- App Icon & Window SVGs
- oauth.rs
- CertificatesPane.tsx
- pmComplete.ts
- hoppscotch.ts
- pubsub.rs
- mask.ts
- resolve
- ntlm.rs
- scrub.ts
- Cache Workflow
- highlightLines
- Tauri Config
- updater.ts
- native.ts
- pubsub/tests.rs
- conn.rs
- Contributing Guide
- Changelog Releases
- Quick Open Features Docs
- run_call
- Code of Conduct & Security
- Kafka/WS/SIO Previews
- schema.rs
- Lucide README Icons
- Session
- curl.ts
- children
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- script.rs
- Bug Report Template
- Feature Request Template
- types.ts
- ResponseBody.tsx
- meta
- KafkaEvent
- PR Checklist
- gRPC Previews
- Enforcement Ladder
- timed
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- Inherit.tsx
- createSessions
- Collection
- Repo Doc Files
- ReflectError
- model.ts
- status.rs
- sio.rs
- Kafka Preview
- Issue Template Config
- Tauri Capabilities
- App Icon 128 & 150
- PR Template
- environments
- aws.rs
- types.ts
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
- Apidog Reference
- History & Masking Docs
- Error
- bruno.ts
- src/auth.rs
- Icon 32
- Icon 64
- Icon 89
- Store Logo
- WS Conn Guard
- App Icon SVG
- Cargo Crate
- Themes & Fonts Docs
- Wishlist
- Link
- sessions.ts
- ExportModal.tsx
- ci.yml
- protocols.ts
- script.ts
- codegen.test.ts
- themes.ts
- brunoExport.ts
- UpdatesPane.tsx
- values.rs
- Packet
- codegen.ts
- grpc.ts
- scripts
- collection
- package.json
- useStore
- Modals.tsx
- pubsub.ts
- authentication
- storeSelectors.test.ts
- headers
- scripts
- DynamicCodec
- opts.rs
- Session
- Apidog Visual Reference
- jwt.rs
- CodeArea.tsx
- bodyfile.rs
- varsFormat.ts
- ws.rs
- Conns
- react
- send.test.ts
- timing.rs
- Timing.tsx
- GqlSchemaDocs.tsx
- saveResponse.ts
- AssertEditor.tsx
- PhaseName
- BinaryBody.tsx
- send.ts
- brunoAssert.ts
- .produce
- main.tsx
- grpc/types.rs
- HistoryEntry
- PubsubEvent
- UpdateChip
- Exporter
- Api
- send_once
- Value
- RequestBody
- Trace
- model.ts
- serialize
- HttpState
- ConnectLayer

## God Nodes (most connected - your core abstractions)
1. `useStore` - 164 edges
2. `State` - 105 edges
3. `uid()` - 92 edges
4. `react` - 87 edges
5. `createSessions()` - 67 edges
6. `ico` - 65 edges
7. `RequestPane()` - 61 edges
8. `resolve()` - 54 edges
9. `kv()` - 53 edges
10. `newRequest()` - 53 edges

## Surprising Connections (you probably didn't know these)
- `Sending an HTTP request` --references--> `prepare()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/http.ts
- `<img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)` --references--> `get()`  [INFERRED]
  README.md → src-tauri/src/script/prelude.js
- `<img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)` --references--> `remove()`  [INFERRED]
  README.md → src-tauri/src/script/prelude.js
- `<img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones)` --references--> `upsert()`  [INFERRED]
  README.md → src-tauri/src/script/prelude.js
- `Requests Run in Rust (reqwest + rustls)` --semantically_similar_to--> `Two halves`  [INFERRED] [semantically similar]
  README.md → docs/ARCHITECTURE.md

## Import Cycles
- 1-file cycle: `src-tauri/src/files.rs -> src-tauri/src/files.rs`
- 1-file cycle: `src-tauri/src/store.rs -> src-tauri/src/store.rs`

## Hyperedges (group relationships)
- **Build channel awareness (DEV tag, About build card, updates off in dev)** — _hallmark_preview_build_build_tag, _hallmark_preview_build_about_build_card, _hallmark_preview_build_dev_updates_disabled [EXTRACTED 1.00]
- **Live-connection protocol engines sharing per-tab task + IPC Channel model** — docs_architecture_live_connections, docs_architecture_kafka_engine, docs_architecture_mqtt_engine, docs_architecture_grpc_engine, docs_architecture_sio_engine, readme_websocket [EXTRACTED 1.00]
- **MQTT session lifecycle (connect, subscribe, publish/ack, will, takeover)** — _hallmark_preview_mqtt_connect_connack_view, _hallmark_preview_mqtt_topic_subscriptions, _hallmark_preview_mqtt_message_stream, _hallmark_preview_mqtt_last_will, _hallmark_preview_mqtt_session_taken_over [EXTRACTED 1.00]
- **voidHTTP import/export interchange formats** — _hallmark_preview_transfer_postman_collection_format, _hallmark_preview_transfer_openapi_swagger_format, _hallmark_preview_transfer_har_format, _hallmark_preview_transfer_voidhttp_native_format [EXTRACTED 1.00]
- **Request reachability path: DNS -> proxy -> TLS trust** — _hallmark_preview_network_secure_dns, _hallmark_preview_network_proxy, _hallmark_preview_network_connection_check, _hallmark_preview_certificates_ca_trust, _hallmark_preview_certificates_client_certs_mtls [INFERRED 0.75]
- **README protocol section icons (GraphQL, gRPC, WebSocket, Socket.IO, Kafka, MQTT)** — docs_assets_icons_waypoints_icon, docs_assets_icons_network_icon, docs_assets_icons_plug_zap_icon, docs_assets_icons_messages_square_icon, docs_assets_icons_radio_tower_icon, docs_assets_icons_router_icon [INFERRED 0.85]
- **In-app update flow surfaces (chip, popover, Settings pane, About cards)** — _hallmark_preview_updates_update_chip, _hallmark_preview_updates_update_popover, _hallmark_preview_updates_settings_updates_pane, _hallmark_preview_about_update_state_cards [INFERRED 0.85]
- **Shared network/TLS layer applied to every request kind** — docs_architecture_net_module, docs_architecture_certs_module, readme_network_settings, readme_certificate_settings, docs_architecture_http_request_flow [INFERRED 0.85]
- **Untrusted-import and secret-protection defenses** — readme_untrusted_imports, readme_secret_blanking, readme_quickjs_sandbox, docs_architecture_import_export_pipeline, security_in_scope, readme_masking [INFERRED 0.85]
- **Connect, live stream, ack and close pattern** — _hallmark_preview_websocket_connect_disconnect_lifecycle, _hallmark_preview_websocket_message_stream, _hallmark_preview_socketio_emit_with_ack, _hallmark_preview_kafka_produce_record [INFERRED 0.85]
- **Preview tokenizers that port into src/lib/highlight.ts** — _hallmark_preview_grpc_json_line_tokenizer, _hallmark_preview_scripts_js_line_tokenizer, _hallmark_preview_graphql_gql_line_tokenizer [INFERRED 0.85]
- **Protocol request kinds sharing the method menu** — _hallmark_preview_index_method_menu, _hallmark_preview_grpc_grpc_request_line, _hallmark_preview_websocket_connect_disconnect_lifecycle, _hallmark_preview_graphql_graphql_request, _hallmark_preview_socketio_namespace_field, _hallmark_preview_kafka_kafka_request_line [INFERRED 0.85]
- **Settings dialog panes previewed (Network, Certificates, Shortcuts)** — _hallmark_preview_shortcuts_settings_dialog, _hallmark_preview_shortcuts_shortcuts_pane, _hallmark_preview_network, _hallmark_preview_certificates [INFERRED 0.85]
- **Request/response workflow shown in window illustration** — docs_assets_voidhttp_window_collections_sidebar, docs_assets_voidhttp_window_request_tabs, docs_assets_voidhttp_window_environment_selector, docs_assets_voidhttp_window_url_bar_variables, docs_assets_voidhttp_window_request_editor, docs_assets_voidhttp_window_response_viewer [INFERRED 0.85]
- **Docs feature icons (Lucide, ISC, #3d74ec stroke)** — docs_assets_icons_arrow_right_left_icon, docs_assets_icons_ban_icon, docs_assets_icons_check_icon, docs_assets_icons_circle_help_icon, docs_assets_icons_code_xml_icon, docs_assets_icons_database_icon, docs_assets_icons_download_icon, docs_assets_icons_feather_icon, docs_assets_icons_flask_conical_icon, docs_assets_icons_folder_tree_icon, docs_assets_icons_globe_icon, docs_assets_icons_hard_drive_icon, docs_assets_icons_history_icon, docs_assets_icons_keyboard_icon, docs_assets_icons_lightbulb_icon [INFERRED 0.95]

## Communities (187 total, 23 thin omitted)

### Community 0 - "certs.rs"
Cohesion: 0.05
Nodes (54): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), a_private_key_is_not_taken_for_a_ca(), added_cert_fits(), AddedCertVerifier, an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), CertConfig (+46 more)

### Community 1 - "openapi.ts"
Cohesion: 0.08
Nodes (39): parseDoc(), fixture(), detect(), fixture(), Build, buildAuth(), buildBody(), buildExamples() (+31 more)

### Community 2 - "MQTT Packet Codec"
Cohesion: 0.09
Nodes (35): Ack, broken_packets_are_errors(), connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect, TooLarge (+27 more)

### Community 3 - "openapiExport.ts"
Cohesion: 0.11
Nodes (31): Any, HarRow, Node, Workspace, addBody(), addExample(), addParams(), addResponses() (+23 more)

### Community 4 - "net.rs"
Cohesion: 0.07
Nodes (32): ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel(), lists_cover_subdomains() (+24 more)

### Community 5 - "ResponsePane.tsx"
Cohesion: 0.10
Nodes (51): GqlSubResponsePane(), EndRow(), GRPC_LABELS, GrpcResponsePane(), MessageList(), SaveExampleButton(), StatusLine(), Sub (+43 more)

### Community 6 - "KafkaResponse.tsx"
Cohesion: 0.09
Nodes (58): icoLg, AckRow(), ACKS, FAILED, keyText(), num(), RecordList(), RecordRow() (+50 more)

### Community 7 - "ImportModal.tsx"
Cohesion: 0.09
Nodes (44): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), fetchText(), FileTab() (+36 more)

### Community 8 - "lib.rs"
Cohesion: 0.14
Nodes (8): ABOUT, build(), CHECK_UPDATES, CLOSE_TAB, CLOSE_WINDOW, on_event(), run(), set_dev_dock_icon()

### Community 9 - "store.rs"
Cohesion: 0.18
Nodes (22): app_data_dir(), copy_atomic(), doc_path(), load_response(), load_state(), local_dir(), LOCAL_DOCS, migrate_to_vault() (+14 more)

### Community 10 - "Transfer/Shortcuts/Certs Previews"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 11 - "insomnia.ts"
Cohesion: 0.14
Nodes (35): blankOAuth2(), oauth2Of(), clearKeyFile(), dropFilePaths(), grantOf(), oauth2Of(), convertAuth(), convertBody() (+27 more)

### Community 12 - "Kafka Protocol Calls"
Cohesion: 0.05
Nodes (22): Cmd, Close, Pause, Produce, Refresh, Seek, DEFAULT_TIMEOUT, FETCH_BYTES (+14 more)

### Community 13 - "MqttPane.tsx"
Cohesion: 0.19
Nodes (19): NumField(), QosSeg(), AuthEditor(), MessageEditor(), MqttRequestPane(), Props, PropsEditor(), SchemeChip() (+11 more)

### Community 14 - "assert.ts"
Cohesion: 0.16
Nodes (25): assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual(), isAssertRule(), isAssertTarget() (+17 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.08
Nodes (69): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+61 more)

### Community 16 - "AboutModal.tsx"
Cohesion: 0.16
Nodes (15): AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson(), Status(), Tab, UpdatePanel() (+7 more)

### Community 17 - "SidebarTree.tsx"
Cohesion: 0.05
Nodes (60): CodeModal(), countLabel(), EnvMenu(), Bucket, bucketOf(), BUCKETS, Entry, FIRST_RUN_PICKS (+52 more)

### Community 18 - "Release Workflow"
Cohesion: 0.05
Nodes (40): outputs, runs-on, steps, GITHUB_TOKEN, TAURI_SIGNING_PRIVATE_KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD, jobs, create-release (+32 more)

### Community 19 - "auth.rs"
Cohesion: 0.07
Nodes (50): key_pem(), access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached (+42 more)

### Community 20 - "App Store Actions"
Cohesion: 0.03
Nodes (5): DropWhere, State, ExampleRef, SavedRef, ProjectMeta

### Community 21 - "mqtt.rs"
Cohesion: 0.10
Nodes (13): Cmd, Close, Publish, Subs, DEFAULT_TIMEOUT, Emit, MAX_IN, mqtt_close() (+5 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.08
Nodes (49): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+41 more)

### Community 23 - "vars.ts"
Cohesion: 0.13
Nodes (13): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName, Budget, dynamic(), FAKE (+5 more)

### Community 24 - "files.rs"
Cohesion: 0.13
Nodes (25): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+17 more)

### Community 25 - "store.ts"
Cohesion: 0.09
Nodes (34): zustand, SectionTab, capEnvironments(), capGrpcResult(), capRows(), Deps, emptyData(), GetState (+26 more)

### Community 26 - "WsResponse.tsx"
Cohesion: 0.18
Nodes (19): StatusLine(), FilterMenu(), useTicker(), AckWait(), closeLabel(), CloseRow(), EventFilter(), MessageList() (+11 more)

### Community 27 - "GqlSubResponse.tsx"
Cohesion: 0.16
Nodes (18): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), rowsOf() (+10 more)

### Community 28 - "README Icons & Prelude"
Cohesion: 0.06
Nodes (23): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours (+15 more)

### Community 29 - "Session"
Cohesion: 0.17
Nodes (9): ack_event(), End, Client, Lost, Server, Outgoing, Session, show() (+1 more)

### Community 30 - "GqlPane.tsx"
Cohesion: 0.18
Nodes (14): GqlQueryEditor(), Op, OperationPicker(), resolveForCheck(), via(), SchemaState(), SendButton(), subProtocol() (+6 more)

### Community 31 - "QuickOpen.tsx"
Cohesion: 0.05
Nodes (31): App(), AppStrip(), SIDEBAR_DEFAULT, stack(), useTheme(), useTypeTokens(), BuildTag(), DropImport() (+23 more)

### Community 32 - "inherit.ts"
Cohesion: 0.13
Nodes (28): InheritedAuth(), collectionLevel(), ENGINE_ONLY, findFolder(), flattenInherited(), folderLevel(), foldersTo(), headerOnly() (+20 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 34 - "grpc.rs"
Cohesion: 0.09
Nodes (9): CallGuard, grpc_cancel(), grpc_describe(), grpc_end(), grpc_invoke(), GrpcState, MAX_MESSAGE, Call (+1 more)

### Community 35 - "App Icon & Window SVGs"
Cohesion: 0.09
Nodes (28): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide arrow-right-left icon, Lucide ban icon, Lucide check icon, Lucide circle-help icon, Lucide code-xml icon, Lucide database icon (+20 more)

### Community 36 - "oauth.rs"
Cohesion: 0.08
Nodes (41): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), ClientAuth, Body (+33 more)

### Community 37 - "CertificatesPane.tsx"
Cohesion: 0.16
Nodes (27): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+19 more)

### Community 38 - "pmComplete.ts"
Cohesion: 0.12
Nodes (25): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+17 more)

### Community 39 - "hoppscotch.ts"
Cohesion: 0.13
Nodes (38): DEFAULT_CALLBACK, importBrunoJson(), authOf(), bodyFrom(), requestFrom(), rootFrom(), rowsOf(), settingsFrom() (+30 more)

### Community 40 - "pubsub.rs"
Cohesion: 0.10
Nodes (24): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+16 more)

### Community 41 - "mask.ts"
Cohesion: 0.13
Nodes (32): allRequests(), ExampleModal(), key(), statusName(), scrubNodes(), applyMasks(), COOKIE_ATTRS, COOKIE_FLAGS (+24 more)

### Community 42 - "resolve"
Cohesion: 0.11
Nodes (31): errorsOf(), GQL_CLOSE_NAMES, gqlSubDriver(), GqlSubProtocol, parseJson(), PreparedGqlSub, prepareGqlSub(), SUBPROTOCOL (+23 more)

### Community 43 - "ntlm.rs"
Cohesion: 0.14
Nodes (20): authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS, hmac_md5(), hmac_md5_rfc2202() (+12 more)

### Community 44 - "scrub.ts"
Cohesion: 0.18
Nodes (31): addressLike(), basicKept(), blankHarEnv(), blankKv(), blankSecretJson(), blankSecretKv(), blankSecretXml(), blankValues() (+23 more)

### Community 45 - "Cache Workflow"
Cohesion: 0.08
Nodes (24): jobs, macos, runs-on, steps, strategy, target, name, on (+16 more)

### Community 46 - "highlightLines"
Cohesion: 0.19
Nodes (18): MessageRow(), esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns() (+10 more)

### Community 47 - "Tauri Config"
Cohesion: 0.08
Nodes (24): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+16 more)

### Community 48 - "updater.ts"
Cohesion: 0.22
Nodes (11): ReleaseNotes(), Notes(), checkForUpdate(), hasPendingUpdate(), installUpdate(), message(), NOTE_PREFIX, noteLines() (+3 more)

### Community 49 - "native.ts"
Cohesion: 0.19
Nodes (25): blankAuth(), blankJwt(), fill(), importNative(), NATIVE_VERSION, num(), oneOf(), pairs() (+17 more)

### Community 50 - "pubsub/tests.rs"
Cohesion: 0.09
Nodes (16): jwt(), SaKey, b64url_decode(), google_errors_read_plainly(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back() (+8 more)

### Community 51 - "conn.rs"
Cohesion: 0.16
Nodes (6): Failure, hint_for(), Io, open(), Opts, T

### Community 52 - "Contributing Guide"
Cohesion: 0.10
Nodes (17): Graph Update Hooks (PostToolUse + post-commit), AI Agents Guidance (read AGENTS.md, run graphify update), Conventional Commits Policy, Contributing Guide, Principles, Architecture, Import and export, Network and TLS (+9 more)

### Community 53 - "Changelog Releases"
Cohesion: 0.10
Nodes (22): [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, [0.1.6] - 2026-11-16, Added, Added, Added, Changed (+14 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.11
Nodes (22): Actions Palette (Shift+Cmd+P), Added, Fixed, Quick Open (Cmd+P fuzzy search), [Unreleased], certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep) (+14 more)

### Community 55 - "run_call"
Cohesion: 0.13
Nodes (15): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), to_json() (+7 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.11
Nodes (18): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data?, <img src="docs/assets/icons/download.svg" width="24" height="24" align="top" alt="" /> Get it (+10 more)

### Community 57 - "Kafka/WS/SIO Previews"
Cohesion: 0.13
Nodes (19): Kafka Advertised Listener Error, Kafka Produce Record (key, partition, value), Preview Screen Switcher (data-screen), Kafka Topic Partition View, Socket.IO Emit with Ack, Engine.IO Handshake View, Socket.IO Event Name Filter, Socket.IO Namespace connect_error (+11 more)

### Community 58 - "schema.rs"
Cohesion: 0.17
Nodes (13): connect(), parse_address(), cached_pool(), compile_protos(), load_pool(), reflect_impl!, pool_key(), reflect() (+5 more)

### Community 59 - "Lucide README Icons"
Cohesion: 0.12
Nodes (18): Lucide Icon Set (ISC license, stroke #3d74ec, 24x24), Map Icon (folded map, README 'Where things live' project layout), Messages-Square Icon (two speech bubbles, README Socket.IO section), Network Icon (hierarchy of three nodes, README gRPC section), Package Icon (3D box, README Import and export section), Palette Icon (paint palette, README Make it yours theming section), Paperclip Icon (attachment clip, README License keep LICENSE/NOTICE), Plug-Zap Icon (plug with lightning bolt, README WebSocket section) (+10 more)

### Community 60 - "Session"
Cohesion: 0.16
Nodes (5): Fail, run(), Session, PubsubRequest, topic_path()

### Community 61 - "curl.ts"
Cohesion: 0.14
Nodes (18): ANSI, decodeForm(), formFlag(), LONG_VALUE, looksForm(), looksJson(), parseCurl(), ParsedCurl (+10 more)

### Community 62 - "children"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 64 - "0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)"
Cohesion: 0.17
Nodes (14): 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License), Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), GraphQL Support, HTTP Requests (methods, auth, bodies, responses), Import and Export Formats (voidHTTP, Postman, OpenAPI, HAR, cURL/grpcurl), Large Response Guard (512 KB highlight, 4 MB truncate), Apache 2.0 + Commons Clause License, Moonbase Demo API (docs/examples/moonbase-api.yaml) (+6 more)

### Community 65 - "script.rs"
Cohesion: 0.10
Nodes (33): app_globals_are_read_last(), async_tests_settle(), chai_edges(), console_is_capped(), endless_loop_is_stopped(), endless_promise_jobs_are_stopped(), errors_carry_the_line(), fail() (+25 more)

### Community 66 - "Bug Report Template"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 67 - "Feature Request Template"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 68 - "types.ts"
Cohesion: 0.08
Nodes (43): when(), canCompare(), Comparable(), ComparePicker(), CompareView(), DiffRows(), HeadCell(), Line() (+35 more)

### Community 69 - "ResponseBody.tsx"
Cohesion: 0.05
Nodes (62): Cell(), keyOf(), Marked(), NestedArray(), ObjectRows(), paths, Sort, SubRows() (+54 more)

### Community 70 - "meta"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 71 - "KafkaEvent"
Cohesion: 0.11
Nodes (21): Broker, Cluster, Header, KafkaEvent, Close, Connected, Failed, Message (+13 more)

### Community 72 - "PR Checklist"
Cohesion: 0.17
Nodes (12): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+4 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.17
Nodes (12): GraphQL Line Tokenizer, Copy as grpcurl, gRPC Request Message Editor (Fill example), gRPC Request Line, gRPC Response Status, Metadata and Trailers, JSON Line Tokenizer (preview script), voidHTTP gRPC Preview, RPC Method Picker (Service/Method + Unary/Stream tag) (+4 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 75 - "timed"
Cohesion: 0.29
Nodes (17): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+9 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.22
Nodes (10): GraphQL Errors Panel, GraphQL Request (HTTP POST), GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+2 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.22
Nodes (9): Address Bar Token Highlighter, App Shell (title strip, rail, sidebar, work area), Request Body Mode Editor, Collections Sidebar Tree, Compact Density Mode, Environment Menu, Stacked / Side-by-side Layout Toggle, voidHTTP Base Restyle Preview (+1 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.31
Nodes (10): Lucide Icon Sprite (v0.460.0), voidHTTP Scripts Preview, pm Scripting API (Postman-compatible), Post-response Script, Pre-request Script, Pre-request Script Failure State, Preview Screen Switcher (data-screen), Script Console (+2 more)

### Community 79 - "Inherit.tsx"
Cohesion: 0.23
Nodes (11): InheritedHeaders(), LevelLink(), LevelStep(), ScriptOrder(), InheritPane(), Section, GRPC_TEXT, SCRIPT_TEXT (+3 more)

### Community 80 - "createSessions"
Cohesion: 0.11
Nodes (29): b64(), connectKafka(), isKafka(), kafkaClose(), KafkaFailure, kafkaPause(), kafkaProduce(), kafkaRefresh() (+21 more)

### Community 81 - "Collection"
Cohesion: 0.13
Nodes (18): Ctx, ImportPlan, ExportInput, ExportResult, ExportView, KINDS, leftLabel(), Prepared (+10 more)

### Community 83 - "ReflectError"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 84 - "model.ts"
Cohesion: 0.11
Nodes (37): settingsOf(), tidyInherited(), findNode(), insertNode(), mapTree(), pathTo(), placeNode(), removeFromTree() (+29 more)

### Community 85 - "status.rs"
Cohesion: 0.23
Nodes (6): decode_details(), EmbeddedFile, error_details_pool(), ERROR_DETAILS_PROTO, RpcStatus, error_details_decode()

### Community 86 - "sio.rs"
Cohesion: 0.07
Nodes (42): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, collect(), CONNECT (+34 more)

### Community 87 - "Kafka Preview"
Cohesion: 0.47
Nodes (5): Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth

### Community 88 - "Issue Template Config"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 89 - "Tauri Capabilities"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 90 - "App Icon 128 & 150"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 91 - "PR Template"
Cohesion: 0.40
Nodes (4): Checklist, How I tested it, Screenshots, What and why

### Community 92 - "environments"
Cohesion: 0.22
Nodes (10): baseUrl, token, user, environments, data, meta, name, subEnvironments (+2 more)

### Community 93 - "aws.rs"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 94 - "types.ts"
Cohesion: 0.05
Nodes (64): yaml, Found, example(), fixture(), req(), tab(), brunoFormat, FOLDER_FILES (+56 more)

### Community 95 - "TODO"
Cohesion: 0.17
Nodes (11): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Outside the desktop app, Protocols, Responses (+3 more)

### Community 96 - "Icon 310"
Cohesion: 0.67
Nodes (4): Square310x310Logo (voidHTTP App Icon, 310x310), Void Slash Emblem (concentric dark-blue void rings crossed by white slash), voidHTTP Brand Identity (blue gradient rounded-square app tile), Windows Store Square310x310 Tile Asset (Tauri bundle icon)

### Community 99 - "Icon 128@2x"
Cohesion: 0.67
Nodes (3): voidHTTP App Icon (128x128@2x), Blue Gradient Rounded-Square Icon Container (macOS-style squircle, soft edges), Void / Empty-Set Slash Motif (concentric dark vortex crossed by white diagonal bar)

### Community 100 - "Icon Master PNG"
Cohesion: 0.67
Nodes (3): voidHTTP App Icon (icon.png), Soft-Edge Blue Gradient Brand Style, Void / Null Glyph Motif

### Community 101 - "Icon 107"
Cohesion: 0.67
Nodes (3): Square107x107Logo (voidHTTP app icon, 107x107), voidHTTP Void Symbol Logo Mark, Windows Store Square Tile Asset

### Community 102 - "Icon 142"
Cohesion: 1.00
Nodes (3): voidHTTP App Icon (Square142x142Logo, Windows Store tile), Brand Style: blue gradient rounded-square tile (soft edges), Void Slash Logo Motif (white diagonal slash over concentric blue circles, empty-set/null symbol)

### Community 103 - "Icon 284"
Cohesion: 0.67
Nodes (3): voidHTTP App Icon (Square284x284Logo), Void Slash Brand Mark (concentric void rings crossed by slash), Windows Store Square284x284 Logo Asset

### Community 104 - "Icon 30"
Cohesion: 0.67
Nodes (3): Square30x30Logo (voidHTTP Windows tile icon, 30x30), Tauri-generated Windows Store (appx) square logo icon set, voidHTTP brand mark: white slashed-circle (empty-set/void) glyph on blue rounded square

### Community 105 - "Icon 44"
Cohesion: 0.67
Nodes (3): Square44x44Logo.png (Windows Store tile icon), Tauri Windows/UWP App Icon Set, voidHTTP Brand Mark (blue rounded square with white void/slash glyph)

### Community 106 - "Icon 71"
Cohesion: 0.67
Nodes (3): Square71x71Logo (voidHTTP app icon, 71x71), voidHTTP logo mark: white slashed circle (empty-set / void symbol) on blue rounded square, Windows Store / UWP square tile asset (Tauri bundle icon set)

### Community 107 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, lucide-react@^1.88.0, react@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2 (+6 more)

### Community 111 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 112 - "bruno.ts"
Cohesion: 0.08
Nodes (46): awsOf(), brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems(), convertRequest(), importBrunoFolder() (+38 more)

### Community 113 - "src/auth.rs"
Cohesion: 0.10
Nodes (17): AwsIn, Header, Query, challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), h(), pick() (+9 more)

### Community 125 - "Link"
Cohesion: 0.11
Nodes (14): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), Failure, hint_for(), Io (+6 more)

### Community 126 - "sessions.ts"
Cohesion: 0.07
Nodes (34): @tauri-apps/api, Row, GqlSubDriver, KafkaEvent, MqttEvent, PubsubEvent, connectSio(), isSio() (+26 more)

### Community 127 - "ExportModal.tsx"
Cohesion: 0.15
Nodes (21): Envs, ExportModal(), RichText(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile(), pickSavePath() (+13 more)

### Community 128 - "ci.yml"
Cohesion: 0.07
Nodes (28): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+20 more)

### Community 129 - "protocols.ts"
Cohesion: 0.09
Nodes (27): ParsedGrpcurl, PreparedKafka, PreparedMqtt, GrpcDef, GrpcEnd, GrpcMessage, KafkaBroker, KafkaCluster (+19 more)

### Community 130 - "script.ts"
Cohesion: 0.13
Nodes (24): ChainedScript, applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptContext, ScriptOutput, SNIPPETS (+16 more)

### Community 131 - "codegen.test.ts"
Cohesion: 0.13
Nodes (13): CODE_LANGS, CodeLang, aws, binary, digest, formPost, gen(), jsonPost (+5 more)

### Community 132 - "themes.ts"
Cohesion: 0.16
Nodes (23): Hit(), PICKS, SchemeDots(), SchemeRow(), alpha(), BUILTIN, BuiltinId, contrast() (+15 more)

### Community 133 - "brunoExport.ts"
Cohesion: 0.19
Nodes (22): BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+14 more)

### Community 134 - "UpdatesPane.tsx"
Cohesion: 0.19
Nodes (12): DEV_BUILD, DevBuild, DevPane(), Pipeline(), SettingsRows(), skip, Step, StepKind (+4 more)

### Community 135 - "values.rs"
Cohesion: 0.20
Nodes (17): pubsub_list(), durations_and_times(), subscription_delivery_kinds(), temp_names_are_short_and_ours(), ListItem, attributes_of(), data_of(), dead_letter_of() (+9 more)

### Community 136 - "Packet"
Cohesion: 0.23
Nodes (18): every_packet_round_trips(), Packet, Auth, ConnAck, Connect, Disconnect, PingReq, PingResp (+10 more)

### Community 137 - "codegen.ts"
Cohesion: 0.17
Nodes (24): authNote(), fetchJs(), generateCode(), goCode(), goStr(), header(), headersOf(), httpie() (+16 more)

### Community 138 - "grpc.ts"
Cohesion: 0.09
Nodes (24): clientStreams(), emit(), findMethod(), grpcCancel(), grpcEndSending(), GrpcEvent, grpcSend(), GRPCURL_VALUE (+16 more)

### Community 139 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 140 - "collection"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 141 - "package.json"
Cohesion: 0.09
Nodes (26): devDependencies, @biomejs/biome@2.6.10, esbuild@0.28.2, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2 (+18 more)

### Community 142 - "useStore"
Cohesion: 0.06
Nodes (81): GqlSubSettings(), GrpcRequestPane(), MessageEditor(), MethodPicker(), Props, SchemaEditor(), Section, time() (+73 more)

### Community 143 - "Modals.tsx"
Cohesion: 0.13
Nodes (25): ProjectCard(), GROUP_OF, IconPicker(), Mark, matches(), nice(), Modals(), MoveModal() (+17 more)

### Community 144 - "pubsub.ts"
Cohesion: 0.09
Nodes (34): clock(), Group, listArgs(), listError(), ListPicker(), Loaded, ProjectPicker(), SubscriptionPicker() (+26 more)

### Community 145 - "authentication"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 146 - "storeSelectors.test.ts"
Cohesion: 0.17
Nodes (6): distinct, tag, versions, FRESH, sources(), SRC

### Community 147 - "headers"
Cohesion: 0.67
Nodes (4): headers, headers, name, value

### Community 148 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, scripts, afterResponse, preRequest

### Community 149 - "DynamicCodec"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 150 - "opts.rs"
Cohesion: 0.14
Nodes (3): Opts, random_u16(), Target

### Community 151 - "Session"
Cohesion: 0.28
Nodes (3): Conn, Leader, Session

### Community 153 - "jwt.rs"
Cohesion: 0.19
Nodes (16): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, object() (+8 more)

### Community 154 - "CodeArea.tsx"
Cohesion: 0.06
Nodes (59): charWidth(), charWidths, CodeArea(), Props, CompleteMenu(), EDGE, GAP, LIST_MAX (+51 more)

### Community 155 - "bodyfile.rs"
Cohesion: 0.24
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 156 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 157 - "ws.rs"
Cohesion: 0.07
Nodes (31): Kv, SioRequest, bad_header_is_an_error(), build_request(), Cmd, Close, Send, echo_and_close() (+23 more)

### Community 158 - "Conns"
Cohesion: 0.33
Nodes (4): C, ConnGuard, Conns, Conns<C>

### Community 159 - "react"
Cohesion: 0.09
Nodes (31): react, @tauri-apps/plugin-dialog, ico, Props, Row, NetworkPane(), Select(), CODE_SIZES (+23 more)

### Community 160 - "send.test.ts"
Cohesion: 0.13
Nodes (15): inputOf(), engine(), fixture(), kv(), output(), scriptsRun(), sent(), socketEngine() (+7 more)

### Community 161 - "timing.rs"
Cohesion: 0.09
Nodes (12): body_end(), connect_end(), Connect<S>, connect_start(), dns_end(), dns_start(), headers(), mark() (+4 more)

### Community 162 - "Timing.tsx"
Cohesion: 0.19
Nodes (16): before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), failMessage(), HINT (+8 more)

### Community 163 - "GqlSchemaDocs.tsx"
Cohesion: 0.10
Nodes (39): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+31 more)

### Community 164 - "saveResponse.ts"
Cohesion: 0.33
Nodes (7): clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 165 - "AssertEditor.tsx"
Cohesion: 0.26
Nodes (10): AssertEditor(), START, hasPath(), newAssertion(), RULES, TARGETS, TYPES, unitOf() (+2 more)

### Community 166 - "PhaseName"
Cohesion: 0.25
Nodes (8): Phase, PhaseName, Dns, Download, Tcp, Tls, Wait, Timing

### Community 167 - "BinaryBody.tsx"
Cohesion: 0.20
Nodes (14): BinaryBody(), dirOf(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, tilde() (+6 more)

### Community 168 - "send.ts"
Cohesion: 0.09
Nodes (32): gqlAsHttp(), cancel(), send(), SendError, withInherited(), BROKER, isSession(), isStreaming() (+24 more)

### Community 169 - "brunoAssert.ts"
Cohesion: 0.26
Nodes (11): normalPath(), pathAsJs(), assertFromBruno(), assertSubject(), assertToBruno(), assertToPmTest(), assertValue(), BRU_RULE (+3 more)

### Community 170 - ".produce"
Cohesion: 0.11
Nodes (16): FetchJob, parse_brokers(), ack_event(), chrono_now_ms(), murmur2(), produce_error(), record_event(), show() (+8 more)

### Community 171 - "main.tsx"
Cohesion: 0.38
Nodes (4): react-dom@^19.3.1, react-dom, ghost(), installModalExit()

### Community 172 - "grpc/types.rs"
Cohesion: 0.21
Nodes (12): GrpcEvent, End, Headers, Message, InvokeRequest, MethodInfo, SchemaInfo, SchemaSource (+4 more)

### Community 175 - "PubsubEvent"
Cohesion: 0.16
Nodes (13): DeadLetter, Info, Publish, PubsubEvent, Close, Connected, Failed, Message (+5 more)

### Community 176 - "UpdateChip"
Cohesion: 0.43
Nodes (3): UpdateChip(), UpdateState, Updates

### Community 182 - "send_once"
Cohesion: 0.17
Nodes (11): build_multipart(), ClientOpts, drain(), execute(), mime_of(), read_body_file(), send_once(), Hop (+3 more)

### Community 184 - "Value"
Cohesion: 0.48
Nodes (3): example(), scalar_example(), well_known_example()

### Community 185 - "RequestBody"
Cohesion: 0.22
Nodes (9): FieldKind, File, Text, MultipartField, RequestBody, File, FormUrlEncoded, Multipart (+1 more)

### Community 186 - "Trace"
Cohesion: 0.20
Nodes (10): urls(), fresh_tls_connection(), ms(), plain_http_is_all_tcp(), reused_connection_has_only_the_exchange(), run(), t(), timeout_in_tls_leaves_tls_open() (+2 more)

### Community 190 - "model.ts"
Cohesion: 0.10
Nodes (35): jwtUsesSecret(), exampleFrom(), scriptsOf(), descriptionOf(), ImportTally, jwtAlgOf(), loopbackCallback(), convertAuth() (+27 more)

### Community 205 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 217 - "HttpState"
Cohesion: 0.09
Nodes (20): body_encoding_round_trips(), BodyEncoding, Base64, Utf8, cancel_request(), ClientKey, form_pairs_are_encoded(), HttpRequest (+12 more)

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **216 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `ConnGuard<'_, C>`, `voidhttp`, `T` (+211 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1238 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `themes.ts`, `ResponsePane.tsx`, `KafkaResponse.tsx`, `ImportModal.tsx`, `UpdatesPane.tsx`, `grpc.ts`, `package.json`, `useStore`, `Modals.tsx`, `AboutModal.tsx`, `SidebarTree.tsx`, `MqttPane.tsx`, `pubsub.ts`, `lib/auth.ts`, `store.ts`, `CodeArea.tsx`, `GqlSubResponse.tsx`, `WsResponse.tsx`, `GqlPane.tsx`, `QuickOpen.tsx`, `Timing.tsx`, `GqlSchemaDocs.tsx`, `AssertEditor.tsx`, `CertificatesPane.tsx`, `BinaryBody.tsx`, `mask.ts`, `main.tsx`, `updater.ts`, `types.ts`, `ResponseBody.tsx`, `Inherit.tsx`, `dependencies`, `ExportModal.tsx`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `ConnGuard<'_, C>` to the rest of the system?**
  _216 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `certs.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.05218365061590145 - nodes in this community are weakly interconnected._
- **Why does `prepare()` connect `resolve` to `GqlSchemaDocs.tsx`, `ImportModal.tsx`, `send.ts`, `Contributing Guide`, `store.ts`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07585568917668825 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `Contributing Guide` to `resolve`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._