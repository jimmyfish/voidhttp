# Graph Report - voidHTTP  (2026-12-07)

## Corpus Check
- 244 files · ~581,925 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 130 file(s) not represented in the graph (top: .css 105, .bru 13, (none) 7)
- WARNING: 130 of 472 files seen (28%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 4430 nodes · 12849 edges · 178 communities (158 shown, 20 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 335 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ef64ca14`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- certs.rs
- openapi.ts
- MQTT Packet Codec
- openapiExport.ts
- net.rs
- brunoExport.ts
- MqttResponse.tsx
- jwt.rs
- GrpcPane.tsx
- RequestPane.tsx
- Transfer/Shortcuts/Certs Previews
- insomnia.ts
- Kafka Protocol Calls
- PubsubPane.tsx
- assert.ts
- mqtt/tests.rs
- types.ts
- Sidebar.tsx
- Release Workflow
- auth.rs
- App Store Actions
- mqtt.rs
- lib/auth.ts
- useStore
- files.rs
- model.ts
- WsResponse.tsx
- inherit.ts
- README Icons & Prelude
- Session
- model.ts
- QuickOpen.tsx
- CodeArea.tsx
- About & Build Previews
- gRPC Metadata & Reflection
- App Icon & Window SVGs
- oauth.rs
- CertificatesPane.tsx
- pmComplete.ts
- scrub.ts
- pubsub.rs
- mask.ts
- har.ts
- ntlm.rs
- KafkaEvent
- Cache Workflow
- send.ts
- Tauri Config
- AboutModal.tsx
- native.ts
- pubsub/tests.rs
- Kafka Metadata & SASL
- Contributing Guide
- Changelog Releases
- Quick Open Features Docs
- gRPC Dynamic Calls
- Code of Conduct & Security
- Kafka/WS/SIO Previews
- gRPC Proto Compile
- Lucide README Icons
- Session
- HttpRequest
- children
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- script.rs
- Bug Report Template
- Feature Request Template
- ResponseDiff.tsx
- Conns
- meta
- Kafka Commands
- PR Checklist
- gRPC Previews
- Enforcement Ladder
- ResponsePane.tsx
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- themes.ts
- JsonTable.tsx
- GqlPane.tsx
- Repo Doc Files
- gRPC Errors
- Step
- decode_details
- SioEvent
- Kafka Preview
- Issue Template Config
- Tauri Capabilities
- App Icon 128 & 150
- PR Template
- environments
- aws.rs
- ExportModal.tsx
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
- createSessions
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
- BinaryBody.tsx
- sessions.ts
- MessageDescriptor
- ci.yml
- curl.ts
- Modals.tsx
- Timing.tsx
- .timing
- Home.tsx
- ResponseBody.tsx
- http.ts
- GqlSubResponse.tsx
- codegen.ts
- hoppscotch.ts
- scripts
- collection
- package.json
- vars.ts
- UrlInput.tsx
- http.rs
- authentication
- check-version.mjs
- headers
- scripts
- http.rs
- SettingsModal.tsx
- highlightLines
- Apidog Visual Reference
- VariablesModal.tsx
- RequestBody
- net_test
- Error
- ws.rs
- formats/common.ts
- connect
- Net
- codegen.test.ts
- timing.rs
- varComplete.ts
- Seek
- vite.config.ts
- PhaseName
- Grant
- esbuild
- main.tsx
- ClientAuth
- ConnectLayer
- saveResponse.ts
- fake.ts
- script.ts
- PubsubEvent
- model.ts
- serialize

## God Nodes (most connected - your core abstractions)
1. `useStore` - 153 edges
2. `State` - 105 edges
3. `uid()` - 92 edges
4. `react` - 75 edges
5. `createSessions()` - 67 edges
6. `RequestPane()` - 62 edges
7. `ico` - 55 edges
8. `kv()` - 53 edges
9. `resolve()` - 53 edges
10. `Collection` - 47 edges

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

## Communities (178 total, 20 thin omitted)

### Community 0 - "certs.rs"
Cohesion: 0.05
Nodes (54): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), a_private_key_is_not_taken_for_a_ca(), added_cert_fits(), AddedCertVerifier, an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), CertConfig (+46 more)

### Community 1 - "openapi.ts"
Cohesion: 0.06
Nodes (47): Any, descriptionOf(), parseDoc(), HarRow, fixture(), detect(), Node, fixture() (+39 more)

### Community 2 - "MQTT Packet Codec"
Cohesion: 0.07
Nodes (54): Ack, broken_packets_are_errors(), ConnAck, connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect (+46 more)

### Community 3 - "openapiExport.ts"
Cohesion: 0.15
Nodes (25): addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi(), FLOW (+17 more)

### Community 4 - "net.rs"
Cohesion: 0.09
Nodes (16): ALWAYS_DIRECT, bootstrap(), custom_group(), lists_cover_subdomains(), matches_any(), NET, NetCheck, NetStep (+8 more)

### Community 5 - "brunoExport.ts"
Cohesion: 0.15
Nodes (25): BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+17 more)

### Community 6 - "MqttResponse.tsx"
Cohesion: 0.07
Nodes (55): icoLg, AckRow(), ACKS, FAILED, keyText(), num(), parseMaybe(), PartitionFilter() (+47 more)

### Community 7 - "jwt.rs"
Cohesion: 0.14
Nodes (20): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+12 more)

### Community 8 - "GrpcPane.tsx"
Cohesion: 0.08
Nodes (28): MethodPicker(), Props, SchemaEditor(), Section, time(), defaultGrpc(), emit(), GrpcEvent (+20 more)

### Community 9 - "RequestPane.tsx"
Cohesion: 0.08
Nodes (68): GqlQueryEditor(), GqlSubSettings(), resolveForCheck(), GrpcRequestPane(), MessageEditor(), HeadersSection(), AuthEditor(), KafkaRequestPane() (+60 more)

### Community 10 - "Transfer/Shortcuts/Certs Previews"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 11 - "insomnia.ts"
Cohesion: 0.08
Nodes (45): yaml@2.6.1, yaml, AUTH_NAME, hoistVars(), convertAuth(), convertBody(), convertNodes(), convertRequest() (+37 more)

### Community 12 - "Kafka Protocol Calls"
Cohesion: 0.05
Nodes (15): broker_lists(), DEFAULT_TIMEOUT, FETCH_BYTES, FETCH_WAIT_MS, Io, MAX_FAILS, MAX_FRAME, murmur2() (+7 more)

### Community 13 - "PubsubPane.tsx"
Cohesion: 0.09
Nodes (41): AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker(), Loaded, ProjectPicker() (+33 more)

### Community 14 - "assert.ts"
Cohesion: 0.05
Nodes (71): AssertEditor(), START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual() (+63 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.11
Nodes (55): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+47 more)

### Community 16 - "types.ts"
Cohesion: 0.12
Nodes (22): fetchText(), col(), dir(), env(), example(), req(), spec(), collection() (+14 more)

### Community 17 - "Sidebar.tsx"
Cohesion: 0.09
Nodes (30): RenameField(), renameTab(), TitleName(), CollectionView(), containerIds(), DragCtx, DragItem, Drop (+22 more)

### Community 18 - "Release Workflow"
Cohesion: 0.05
Nodes (40): outputs, runs-on, steps, GITHUB_TOKEN, TAURI_SIGNING_PRIVATE_KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD, jobs, create-release (+32 more)

### Community 19 - "auth.rs"
Cohesion: 0.07
Nodes (46): access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached, Creds (+38 more)

### Community 20 - "App Store Actions"
Cohesion: 0.03
Nodes (4): DropWhere, State, ExampleRef, ProjectMeta

### Community 21 - "mqtt.rs"
Cohesion: 0.06
Nodes (42): Cmd, Close, Publish, Subs, conn_info(), connect_and_run(), ConnInfo, DEFAULT_TIMEOUT (+34 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.08
Nodes (52): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+44 more)

### Community 23 - "useStore"
Cohesion: 0.07
Nodes (42): react, @tauri-apps/plugin-dialog, App(), AppStrip(), SIDEBAR_DEFAULT, stack(), useTypeTokens(), BuildTag() (+34 more)

### Community 24 - "files.rs"
Cohesion: 0.06
Nodes (56): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+48 more)

### Community 25 - "model.ts"
Cohesion: 0.10
Nodes (43): findFolder(), settingsOf(), tidyInherited(), blankRow(), cloneNode(), cloneRequest(), findNode(), insertNode() (+35 more)

### Community 26 - "WsResponse.tsx"
Cohesion: 0.15
Nodes (26): StatusLine(), StatusLine(), StatusLine(), StatusLine(), StatusLine(), useStickToBottom(), useTicker(), AckWait() (+18 more)

### Community 27 - "inherit.ts"
Cohesion: 0.16
Nodes (26): ChainedScript, collectionLevel(), ENGINE_ONLY, flattenInherited(), folderLevel(), foldersTo(), headerOnly(), inheritedHeaders() (+18 more)

### Community 28 - "README Icons & Prelude"
Cohesion: 0.06
Nodes (23): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours (+15 more)

### Community 29 - "Session"
Cohesion: 0.19
Nodes (10): ack_event(), Emit, End, Client, Lost, Server, Outgoing, Session (+2 more)

### Community 30 - "model.ts"
Cohesion: 0.11
Nodes (31): zustand, SectionTab, capEnvironments(), collectionIdOf(), snapshotTab(), emptyData(), GetState, liveData() (+23 more)

### Community 31 - "QuickOpen.tsx"
Cohesion: 0.08
Nodes (14): ExIcon(), Fields, fuzzy(), Item, Marked(), Method(), METHOD_WORDS, pathOf() (+6 more)

### Community 32 - "CodeArea.tsx"
Cohesion: 0.11
Nodes (28): charWidth(), charWidths, CodeArea(), Popup, Props, VarTip(), closerEdit(), CLOSERS (+20 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 34 - "gRPC Metadata & Reflection"
Cohesion: 0.10
Nodes (13): describe(), ERROR_DETAILS_PROTO, example(), reflect_impl!, MAX_MESSAGE, MethodInfo, protos_compile_and_describe(), RpcStatus (+5 more)

### Community 35 - "App Icon & Window SVGs"
Cohesion: 0.09
Nodes (28): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide arrow-right-left icon, Lucide ban icon, Lucide check icon, Lucide circle-help icon, Lucide code-xml icon, Lucide database icon (+20 more)

### Community 36 - "oauth.rs"
Cohesion: 0.10
Nodes (32): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), Failed, form_encode() (+24 more)

### Community 37 - "CertificatesPane.tsx"
Cohesion: 0.12
Nodes (25): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), FilePick(), KEY_FILES, PFX_FILES, pickOne() (+17 more)

### Community 38 - "pmComplete.ts"
Cohesion: 0.12
Nodes (25): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+17 more)

### Community 39 - "scrub.ts"
Cohesion: 0.19
Nodes (31): addressLike(), basicKept(), blankHarEnv(), blankKv(), blankSecretJson(), blankSecretKv(), blankSecretXml(), blankValues() (+23 more)

### Community 40 - "pubsub.rs"
Cohesion: 0.09
Nodes (34): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+26 more)

### Community 41 - "mask.ts"
Cohesion: 0.13
Nodes (31): allRequests(), ExampleModal(), key(), statusName(), applyMasks(), COOKIE_ATTRS, COOKIE_FLAGS, findSensitive() (+23 more)

### Community 42 - "har.ts"
Cohesion: 0.15
Nodes (18): mergeQuery(), SavedResponse, exportHar(), harBody(), harFormat, harHeaders(), HarOptions, harPlan() (+10 more)

### Community 43 - "ntlm.rs"
Cohesion: 0.14
Nodes (20): authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS, hmac_md5(), hmac_md5_rfc2202() (+12 more)

### Community 44 - "KafkaEvent"
Cohesion: 0.12
Nodes (16): ack_event(), chrono_now_ms(), Header, KafkaEvent, Close, Connected, Failed, Message (+8 more)

### Community 45 - "Cache Workflow"
Cohesion: 0.08
Nodes (24): jobs, macos, runs-on, steps, strategy, target, name, on (+16 more)

### Community 46 - "send.ts"
Cohesion: 0.08
Nodes (29): @tauri-apps/api, cancel(), send(), BROKER, isSession(), isStreaming(), Kind, KINDS (+21 more)

### Community 47 - "Tauri Config"
Cohesion: 0.08
Nodes (24): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+16 more)

### Community 48 - "AboutModal.tsx"
Cohesion: 0.08
Nodes (41): @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson() (+33 more)

### Community 49 - "native.ts"
Cohesion: 0.19
Nodes (24): GRANT_NAME, fill(), importNative(), NATIVE_VERSION, num(), oneOf(), pairs(), rows() (+16 more)

### Community 50 - "pubsub/tests.rs"
Cohesion: 0.08
Nodes (17): jwt(), sub_path(), temp_name(), b64url_decode(), inspect_reads_a_key_file_without_going_online(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live() (+9 more)

### Community 51 - "Kafka Metadata & SASL"
Cohesion: 0.22
Nodes (10): Broker, Cluster, Conn, Failure, hint_for(), Leader, open(), Opts (+2 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.10
Nodes (17): Graph Update Hooks (PostToolUse + post-commit), AI Agents Guidance (read AGENTS.md, run graphify update), Conventional Commits Policy, Contributing Guide, Principles, Architecture, Import and export, Network and TLS (+9 more)

### Community 53 - "Changelog Releases"
Cohesion: 0.10
Nodes (22): [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, [0.1.6] - 2026-11-16, Added, Added, Added, Changed (+14 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.11
Nodes (22): Actions Palette (Shift+Cmd+P), Added, Fixed, Quick Open (Cmd+P fuzzy search), [Unreleased], certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep) (+14 more)

### Community 55 - "gRPC Dynamic Calls"
Cohesion: 0.17
Nodes (15): Call, emit_message(), find_method(), grpc_invoke(), grpc_send(), GrpcEvent, End, Headers (+7 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.11
Nodes (18): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data?, <img src="docs/assets/icons/download.svg" width="24" height="24" align="top" alt="" /> Get it (+10 more)

### Community 57 - "Kafka/WS/SIO Previews"
Cohesion: 0.13
Nodes (19): Kafka Advertised Listener Error, Kafka Produce Record (key, partition, value), Preview Screen Switcher (data-screen), Kafka Topic Partition View, Socket.IO Emit with Ack, Engine.IO Handshake View, Socket.IO Event Name Filter, Socket.IO Namespace connect_error (+11 more)

### Community 58 - "gRPC Proto Compile"
Cohesion: 0.20
Nodes (16): cached_pool(), CallGuard, compile_protos(), grpc_cancel(), grpc_describe(), grpc_end(), GrpcState, InvokeRequest (+8 more)

### Community 59 - "Lucide README Icons"
Cohesion: 0.12
Nodes (18): Lucide Icon Set (ISC license, stroke #3d74ec, 24x24), Map Icon (folded map, README 'Where things live' project layout), Messages-Square Icon (two speech bubbles, README Socket.IO section), Network Icon (hierarchy of three nodes, README gRPC section), Package Icon (3D box, README Import and export section), Palette Icon (paint palette, README Make it yours theming section), Paperclip Icon (attachment clip, README License keep LICENSE/NOTICE), Plug-Zap Icon (plug with lightning bolt, README WebSocket section) (+10 more)

### Community 60 - "Session"
Cohesion: 0.14
Nodes (16): Api, ApiErr, attributes_of(), dead_letter_of(), delivery(), Emit, Fail, nonempty() (+8 more)

### Community 61 - "HttpRequest"
Cohesion: 0.14
Nodes (13): build_multipart(), ClientOpts, drain(), execute(), HttpRequest, mime_of(), read_body_file(), RequestOptions (+5 more)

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
Cohesion: 0.06
Nodes (41): ABOUT, build(), CHECK_UPDATES, CLOSE_TAB, CLOSE_WINDOW, on_event(), run(), set_dev_dock_icon() (+33 more)

### Community 66 - "Bug Report Template"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 67 - "Feature Request Template"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 68 - "ResponseDiff.tsx"
Cohesion: 0.08
Nodes (42): when(), canCompare(), Comparable(), ComparePicker(), CompareView(), DiffRows(), HeadCell(), Line() (+34 more)

### Community 69 - "Conns"
Cohesion: 0.11
Nodes (17): C, Cmd, Close, Send, ConnGuard, Conns, Conns<C>, run() (+9 more)

### Community 70 - "meta"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 71 - "Kafka Commands"
Cohesion: 0.29
Nodes (13): Cmd, Close, Pause, Produce, Refresh, Seek, kafka_close(), kafka_pause() (+5 more)

### Community 72 - "PR Checklist"
Cohesion: 0.17
Nodes (12): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+4 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.17
Nodes (12): GraphQL Line Tokenizer, Copy as grpcurl, gRPC Request Message Editor (Fill example), gRPC Request Line, gRPC Response Status, Metadata and Trailers, JSON Line Tokenizer (preview script), voidHTTP gRPC Preview, RPC Method Picker (Service/Method + Unary/Stream tag) (+4 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 75 - "ResponsePane.tsx"
Cohesion: 0.13
Nodes (44): GqlSubResponsePane(), GRPC_LABELS, GrpcResponsePane(), MessageList(), SaveExampleButton(), Sub, UnaryBody(), useLevels() (+36 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.22
Nodes (10): GraphQL Errors Panel, GraphQL Request (HTTP POST), GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+2 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.22
Nodes (9): Address Bar Token Highlighter, App Shell (title strip, rail, sidebar, work area), Request Body Mode Editor, Collections Sidebar Tree, Compact Density Mode, Environment Menu, Stacked / Side-by-side Layout Toggle, voidHTTP Base Restyle Preview (+1 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.31
Nodes (10): Lucide Icon Sprite (v0.460.0), voidHTTP Scripts Preview, pm Scripting API (Postman-compatible), Post-response Script, Pre-request Script, Pre-request Script Failure State, Preview Screen Switcher (data-screen), Script Console (+2 more)

### Community 79 - "themes.ts"
Cohesion: 0.24
Nodes (16): useTheme(), alpha(), contrast(), findScheme(), fit(), Ghostty, hex(), isDark() (+8 more)

### Community 80 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (35): Cell(), keyOf(), Marked(), NestedArray(), ObjectRows(), paths, Sort, SubRows() (+27 more)

### Community 81 - "GqlPane.tsx"
Cohesion: 0.09
Nodes (44): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), Op, OperationPicker() (+36 more)

### Community 83 - "gRPC Errors"
Cohesion: 0.36
Nodes (4): code_name(), ReflectError, Other, Unimplemented

### Community 84 - "Step"
Cohesion: 0.29
Nodes (5): fetch_all(), FetchJob, Step, Command, Fetched

### Community 85 - "decode_details"
Cohesion: 0.33
Nodes (4): decode_details(), EmbeddedFile, error_details_decode(), error_details_pool()

### Community 86 - "SioEvent"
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

### Community 94 - "ExportModal.tsx"
Cohesion: 0.09
Nodes (30): Envs, ExportModal(), RichText(), IMPORT_EXTENSIONS, isDir(), pickFolder(), pickImportFile(), pickSavePath() (+22 more)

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
Nodes (14): dependencies, lucide-react@^1.75.0, react@^18.3.1, react-dom@^18.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-process@^2 (+6 more)

### Community 111 - "createSessions"
Cohesion: 0.08
Nodes (52): AuthEditor(), FilterInput(), MessageEditor(), MqttRequestPane(), NumField(), Props, PropsEditor(), QosSeg() (+44 more)

### Community 112 - "bruno.ts"
Cohesion: 0.08
Nodes (44): awsOf(), brunoFormat, brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems(), convertRequest() (+36 more)

### Community 113 - "src/auth.rs"
Cohesion: 0.10
Nodes (17): AwsIn, Header, Query, challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), h(), pick() (+9 more)

### Community 125 - "BinaryBody.tsx"
Cohesion: 0.19
Nodes (13): BinaryBody(), dirOf(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, tilde() (+5 more)

### Community 126 - "sessions.ts"
Cohesion: 0.04
Nodes (55): CodeLang, Schemes, ParsedGrpcurl, b64(), connectKafka(), kafkaClose(), KafkaEvent, KafkaFailure (+47 more)

### Community 127 - "MessageDescriptor"
Cohesion: 0.14
Nodes (5): apply_metadata(), DynamicCodec, DynamicDecoder, DynamicEncoder, metadata_list()

### Community 128 - "ci.yml"
Cohesion: 0.07
Nodes (28): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+20 more)

### Community 129 - "curl.ts"
Cohesion: 0.15
Nodes (16): ANSI, decodeForm(), formFlag(), LONG_VALUE, looksForm(), looksJson(), parseCurl(), ParsedCurl (+8 more)

### Community 130 - "Modals.tsx"
Cohesion: 0.18
Nodes (13): Modals(), MoveModal(), Path(), PlaceTree(), ProjectModal(), PromptModal(), SaveModal(), PROJECT_COLORS (+5 more)

### Community 131 - "Timing.tsx"
Cohesion: 0.17
Nodes (17): before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), failMessage(), HINT (+9 more)

### Community 132 - ".timing"
Cohesion: 0.20
Nodes (10): urls(), fresh_tls_connection(), ms(), plain_http_is_all_tcp(), reused_connection_has_only_the_exchange(), run(), t(), timeout_in_tls_leaves_tls_open() (+2 more)

### Community 133 - "Home.tsx"
Cohesion: 0.20
Nodes (17): Bucket, bucketOf(), BUCKETS, Entry, FIRST_RUN_PICKS, greeting(), Home(), hostOf() (+9 more)

### Community 134 - "ResponseBody.tsx"
Cohesion: 0.13
Nodes (7): EXAMPLES, Filtered, filters, markMatches(), Slot, WsResult, RequestTab

### Community 135 - "http.ts"
Cohesion: 0.16
Nodes (17): EngineAuth, engineAuth(), gqlAsHttp(), base64Utf8(), CONTENT_TYPES, effectiveOptions(), prepare(), Prepared (+9 more)

### Community 136 - "GqlSubResponse.tsx"
Cohesion: 0.09
Nodes (36): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+28 more)

### Community 137 - "codegen.ts"
Cohesion: 0.18
Nodes (22): authNote(), fetchJs(), generateCode(), goCode(), goStr(), header(), headersOf(), httpie() (+14 more)

### Community 138 - "hoppscotch.ts"
Cohesion: 0.12
Nodes (37): blankOAuth2(), oauth2Of(), collectionLevel(), exampleFrom(), reqVarLines(), scriptTag(), arr(), grantOf() (+29 more)

### Community 139 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 140 - "collection"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 141 - "package.json"
Cohesion: 0.15
Nodes (17): devDependencies, @biomejs/biome@2.6.10, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^18.3.11, @types/react-dom@^18.3.1, typescript@^5.6.3, name (+9 more)

### Community 142 - "vars.ts"
Cohesion: 0.12
Nodes (21): Found, ExportInput, Prepared, NativeFile, InheritedHeader, APP_GLOBALS_ID, Budget, dynamic() (+13 more)

### Community 143 - "UrlInput.tsx"
Cohesion: 0.17
Nodes (19): Caret, DELETES, Entry, esc(), getCaret(), inTok(), lo(), markup() (+11 more)

### Community 144 - "http.rs"
Cohesion: 0.09
Nodes (19): body_encoding_round_trips(), BodyEncoding, Base64, Utf8, cancel_request(), ClientKey, form_pairs_are_encoded(), HttpResponse (+11 more)

### Community 145 - "authentication"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 146 - "check-version.mjs"
Cohesion: 0.33
Nodes (3): distinct, tag, versions

### Community 147 - "headers"
Cohesion: 0.67
Nodes (4): headers, headers, name, value

### Community 148 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, scripts, afterResponse, preRequest

### Community 149 - "http.rs"
Cohesion: 0.29
Nodes (17): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+9 more)

### Community 150 - "SettingsModal.tsx"
Cohesion: 0.08
Nodes (31): CODE_SIZES, FontRow(), Hit(), MONO_FONTS, NetworkPane(), PICKS, SchemeDots(), SchemeRow() (+23 more)

### Community 151 - "highlightLines"
Cohesion: 0.18
Nodes (19): EndRow(), MessageRow(), esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines() (+11 more)

### Community 153 - "VariablesModal.tsx"
Cohesion: 0.14
Nodes (24): ClientRow(), MenuItem, MenuState, openAtPointer(), RowMenu(), ExampleRow(), HistoryRow(), EnvColor() (+16 more)

### Community 154 - "RequestBody"
Cohesion: 0.22
Nodes (9): FieldKind, File, Text, MultipartField, RequestBody, File, FormUrlEncoded, Multipart (+1 more)

### Community 155 - "net_test"
Cohesion: 0.22
Nodes (10): connect_any(), http_connect(), http_connect_tunnel(), net_test(), parse_proxy(), Proxy, proxy_addresses(), ProxyKind (+2 more)

### Community 156 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 157 - "ws.rs"
Cohesion: 0.09
Nodes (17): bad_header_is_an_error(), build_request(), CLOSE_GRACE, echo_and_close(), Handshake, handshake_headers_are_kept_and_extras_added(), header_list(), is_handshake_header() (+9 more)

### Community 158 - "formats/common.ts"
Cohesion: 0.08
Nodes (48): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), FileTab(), Head() (+40 more)

### Community 159 - "connect"
Cohesion: 0.25
Nodes (7): address_gets_scheme_and_port(), connect(), parse_address(), describe_error(), root_cause(), current(), lost()

### Community 160 - "Net"
Cohesion: 0.21
Nodes (6): doh_resolver(), Net, net_configure(), NetConfig, Resolve, secure_dns_and_check()

### Community 161 - "codegen.test.ts"
Cohesion: 0.14
Nodes (12): CODE_LANGS, aws, binary, digest, formPost, gen(), jsonPost, multipart (+4 more)

### Community 162 - "timing.rs"
Cohesion: 0.09
Nodes (12): body_end(), connect_end(), Connect<S>, connect_start(), dns_end(), dns_start(), headers(), mark() (+4 more)

### Community 163 - "varComplete.ts"
Cohesion: 0.29
Nodes (11): CompletionItem, BUILT_IN, dynamics(), find(), jsonComment(), openQuote(), rank(), SCOPE_ROLES (+3 more)

### Community 164 - "Seek"
Cohesion: 0.22
Nodes (8): kafka_connect(), KafkaRequest, Seek, Earliest, Last, Latest, Offset, Time

### Community 165 - "vite.config.ts"
Cohesion: 0.29
Nodes (6): vite@^5.4.10, @vitejs/plugin-react@^4.3.2, vite, @vitejs/plugin-react, devBuild(), git()

### Community 166 - "PhaseName"
Cohesion: 0.25
Nodes (8): Phase, PhaseName, Dns, Download, Tcp, Tls, Wait, Timing

### Community 167 - "Grant"
Cohesion: 0.33
Nodes (6): Grant, AuthorizationCode, ClientCredentials, Implicit, Password, RefreshToken

### Community 168 - "esbuild"
Cohesion: 0.40
Nodes (3): esbuild@0.21.5, esbuild, root

### Community 170 - "ClientAuth"
Cohesion: 0.67
Nodes (3): ClientAuth, Body, Header

### Community 175 - "saveResponse.ts"
Cohesion: 0.33
Nodes (8): baseName(), clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 177 - "fake.ts"
Cohesion: 0.25
Nodes (5): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName

### Community 178 - "script.ts"
Cohesion: 0.14
Nodes (18): applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptContext, SNIPPETS, TEXT_BODY, values() (+10 more)

### Community 180 - "PubsubEvent"
Cohesion: 0.22
Nodes (9): PubsubEvent, Close, Connected, Failed, Message, Notice, Paused, Pulled (+1 more)

### Community 190 - "model.ts"
Cohesion: 0.09
Nodes (40): blankJwt(), scriptsOf(), ImportTally, loopbackCallback(), convertAuth(), convertBody(), convertExamples(), convertItems() (+32 more)

### Community 205 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **214 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `T`, `ConnGuard<'_, C>`, `voidhttp` (+209 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1181 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `http.ts` to `GqlSubResponse.tsx`, `RequestPane.tsx`, `send.ts`, `types.ts`, `GqlPane.tsx`, `Contributing Guide`, `model.ts`, `formats/common.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `T` to the rest of the system?**
  _214 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `certs.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.05218365061590145 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `Contributing Guide` to `http.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06363636363636363 - nodes in this community are weakly interconnected._
- **Why does `Architecture` connect `Contributing Guide` to `0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)`, `Repo Doc Files`, `Changelog Releases`, `Quick Open Features Docs`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._