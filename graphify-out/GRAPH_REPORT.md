# Graph Report - voidHTTP  (2026-12-04)

## Corpus Check
- 219 files · ~551,206 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 129 file(s) not represented in the graph (top: .css 105, .bru 13, (none) 7)
- WARNING: 129 of 446 files seen (29%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 4323 nodes · 12145 edges · 205 communities (157 shown, 48 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 330 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e0711562`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- certs.rs
- openapi.ts
- MQTT Packet Codec
- openapiExport.ts
- net.rs
- brunoExport.ts
- send.ts
- RequestPane.tsx
- har.ts
- Transfer/Shortcuts/Certs Previews
- run_over
- Kafka Protocol Calls
- PubsubPane.tsx
- assert.ts
- mqtt/tests.rs
- script.ts
- Sidebar.tsx
- Release Workflow
- auth.rs
- App Store Actions
- mqtt.rs
- grpc.ts
- useStore
- files.rs
- MqttPane.tsx
- insomnia.ts
- useStore
- README Icons & Prelude
- store.ts
- CertificateDer
- src/auth.rs
- main.tsx
- About & Build Previews
- gRPC Metadata & Reflection
- App Icon & Window SVGs
- oauth.rs
- CertificatesPane.tsx
- pmComplete.ts
- mask.ts
- pubsub.rs
- scrub.ts
- UrlInput.tsx
- ntlm.rs
- KafkaEvent
- Cache Workflow
- store.ts
- Tauri Config
- insomnia.ts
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
- dependencies
- children
- TypeScript Config
- Principles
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
- MqttResponse.tsx
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- HistoryEntry
- JsonTable.tsx
- GqlPane.tsx
- Repo Doc Files
- gRPC Errors
- Cmd
- EmbeddedFile
- SioEvent
- Kafka Preview
- Issue Template Config
- Tauri Capabilities
- App Icon 128 & 150
- PR Template
- environments
- aws.rs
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
- KafkaResponse.tsx
- GqlSubResponse.tsx
- inherit.ts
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
- types.ts
- MessageDescriptor
- fake.ts
- Home.tsx
- sessions.ts
- gqlSub.ts
- http.ts
- bodyfile.rs
- Timing.tsx
- assert.ts
- http.rs
- codegen.ts
- updater.ts
- tls_config
- collection
- devDependencies
- lib.rs
- .produce
- TimedSessions
- authentication
- headers
- scripts
- HttpRequest
- themes.ts
- GrpcResponse.tsx
- BinaryBody.tsx
- pubsub_connect
- GrpcState
- ws.rs
- react
- jwt.rs
- ImportModal.tsx
- varComplete.ts
- net.ts
- saveResponse.ts
- ResponseBody.tsx
- UpdatesPane.tsx
- types.ts
- Conns
- vars.ts
- <img src="docs/assets/icons/sparkles.svg" width="24" height="24" align="top" alt="" /> What it does
- Grant
- varsFormat.ts
- digest.rs
- Value
- PubsubEvent
- Refs
- SavedRef
- ExampleRef
- BodyEncoding
- postman.ts
- Connect<S>
- root_cause
- PhaseName
- serialize

## God Nodes (most connected - your core abstractions)
1. `useStore` - 150 edges
2. `State` - 97 edges
3. `react` - 75 edges
4. `uid()` - 70 edges
5. `createSessions()` - 67 edges
6. `RequestPane()` - 61 edges
7. `ico` - 55 edges
8. `resolve()` - 52 edges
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

## Communities (205 total, 48 thin omitted)

### Community 0 - "certs.rs"
Cohesion: 0.07
Nodes (37): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), a_pfx_opens_with_its_passphrase_only(), a_private_key_is_not_taken_for_a_ca(), an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), CertConfig, certs_configure(), CERTS (+29 more)

### Community 1 - "openapi.ts"
Cohesion: 0.08
Nodes (39): descriptionOf(), Build, buildAuth(), buildBody(), buildExamples(), buildOpenApi(), chooseMedia(), collectRefs() (+31 more)

### Community 2 - "MQTT Packet Codec"
Cohesion: 0.07
Nodes (54): Ack, broken_packets_are_errors(), ConnAck, connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect (+46 more)

### Community 3 - "openapiExport.ts"
Cohesion: 0.11
Nodes (30): yaml, Any, HarRow, Node, Workspace, LoadedSpec, addBody(), addExample() (+22 more)

### Community 4 - "net.rs"
Cohesion: 0.07
Nodes (33): read_request_line(), ALWAYS_DIRECT, bootstrap(), connect_any(), custom_group(), doh_resolver(), http_connect(), http_connect_tunnel() (+25 more)

### Community 5 - "brunoExport.ts"
Cohesion: 0.10
Nodes (32): BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+24 more)

### Community 6 - "send.ts"
Cohesion: 0.10
Nodes (24): scriptChain(), scriptLevel(), isSession(), requestTab(), fakeReady(), GetState, HISTORY_LIMIT, loadingRun (+16 more)

### Community 7 - "RequestPane.tsx"
Cohesion: 0.08
Nodes (59): GrpcRequestPane(), MethodPicker(), Props, SchemaEditor(), Section, time(), HeadersSection(), ScriptOrder() (+51 more)

### Community 9 - "har.ts"
Cohesion: 0.06
Nodes (37): brunoFormat, commandsFormat, commandsSummary(), importCommands(), nameOf(), splitCommands(), Analysis, FormatId (+29 more)

### Community 10 - "Transfer/Shortcuts/Certs Previews"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 11 - "run_over"
Cohesion: 0.16
Nodes (13): conn_info(), connect_and_run(), Failure, Handshake, handshake(), hint_for(), Link, Stream (+5 more)

### Community 12 - "Kafka Protocol Calls"
Cohesion: 0.05
Nodes (11): broker_lists(), DEFAULT_TIMEOUT, FETCH_BYTES, FETCH_WAIT_MS, Io, MAX_FAILS, MAX_FRAME, parse_brokers() (+3 more)

### Community 13 - "PubsubPane.tsx"
Cohesion: 0.10
Nodes (35): @tauri-apps/plugin-dialog, AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker(), Loaded (+27 more)

### Community 14 - "assert.ts"
Cohesion: 0.07
Nodes (45): AssertEditor(), START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual() (+37 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.10
Nodes (55): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+47 more)

### Community 16 - "script.ts"
Cohesion: 0.12
Nodes (19): @tauri-apps/api, ChainedScript, applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptOutput, SNIPPETS (+11 more)

### Community 17 - "Sidebar.tsx"
Cohesion: 0.08
Nodes (34): RenameField(), renameTab(), TitleName(), CollectionView(), containerIds(), DragCtx, DragItem, Drop (+26 more)

### Community 18 - "Release Workflow"
Cohesion: 0.05
Nodes (40): outputs, runs-on, steps, GITHUB_TOKEN, TAURI_SIGNING_PRIVATE_KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD, jobs, create-release (+32 more)

### Community 19 - "auth.rs"
Cohesion: 0.08
Nodes (46): access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached, Creds (+38 more)

### Community 21 - "mqtt.rs"
Cohesion: 0.07
Nodes (39): ack_event(), Cmd, Close, Publish, Subs, ConnInfo, DEFAULT_TIMEOUT, Emit (+31 more)

### Community 22 - "grpc.ts"
Cohesion: 0.08
Nodes (23): clientStreams(), emit(), findMethod(), grpcCancel(), grpcEndSending(), GrpcEvent, grpcSend(), GRPCURL_VALUE (+15 more)

### Community 23 - "useStore"
Cohesion: 0.05
Nodes (35): App(), AppStrip(), SIDEBAR_DEFAULT, stack(), useTypeTokens(), BuildTag(), DropImport(), Mark() (+27 more)

### Community 24 - "files.rs"
Cohesion: 0.13
Nodes (25): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+17 more)

### Community 25 - "MqttPane.tsx"
Cohesion: 0.11
Nodes (39): GqlSubSettings(), resolveForCheck(), MessageEditor(), RecordEditor(), AuthEditor(), FilterInput(), MessageEditor(), MqttRequestPane() (+31 more)

### Community 26 - "insomnia.ts"
Cohesion: 0.15
Nodes (32): requestsOf(), convertAuth(), convertBody(), convertNodes(), convertRequest(), dataVars(), envData(), exportInsomnia() (+24 more)

### Community 27 - "useStore"
Cohesion: 0.16
Nodes (38): GqlSubResponsePane(), GrpcResponsePane(), Failed(), KafkaResponsePane(), Failed(), MqttResponsePane(), Failed(), PubsubResponsePane() (+30 more)

### Community 28 - "README Icons & Prelude"
Cohesion: 0.10
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 29 - "store.ts"
Cohesion: 0.07
Nodes (39): InheritedHeaders(), LevelLink(), LevelStep(), useLevels(), SectionTab, collectionLevel(), ENGINE_ONLY, flattenInherited() (+31 more)

### Community 30 - "CertificateDer"
Cohesion: 0.23
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 31 - "src/auth.rs"
Cohesion: 0.10
Nodes (8): AwsIn, Header, Query, challenge_params_read_quoted_and_bare_values(), EngineAuth, Awsv4, Digest, Ntlm

### Community 32 - "main.tsx"
Cohesion: 0.38
Nodes (4): react-dom@^18.3.1, react-dom, ghost(), installModalExit()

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
Nodes (34): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), ClientAuth, Body (+26 more)

### Community 37 - "CertificatesPane.tsx"
Cohesion: 0.15
Nodes (24): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+16 more)

### Community 38 - "pmComplete.ts"
Cohesion: 0.12
Nodes (25): ALIAS, ARRAY, CHAIN, completionsAt(), DATE, fits(), fn(), itemOf() (+17 more)

### Community 39 - "mask.ts"
Cohesion: 0.14
Nodes (28): allRequests(), ExampleModal(), key(), statusName(), applyMasks(), COOKIE_ATTRS, COOKIE_FLAGS, findSensitive() (+20 more)

### Community 40 - "pubsub.rs"
Cohesion: 0.11
Nodes (29): Cmd, Close, Pause, Publish, Pull, Refresh, DeadLetter, DEFAULT_ENDPOINT (+21 more)

### Community 41 - "scrub.ts"
Cohesion: 0.18
Nodes (32): addressLike(), basicKept(), blankHarEnv(), blankKv(), blankSecretJson(), blankSecretKv(), blankSecretXml(), blankValues() (+24 more)

### Community 42 - "UrlInput.tsx"
Cohesion: 0.17
Nodes (20): Caret, DELETES, Entry, esc(), getCaret(), inTok(), lo(), markup() (+12 more)

### Community 43 - "ntlm.rs"
Cohesion: 0.15
Nodes (18): authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS, hmac_md5(), hmac_md5_rfc2202() (+10 more)

### Community 44 - "KafkaEvent"
Cohesion: 0.11
Nodes (19): Header, kafka_connect(), KafkaEvent, Close, Connected, Failed, Message, Notice (+11 more)

### Community 45 - "Cache Workflow"
Cohesion: 0.08
Nodes (24): jobs, macos, runs-on, steps, strategy, target, name, on (+16 more)

### Community 46 - "store.ts"
Cohesion: 0.09
Nodes (34): findFolder(), settingsOf(), tidyInherited(), insertNode(), mapTree(), snapshotTab(), tabName(), patchSettingsTab() (+26 more)

### Community 47 - "Tauri Config"
Cohesion: 0.08
Nodes (24): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+16 more)

### Community 48 - "insomnia.ts"
Cohesion: 0.08
Nodes (69): awsOf(), brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems(), convertRequest(), importBrunoFolder() (+61 more)

### Community 49 - "native.ts"
Cohesion: 0.14
Nodes (25): fill(), importNative(), NATIVE_VERSION, num(), oneOf(), pairs(), rows(), sane() (+17 more)

### Community 50 - "pubsub/tests.rs"
Cohesion: 0.07
Nodes (20): sub_path(), temp_name(), b64url_decode(), inspect_reads_a_key_file_without_going_online(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_peek_hands_messages_back() (+12 more)

### Community 51 - "Kafka Metadata & SASL"
Cohesion: 0.21
Nodes (10): Broker, Cluster, Conn, Failure, hint_for(), Leader, open(), Opts (+2 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.14
Nodes (11): Apidog Visual Reference, Graph Update Hooks (PostToolUse + post-commit), AI Agents Guidance (read AGENTS.md, run graphify update), Conventional Commits Policy, voidHTTP Design Language (soft edges, Lucide icons, tokens.css), Contributing Guide, Architecture, Import and export (+3 more)

### Community 53 - "Changelog Releases"
Cohesion: 0.08
Nodes (28): [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, [0.1.6] - 2026-11-16, Actions Palette (Shift+Cmd+P), Added, Added, Added (+20 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.10
Nodes (25): 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License), certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff), net.rs (DNS / DoH via hickory, SOCKS5/HTTP proxy, net_test) (+17 more)

### Community 55 - "gRPC Dynamic Calls"
Cohesion: 0.17
Nodes (15): Call, emit_message(), find_method(), grpc_invoke(), GrpcEvent, End, Headers, Message (+7 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.09
Nodes (21): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Two halves, index.html SPA Entry, #root Mount Element, Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client? (+13 more)

### Community 57 - "Kafka/WS/SIO Previews"
Cohesion: 0.13
Nodes (19): Kafka Advertised Listener Error, Kafka Produce Record (key, partition, value), Preview Screen Switcher (data-screen), Kafka Topic Partition View, Socket.IO Emit with Ack, Engine.IO Handshake View, Socket.IO Event Name Filter, Socket.IO Namespace connect_error (+11 more)

### Community 58 - "gRPC Proto Compile"
Cohesion: 0.24
Nodes (14): address_gets_scheme_and_port(), cached_pool(), compile_protos(), connect(), grpc_describe(), load_pool(), parse_address(), pool_key() (+6 more)

### Community 59 - "Lucide README Icons"
Cohesion: 0.12
Nodes (18): Lucide Icon Set (ISC license, stroke #3d74ec, 24x24), Map Icon (folded map, README 'Where things live' project layout), Messages-Square Icon (two speech bubbles, README Socket.IO section), Network Icon (hierarchy of three nodes, README gRPC section), Package Icon (3D box, README Import and export section), Palette Icon (paint palette, README Make it yours theming section), Paperclip Icon (attachment clip, README License keep LICENSE/NOTICE), Plug-Zap Icon (plug with lightning bolt, README WebSocket section) (+10 more)

### Community 60 - "Session"
Cohesion: 0.18
Nodes (16): Api, ApiErr, attributes_of(), data_of(), dead_letter_of(), delivery(), Fail, nonempty() (+8 more)

### Community 61 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, lucide-react@^1.75.0, react@^18.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2, yaml@2.6.1 (+5 more)

### Community 62 - "children"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 64 - "Principles"
Cohesion: 0.21
Nodes (9): Principles, Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), State and Persistence (zustand, debounced 400 ms, atomic writes), Data Locations (~/.config/voidhttp, session.json), Import and Export Formats (voidHTTP, Postman, OpenAPI, HAR, cURL/grpcurl), Moonbase Demo API (docs/examples/moonbase-api.yaml), Postman Compatibility (collections, environments, pm scripts), Secret Blanking on Export (+1 more)

### Community 65 - "script.rs"
Cohesion: 0.13
Nodes (27): app_globals_are_read_last(), async_tests_settle(), chai_edges(), console_is_capped(), errors_carry_the_line(), FAKE, faker_names_resolve_and_load_only_on_use(), globals_are_read_and_kept() (+19 more)

### Community 66 - "Bug Report Template"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 67 - "Feature Request Template"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 68 - "ResponseDiff.tsx"
Cohesion: 0.08
Nodes (46): when(), canCompare(), Comparable(), CompareButton(), ComparePicker(), CompareView(), DiffRows(), HeadCell() (+38 more)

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

### Community 75 - "MqttResponse.tsx"
Cohesion: 0.08
Nodes (36): AckRow(), CloseRow(), ConnectionView(), FAILED, hex(), MessageList(), MessageRow(), num() (+28 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.22
Nodes (10): GraphQL Errors Panel, GraphQL Request (HTTP POST), GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+2 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.22
Nodes (9): Address Bar Token Highlighter, App Shell (title strip, rail, sidebar, work area), Request Body Mode Editor, Collections Sidebar Tree, Compact Density Mode, Environment Menu, Stacked / Side-by-side Layout Toggle, voidHTTP Base Restyle Preview (+1 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.31
Nodes (10): Lucide Icon Sprite (v0.460.0), voidHTTP Scripts Preview, pm Scripting API (Postman-compatible), Post-response Script, Pre-request Script, Pre-request Script Failure State, Preview Screen Switcher (data-screen), Script Console (+2 more)

### Community 80 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (35): Cell(), keyOf(), Marked(), NestedArray(), ObjectRows(), paths, Sort, SubRows() (+27 more)

### Community 81 - "GqlPane.tsx"
Cohesion: 0.07
Nodes (48): Args(), DocsBrowser(), fieldCount(), FieldRow(), GqlQueryEditor(), KIND_LABEL, kindLabel(), Op (+40 more)

### Community 83 - "gRPC Errors"
Cohesion: 0.36
Nodes (4): code_name(), ReflectError, Other, Unimplemented

### Community 84 - "Cmd"
Cohesion: 0.20
Nodes (8): Cmd, Close, Refresh, fetch_all(), FetchJob, Step, Command, Fetched

### Community 85 - "EmbeddedFile"
Cohesion: 0.18
Nodes (6): decode_details(), DynamicEncoder, EmbeddedFile, error_details_decode(), error_details_pool(), File

### Community 86 - "SioEvent"
Cohesion: 0.07
Nodes (41): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, collect(), CONNECT (+33 more)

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
Nodes (20): amz_date(), amz_now(), aws_test_suite(), C, canonical_query(), canonical_uri(), Creds, date_format() (+12 more)

### Community 94 - "store.rs"
Cohesion: 0.18
Nodes (22): app_data_dir(), copy_atomic(), doc_path(), load_response(), load_state(), local_dir(), LOCAL_DOCS, migrate_to_vault() (+14 more)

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

### Community 111 - "KafkaResponse.tsx"
Cohesion: 0.15
Nodes (18): AckRow(), ACKS, FAILED, keyText(), num(), parseMaybe(), PartitionFilter(), RecordList() (+10 more)

### Community 112 - "GqlSubResponse.tsx"
Cohesion: 0.08
Nodes (45): closeLabel(), EndRow(), EventList(), EventRow(), InitFailed(), maskedPayload(), openSection(), Row (+37 more)

### Community 113 - "inherit.ts"
Cohesion: 0.09
Nodes (42): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+34 more)

### Community 125 - "SettingsModal.tsx"
Cohesion: 0.10
Nodes (15): CODE_SIZES, Hit(), MONO_FONTS, PICKS, SchemeDots(), SchemeRow(), UI_FONTS, UI_SIZES (+7 more)

### Community 126 - "types.ts"
Cohesion: 0.06
Nodes (36): ParsedGrpcurl, GqlDef, GqlSubDef, GqlSubSession, GrpcDef, GrpcEnd, GrpcMessage, GrpcStream (+28 more)

### Community 127 - "MessageDescriptor"
Cohesion: 0.22
Nodes (4): apply_metadata(), DynamicCodec, DynamicDecoder, metadata_list()

### Community 128 - "fake.ts"
Cohesion: 0.25
Nodes (5): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName

### Community 129 - "Home.tsx"
Cohesion: 0.17
Nodes (16): Bucket, bucketOf(), BUCKETS, Entry, FIRST_RUN_PICKS, greeting(), Home(), hostOf() (+8 more)

### Community 130 - "sessions.ts"
Cohesion: 0.06
Nodes (60): b64(), connectKafka(), defaultKafka(), isKafka(), kafkaClose(), KafkaEvent, KafkaFailure, kafkaPause() (+52 more)

### Community 131 - "gqlSub.ts"
Cohesion: 0.13
Nodes (12): errorsOf(), GQL_CLOSE_NAMES, GqlSubDriver, gqlSubDriver(), GqlSubProtocol, parseJson(), PreparedGqlSub, prepareGqlSub() (+4 more)

### Community 132 - "http.ts"
Cohesion: 0.10
Nodes (26): Sending an HTTP request, EngineAuth, engineAuth(), emit(), fetchGqlSchema(), gqlSchemaKey(), listeners, loadGqlSchemaFile() (+18 more)

### Community 133 - "bodyfile.rs"
Cohesion: 0.22
Nodes (9): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+1 more)

### Community 134 - "Timing.tsx"
Cohesion: 0.20
Nodes (15): before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), HINT, LABEL (+7 more)

### Community 135 - "assert.ts"
Cohesion: 0.14
Nodes (17): child(), children(), CMP, equal(), evaluate(), Expr, has(), isObj() (+9 more)

### Community 136 - "http.rs"
Cohesion: 0.11
Nodes (29): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), body_encoding_round_trips(), cancel_request() (+21 more)

### Community 137 - "codegen.ts"
Cohesion: 0.09
Nodes (37): authNote(), CODE_LANGS, CodeLang, fetchJs(), generateCode(), goCode(), goStr(), header() (+29 more)

### Community 138 - "updater.ts"
Cohesion: 0.17
Nodes (13): Notes(), UpdateChip(), checkForUpdate(), hasPendingUpdate(), installUpdate(), message(), NOTE_PREFIX, noteLines() (+5 more)

### Community 139 - "tls_config"
Cohesion: 0.18
Nodes (14): Certs, certs_has_passphrase(), certs_inspect_client(), client_id_for(), client_label(), ClientCert, current(), entry() (+6 more)

### Community 140 - "collection"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 141 - "devDependencies"
Cohesion: 0.08
Nodes (28): devDependencies, esbuild@0.21.5, @tauri-apps/cli@^2.0.0, @types/react@^18.3.11, @types/react-dom@^18.3.1, typescript@^5.6.3, vite@^5.4.10, @vitejs/plugin-react@^4.3.2 (+20 more)

### Community 142 - "lib.rs"
Cohesion: 0.14
Nodes (8): ABOUT, build(), CHECK_UPDATES, CLOSE_TAB, CLOSE_WINDOW, on_event(), run(), set_dev_dock_icon()

### Community 143 - ".produce"
Cohesion: 0.17
Nodes (9): ack_event(), chrono_now_ms(), murmur2(), murmur2_matches_the_java_client(), Produce, produce_error(), record_event(), show() (+1 more)

### Community 145 - "authentication"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 147 - "headers"
Cohesion: 0.67
Nodes (4): headers, headers, name, value

### Community 148 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, scripts, afterResponse, preRequest

### Community 149 - "HttpRequest"
Cohesion: 0.09
Nodes (20): build_multipart(), ClientOpts, drain(), execute(), FieldKind, File, Text, form_pairs_are_encoded() (+12 more)

### Community 150 - "themes.ts"
Cohesion: 0.24
Nodes (16): useTheme(), alpha(), contrast(), findScheme(), fit(), Ghostty, hex(), isDark() (+8 more)

### Community 151 - "GrpcResponse.tsx"
Cohesion: 0.13
Nodes (23): EndRow(), GRPC_LABELS, MessageList(), MessageRow(), SaveExampleButton(), StatusLine(), Sub, UnaryBody() (+15 more)

### Community 153 - "BinaryBody.tsx"
Cohesion: 0.18
Nodes (14): BinaryBody(), dirOf(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, tilde() (+6 more)

### Community 154 - "pubsub_connect"
Cohesion: 0.16
Nodes (7): check_id(), check_request(), Emit, pubsub_connect(), PubsubRequest, run(), requests_are_checked_before_anything_is_sent()

### Community 155 - "GrpcState"
Cohesion: 0.38
Nodes (5): CallGuard, grpc_cancel(), grpc_end(), grpc_send(), GrpcState

### Community 157 - "ws.rs"
Cohesion: 0.09
Nodes (20): Kv, current(), SioRequest, bad_header_is_an_error(), build_request(), CLOSE_GRACE, echo_and_close(), Handshake (+12 more)

### Community 162 - "react"
Cohesion: 0.12
Nodes (24): react, CodeModal(), ico, Props, Row, Modals(), MoveModal(), Path() (+16 more)

### Community 164 - "jwt.rs"
Cohesion: 0.19
Nodes (16): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+8 more)

### Community 165 - "ImportModal.tsx"
Cohesion: 0.12
Nodes (33): HarReview(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), fetchText(), FileTab() (+25 more)

### Community 166 - "varComplete.ts"
Cohesion: 0.26
Nodes (12): Popup, Completion, BUILT_IN, dynamics(), find(), jsonComment(), openQuote(), rank() (+4 more)

### Community 167 - "net.ts"
Cohesion: 0.22
Nodes (12): NetworkPane(), apply(), checkHost(), DEFAULT_NET, DNS_PROVIDERS, listeners, NetCheck, netSettings() (+4 more)

### Community 168 - "saveResponse.ts"
Cohesion: 0.26
Nodes (9): @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-opener, clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile() (+1 more)

### Community 169 - "ResponseBody.tsx"
Cohesion: 0.17
Nodes (9): BodyViewer(), EXAMPLES, Filtered, filters, markMatches(), Read, compile(), query() (+1 more)

### Community 171 - "UpdatesPane.tsx"
Cohesion: 0.11
Nodes (28): DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS, LicenseJson(), Status() (+20 more)

### Community 172 - "types.ts"
Cohesion: 0.04
Nodes (66): Envs, ExportModal(), RichText(), Found, DEFAULT_CALLBACK, JWT_ALGS, pickFolder(), pickSavePath() (+58 more)

### Community 173 - "Conns"
Cohesion: 0.11
Nodes (16): Cmd, Close, Send, ConnGuard, Conns, Conns<C>, run(), ws_close() (+8 more)

### Community 174 - "vars.ts"
Cohesion: 0.07
Nodes (49): charWidth(), charWidths, CodeArea(), Props, countLabel(), EnvMenu(), UrlTab(), MenuItem (+41 more)

### Community 176 - "<img src="docs/assets/icons/sparkles.svg" width="24" height="24" align="top" alt="" /> What it does"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 177 - "Grant"
Cohesion: 0.33
Nodes (6): Grant, AuthorizationCode, ClientCredentials, Implicit, Password, RefreshToken

### Community 178 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 180 - "digest.rs"
Cohesion: 0.30
Nodes (11): challenge_params(), answer(), h(), pick(), prefers_sha256_challenge(), rfc2617_example(), rfc7616_sha256_example(), hex() (+3 more)

### Community 181 - "Value"
Cohesion: 0.28
Nodes (6): endless_loop_is_stopped(), endless_promise_jobs_are_stopped(), fail(), opts(), run(), run_script()

### Community 184 - "PubsubEvent"
Cohesion: 0.22
Nodes (9): PubsubEvent, Close, Connected, Failed, Message, Notice, Paused, Pulled (+1 more)

### Community 189 - "BodyEncoding"
Cohesion: 0.50
Nodes (3): BodyEncoding, Base64, Utf8

### Community 190 - "postman.ts"
Cohesion: 0.11
Nodes (35): blankJwt(), blankOAuth2(), jwtUsesSecret(), oauth2Of(), exampleFrom(), grantOf(), ImportTally, jwtAlgOf() (+27 more)

### Community 193 - "Connect<S>"
Cohesion: 0.24
Nodes (3): Connect, Connect<S>, ConnectLayer

### Community 194 - "root_cause"
Cohesion: 0.67
Nodes (3): describe_error(), root_cause(), lost()

### Community 195 - "PhaseName"
Cohesion: 0.33
Nodes (6): PhaseName, Dns, Download, Tcp, Tls, Wait

### Community 205 - "serialize"
Cohesion: 0.39
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **215 isolated node(s):** `Refs`, `voidHTTP App Icon`, `#root Mount Element`, `Challenge`, `Redirect` (+210 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1194 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **48 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `http.ts` to `gqlSub.ts`, `ImportModal.tsx`, `send.ts`, `MqttPane.tsx`, `store.ts`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **What connects `Refs`, `voidHTTP App Icon`, `#root Mount Element` to the rest of the system?**
  _215 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `certs.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.06801346801346801 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `http.ts` to `Contributing Guide`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08350951374207188 - nodes in this community are weakly interconnected._
- **Why does `Architecture` connect `Contributing Guide` to `Principles`, `http.ts`, `Repo Doc Files`, `Changelog Releases`, `Quick Open Features Docs`, `Code of Conduct & Security`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._