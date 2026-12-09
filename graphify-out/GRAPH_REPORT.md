# Graph Report - voidHTTP  (2026-12-09)

## Corpus Check
- 304 files · ~620,976 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 143 file(s) not represented in the graph (top: .css 118, .bru 13, (none) 7)
- WARNING: 143 of 550 files seen (26%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 4724 nodes · 13645 edges · 197 communities (170 shown, 27 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 454 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0d1dadfa`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- certs.rs
- formats/common.ts
- MQTT Packet Codec
- App.tsx
- net.rs
- ResponsePane.tsx
- scrub.ts
- formats/common.ts
- UrlInput.tsx
- store.rs
- Transfer/Shortcuts/Certs Previews
- pmComplete.ts
- Kafka Protocol Calls
- hoppscotch.ts
- AboutModal.tsx
- mqtt/tests.rs
- react
- model.ts
- Release Workflow
- auth.rs
- App Store Actions
- mqtt.rs
- store.ts
- WsResponse.tsx
- lib/auth.ts
- MqttResponse.tsx
- jsonpath.ts
- README Icons & Prelude
- Session
- SioEvent
- values.rs
- CertificatesPane.tsx
- About & Build Previews
- grpc.rs
- App Icon & Window SVGs
- oauth.rs
- .timing
- native.ts
- useStore
- pubsub.rs
- mask.ts
- bruno.ts
- ntlm.rs
- PubsubPane.tsx
- Cache Workflow
- GrpcResponse.tsx
- Tauri Config
- Timing.tsx
- exporters.ts
- pubsub/tests.rs
- conn.rs
- Contributing Guide
- Changelog Releases
- Quick Open Features Docs
- useStore
- Code of Conduct & Security
- Kafka/WS/SIO Previews
- schema.rs
- Lucide README Icons
- Parser
- store.ts
- children
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- script.rs
- Bug Report Template
- Feature Request Template
- types.ts
- JsonTable.tsx
- meta
- KafkaEvent
- PR Checklist
- gRPC Previews
- Enforcement Ladder
- VariablesModal.tsx
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- run_call
- GqlSchemaDocs.tsx
- UpdateChip.tsx
- Repo Doc Files
- gqlSchema.ts
- script.ts
- Home.tsx
- createSessions
- Kafka Preview
- Issue Template Config
- Tauri Capabilities
- App Icon 128 & 150
- PR Template
- environments
- aws.rs
- GqlSubResponse.tsx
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
- Session
- workspace.ts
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
- grpc.ts
- http.rs
- ci.yml
- model.ts
- Collection
- SidebarTree.tsx
- themes.ts
- Conns
- brunoAssert.ts
- types.ts
- SioEvent
- codegen.ts
- UpdatesPane.tsx
- DynamicCodec
- collection
- package.json
- ExportModal.tsx
- VariablesModal.tsx
- Error
- authentication
- Packet
- headers
- scripts
- store.ts
- scripts
- Session
- assert.ts
- jwt.rs
- CodeArea.tsx
- status.rs
- pubsub.ts
- ws.rs
- serialize
- insomnia.ts
- run_over
- brunoExport.ts
- Icon.tsx
- vars.ts
- lib.rs
- Cmd
- bodyfile.rs
- ref_bun_test
- baseName
- files.ts
- .produce
- timing.rs
- grpc/types.rs
- opts.rs
- ConnectLayer
- graphql.ts
- HttpState
- Seek
- Api
- example
- ReflectError
- arc
- persist.ts
- Exporter
- gqlSub.ts
- tabSlide.ts
- run
- model.ts
- EngineAuth
- files.rs
- Grant
- Apidog Visual Reference
- BodyEncoding
- Io

## God Nodes (most connected - your core abstractions)
1. `useStore` - 164 edges
2. `State` - 106 edges
3. `uid()` - 100 edges
4. `react` - 90 edges
5. `CodeArea()` - 69 edges
6. `ico` - 68 edges
7. `createSessions()` - 67 edges
8. `RequestPane()` - 61 edges
9. `newRequest()` - 58 edges
10. `kv()` - 57 edges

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

## Communities (197 total, 27 thin omitted)

### Community 0 - "certs.rs"
Cohesion: 0.05
Nodes (54): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), a_private_key_is_not_taken_for_a_ca(), added_cert_fits(), AddedCertVerifier, an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), CertConfig (+46 more)

### Community 1 - "formats/common.ts"
Cohesion: 0.08
Nodes (36): descriptionOf(), Build, buildAuth(), buildBody(), buildExamples(), buildOpenApi(), chooseMedia(), collectRefs() (+28 more)

### Community 2 - "MQTT Packet Codec"
Cohesion: 0.09
Nodes (35): Ack, broken_packets_are_errors(), connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect, TooLarge (+27 more)

### Community 3 - "App.tsx"
Cohesion: 0.03
Nodes (64): App(), AppStrip(), SIDEBAR_DEFAULT, useTypeTokens(), BuildTag(), Mark(), LayoutSwitch(), NetworkPane() (+56 more)

### Community 4 - "net.rs"
Cohesion: 0.07
Nodes (32): ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel(), lists_cover_subdomains() (+24 more)

### Community 5 - "ResponsePane.tsx"
Cohesion: 0.12
Nodes (40): GqlSubResponsePane(), GrpcResponsePane(), Failed(), KafkaResponsePane(), Failed(), MqttResponsePane(), Failed(), PubsubResponsePane() (+32 more)

### Community 6 - "scrub.ts"
Cohesion: 0.14
Nodes (34): addressLike(), basicKept(), blankHarEnv(), blankKv(), blankSecretJson(), blankSecretKv(), blankSecretXml(), blankValues() (+26 more)

### Community 7 - "formats/common.ts"
Cohesion: 0.10
Nodes (41): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), FileTab(), Head() (+33 more)

### Community 8 - "UrlInput.tsx"
Cohesion: 0.11
Nodes (28): CompleteMenu(), EDGE, GAP, LIST_MAX, Popup, Props, Caret, DELETES (+20 more)

### Community 9 - "store.rs"
Cohesion: 0.18
Nodes (22): app_data_dir(), copy_atomic(), doc_path(), load_response(), load_state(), local_dir(), LOCAL_DOCS, migrate_to_vault() (+14 more)

### Community 10 - "Transfer/Shortcuts/Certs Previews"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.08
Nodes (39): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+31 more)

### Community 12 - "Kafka Protocol Calls"
Cohesion: 0.06
Nodes (7): DEFAULT_TIMEOUT, FETCH_BYTES, FETCH_WAIT_MS, MAX_FAILS, MAX_FRAME, PARTITION_BYTES, PAUSED_TICK

### Community 13 - "hoppscotch.ts"
Cohesion: 0.13
Nodes (37): DEFAULT_CALLBACK, collectionLevel(), exampleFrom(), reqVarLines(), scriptTag(), arr(), parseDoc(), str() (+29 more)

### Community 14 - "AboutModal.tsx"
Cohesion: 0.16
Nodes (13): DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson(), Status() (+5 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.07
Nodes (69): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+61 more)

### Community 16 - "react"
Cohesion: 0.07
Nodes (42): react, AuthEditor(), KeyTypePicker(), PartitionPicker(), Props, Section, SettingsEditor(), NumField() (+34 more)

### Community 17 - "model.ts"
Cohesion: 0.12
Nodes (32): findFolder(), settingsOf(), tidyInherited(), insertNode(), mapTree(), nodeIds(), placeNode(), removeFromTree() (+24 more)

### Community 18 - "Release Workflow"
Cohesion: 0.05
Nodes (40): outputs, runs-on, steps, GITHUB_TOKEN, TAURI_SIGNING_PRIVATE_KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD, jobs, create-release (+32 more)

### Community 19 - "auth.rs"
Cohesion: 0.06
Nodes (53): key_pem(), current(), access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key() (+45 more)

### Community 20 - "App Store Actions"
Cohesion: 0.03
Nodes (5): DropWhere, State, ExampleRef, SavedRef, ProjectMeta

### Community 21 - "mqtt.rs"
Cohesion: 0.11
Nodes (13): Cmd, Close, Publish, Subs, DEFAULT_TIMEOUT, Emit, MAX_IN, mqtt_close() (+5 more)

### Community 22 - "store.ts"
Cohesion: 0.10
Nodes (48): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+40 more)

### Community 23 - "WsResponse.tsx"
Cohesion: 0.18
Nodes (15): AckWait(), closeLabel(), CloseRow(), EventFilter(), MessageList(), MessageRow(), NamespaceRefused(), parseArgs() (+7 more)

### Community 25 - "lib/auth.ts"
Cohesion: 0.11
Nodes (32): Card(), TokenCard(), useNow(), asSent(), AUTH_TYPES, cancelGrant(), EngineAuth, engineAuth() (+24 more)

### Community 26 - "MqttResponse.tsx"
Cohesion: 0.09
Nodes (55): icoLg, AckRow(), ACKS, FAILED, keyText(), num(), RecordList(), RecordRow() (+47 more)

### Community 27 - "jsonpath.ts"
Cohesion: 0.16
Nodes (21): Read, child(), children(), CMP, compile(), equal(), evaluate(), Expr (+13 more)

### Community 28 - "README Icons & Prelude"
Cohesion: 0.06
Nodes (23): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours (+15 more)

### Community 29 - "Session"
Cohesion: 0.17
Nodes (9): ack_event(), End, Client, Lost, Server, Outgoing, Session, show() (+1 more)

### Community 30 - "SioEvent"
Cohesion: 0.11
Nodes (25): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, CONNECT, CONNECT_ERROR (+17 more)

### Community 31 - "values.rs"
Cohesion: 0.11
Nodes (28): pubsub_list(), durations_and_times(), subscription_delivery_kinds(), DeadLetter, Info, ListItem, Publish, PubsubEvent (+20 more)

### Community 32 - "CertificatesPane.tsx"
Cohesion: 0.14
Nodes (25): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+17 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 34 - "grpc.rs"
Cohesion: 0.10
Nodes (9): CallGuard, grpc_cancel(), grpc_end(), grpc_invoke(), grpc_send(), GrpcState, MAX_MESSAGE, Call (+1 more)

### Community 35 - "App Icon & Window SVGs"
Cohesion: 0.09
Nodes (28): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide arrow-right-left icon, Lucide ban icon, Lucide check icon, Lucide circle-help icon, Lucide code-xml icon, Lucide database icon (+20 more)

### Community 36 - "oauth.rs"
Cohesion: 0.10
Nodes (35): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), ClientAuth, Body (+27 more)

### Community 37 - ".timing"
Cohesion: 0.15
Nodes (14): urls(), fresh_tls_connection(), Hop, hop(), Challenge, Redirect, ms(), plain_http_is_all_tcp() (+6 more)

### Community 38 - "native.ts"
Cohesion: 0.16
Nodes (29): blankAuth(), blankJwt(), blankOAuth2(), clearKeyFile(), dropFilePaths(), exportNative(), fill(), importNative() (+21 more)

### Community 39 - "useStore"
Cohesion: 0.10
Nodes (48): GrpcRequestPane(), MethodPicker(), Props, SchemaEditor(), Section, time(), HeadersSection(), ScriptOrder() (+40 more)

### Community 40 - "pubsub.rs"
Cohesion: 0.10
Nodes (24): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+16 more)

### Community 41 - "mask.ts"
Cohesion: 0.13
Nodes (32): allRequests(), ExampleModal(), key(), statusName(), scrubNodes(), applyMasks(), COOKIE_ATTRS, COOKIE_FLAGS (+24 more)

### Community 42 - "bruno.ts"
Cohesion: 0.08
Nodes (45): parseBru(), awsOf(), brunoFormat, brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems() (+37 more)

### Community 43 - "ntlm.rs"
Cohesion: 0.15
Nodes (22): h(), hex(), authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS (+14 more)

### Community 44 - "PubsubPane.tsx"
Cohesion: 0.17
Nodes (20): @tauri-apps/plugin-dialog, AuthEditor(), Props, PubsubRequestPane(), ReadEditor(), Section, SettingsEditor(), clock() (+12 more)

### Community 45 - "Cache Workflow"
Cohesion: 0.08
Nodes (24): jobs, macos, runs-on, steps, strategy, target, name, on (+16 more)

### Community 46 - "GrpcResponse.tsx"
Cohesion: 0.12
Nodes (29): EndRow(), GRPC_LABELS, MessageList(), MessageRow(), SaveExampleButton(), StatusLine(), Sub, UnaryBody() (+21 more)

### Community 47 - "Tauri Config"
Cohesion: 0.08
Nodes (24): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+16 more)

### Community 48 - "Timing.tsx"
Cohesion: 0.20
Nodes (15): before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), HINT, LABEL (+7 more)

### Community 49 - "exporters.ts"
Cohesion: 0.11
Nodes (30): Any, Node, Workspace, addBody(), addExample(), addParams(), addResponses(), camel() (+22 more)

### Community 50 - "pubsub/tests.rs"
Cohesion: 0.09
Nodes (17): jwt(), SaKey, b64url_decode(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back(), live_request() (+9 more)

### Community 51 - "conn.rs"
Cohesion: 0.26
Nodes (4): Failure, hint_for(), open(), Opts

### Community 52 - "Contributing Guide"
Cohesion: 0.10
Nodes (17): Graph Update Hooks (PostToolUse + post-commit), AI Agents Guidance (read AGENTS.md, run graphify update), Conventional Commits Policy, Contributing Guide, Principles, Architecture, Import and export, Network and TLS (+9 more)

### Community 53 - "Changelog Releases"
Cohesion: 0.10
Nodes (22): [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, [0.1.6] - 2026-11-16, Added, Added, Added, Changed (+14 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.11
Nodes (22): Actions Palette (Shift+Cmd+P), Added, Fixed, Quick Open (Cmd+P fuzzy search), [Unreleased], certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep) (+14 more)

### Community 55 - "useStore"
Cohesion: 0.20
Nodes (21): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), MessageEditor(), RecordEditor() (+13 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.11
Nodes (18): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data?, <img src="docs/assets/icons/download.svg" width="24" height="24" align="top" alt="" /> Get it (+10 more)

### Community 57 - "Kafka/WS/SIO Previews"
Cohesion: 0.13
Nodes (19): Kafka Advertised Listener Error, Kafka Produce Record (key, partition, value), Preview Screen Switcher (data-screen), Kafka Topic Partition View, Socket.IO Emit with Ack, Engine.IO Handshake View, Socket.IO Event Name Filter, Socket.IO Namespace connect_error (+11 more)

### Community 58 - "schema.rs"
Cohesion: 0.24
Nodes (9): grpc_describe(), cached_pool(), compile_protos(), describe(), load_pool(), reflect_impl!, pool_key(), reflect() (+1 more)

### Community 59 - "Lucide README Icons"
Cohesion: 0.12
Nodes (18): Lucide Icon Set (ISC license, stroke #3d74ec, 24x24), Map Icon (folded map, README 'Where things live' project layout), Messages-Square Icon (two speech bubbles, README Socket.IO section), Network Icon (hierarchy of three nodes, README gRPC section), Package Icon (3D box, README Import and export section), Palette Icon (paint palette, README Make it yours theming section), Paperclip Icon (attachment clip, README License keep LICENSE/NOTICE), Plug-Zap Icon (plug with lightning bolt, README WebSocket section) (+10 more)

### Community 61 - "store.ts"
Cohesion: 0.11
Nodes (26): GqlSubDriver, requestTab(), WsEvent, Deps, GetState, HISTORY_LIMIT, loadingRun, patchTab() (+18 more)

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
Nodes (36): app_globals_are_read_last(), async_tests_settle(), chai_edges(), check(), check_finds_syntax_errors_without_running(), check_script(), console_is_capped(), endless_loop_is_stopped() (+28 more)

### Community 66 - "Bug Report Template"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 67 - "Feature Request Template"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 68 - "types.ts"
Cohesion: 0.07
Nodes (46): when(), canCompare(), Comparable(), CompareButton(), ComparePicker(), CompareView(), DiffRows(), HeadCell() (+38 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (35): Cell(), keyOf(), Marked(), NestedArray(), ObjectRows(), paths, Sort, SubRows() (+27 more)

### Community 70 - "meta"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 71 - "KafkaEvent"
Cohesion: 0.16
Nodes (14): Broker, Cluster, Header, KafkaEvent, Close, Connected, Failed, Message (+6 more)

### Community 72 - "PR Checklist"
Cohesion: 0.17
Nodes (12): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+4 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.17
Nodes (12): GraphQL Line Tokenizer, Copy as grpcurl, gRPC Request Message Editor (Fill example), gRPC Request Line, gRPC Response Status, Metadata and Trailers, JSON Line Tokenizer (preview script), voidHTTP gRPC Preview, RPC Method Picker (Service/Method + Unary/Stream tag) (+4 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 75 - "VariablesModal.tsx"
Cohesion: 0.22
Nodes (17): RenameField(), MenuItem, MenuState, openAtPointer(), RowMenu(), HistoryList(), HistoryRow(), historyText() (+9 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.22
Nodes (10): GraphQL Errors Panel, GraphQL Request (HTTP POST), GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+2 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.22
Nodes (9): Address Bar Token Highlighter, App Shell (title strip, rail, sidebar, work area), Request Body Mode Editor, Collections Sidebar Tree, Compact Density Mode, Environment Menu, Stacked / Side-by-side Layout Toggle, voidHTTP Base Restyle Preview (+1 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.31
Nodes (10): Lucide Icon Sprite (v0.460.0), voidHTTP Scripts Preview, pm Scripting API (Postman-compatible), Post-response Script, Pre-request Script, Pre-request Script Failure State, Preview Screen Switcher (data-screen), Script Console (+2 more)

### Community 79 - "run_call"
Cohesion: 0.19
Nodes (10): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), to_json() (+2 more)

### Community 80 - "GqlSchemaDocs.tsx"
Cohesion: 0.26
Nodes (15): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+7 more)

### Community 81 - "UpdateChip.tsx"
Cohesion: 0.15
Nodes (14): Notes(), UpdateChip(), checkForUpdate(), hasPendingUpdate(), installUpdate(), message(), NOTE_PREFIX, noteLines() (+6 more)

### Community 83 - "gqlSchema.ts"
Cohesion: 0.20
Nodes (15): SchemaState(), useTabSchema(), emit(), fetchGqlSchema(), gqlSchemaKey(), GqlSchemaState, listeners, loadGqlSchemaFile() (+7 more)

### Community 84 - "script.ts"
Cohesion: 0.05
Nodes (43): @tauri-apps/api, rows(), KafkaEvent, MqttEvent, PubsubEvent, applyVarOps(), GRPC_SNIPPETS, grpcResponse() (+35 more)

### Community 85 - "Home.tsx"
Cohesion: 0.20
Nodes (17): Bucket, bucketOf(), BUCKETS, Entry, FIRST_RUN_PICKS, greeting(), Home(), hostOf() (+9 more)

### Community 86 - "createSessions"
Cohesion: 0.06
Nodes (62): prepareGrpc(), base64Utf8(), toWire(), dropTrailingCommas(), stripJsonComments(), b64(), connectKafka(), isKafka() (+54 more)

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

### Community 94 - "GqlSubResponse.tsx"
Cohesion: 0.14
Nodes (29): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+21 more)

### Community 95 - "TODO"
Cohesion: 0.18
Nodes (10): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Protocols, Responses, Storage and files (+2 more)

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
Cohesion: 0.12
Nodes (17): dependencies, lucide-react@^1.88.0, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2 (+9 more)

### Community 111 - "Session"
Cohesion: 0.16
Nodes (5): Fail, run(), Session, PubsubRequest, topic_path()

### Community 112 - "workspace.ts"
Cohesion: 0.12
Nodes (9): CodeLang, SessionSpec, HistoryEntry, CertSettings, ClientCert, NetSettings, ProjectData, SessionV2 (+1 more)

### Community 113 - "src/auth.rs"
Cohesion: 0.14
Nodes (8): challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), pick(), prefers_sha256_challenge(), rfc2617_example(), rfc7616_sha256_example(), random()

### Community 125 - "Link"
Cohesion: 0.16
Nodes (8): Failure, hint_for(), Io, Link, Stream, Ws, open_link(), T

### Community 126 - "grpc.ts"
Cohesion: 0.09
Nodes (25): clientStreams(), emit(), findMethod(), grpcCancel(), grpcEndSending(), GrpcEvent, grpcSend(), GRPCURL_VALUE (+17 more)

### Community 127 - "http.rs"
Cohesion: 0.07
Nodes (37): build_multipart(), cancel_request(), ClientKey, ClientOpts, describe_error(), drain(), execute(), FieldKind (+29 more)

### Community 128 - "ci.yml"
Cohesion: 0.07
Nodes (28): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+20 more)

### Community 129 - "model.ts"
Cohesion: 0.05
Nodes (72): yaml, Found, example(), fixture(), req(), tab(), block(), col() (+64 more)

### Community 130 - "Collection"
Cohesion: 0.14
Nodes (17): Ctx, ImportPlan, ExportInput, ExportResult, ExportView, KINDS, leftLabel(), Prepared (+9 more)

### Community 131 - "SidebarTree.tsx"
Cohesion: 0.16
Nodes (17): containerIds(), dropTarget(), navKeys(), sameDrop(), selectedRefs(), SelKeys, Sidebar(), SideView (+9 more)

### Community 132 - "themes.ts"
Cohesion: 0.17
Nodes (21): useTheme(), SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), findScheme(), fit() (+13 more)

### Community 133 - "Conns"
Cohesion: 0.18
Nodes (10): C, Cmd, Close, Send, ConnGuard, Conns, Conns<C>, ws_close() (+2 more)

### Community 134 - "brunoAssert.ts"
Cohesion: 0.27
Nodes (9): newAssertion(), assertFromBruno(), assertSubject(), assertToPmTest(), assertValue(), BRU_RULE, CHECK, CHECK_TYPE (+1 more)

### Community 135 - "types.ts"
Cohesion: 0.08
Nodes (29): PreparedKafka, BinaryFile, BodyMode, GqlDef, GrpcDef, GrpcEnd, GrpcMessage, KafkaBroker (+21 more)

### Community 136 - "SioEvent"
Cohesion: 0.12
Nodes (18): collect(), endpoint(), endpoints(), join_emit_ack_disconnect(), live_server(), run(), sio_connect(), SioEvent (+10 more)

### Community 137 - "codegen.ts"
Cohesion: 0.06
Nodes (53): authNote(), CODE_LANGS, fetchJs(), generateCode(), goCode(), goStr(), header(), headersOf() (+45 more)

### Community 138 - "UpdatesPane.tsx"
Cohesion: 0.23
Nodes (13): BuildBadge(), ReleaseNotes(), DevPane(), Pipeline(), SettingsRows(), skip, Step, StepKind (+5 more)

### Community 139 - "DynamicCodec"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 140 - "collection"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 141 - "package.json"
Cohesion: 0.10
Nodes (25): devDependencies, @biomejs/biome@2.6.10, esbuild@0.28.2, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2 (+17 more)

### Community 142 - "ExportModal.tsx"
Cohesion: 0.21
Nodes (13): Envs, ExportModal(), RichText(), pickFolder(), pickSavePath(), writeNewFolder(), writeTextFile(), fileStem() (+5 more)

### Community 143 - "VariablesModal.tsx"
Cohesion: 0.20
Nodes (17): EnvColor(), EnvItem(), VariablesModal(), envStyle(), TAG_COLORS, TagColor, tagName(), formatVars() (+9 more)

### Community 144 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 145 - "authentication"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 146 - "Packet"
Cohesion: 0.23
Nodes (18): every_packet_round_trips(), Packet, Auth, ConnAck, Connect, Disconnect, PingReq, PingResp (+10 more)

### Community 147 - "headers"
Cohesion: 0.67
Nodes (4): headers, headers, name, value

### Community 148 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, scripts, afterResponse, preRequest

### Community 149 - "store.ts"
Cohesion: 0.08
Nodes (30): BinaryBody(), dirOf(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, tilde() (+22 more)

### Community 150 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 151 - "Session"
Cohesion: 0.30
Nodes (3): Conn, Leader, Session

### Community 152 - "assert.ts"
Cohesion: 0.11
Nodes (38): AssertEditor(), START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual() (+30 more)

### Community 153 - "jwt.rs"
Cohesion: 0.20
Nodes (15): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, object() (+7 more)

### Community 154 - "CodeArea.tsx"
Cohesion: 0.06
Nodes (71): charWidth(), charWidths, CodeArea(), glyphBox(), glyphBoxes, paintSquiggle(), Props, realRange() (+63 more)

### Community 155 - "status.rs"
Cohesion: 0.23
Nodes (6): decode_details(), EmbeddedFile, error_details_pool(), ERROR_DETAILS_PROTO, RpcStatus, error_details_decode()

### Community 156 - "pubsub.ts"
Cohesion: 0.11
Nodes (20): AUTH_KINDS, authOf(), connectPubsub(), isPubsub(), ListArgs, MODES, PreparedPubsub, preparePubsub() (+12 more)

### Community 157 - "ws.rs"
Cohesion: 0.10
Nodes (16): bad_header_is_an_error(), build_request(), echo_and_close(), Handshake, handshake_headers_are_kept_and_extras_added(), header_list(), is_handshake_header(), MAX_REFUSED_BODY (+8 more)

### Community 158 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 159 - "insomnia.ts"
Cohesion: 0.12
Nodes (37): hoistVars(), convertAuth(), convertBody(), convertNodes(), convertRequest(), dataVars(), envData(), exportInsomnia() (+29 more)

### Community 160 - "run_over"
Cohesion: 0.30
Nodes (6): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), ConnAck

### Community 161 - "brunoExport.ts"
Cohesion: 0.18
Nodes (22): AUTH_NAME, BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut() (+14 more)

### Community 162 - "Icon.tsx"
Cohesion: 0.07
Nodes (33): CodeModal(), countLabel(), EnvMenu(), ico, GROUP_OF, IconPicker(), Mark, matches() (+25 more)

### Community 163 - "vars.ts"
Cohesion: 0.13
Nodes (15): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName, APP_GLOBALS_ID, Budget, dynamic() (+7 more)

### Community 164 - "lib.rs"
Cohesion: 0.14
Nodes (8): ABOUT, build(), CHECK_UPDATES, CLOSE_TAB, CLOSE_WINDOW, on_event(), run(), set_dev_dock_icon()

### Community 165 - "Cmd"
Cohesion: 0.25
Nodes (14): Cmd, Close, Pause, Produce, Refresh, Seek, kafka_close(), kafka_pause() (+6 more)

### Community 166 - "bodyfile.rs"
Cohesion: 0.24
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 167 - "ref_bun_test"
Cohesion: 0.09
Nodes (14): css, here, lines, resolveModule(), root, seen, walk(), root (+6 more)

### Community 168 - "baseName"
Cohesion: 0.33
Nodes (8): baseName(), clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 169 - "files.ts"
Cohesion: 0.36
Nodes (9): IMPORT_EXTENSIONS, isDir(), pickImportFile(), pickImportFolder(), readBrunoFolder(), readTextFile(), sourceFromFolder(), sourceFromPath() (+1 more)

### Community 170 - ".produce"
Cohesion: 0.12
Nodes (14): FetchJob, ack_event(), chrono_now_ms(), murmur2(), produce_error(), record_event(), show(), fetch_all() (+6 more)

### Community 171 - "timing.rs"
Cohesion: 0.07
Nodes (20): body_end(), connect_end(), Connect<S>, connect_start(), dns_end(), dns_start(), headers(), mark() (+12 more)

### Community 172 - "grpc/types.rs"
Cohesion: 0.21
Nodes (12): GrpcEvent, End, Headers, Message, InvokeRequest, MethodInfo, SchemaInfo, SchemaSource (+4 more)

### Community 174 - "opts.rs"
Cohesion: 0.15
Nodes (3): Opts, random_u16(), Target

### Community 177 - "graphql.ts"
Cohesion: 0.20
Nodes (9): GQL_ACCEPT, GqlEnumValue, GqlError, GqlField, GqlInputValue, GqlOperation, GqlOpKind, GqlType (+1 more)

### Community 178 - "HttpState"
Cohesion: 0.31
Nodes (16): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+8 more)

### Community 179 - "Seek"
Cohesion: 0.15
Nodes (10): parse_brokers(), kafka_connect(), broker_lists(), KafkaRequest, Seek, Earliest, Last, Latest (+2 more)

### Community 181 - "example"
Cohesion: 0.48
Nodes (3): example(), scalar_example(), well_known_example()

### Community 182 - "ReflectError"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 183 - "arc"
Cohesion: 0.20
Nodes (5): connect(), parse_address(), address_gets_scheme_and_port(), protos_compile_and_describe(), sample_pool()

### Community 184 - "persist.ts"
Cohesion: 0.11
Nodes (19): capEnvironments(), capGrpcResult(), capRows(), emptyData(), liveData(), stopInflight(), dataOf(), loadState() (+11 more)

### Community 186 - "gqlSub.ts"
Cohesion: 0.09
Nodes (32): fetchText(), gqlSubDriver(), GqlSubProtocol, parseJson(), PreparedGqlSub, prepareGqlSub(), RFC-6455, gqlAsHttp() (+24 more)

### Community 187 - "tabSlide.ts"
Cohesion: 0.26
Nodes (9): ghost(), installModalExit(), installTabSlide(), measure(), pass(), schedule(), sized, watch() (+1 more)

### Community 189 - "run"
Cohesion: 0.25
Nodes (7): run(), ws_connect(), WsEvent, Close, Message, Open, Refused

### Community 190 - "model.ts"
Cohesion: 0.09
Nodes (41): jwtUsesSecret(), mergeQuery(), SavedResponse, scriptsOf(), grantOf(), ImportTally, jwtAlgOf(), loopbackCallback() (+33 more)

### Community 191 - "EngineAuth"
Cohesion: 0.22
Nodes (7): AwsIn, Header, Query, EngineAuth, Awsv4, Digest, Ntlm

### Community 192 - "files.rs"
Cohesion: 0.13
Nodes (25): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+17 more)

### Community 193 - "Grant"
Cohesion: 0.33
Nodes (6): Grant, AuthorizationCode, ClientCredentials, Implicit, Password, RefreshToken

### Community 195 - "BodyEncoding"
Cohesion: 0.33
Nodes (4): body_encoding_round_trips(), BodyEncoding, Base64, Utf8

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **216 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `Header`, `Query`, `Awsv4` (+211 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1266 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `gqlSub.ts` to `formats/common.ts`, `gqlSchema.ts`, `Contributing Guide`, `store.ts`, `createSessions`, `store.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `Header` to the rest of the system?**
  _216 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `certs.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.05218365061590145 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `App.tsx`, `SidebarTree.tsx`, `ResponsePane.tsx`, `formats/common.ts`, `UrlInput.tsx`, `UpdatesPane.tsx`, `package.json`, `AboutModal.tsx`, `ExportModal.tsx`, `VariablesModal.tsx`, `store.ts`, `store.ts`, `WsResponse.tsx`, `assert.ts`, `lib/auth.ts`, `CodeArea.tsx`, `MqttResponse.tsx`, `CertificatesPane.tsx`, `Icon.tsx`, `useStore`, `mask.ts`, `PubsubPane.tsx`, `GrpcResponse.tsx`, `Timing.tsx`, `useStore`, `tabSlide.ts`, `types.ts`, `JsonTable.tsx`, `VariablesModal.tsx`, `GqlSchemaDocs.tsx`, `UpdateChip.tsx`, `gqlSchema.ts`, `Home.tsx`, `GqlSubResponse.tsx`, `dependencies`, `grpc.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `formats/common.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08350951374207188 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `Contributing Guide` to `gqlSub.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._