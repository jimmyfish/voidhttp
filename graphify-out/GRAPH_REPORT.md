# Graph Report - voidHTTP  (2026-12-02)

## Corpus Check
- 218 files · ~535,607 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 128 file(s) not represented in the graph (top: .css 104, .bru 13, (none) 7)
- WARNING: 128 of 442 files seen (29%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 4304 nodes · 12066 edges · 207 communities (159 shown, 48 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 330 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c56376ab`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- certs.rs
- openapi.ts
- MQTT Packet Codec
- vars.ts
- net.rs
- sio.rs
- store/tabs.ts
- GrpcPane.tsx
- formats/common.ts
- Transfer/Shortcuts/Certs Previews
- AboutModal.tsx
- Kafka Protocol Calls
- PubsubPane.tsx
- formats/common.ts
- mqtt/tests.rs
- model.ts
- Sidebar.tsx
- Release Workflow
- auth.rs
- App Store Actions
- mqtt.rs
- openapiExport.ts
- store.ts
- files.rs
- load_identity
- insomnia.ts
- ResponsePane.tsx
- README Icons & Prelude
- SioPane.tsx
- GqlSubResponse.tsx
- src/auth.rs
- script.ts
- About & Build Previews
- gRPC Metadata & Reflection
- App Icon & Window SVGs
- oauth.rs
- CertificatesPane.tsx
- useStore
- SioEvent
- pubsub.rs
- scrub.ts
- Conns
- inherit.ts
- KafkaEvent
- Cache Workflow
- uid
- Tauri Config
- insomnia.ts
- ws.rs
- pubsub/tests.rs
- Kafka Metadata & SASL
- Agent & Contribution Docs
- Changelog Releases
- Quick Open Features Docs
- gRPC Dynamic Calls
- Code of Conduct & Security
- Kafka/WS/SIO Previews
- gRPC Proto Compile
- Lucide README Icons
- Session
- dependencies
- children
- TypeScript Config
- Feature Docs (README)
- script.rs
- Bug Report Template
- Feature Request Template
- ResponseDiff.tsx
- Error
- meta
- Kafka Commands
- PR Checklist
- gRPC Previews
- Enforcement Ladder
- types.ts
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- fake.ts
- JsonTable.tsx
- GqlPane.tsx
- Repo Doc Files
- gRPC Errors
- Cmd
- EmbeddedFile
- run_over
- Kafka Preview
- Issue Template Config
- Tauri Capabilities
- App Icon 128 & 150
- PR Template
- environments
- assert.ts
- store.rs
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
- timing.rs
- Apidog Reference
- History & Masking Docs
- WsResponse.tsx
- KafkaResponse.tsx
- aws.rs
- Icon 32
- Icon 64
- Icon 89
- Store Logo
- WS Conn Guard
- App Icon SVG
- Cargo Crate
- Themes & Fonts Docs
- Wishlist
- SettingsModal.tsx
- RequestDef
- MessageDescriptor
- BinaryBody.tsx
- Home.tsx
- sessions.ts
- .produce
- bruno.ts
- ntlm.rs
- Timing.tsx
- Parser
- http.rs
- http.ts
- HttpState
- http.rs
- collection
- package.json
- lib.rs
- GrpcResponse.tsx
- TimedSessions
- authentication
- headers
- scripts
- brunoExport.ts
- saveResponse.ts
- GrpcResponse.tsx
- <img src="docs/assets/icons/sparkles.svg" width="24" height="24" align="top" alt="" /> What it does
- lib/auth.ts
- GrpcState
- run
- Modals
- send.ts
- exporters.ts
- AuthEditor.tsx
- UpdatesPane.tsx
- MqttPane.tsx
- themes.ts
- workspace.ts
- digest.rs
- pmComplete.ts
- PubsubEvent
- Grant
- jsonpath.ts
- DescriptorPool
- serialize
- scripts
- Refs
- Apidog Visual Reference
- brunoAssert.ts
- VariablesModal.tsx
- postman.ts
- Connect<S>
- serialize
- PhaseName
- varsFormat.ts
- CertificateDer
- main.tsx

## God Nodes (most connected - your core abstractions)
1. `useStore` - 147 edges
2. `State` - 100 edges
3. `react` - 75 edges
4. `uid()` - 70 edges
5. `createSessions()` - 67 edges
6. `RequestPane()` - 61 edges
7. `ico` - 55 edges
8. `resolve()` - 50 edges
9. `RequestDef` - 45 edges
10. `kv()` - 45 edges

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
- 2-file cycle: `src-tauri/src/pubsub.rs -> src-tauri/src/pubsub/auth.rs -> src-tauri/src/pubsub.rs`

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

## Communities (207 total, 48 thin omitted)

### Community 0 - "certs.rs"
Cohesion: 0.07
Nodes (37): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), a_private_key_is_not_taken_for_a_ca(), an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), CertConfig, certs_configure(), CERTS (+29 more)

### Community 1 - "openapi.ts"
Cohesion: 0.10
Nodes (33): Any, HarRow, Node, Workspace, Build, buildAuth(), buildBody(), buildExamples() (+25 more)

### Community 2 - "MQTT Packet Codec"
Cohesion: 0.07
Nodes (54): Ack, broken_packets_are_errors(), ConnAck, connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect (+46 more)

### Community 3 - "vars.ts"
Cohesion: 0.19
Nodes (13): BODY_MODES, gqlFromJson(), APP_GLOBALS_ID, Budget, DYNAMIC, dynamic(), FAKE, fakeReady() (+5 more)

### Community 4 - "net.rs"
Cohesion: 0.07
Nodes (33): read_request_line(), ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel() (+25 more)

### Community 5 - "sio.rs"
Cohesion: 0.11
Nodes (25): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, CONNECT, CONNECT_ERROR (+17 more)

### Community 6 - "store/tabs.ts"
Cohesion: 0.11
Nodes (28): findFolder(), settingsOf(), tidyInherited(), insertNode(), mapTree(), patchSettingsTab(), stopInflight(), mapExamples() (+20 more)

### Community 7 - "GrpcPane.tsx"
Cohesion: 0.08
Nodes (32): GrpcRequestPane(), MethodPicker(), Props, SchemaEditor(), Section, time(), clientStreams(), defaultGrpc() (+24 more)

### Community 9 - "formats/common.ts"
Cohesion: 0.10
Nodes (41): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), fetchText(), FileTab() (+33 more)

### Community 10 - "Transfer/Shortcuts/Certs Previews"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 11 - "AboutModal.tsx"
Cohesion: 0.09
Nodes (31): DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson(), Status() (+23 more)

### Community 12 - "Kafka Protocol Calls"
Cohesion: 0.05
Nodes (11): broker_lists(), DEFAULT_TIMEOUT, FETCH_BYTES, FETCH_WAIT_MS, Io, MAX_FAILS, MAX_FRAME, parse_brokers() (+3 more)

### Community 13 - "PubsubPane.tsx"
Cohesion: 0.09
Nodes (40): AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker(), Loaded, ProjectPicker() (+32 more)

### Community 14 - "formats/common.ts"
Cohesion: 0.07
Nodes (31): JWT_ALGS, brunoFormat, commandsFormat, Analysis, capEnvironments(), capGrpcResult(), capRequest(), capRows() (+23 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.10
Nodes (55): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+47 more)

### Community 16 - "model.ts"
Cohesion: 0.09
Nodes (32): mergeQuery(), SavedResponse, requestsOf(), exportHar(), harBody(), HarFile, harHeaders(), HarOptions (+24 more)

### Community 17 - "Sidebar.tsx"
Cohesion: 0.08
Nodes (31): RenameField(), CollectionView(), containerIds(), DragCtx, DragItem, Drop, dropTarget(), ExampleRow() (+23 more)

### Community 18 - "Release Workflow"
Cohesion: 0.05
Nodes (40): outputs, runs-on, steps, GITHUB_TOKEN, TAURI_SIGNING_PRIVATE_KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD, jobs, create-release (+32 more)

### Community 19 - "auth.rs"
Cohesion: 0.07
Nodes (48): access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached, Creds (+40 more)

### Community 20 - "App Store Actions"
Cohesion: 0.03
Nodes (7): DropWhere, State, OAuth2Auth, OAuth2Token, ExampleRef, SavedRef, ProjectMeta

### Community 21 - "mqtt.rs"
Cohesion: 0.07
Nodes (39): ack_event(), Cmd, Close, Publish, Subs, ConnInfo, DEFAULT_TIMEOUT, Emit (+31 more)

### Community 22 - "openapiExport.ts"
Cohesion: 0.14
Nodes (26): yaml, addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi() (+18 more)

### Community 23 - "store.ts"
Cohesion: 0.03
Nodes (58): react, @tauri-apps/plugin-dialog, START, CodeModal(), countLabel(), EnvMenu(), ico, icoLg (+50 more)

### Community 24 - "files.rs"
Cohesion: 0.13
Nodes (25): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+17 more)

### Community 25 - "load_identity"
Cohesion: 0.18
Nodes (14): Certs, certs_has_passphrase(), certs_inspect_client(), client_id_for(), client_label(), ClientCert, current(), entry() (+6 more)

### Community 26 - "insomnia.ts"
Cohesion: 0.11
Nodes (39): convertAuth(), convertBody(), convertNodes(), convertRequest(), dataVars(), envData(), exportInsomnia(), fromNunjucks() (+31 more)

### Community 27 - "ResponsePane.tsx"
Cohesion: 0.20
Nodes (22): KafkaResponsePane(), MqttResponsePane(), PubsubResponsePane(), HTTP_LABELS, HttpResponsePane(), ResponsePane(), GRPC_CODES, RunBanner() (+14 more)

### Community 28 - "README Icons & Prelude"
Cohesion: 0.10
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 29 - "SioPane.tsx"
Cohesion: 0.08
Nodes (49): renameTab(), TitleName(), AuthEditor(), KafkaRequestPane(), Props, Section, SettingsEditor(), MethodMenu() (+41 more)

### Community 30 - "GqlSubResponse.tsx"
Cohesion: 0.11
Nodes (33): closeLabel(), EndRow(), EventList(), EventRow(), GqlSubResponsePane(), InitFailed(), maskedPayload(), openSection() (+25 more)

### Community 31 - "src/auth.rs"
Cohesion: 0.11
Nodes (8): AwsIn, Header, Query, challenge_params_read_quoted_and_bare_values(), EngineAuth, Awsv4, Digest, Ntlm

### Community 32 - "script.ts"
Cohesion: 0.13
Nodes (20): ChainedScript, applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptContext, ScriptOutput, SNIPPETS (+12 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 34 - "gRPC Metadata & Reflection"
Cohesion: 0.09
Nodes (13): address_gets_scheme_and_port(), ERROR_DETAILS_PROTO, example(), reflect_impl!, MAX_MESSAGE, MethodInfo, parse_address(), RpcStatus (+5 more)

### Community 35 - "App Icon & Window SVGs"
Cohesion: 0.09
Nodes (28): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide arrow-right-left icon, Lucide ban icon, Lucide check icon, Lucide circle-help icon, Lucide code-xml icon, Lucide database icon (+20 more)

### Community 36 - "oauth.rs"
Cohesion: 0.10
Nodes (34): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), ClientAuth, Body (+26 more)

### Community 37 - "CertificatesPane.tsx"
Cohesion: 0.13
Nodes (25): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+17 more)

### Community 38 - "useStore"
Cohesion: 0.09
Nodes (42): @tauri-apps/api, App(), AppStrip(), SIDEBAR_DEFAULT, stack(), useTheme(), useTypeTokens(), BuildTag() (+34 more)

### Community 39 - "SioEvent"
Cohesion: 0.12
Nodes (17): collect(), endpoint(), endpoints(), join_emit_ack_disconnect(), live_server(), run(), sio_connect(), SioEvent (+9 more)

### Community 40 - "pubsub.rs"
Cohesion: 0.09
Nodes (35): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+27 more)

### Community 41 - "scrub.ts"
Cohesion: 0.09
Nodes (60): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+52 more)

### Community 42 - "Conns"
Cohesion: 0.29
Nodes (3): ConnGuard, Conns, Conns<C>

### Community 43 - "inherit.ts"
Cohesion: 0.11
Nodes (29): assertionsAsScript(), collectionLevel(), ENGINE_ONLY, flattenInherited(), folderLevel(), foldersTo(), headerOnly(), InheritedHeader (+21 more)

### Community 44 - "KafkaEvent"
Cohesion: 0.11
Nodes (19): Header, kafka_connect(), KafkaEvent, Close, Connected, Failed, Message, Notice (+11 more)

### Community 45 - "Cache Workflow"
Cohesion: 0.08
Nodes (24): jobs, macos, runs-on, steps, strategy, target, name, on (+16 more)

### Community 46 - "uid"
Cohesion: 0.15
Nodes (25): fill(), importNative(), NATIVE_VERSION, num(), oneOf(), pairs(), rows(), sane() (+17 more)

### Community 47 - "Tauri Config"
Cohesion: 0.08
Nodes (24): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+16 more)

### Community 48 - "insomnia.ts"
Cohesion: 0.17
Nodes (34): blankJwt(), importBrunoJson(), authOf(), bodyFrom(), requestFrom(), rootFrom(), rowsOf(), settingsFrom() (+26 more)

### Community 49 - "ws.rs"
Cohesion: 0.08
Nodes (19): current(), bad_header_is_an_error(), build_request(), CLOSE_GRACE, echo_and_close(), Handshake, handshake_headers_are_kept_and_extras_added(), header_list() (+11 more)

### Community 50 - "pubsub/tests.rs"
Cohesion: 0.09
Nodes (17): jwt(), SaKey, sub_path(), temp_name(), b64url_decode(), inspect_reads_a_key_file_without_going_online(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key() (+9 more)

### Community 51 - "Kafka Metadata & SASL"
Cohesion: 0.21
Nodes (10): Broker, Cluster, Conn, Failure, hint_for(), Leader, open(), Opts (+2 more)

### Community 52 - "Agent & Contribution Docs"
Cohesion: 0.10
Nodes (17): Graph Update Hooks (PostToolUse + post-commit), AI Agents Guidance (read AGENTS.md, run graphify update), Conventional Commits Policy, Contributing Guide, Principles, Architecture, Import and export, Network and TLS (+9 more)

### Community 53 - "Changelog Releases"
Cohesion: 0.08
Nodes (28): [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, [0.1.6] - 2026-11-16, Actions Palette (Shift+Cmd+P), Added, Added, Added (+20 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.16
Nodes (16): certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff), net.rs (DNS / DoH via hickory, SOCKS5/HTTP proxy, net_test), sio.rs Engine (Engine.IO / Socket.IO on ws.rs) (+8 more)

### Community 55 - "gRPC Dynamic Calls"
Cohesion: 0.15
Nodes (13): apply_metadata(), Call, connect(), emit_message(), GrpcEvent, End, Headers, Message (+5 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.11
Nodes (18): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data?, <img src="docs/assets/icons/download.svg" width="24" height="24" align="top" alt="" /> Get it (+10 more)

### Community 57 - "Kafka/WS/SIO Previews"
Cohesion: 0.13
Nodes (19): Kafka Advertised Listener Error, Kafka Produce Record (key, partition, value), Preview Screen Switcher (data-screen), Kafka Topic Partition View, Socket.IO Emit with Ack, Engine.IO Handshake View, Socket.IO Event Name Filter, Socket.IO Namespace connect_error (+11 more)

### Community 58 - "gRPC Proto Compile"
Cohesion: 0.40
Nodes (10): cached_pool(), grpc_describe(), InvokeRequest, load_pool(), pool_key(), reflect(), SchemaSource, Protos (+2 more)

### Community 59 - "Lucide README Icons"
Cohesion: 0.12
Nodes (18): Lucide Icon Set (ISC license, stroke #3d74ec, 24x24), Map Icon (folded map, README 'Where things live' project layout), Messages-Square Icon (two speech bubbles, README Socket.IO section), Network Icon (hierarchy of three nodes, README gRPC section), Package Icon (3D box, README Import and export section), Palette Icon (paint palette, README Make it yours theming section), Paperclip Icon (attachment clip, README License keep LICENSE/NOTICE), Plug-Zap Icon (plug with lightning bolt, README WebSocket section) (+10 more)

### Community 60 - "Session"
Cohesion: 0.15
Nodes (17): Api, ApiErr, attributes_of(), data_of(), dead_letter_of(), delivery(), Emit, Fail (+9 more)

### Community 61 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, lucide-react@^1.75.0, react@^18.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2, yaml@2.6.1 (+5 more)

### Community 62 - "children"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 64 - "Feature Docs (README)"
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

### Community 68 - "ResponseDiff.tsx"
Cohesion: 0.11
Nodes (39): when(), canCompare(), Comparable(), CompareButton(), ComparePicker(), CompareView(), DiffRows(), HeadCell() (+31 more)

### Community 69 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 70 - "meta"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 71 - "Kafka Commands"
Cohesion: 0.35
Nodes (10): Pause, Produce, Seek, kafka_close(), kafka_pause(), kafka_produce(), kafka_refresh(), kafka_seek() (+2 more)

### Community 72 - "PR Checklist"
Cohesion: 0.17
Nodes (12): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+4 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.17
Nodes (12): GraphQL Line Tokenizer, Copy as grpcurl, gRPC Request Message Editor (Fill example), gRPC Request Line, gRPC Response Status, Metadata and Trailers, JSON Line Tokenizer (preview script), voidHTTP gRPC Preview, RPC Method Picker (Service/Method + Unary/Stream tag) (+4 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 75 - "types.ts"
Cohesion: 0.13
Nodes (21): RULES, TARGETS, Auth, BodyMode, FolderNode, Inherited, GqlDef, GrpcDef (+13 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.22
Nodes (10): GraphQL Errors Panel, GraphQL Request (HTTP POST), GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+2 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.22
Nodes (9): Address Bar Token Highlighter, App Shell (title strip, rail, sidebar, work area), Request Body Mode Editor, Collections Sidebar Tree, Compact Density Mode, Environment Menu, Stacked / Side-by-side Layout Toggle, voidHTTP Base Restyle Preview (+1 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.31
Nodes (10): Lucide Icon Sprite (v0.460.0), voidHTTP Scripts Preview, pm Scripting API (Postman-compatible), Post-response Script, Pre-request Script, Pre-request Script Failure State, Preview Screen Switcher (data-screen), Script Console (+2 more)

### Community 79 - "fake.ts"
Cohesion: 0.25
Nodes (5): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName

### Community 80 - "JsonTable.tsx"
Cohesion: 0.09
Nodes (40): Cell(), keyOf(), Marked(), NestedArray(), ObjectRows(), paths, Sort, SubRows() (+32 more)

### Community 81 - "GqlPane.tsx"
Cohesion: 0.07
Nodes (55): Args(), DocsBrowser(), fieldCount(), FieldRow(), GqlQueryEditor(), GqlSubSettings(), KIND_LABEL, kindLabel() (+47 more)

### Community 83 - "gRPC Errors"
Cohesion: 0.36
Nodes (4): code_name(), ReflectError, Other, Unimplemented

### Community 84 - "Cmd"
Cohesion: 0.20
Nodes (8): Cmd, Close, Refresh, fetch_all(), FetchJob, Step, Command, Fetched

### Community 86 - "run_over"
Cohesion: 0.16
Nodes (13): conn_info(), connect_and_run(), Failure, Handshake, handshake(), hint_for(), Link, Stream (+5 more)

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

### Community 93 - "assert.ts"
Cohesion: 0.12
Nodes (28): AssertEditor(), assertionAsPmTest(), assertName(), Body, checkAssertions(), deepEqual(), hasPath(), isAssertRule() (+20 more)

### Community 94 - "store.rs"
Cohesion: 0.20
Nodes (20): app_data_dir(), copy_atomic(), doc_path(), load_response(), load_state(), local_dir(), LOCAL_DOCS, migrate_to_vault() (+12 more)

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

### Community 107 - "timing.rs"
Cohesion: 0.09
Nodes (25): body_end(), connect_end(), connect_start(), dns_end(), dns_start(), fresh_tls_connection(), headers(), Hop (+17 more)

### Community 111 - "WsResponse.tsx"
Cohesion: 0.15
Nodes (18): AckWait(), closeLabel(), CloseRow(), EventFilter(), MessageList(), MessageRow(), NamespaceRefused(), parseArgs() (+10 more)

### Community 112 - "KafkaResponse.tsx"
Cohesion: 0.06
Nodes (58): AckRow(), ACKS, FAILED, keyText(), num(), parseMaybe(), PartitionFilter(), RecordList() (+50 more)

### Community 113 - "aws.rs"
Cohesion: 0.09
Nodes (37): amz_date(), amz_now(), aws_test_suite(), C, canonical_query(), canonical_uri(), Creds, date_format() (+29 more)

### Community 125 - "SettingsModal.tsx"
Cohesion: 0.10
Nodes (24): CODE_SIZES, FontRow(), MONO_FONTS, NetworkPane(), SchemeRow(), SettingsModal(), UI_FONTS, UI_SIZES (+16 more)

### Community 126 - "RequestDef"
Cohesion: 0.07
Nodes (27): GqlSubDef, GqlSubSession, GrpcEnd, GrpcMessage, GrpcStream, KafkaBroker, KafkaCluster, KafkaKeyType (+19 more)

### Community 127 - "MessageDescriptor"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 128 - "BinaryBody.tsx"
Cohesion: 0.18
Nodes (15): BinaryBody(), dirOf(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, tilde() (+7 more)

### Community 129 - "Home.tsx"
Cohesion: 0.16
Nodes (19): Bucket, bucketOf(), BUCKETS, Entry, FIRST_RUN_PICKS, greeting(), Home(), hostOf() (+11 more)

### Community 130 - "sessions.ts"
Cohesion: 0.05
Nodes (68): Schemes, GqlSubDriver, grpcCancel(), grpcEndSending(), grpcSend(), invokeGrpc(), prepareGrpc(), toWire() (+60 more)

### Community 131 - ".produce"
Cohesion: 0.17
Nodes (9): ack_event(), chrono_now_ms(), murmur2(), murmur2_matches_the_java_client(), Produce, produce_error(), record_event(), show() (+1 more)

### Community 132 - "bruno.ts"
Cohesion: 0.11
Nodes (38): newAssertion(), BruBlock, awsOf(), brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems() (+30 more)

### Community 133 - "ntlm.rs"
Cohesion: 0.18
Nodes (21): hex(), authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS, hmac_md5() (+13 more)

### Community 134 - "Timing.tsx"
Cohesion: 0.20
Nodes (15): before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), HINT, LABEL (+7 more)

### Community 136 - "http.rs"
Cohesion: 0.09
Nodes (24): build_multipart(), ClientOpts, describe_error(), drain(), execute(), FieldKind, File, Text (+16 more)

### Community 137 - "http.ts"
Cohesion: 0.05
Nodes (63): EngineAuth, engineAuth(), authNote(), CODE_LANGS, fetchJs(), generateCode(), goCode(), goStr() (+55 more)

### Community 138 - "HttpState"
Cohesion: 0.13
Nodes (12): body_encoding_round_trips(), BodyEncoding, Base64, Utf8, cancel_request(), ClientKey, HttpResponse, HttpState (+4 more)

### Community 139 - "http.rs"
Cohesion: 0.29
Nodes (17): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+9 more)

### Community 140 - "collection"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 141 - "package.json"
Cohesion: 0.10
Nodes (22): devDependencies, esbuild@0.21.5, @tauri-apps/cli@^2.0.0, @types/react@^18.3.11, @types/react-dom@^18.3.1, typescript@^5.6.3, vite@^5.4.10, @vitejs/plugin-react@^4.3.2 (+14 more)

### Community 142 - "lib.rs"
Cohesion: 0.14
Nodes (8): ABOUT, build(), CHECK_UPDATES, CLOSE_TAB, CLOSE_WINDOW, on_event(), run(), set_dev_dock_icon()

### Community 143 - "GrpcResponse.tsx"
Cohesion: 0.19
Nodes (19): EndRow(), GRPC_LABELS, GrpcResponsePane(), MessageList(), MessageRow(), SaveExampleButton(), StatusLine(), Sub (+11 more)

### Community 145 - "authentication"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 147 - "headers"
Cohesion: 0.67
Nodes (4): headers, headers, name, value

### Community 148 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, scripts, afterResponse, preRequest

### Community 149 - "brunoExport.ts"
Cohesion: 0.20
Nodes (20): AUTH_NAME, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+12 more)

### Community 150 - "saveResponse.ts"
Cohesion: 0.26
Nodes (9): @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-opener, clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile() (+1 more)

### Community 151 - "GrpcResponse.tsx"
Cohesion: 0.35
Nodes (11): esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns(), KEYWORDS (+3 more)

### Community 153 - "<img src="docs/assets/icons/sparkles.svg" width="24" height="24" align="top" alt="" /> What it does"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 154 - "lib/auth.ts"
Cohesion: 0.11
Nodes (25): Card(), TokenCard(), useNow(), asSent(), AUTH_TYPES, cancelGrant(), DEFAULT_CALLBACK, expiryText() (+17 more)

### Community 155 - "GrpcState"
Cohesion: 0.29
Nodes (8): CallGuard, grpc_cancel(), grpc_end(), grpc_invoke(), grpc_send(), GrpcState, live_reflection_and_calls(), parse_message()

### Community 157 - "run"
Cohesion: 0.17
Nodes (13): Cmd, Close, Send, run(), ws_close(), ws_connect(), ws_send(), WsEvent (+5 more)

### Community 162 - "Modals"
Cohesion: 0.39
Nodes (8): Modals(), MoveModal(), Path(), PlaceTree(), PromptModal(), SaveModal(), Shell(), listFolders()

### Community 164 - "send.ts"
Cohesion: 0.11
Nodes (17): Deps, HISTORY_LIMIT, loadingRun, patchTab(), SetState, Inflight, inflight, Phase (+9 more)

### Community 165 - "exporters.ts"
Cohesion: 0.07
Nodes (34): Envs, ExportModal(), RichText(), pickFolder(), pickSavePath(), writeNewFolder(), writeTextFile(), Ctx (+26 more)

### Community 167 - "AuthEditor.tsx"
Cohesion: 0.30
Nodes (16): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+8 more)

### Community 168 - "UpdatesPane.tsx"
Cohesion: 0.21
Nodes (9): DevPane(), Pipeline(), SettingsRows(), skip, Step, StepKind, StepRow(), STEPS (+1 more)

### Community 169 - "MqttPane.tsx"
Cohesion: 0.07
Nodes (54): charWidth(), charWidths, CodeArea(), Popup, Props, MessageEditor(), KeyTypePicker(), PartitionPicker() (+46 more)

### Community 171 - "themes.ts"
Cohesion: 0.18
Nodes (18): alpha(), BUILTIN, BuiltinId, contrast(), DEFAULT_SCHEME, FAMILIES, fit(), Ghostty (+10 more)

### Community 172 - "workspace.ts"
Cohesion: 0.13
Nodes (10): CodeLang, SessionSpec, HistoryEntry, Tab, CertSettings, ClientCert, NetSettings, SessionV2 (+2 more)

### Community 173 - "digest.rs"
Cohesion: 0.27
Nodes (8): challenge_params(), answer(), h(), pick(), prefers_sha256_challenge(), rfc2617_example(), rfc7616_sha256_example(), random()

### Community 174 - "pmComplete.ts"
Cohesion: 0.12
Nodes (26): ALIAS, ARRAY, CHAIN, CompletionItem, completionsAt(), DATE, fits(), fn() (+18 more)

### Community 176 - "PubsubEvent"
Cohesion: 0.22
Nodes (9): PubsubEvent, Close, Connected, Failed, Message, Notice, Paused, Pulled (+1 more)

### Community 177 - "Grant"
Cohesion: 0.33
Nodes (6): Grant, AuthorizationCode, ClientCredentials, Implicit, Password, RefreshToken

### Community 178 - "jsonpath.ts"
Cohesion: 0.21
Nodes (16): child(), children(), CMP, equal(), evaluate(), Expr, has(), isObj() (+8 more)

### Community 180 - "DescriptorPool"
Cohesion: 0.26
Nodes (10): compile_protos(), decode_details(), describe(), error_details_decode(), error_details_pool(), find_method(), local_proto_compiles_and_takes_the_message(), messages_round_trip_through_json() (+2 more)

### Community 181 - "serialize"
Cohesion: 0.24
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 184 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, fake, tauri, typecheck

### Community 188 - "brunoAssert.ts"
Cohesion: 0.24
Nodes (10): normalPath(), pathAsJs(), assertSubject(), assertToBruno(), assertToPmTest(), assertValue(), BRU_RULE, CHECK (+2 more)

### Community 189 - "VariablesModal.tsx"
Cohesion: 0.27
Nodes (10): MenuItem, MenuState, RowMenu(), EnvColor(), EnvItem(), VariablesModal(), envStyle(), TAG_COLORS (+2 more)

### Community 190 - "postman.ts"
Cohesion: 0.12
Nodes (32): blankOAuth2(), jwtUsesSecret(), oauth2Of(), exampleFrom(), grantOf(), ImportTally, jwtAlgOf(), convertAuth() (+24 more)

### Community 193 - "Connect<S>"
Cohesion: 0.24
Nodes (3): Connect, Connect<S>, ConnectLayer

### Community 194 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 195 - "PhaseName"
Cohesion: 0.33
Nodes (6): PhaseName, Dns, Download, Tcp, Tls, Wait

### Community 196 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 205 - "CertificateDer"
Cohesion: 0.23
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 206 - "main.tsx"
Cohesion: 0.38
Nodes (4): react-dom@^18.3.1, react-dom, ghost(), installModalExit()

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **215 isolated node(s):** `Refs`, `voidHTTP App Icon`, `#root Mount Element`, `Challenge`, `Redirect` (+210 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1183 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **48 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `http.ts` to `sessions.ts`, `send.ts`, `formats/common.ts`, `GqlPane.tsx`, `Agent & Contribution Docs`, `store.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **What connects `Refs`, `voidHTTP App Icon`, `#root Mount Element` to the rest of the system?**
  _215 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `certs.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.06801346801346801 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `Agent & Contribution Docs` to `http.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0960960960960961 - nodes in this community are weakly interconnected._
- **Why does `Architecture` connect `Agent & Contribution Docs` to `Feature Docs (README)`, `Repo Doc Files`, `Changelog Releases`, `Quick Open Features Docs`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._