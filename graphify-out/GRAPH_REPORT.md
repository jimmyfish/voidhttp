# Graph Report - voidHTTP  (2026-12-13)

## Corpus Check
- 339 files · ~722,314 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 153 file(s) not represented in the graph (top: .css 128, .bru 13, (none) 7)
- WARNING: 153 of 571 files seen (27%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 5340 nodes · 16053 edges · 240 communities (186 shown, 54 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 527 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `886da95b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- UrlInput.tsx
- GqlSubResponse.tsx
- ref_bun_test
- openapiExport.ts
- store.ts
- useStore
- Icon.tsx
- sessions.ts
- sessions.ts
- cookies.rs
- JsonTable.tsx
- pmComplete.ts
- cookies/tests.rs
- MqttPane.tsx
- scrub.ts
- mqtt/tests.rs
- lib/auth.ts
- codegen.ts
- AboutModal.tsx
- Modals.tsx
- GqlSubResponse.tsx
- mqtt.rs
- lib/auth.ts
- certs.rs
- Link
- bruno.ts
- mqtt/tests.rs
- uid
- inherit.ts
- GqlSchemaDocs.tsx
- CookieJarModal.tsx
- GqlSchemaDocs.tsx
- brunoExport.ts
- About & Build Previews
- grpc.rs
- PubsubPickers.tsx
- themes.ts
- model.ts
- run_call
- Icon.tsx
- themes.ts
- bruno.ts
- store.rs
- GqlSubResponse.tsx
- brunoExport.ts
- Link
- har.ts
- values.rs
- types.ts
- formats/scripts.ts
- kafka/conn.rs
- Contributing Guide
- jwt.rs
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
- openapiExport.ts
- bundle.mjs
- RunnerResults.tsx
- ResponsePane.tsx
- JsonTable.tsx
- meta
- names
- CodeArea.tsx
- gRPC Previews
- Enforcement Ladder
- activity.ts
- GraphQL Previews
- Base Preview Shell
- Scripts Preview
- react
- NetworkPane.tsx
- Session
- Repo Doc Files
- ExportModal.tsx
- formats/common.ts
- types.ts
- Kv
- insomnia.ts
- Issue Template Config
- hoppscotch.ts
- PR Template
- environments
- App.tsx
- ResponseBody.tsx
- TODO
- SioEvent
- DynamicCodec
- http.rs
- platform.ts
- highlightLines
- grpc.ts
- values.rs
- scope
- graphql.ts
- Icon 44
- Icon 71
- dependencies
- timing.rs
- Apidog Reference
- Timing.tsx
- Session
- store.ts
- PingVoid.tsx
- mqtt.ts
- KV
- Icon 64
- Icon 89
- Store Logo
- Rust Entry Point
- mqtt/types.rs
- App Icon SVG
- Cargo Crate
- Themes & Fonts Docs
- Wishlist
- .new
- CodeArea.tsx
- assert.ts
- with
- main.tsx
- Conns
- ico
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- TimedSessions
- AuthReq
- Error
- AboutModal.tsx
- gqlSchema.ts
- net_test
- package.json
- SendButton.tsx
- schema.rs
- codegen.test.ts
- authentication
- UrlInput.tsx
- Net
- scripts
- fold.ts
- scripts
- send.ts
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
- vars.ts
- duration
- saveResponse.ts
- RequestBody
- dependencies
- Collection
- vite.config.ts
- opts.rs
- send_once
- MqttPane.tsx
- Connect<S>
- varsFormat.ts
- icons.test.ts
- run
- connect
- Grant
- serialize
- .timing
- row
- HttpState
- super
- PhaseName
- jsonc.ts
- tabs.test.ts
- RequestTab

## God Nodes (most connected - your core abstractions)
1. `useStore` - 183 edges
2. `PhIcon()` - 121 edges
3. `State` - 116 edges
4. `uid()` - 102 edges
5. `react` - 99 edges
6. `ico` - 74 edges
7. `CodeArea()` - 73 edges
8. `newRequest()` - 68 edges
9. `Collection` - 61 edges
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

## Communities (240 total, 54 thin omitted)

### Community 0 - "UrlInput.tsx"
Cohesion: 0.10
Nodes (33): CompleteMenu(), EDGE, GAP, LIST_MAX, Popup, Props, Caret, DELETES (+25 more)

### Community 1 - "GqlSubResponse.tsx"
Cohesion: 0.09
Nodes (79): StatusLine(), ArrowDown(), ArrowUp(), Copy(), CornerDownLeft(), icoLg, Pause(), Plug() (+71 more)

### Community 2 - "ref_bun_test"
Cohesion: 0.06
Nodes (38): example(), fixture(), req(), tab(), ScriptOutput, done, kv(), request() (+30 more)

### Community 3 - "openapiExport.ts"
Cohesion: 0.06
Nodes (44): Any, descriptionOf(), ImportFormat, HarRow, Node, Workspace, Build, buildAuth() (+36 more)

### Community 4 - "store.ts"
Cohesion: 0.07
Nodes (39): SectionTab, capEnvironments(), collectionIdOf(), snapshotTab(), emptyData(), GetState, HISTORY_LIMIT, liveData() (+31 more)

### Community 5 - "useStore"
Cohesion: 0.08
Nodes (66): react, GrpcRequestPane(), Props, Section, Lock(), LockOpen(), Paperclip(), Unplug() (+58 more)

### Community 6 - "Icon.tsx"
Cohesion: 0.07
Nodes (53): Ack, broken_packets_are_errors(), connack_reason(), Connect, connect_bytes_match_the_spec(), decode(), Disconnect, TooLarge (+45 more)

### Community 7 - "sessions.ts"
Cohesion: 0.06
Nodes (70): @tauri-apps/api, prepareGqlSub(), prepareGrpc(), toWire(), stripJsonComments(), b64(), connectKafka(), isKafka() (+62 more)

### Community 8 - "sessions.ts"
Cohesion: 0.10
Nodes (35): authorize_url(), authorize_url_carries_pkce_and_extras(), browser_grant(), callback_bind(), callback_must_be_loopback_with_port(), client_credentials_round_trip(), ClientAuth, Body (+27 more)

### Community 9 - "cookies.rs"
Cohesion: 0.09
Nodes (25): BAD_DOMAIN, bare(), CookieKey, CookieRow, cookies_clear(), cookies_delete(), cookies_forget(), cookies_list() (+17 more)

### Community 10 - "JsonTable.tsx"
Cohesion: 0.12
Nodes (37): ArrowDownWideNarrow(), ArrowUpNarrowWide(), Table2(), Cell(), keyOf(), Marked(), NestedArray(), ObjectRows() (+29 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.03
Nodes (5): DropWhere, State, ExampleRef, SavedRef, VoidScore

### Community 12 - "cookies/tests.rs"
Cohesion: 0.08
Nodes (23): API, AUTH, err_bad_domain(), err_empty_domain(), err_empty_name(), err_expires_in_the_past(), err_expires_not_a_date(), err_max_age_not_a_number() (+15 more)

### Community 13 - "MqttPane.tsx"
Cohesion: 0.06
Nodes (48): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event(), app_globals_are_read_last(), async_tests_settle() (+40 more)

### Community 14 - "scrub.ts"
Cohesion: 0.08
Nodes (63): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+55 more)

### Community 15 - "mqtt/tests.rs"
Cohesion: 0.09
Nodes (16): ALWAYS_DIRECT, bootstrap(), custom_group(), lists_cover_subdomains(), matches_any(), NET, NetCheck, NetStep (+8 more)

### Community 16 - "lib/auth.ts"
Cohesion: 0.08
Nodes (62): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+54 more)

### Community 17 - "codegen.ts"
Cohesion: 0.06
Nodes (55): authNote(), CODE_LANGS, CodeLang, fetchJs(), generateCode(), goCode(), goStr(), header() (+47 more)

### Community 18 - "AboutModal.tsx"
Cohesion: 0.08
Nodes (52): @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS (+44 more)

### Community 19 - "Modals.tsx"
Cohesion: 0.08
Nodes (73): CookieLine(), DomainHead(), FIRST_RUN_PICKS, greeting(), Home(), ProjectCard(), BookmarkPlus(), Braces() (+65 more)

### Community 20 - "GqlSubResponse.tsx"
Cohesion: 0.18
Nodes (24): closeLabel(), EndRow(), EventList(), EventRow(), GqlSubResponsePane(), InitFailed(), maskedPayload(), openSection() (+16 more)

### Community 21 - "mqtt.rs"
Cohesion: 0.11
Nodes (25): ACK, BINARY_ACK, BINARY_EVENT, Cmd, Close, Emit, CONNECT, CONNECT_ERROR (+17 more)

### Community 22 - "lib/auth.ts"
Cohesion: 0.05
Nodes (22): Cmd, Close, Pause, Produce, Refresh, Seek, DEFAULT_TIMEOUT, FETCH_BYTES (+14 more)

### Community 23 - "certs.rs"
Cohesion: 0.09
Nodes (41): access_token(), adc_path(), AuthError, AuthReq, cache(), cache_key(), Cached, Creds (+33 more)

### Community 24 - "Link"
Cohesion: 0.10
Nodes (38): GitCompareArrows(), canCompare(), Comparable(), CompareButton(), ComparePicker(), CompareView(), DiffRows(), HeadCell() (+30 more)

### Community 25 - "bruno.ts"
Cohesion: 0.08
Nodes (44): parseBru(), awsOf(), brunoFormat, brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems() (+36 more)

### Community 26 - "mqtt/tests.rs"
Cohesion: 0.11
Nodes (55): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+47 more)

### Community 27 - "uid"
Cohesion: 0.10
Nodes (27): yaml@2.9.1, yaml, entry(), importCommands(), nameOf(), parseDoc(), fixture(), detect() (+19 more)

### Community 28 - "inherit.ts"
Cohesion: 0.15
Nodes (27): ChainedScript, collectionLevel(), ENGINE_ONLY, flattenInherited(), folderLevel(), foldersTo(), InheritedHeader, inheritedHeaders() (+19 more)

### Community 29 - "GqlSchemaDocs.tsx"
Cohesion: 0.21
Nodes (16): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SearchHits() (+8 more)

### Community 30 - "CookieJarModal.tsx"
Cohesion: 0.14
Nodes (28): bare(), CookieJarModal(), firstHost(), idOf(), message(), notify(), CircleAlert(), Cookie() (+20 more)

### Community 31 - "GqlSchemaDocs.tsx"
Cohesion: 0.09
Nodes (39): blankJwt(), grantOf(), ImportTally, jwtAlgOf(), loopbackCallback(), convertAuth(), convertBody(), convertExamples() (+31 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "About & Build Previews"
Cohesion: 0.10
Nodes (16): bad_header_is_an_error(), build_request(), echo_and_close(), Handshake, handshake_headers_are_kept_and_extras_added(), header_list(), is_handshake_header(), MAX_REFUSED_BODY (+8 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 36 - "PubsubPickers.tsx"
Cohesion: 0.19
Nodes (20): Cloud(), FileKey(), AuthEditor(), clock(), Group, listArgs(), listError(), ListPicker() (+12 more)

### Community 37 - "themes.ts"
Cohesion: 0.06
Nodes (13): an_openssl_self_signed_server_certificate_is_trusted_once_added(), CERTS, FAILED, MAX_FILE, NO_CERT, NO_KEYRING, NO_KEYRING_DELETE, NOT_A_CERT_KEY (+5 more)

### Community 38 - "model.ts"
Cohesion: 0.09
Nodes (41): forgetCookies(), findFolder(), settingsOf(), tidyInherited(), isSession(), isStreaming(), blankRow(), cloneNode() (+33 more)

### Community 39 - "run_call"
Cohesion: 0.14
Nodes (14): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), to_json() (+6 more)

### Community 40 - "Icon.tsx"
Cohesion: 0.09
Nodes (66): CloseUnsavedModal(), Lead(), whereOf(), SchemaEmpty(), MethodPicker(), ArrowLeftToLine(), ArrowRightToLine(), Ban() (+58 more)

### Community 41 - "themes.ts"
Cohesion: 0.18
Nodes (22): useTheme(), PICKS, SchemeChip(), alpha(), BUILTIN, BuiltinId, contrast(), findScheme() (+14 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (37): concurrency, cancel-in-progress, group, run, runs-on, steps, jobs, frontend (+29 more)

### Community 43 - "store.rs"
Cohesion: 0.06
Nodes (62): run(), set_dev_dock_icon(), absolute_unix(), absolute_windows(), dev_config_dir_prefers_env_then_file(), dev_config_dir_unset_or_relative_is_none(), env(), env_file_reads_config_dir() (+54 more)

### Community 44 - "GqlSubResponse.tsx"
Cohesion: 0.05
Nodes (36): GQL_CLOSE_NAMES, GqlSubDriver, gqlSubDriver(), GqlSubProtocol, parseJson(), PreparedGqlSub, RFC-6455, PreparedKafka (+28 more)

### Community 45 - "brunoExport.ts"
Cohesion: 0.13
Nodes (25): BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+17 more)

### Community 46 - "Link"
Cohesion: 0.11
Nodes (14): conn_info(), connect_and_run(), Handshake, handshake(), run_over(), Failure, hint_for(), Io (+6 more)

### Community 47 - "har.ts"
Cohesion: 0.12
Nodes (19): requestsOf(), exportHar(), harBody(), HarFile, harFormat, harHeaders(), HarOptions, harPlan() (+11 more)

### Community 48 - "values.rs"
Cohesion: 0.11
Nodes (24): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+16 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (25): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Under the hood: CI, version check, React 19 / zustand 5 / Vite 8 / TS 7, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to (+17 more)

### Community 50 - "formats/scripts.ts"
Cohesion: 0.18
Nodes (11): BRU_TO_PM, PM_TO_BRU, pmToBru(), PW_TO_PM, pwToPm(), Rewrite, rewrite(), RewriteTally (+3 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.15
Nodes (11): parse_brokers(), ack_event(), chrono_now_ms(), murmur2(), produce_error(), record_event(), show(), Session (+3 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.08
Nodes (27): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Ad-hoc Signing and Gatekeeper Workaround, <img src="docs/assets/icons/ban.svg" width="24" height="24" align="top" alt="" /> Never on the wishlist, <img src="docs/assets/icons/circle-help.svg" width="24" height="24" align="top" alt="" /> Why another API client?, <img src="docs/assets/icons/code-xml.svg" width="24" height="24" align="top" alt="" /> Hack on it, <img src="docs/assets/icons/database.svg" width="24" height="24" align="top" alt="" /> Where's my data? (+19 more)

### Community 53 - "jwt.rs"
Cohesion: 0.19
Nodes (17): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+9 more)

### Community 54 - "Quick Open Features Docs"
Cohesion: 0.09
Nodes (8): CallGuard, grpc_cancel(), grpc_end(), grpc_send(), GrpcState, MAX_MESSAGE, Call, USER_AGENT

### Community 55 - "SidebarTree.tsx"
Cohesion: 0.17
Nodes (9): ack_event(), End, Client, Lost, Server, Outgoing, Session, show() (+1 more)

### Community 56 - "Code of Conduct & Security"
Cohesion: 0.10
Nodes (16): jwt(), b64url_decode(), inspect_reads_a_key_file_without_going_online(), jwt_has_the_claims_google_wants_and_verifies(), jwt_refuses_a_broken_key(), live(), live_request(), live_temp_subscription_round_trip() (+8 more)

### Community 57 - "native.ts"
Cohesion: 0.09
Nodes (33): blankOAuth2(), exportNative(), fill(), importNative(), NATIVE_VERSION, nativeFormat, num(), oneOf() (+25 more)

### Community 58 - "CertificatesPane.tsx"
Cohesion: 0.16
Nodes (27): CaRow(), CERT_FILES, CertificatesPane(), ClientForm(), ClientRow(), FilePick(), KEY_FILES, PFX_FILES (+19 more)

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

### Community 65 - "openapiExport.ts"
Cohesion: 0.15
Nodes (24): addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi(), FLOW (+16 more)

### Community 66 - "bundle.mjs"
Cohesion: 0.17
Nodes (10): css, here, lines, resolveModule(), root, seen, walk(), esbuild@0.28.2 (+2 more)

### Community 67 - "RunnerResults.tsx"
Cohesion: 0.06
Nodes (67): RFC-4180, BodyView(), Filter, NotRun(), ResultDetail(), RunConsole(), RunList(), RunMeta() (+59 more)

### Community 68 - "ResponsePane.tsx"
Cohesion: 0.11
Nodes (56): GRPC_LABELS, GrpcResponsePane(), MessageList(), SaveExampleButton(), Sub, UnaryBody(), Download(), HistoryIcon() (+48 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (28): a_bruno_export_makes_a_new_folder_and_nothing_else(), a_bruno_folder_is_read_without_following_links_out_of_it(), a_response_is_saved_as_its_bytes(), a_spec_in_the_home_folder_reaches_no_secrets_beside_it(), an_export_does_not_follow_a_planted_temp_symlink(), FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH (+20 more)

### Community 70 - "meta"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "names"
Cohesion: 0.15
Nodes (14): change_with_persist_saves(), clear_dotted_domain_keeps_host_only(), clear_one_domain_only(), delete_by_keys(), delete_unknown_key_is_harmless(), forget_drops_jar_and_file(), invalid_line_with_replace_leaves_original(), key() (+6 more)

### Community 72 - "CodeArea.tsx"
Cohesion: 0.07
Nodes (64): charWidth(), charWidths, CodeArea(), glyphBox(), glyphBoxes, paintSquiggle(), Props, realRange() (+56 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (26): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+18 more)

### Community 74 - "Enforcement Ladder"
Cohesion: 0.16
Nodes (22): h(), hex(), authenticate(), AV_TIMESTAMP, av_timestamp(), b64(), Challenge, FLAGS (+14 more)

### Community 75 - "activity.ts"
Cohesion: 0.08
Nodes (44): zustand, ActivityHeat(), fmtDay(), fmtMonth(), plural(), WEEKDAYS, ACTIVITY_KEEP_DAYS, addSend() (+36 more)

### Community 76 - "GraphQL Previews"
Cohesion: 0.09
Nodes (31): GRPC_TEXT, SCRIPT_TEXT, ALIAS, ARRAY, CHAIN, CompletionItem, completionsAt(), DATE (+23 more)

### Community 77 - "Base Preview Shell"
Cohesion: 0.11
Nodes (24): Kafka Advertised Listener Error, Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Kafka Produce Record (key, partition, value), Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth, Preview Screen Switcher (data-screen) (+16 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.08
Nodes (18): allSrc, appNames, body, here, iconTsx, missing, names, OWN (+10 more)

### Community 79 - "react"
Cohesion: 0.10
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 80 - "NetworkPane.tsx"
Cohesion: 0.19
Nodes (18): Globe(), Link(), Server(), NetworkPane(), YOURS, apply(), checkHost(), DEFAULT_NET (+10 more)

### Community 81 - "Session"
Cohesion: 0.15
Nodes (4): token_email(), Fail, run(), Session

### Community 82 - "Repo Doc Files"
Cohesion: 0.18
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "ExportModal.tsx"
Cohesion: 0.09
Nodes (23): Conn, Session, Broker, Cluster, Header, KafkaEvent, Close, Connected (+15 more)

### Community 84 - "formats/common.ts"
Cohesion: 0.08
Nodes (59): Envs, ExportModal(), RichText(), HarReview(), FileJson(), Check3(), FileCard(), Frame() (+51 more)

### Community 85 - "types.ts"
Cohesion: 0.10
Nodes (23): blankRow(), Change, changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey() (+15 more)

### Community 86 - "Kv"
Cohesion: 0.12
Nodes (21): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+13 more)

### Community 87 - "insomnia.ts"
Cohesion: 0.17
Nodes (30): hoistVars(), scriptsOf(), convertAuth(), convertBody(), convertNodes(), convertRequest(), dataVars(), envData() (+22 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.13
Nodes (21): devDependencies, @biomejs/biome@2.6.10, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2, vite@^8.4.1 (+13 more)

### Community 89 - "hoppscotch.ts"
Cohesion: 0.13
Nodes (38): DEFAULT_CALLBACK, collectionLevel(), exampleFrom(), mergeQuery(), reqVarLines(), rewriter(), SavedResponse, scriptTag() (+30 more)

### Community 91 - "PR Template"
Cohesion: 0.11
Nodes (20): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+12 more)

### Community 92 - "environments"
Cohesion: 0.22
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 93 - "App.tsx"
Cohesion: 0.07
Nodes (47): App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), SIDEBAR_DEFAULT, useTypeTokens(), BuildTag(), CircleCheck() (+39 more)

### Community 94 - "ResponseBody.tsx"
Cohesion: 0.19
Nodes (21): Check(), ChevronDown(), ChevronUp(), Filter(), Search(), TableTrail(), KeyTypePicker(), PartitionPicker() (+13 more)

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 96 - "SioEvent"
Cohesion: 0.12
Nodes (18): collect(), endpoint(), endpoints(), join_emit_ack_disconnect(), live_server(), run(), sio_connect(), SioEvent (+10 more)

### Community 97 - "DynamicCodec"
Cohesion: 0.18
Nodes (3): DynamicCodec, DynamicDecoder, DynamicEncoder

### Community 98 - "http.rs"
Cohesion: 0.12
Nodes (30): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), body_encoding_round_trips(), cancel_request() (+22 more)

### Community 99 - "platform.ts"
Cohesion: 0.07
Nodes (52): @tauri-apps/plugin-dialog, BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES (+44 more)

### Community 100 - "highlightLines"
Cohesion: 0.16
Nodes (21): EndRow(), MessageRow(), FoldingCode(), esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson() (+13 more)

### Community 101 - "grpc.ts"
Cohesion: 0.10
Nodes (21): emit(), grpcCancel(), grpcEndSending(), GrpcEvent, grpcSend(), GRPCURL_VALUE, invokeGrpc(), listeners (+13 more)

### Community 102 - "values.rs"
Cohesion: 0.20
Nodes (18): pubsub_list(), durations_and_times(), live_peek_hands_messages_back(), subscription_delivery_kinds(), attributes_of(), data_of(), dead_letter_of(), delivery() (+10 more)

### Community 103 - "scope"
Cohesion: 0.33
Nodes (11): load_fills_the_store_a_provider_holds(), receive(), scope(), scoped_domain_cookie_reaches_subdomains(), scoped_provider_sees_later_hand_edits(), scoped_providers_use_their_own_jar(), scoped_send_off_sends_nothing(), scoped_send_on_sends_hand_set_cookie() (+3 more)

### Community 104 - "graphql.ts"
Cohesion: 0.12
Nodes (20): defaultGql(), formatGraphql(), GQL_ACCEPT, GqlEnumValue, GqlError, gqlErrors(), gqlFromJson(), GqlOperation (+12 more)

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
Cohesion: 0.11
Nodes (17): body_end(), connect_end(), connect_start(), dns_end(), dns_start(), headers(), Hop, hop() (+9 more)

### Community 109 - "Apidog Reference"
Cohesion: 0.25
Nodes (9): Certs, client_id_for(), client_label(), ClientCert, current(), Identity, key_error(), load_identity() (+1 more)

### Community 110 - "Timing.tsx"
Cohesion: 0.19
Nodes (16): ico, before(), cap(), CONNECTION, DURING, Facts(), failedPhase(), HINT (+8 more)

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "PingVoid.tsx"
Cohesion: 0.26
Nodes (16): Dice5(), Phase, PingVoid(), StatusOfDay(), anotherStatus(), landOutcome(), localDayNo(), OUTCOMES (+8 more)

### Community 114 - "mqtt.ts"
Cohesion: 0.12
Nodes (19): clampQos(), connectMqtt(), filterProblem(), isMqtt(), mqttClose(), MqttFailure, mqttPublish(), mqttSub() (+11 more)

### Community 115 - "KV"
Cohesion: 0.15
Nodes (9): ReadState, SessionSpec, HistoryEntry, KV, Tab, ProjectData, ProjectMeta, SessionV2 (+1 more)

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
Nodes (10): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+2 more)

### Community 120 - "mqtt/types.rs"
Cohesion: 0.15
Nodes (14): ConnInfo, MqttEvent, Close, Connected, Failed, Message, Subscribed, Unsubscribed (+6 more)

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
Cohesion: 0.15
Nodes (8): default_jar_is_never_written(), forget_unknown_jar_is_ok(), no_persist_neither_reads_nor_writes(), persist_off_without_file_is_ok(), persist_on_writes_the_jar_file(), set_dir_enables_saving(), TempDir, unsafe_jar_ids_are_never_written()

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "assert.ts"
Cohesion: 0.05
Nodes (68): AssertEditor(), START, assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual() (+60 more)

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "main.tsx"
Cohesion: 0.19
Nodes (12): react-dom@^19.3.1, react-dom, ghost(), installModalExit(), OS, installTabSlide(), measure(), pass() (+4 more)

### Community 130 - "Conns"
Cohesion: 0.18
Nodes (10): C, Cmd, Close, Send, ConnGuard, Conns, Conns<C>, ws_close() (+2 more)

### Community 131 - "ico"
Cohesion: 0.17
Nodes (19): IconProps, SearchX(), Shuffle(), GROUP_OF, IconPicker(), Mark, matches(), nice() (+11 more)

### Community 132 - "files.rs"
Cohesion: 0.18
Nodes (10): Code generation, Distribution, HTTP requests, Import and export, Local tools (no cloud, fits our rules), Protocols, Responses, Storage and files (+2 more)

### Community 133 - "multiSel.test.ts"
Cohesion: 0.22
Nodes (10): baseUrl, token, user, environments, data, meta, name, subEnvironments (+2 more)

### Community 134 - "RequestPane.tsx"
Cohesion: 0.36
Nodes (8): voidHTTP Phosphor icons sheet, App icons view (every Icon.tsx export at 16px and 24px), window.PHOSPHOR (phosphor-map.js: body, pick, ui, projects), Project icons view (ProjectIcon.tsx picker groups), says() icon source description, Softer icons: Phosphor duotone replaces Lucide, Project icon and colour picker (182 Lucide icons, sections), Icons drawn through Icon.tsx from phosphor.ts generated by phosphor.mjs

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 137 - "Error"
Cohesion: 0.28
Nodes (5): bad(), Error, Malformed, Reader, Reader<'a>

### Community 138 - "AboutModal.tsx"
Cohesion: 0.31
Nodes (9): a_pfx_opens_with_its_passphrase_only(), ca_file_info_names_the_certificate(), certs_inspect_ca(), certs_inspect_client(), CertSummary, FileInfo, info(), pki() (+1 more)

### Community 139 - "gqlSchema.ts"
Cohesion: 0.21
Nodes (13): useTabSchema(), emit(), fetchGqlSchema(), gqlSchemaKey(), GqlSchemaState, listeners, loadGqlSchemaFile(), put() (+5 more)

### Community 140 - "net_test"
Cohesion: 0.22
Nodes (10): connect_any(), http_connect(), http_connect_tunnel(), net_test(), parse_proxy(), Proxy, proxy_addresses(), ProxyKind (+2 more)

### Community 141 - "package.json"
Cohesion: 0.25
Nodes (8): a_private_key_is_not_taken_for_a_ca(), certs_in(), file_name(), io_reason(), is_pem(), key_in(), read_certs(), read_file()

### Community 142 - "SendButton.tsx"
Cohesion: 0.21
Nodes (14): CodeModal(), countLabel(), EnvMenu(), CircleStop(), CodeXml(), SendHorizontal(), SlidersHorizontal(), SendButton() (+6 more)

### Community 143 - "schema.rs"
Cohesion: 0.25
Nodes (8): grpc_describe(), cached_pool(), compile_protos(), describe(), load_pool(), reflect_impl!, pool_key(), reflect()

### Community 144 - "codegen.test.ts"
Cohesion: 0.43
Nodes (3): ReflectError, Other, Unimplemented

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 147 - "Net"
Cohesion: 0.21
Nodes (6): doh_resolver(), Net, net_configure(), NetConfig, Resolve, secure_dns_and_check()

### Community 148 - "scripts"
Cohesion: 0.33
Nodes (6): password, token, type, username, authentication, authentication

### Community 149 - "fold.ts"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 150 - "scripts"
Cohesion: 0.33
Nodes (6): voidHTTP App Icon (128x128), Blue Gradient Rounded-Square Icon Style, Tauri Bundle Icon Set, Void / Empty-Set Slash Motif, Square150x150Logo App Icon (Windows Store tile), voidHTTP Brand Mark: Void Vortex with Null Slash

### Community 151 - "send.ts"
Cohesion: 0.07
Nodes (39): gqlAsHttp(), ParsedGrpcurl, base64Utf8(), cancel(), CONTENT_TYPES, effectiveOptions(), prepare(), send() (+31 more)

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

### Community 190 - "vars.ts"
Cohesion: 0.07
Nodes (34): @faker-js/faker@10.6.0, @faker-js/faker, GEN, FAKE_NAMES, FakeName, BUILT_IN, dynamics(), find() (+26 more)

### Community 191 - "duration"
Cohesion: 0.24
Nodes (5): impersonate(), Clients, google_error(), USER_AGENT, google_errors_read_plainly()

### Community 192 - "saveResponse.ts"
Cohesion: 0.29
Nodes (8): COPY, clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 193 - "RequestBody"
Cohesion: 0.18
Nodes (10): build_multipart(), FieldKind, File, Text, MultipartField, RequestBody, File, FormUrlEncoded (+2 more)

### Community 194 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, react@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2, zustand@^5.1.0, @tauri-apps/plugin-process (+1 more)

### Community 195 - "Collection"
Cohesion: 0.09
Nodes (16): Found, Exporter, EXPORTERS, ExportId, ExportInput, ExportResult, ExportView, KINDS (+8 more)

### Community 197 - "opts.rs"
Cohesion: 0.14
Nodes (3): Opts, random_u16(), Target

### Community 199 - "send_once"
Cohesion: 0.22
Nodes (7): ClientOpts, drain(), execute(), form_pairs_are_encoded(), read_body_file(), send_once(), url_encode_pairs()

### Community 200 - "MqttPane.tsx"
Cohesion: 0.13
Nodes (39): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), SchemaDocs(), SchemaState() (+31 more)

### Community 201 - "Connect<S>"
Cohesion: 0.21
Nodes (3): Connect, Connect<S>, ConnectLayer

### Community 202 - "varsFormat.ts"
Cohesion: 0.33
Nodes (10): formatVars(), fromDotenv(), fromJson(), needsQuotes(), parseVars(), rowFor(), toDotenv(), toJson() (+2 more)

### Community 203 - "icons.test.ts"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

### Community 204 - "run"
Cohesion: 0.25
Nodes (7): run(), ws_connect(), WsEvent, Close, Message, Open, Refused

### Community 205 - "connect"
Cohesion: 0.22
Nodes (7): connect(), parse_address(), address_gets_scheme_and_port(), describe_error(), root_cause(), current(), lost()

### Community 206 - "Grant"
Cohesion: 0.33
Nodes (6): Grant, AuthorizationCode, ClientCredentials, Implicit, Password, RefreshToken

### Community 207 - "serialize"
Cohesion: 0.33
Nodes (5): FontList, list_fonts(), mono_names(), named_mono(), scan()

### Community 208 - ".timing"
Cohesion: 0.39
Nodes (7): urls(), fresh_tls_connection(), ms(), plain_http_is_all_tcp(), reused_connection_has_only_the_exchange(), t(), timeout_in_tls_leaves_tls_open()

### Community 209 - "row"
Cohesion: 0.25
Nodes (7): bad_domain_with_replace_leaves_original(), clear_touches_one_jar_only(), domain_attribute_overrides_domain_argument(), persisted_jar_loads_back_with_session_cookies(), row(), set_dotted_domain_makes_a_domain_cookie(), set_with_expires_lists_unix_ms()

### Community 213 - "HttpState"
Cohesion: 0.25
Nodes (3): ClientKey, HttpState, InflightGuard

### Community 233 - "super"
Cohesion: 0.15
Nodes (9): example(), scalar_example(), well_known_example(), FetchJob, fetch_all(), Step, Command, Fetched (+1 more)

### Community 234 - "PhaseName"
Cohesion: 0.25
Nodes (8): Phase, PhaseName, Dns, Download, Tcp, Tls, Wait, Timing

### Community 237 - "jsonc.ts"
Cohesion: 0.25
Nodes (7): dropTrailingCommas(), jsoncProblem(), JsonProblem, LineEdit, toggleLineComments(), Tok, tokenize()

### Community 238 - "tabs.test.ts"
Cohesion: 0.48
Nodes (6): fixture(), ids(), kv(), savedNode(), st(), tab()

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **221 isolated node(s):** `voidHTTP App Icon`, `#root Mount Element`, `T`, `Challenge`, `Redirect` (+216 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1392 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **54 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `prepare()` connect `send.ts` to `store.ts`, `sessions.ts`, `gqlSchema.ts`, `GqlSubResponse.tsx`, `formats/common.ts`, `codegen.ts`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **What connects `voidHTTP App Icon`, `#root Mount Element`, `T` to the rest of the system?**
  _221 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `UrlInput.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0990990990990991 - nodes in this community are weakly interconnected._
- **Why does `Architecture` connect `codegen.ts` to `types.ts`, `PR Template`, `Contributing Guide`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Should `GqlSubResponse.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08683473389355742 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `codegen.ts` to `send.ts`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._