# Graph Report - voidHTTP  (2026-12-23)

## Corpus Check
- 431 files · ~772,320 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 160 file(s) not represented in the graph (top: .css 135, .bru 13, (none) 7)
- WARNING: 160 of 671 files seen (24%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 6056 nodes · 18520 edges · 263 communities (189 shown, 74 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 677 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cec604a8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lib/auth.ts
- creds.rs
- ResponseBody.tsx
- CodeArea.tsx
- persist.ts
- bruno.ts
- packet/mod.rs
- store/tabs.ts
- instant
- cookies.rs
- assert.ts
- pmComplete.ts
- cookies/tests.rs
- sessions.ts
- incoming.rs
- net/mod.rs
- postman.ts
- codegen.ts
- AboutModal.tsx
- SidebarTree.tsx
- RunnerPane.tsx
- ws.rs
- kafka.rs
- parse
- Link
- activity.ts
- mqtt/tests.rs
- openapiExport.ts
- JsonTable.tsx
- inherit.ts
- CookieJarModal.tsx
- voidHTTP Kafka Preview
- brunoExport.ts
- lib/auth.ts
- grpc.rs
- changes.ts
- server.rs
- keychain.rs
- http/tests.rs
- themes.ts
- sessions.test.ts
- timing.rs
- bruno.ts
- platform_tests.rs
- lib/runner.ts
- scrub.ts
- Timing.tsx
- GqlSubResponse.tsx
- session/tests.rs
- types.ts
- formats/common.ts
- kafka/conn.rs
- Contributing Guide
- doh.rs
- hoppscotch.ts
- session/mod.rs
- pubsub/tests.rs
- types.ts
- insomnia.ts
- Scale Icon (balance scales, README License section)
- kafka.ts
- codegen.ts
- duration
- TypeScript Config
- 0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)
- pubsub.rs
- bundle.mjs
- load.rs
- MockPane.tsx
- JsonTable.tsx
- voidHTTP GraphQL Preview
- mock/tests.rs
- Icon.tsx
- gRPC Previews
- ntlm.rs
- RunnerResults.tsx
- useDrawnCursor.ts
- AssertEditor.tsx
- Scripts Preview
- react
- runnerExport.ts
- HttpState
- Repo Doc Files
- kafka/session.rs
- native.ts
- Parser
- Kv
- RequestDef
- Issue Template Config
- start
- highlightLines
- PR Template
- verify.rs
- dependencies
- varsFormat.ts
- TODO
- PingVoid.tsx
- pubsub/session.rs
- PubsubPane.tsx
- names
- packet/tests.rs
- grpc/tests.rs
- MockLog.tsx
- ResponsePane.tsx
- bundle.mjs
- build-fake.mjs
- Icon 71
- script/tests.rs
- fold.ts
- Apidog Reference
- pmComplete.ts
- Session
- store.ts
- grpc.rs
- vite.config.ts
- link.rs
- Icon 64
- http/types.rs
- Store Logo
- engine
- App Icon SVG
- store.rs
- fsutil/tests.rs
- Wishlist
- MqttResponse.tsx
- CodeArea.tsx
- timing_tests.rs
- with
- grpc.ts
- main.tsx
- files.rs
- multiSel.test.ts
- RequestPane.tsx
- SettingsModal.tsx
- AuthReq
- grpc/codec.rs
- certs/tests.rs
- GqlSchemaDocs.tsx
- useStore
- fake.ts
- scope
- authentication
- UrlInput.tsx
- script.ts
- scripts
- fold.ts
- scripts
- assert.ts
- CertificatesPane.tsx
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
- grpc/types.rs
- ReflectError
- files.ts
- findNode
- HistoryEntry
- Step
- headerNames.ts
- choose_example
- Kv
- .new
- run_over
- parse.rs
- fs
- ImportModal.tsx
- row
- KafkaResponse.tsx
- sio/mod.rs
- MockOutcome
- load_identity
- probe.rs
- brunoAssert.ts
- baseName
- react
- jwt.rs
- mock.rs
- ico
- KafkaEvent
- varComplete.ts
- json
- store.ts
- duration
- jsonc.ts
- kafka/tests.rs
- Reply
- sio/session.rs
- platform.ts
- kinds.ts
- ExportModal.tsx

## God Nodes (most connected - your core abstractions)
1. `useStore` - 200 edges
2. `State` - 123 edges
3. `PhIcon()` - 121 edges
4. `react` - 114 edges
5. `newRequest()` - 87 edges
6. `ico` - 82 edges
7. `Collection` - 68 edges
8. `RequestDef` - 63 edges
9. `str()` - 61 edges
10. `createSessions()` - 57 edges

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
- 1-file cycle: `src-tauri/src/certs/keychain.rs -> src-tauri/src/certs/keychain.rs`
- 2-file cycle: `src-tauri/src/net/doh.rs -> src-tauri/src/net/mod.rs -> src-tauri/src/net/doh.rs`
- 2-file cycle: `src-tauri/src/cookies.rs -> src-tauri/src/cookies/persist.rs -> src-tauri/src/cookies.rs`
- 2-file cycle: `src-tauri/src/grpc/call.rs -> src-tauri/src/grpc/status.rs -> src-tauri/src/grpc/call.rs`
- 2-file cycle: `src-tauri/src/grpc.rs -> src-tauri/src/grpc/schema.rs -> src-tauri/src/grpc.rs`
- 2-file cycle: `src-tauri/src/grpc.rs -> src-tauri/src/grpc/call.rs -> src-tauri/src/grpc.rs`
- 2-file cycle: `src-tauri/src/pubsub.rs -> src-tauri/src/pubsub/api.rs -> src-tauri/src/pubsub.rs`
- 2-file cycle: `src-tauri/src/pubsub/auth/mod.rs -> src-tauri/src/pubsub/auth/token.rs -> src-tauri/src/pubsub/auth/mod.rs`
- 2-file cycle: `src-tauri/src/pubsub/auth/creds.rs -> src-tauri/src/pubsub/auth/mod.rs -> src-tauri/src/pubsub/auth/creds.rs`
- 2-file cycle: `src-tauri/src/kafka.rs -> src-tauri/src/kafka/conn.rs -> src-tauri/src/kafka.rs`
- 2-file cycle: `src-tauri/src/mqtt.rs -> src-tauri/src/mqtt/connect.rs -> src-tauri/src/mqtt.rs`
- 2-file cycle: `src-tauri/src/mqtt.rs -> src-tauri/src/mqtt/opts.rs -> src-tauri/src/mqtt.rs`
- 2-file cycle: `src-tauri/src/mqtt/packet/codec.rs -> src-tauri/src/mqtt/packet/mod.rs -> src-tauri/src/mqtt/packet/codec.rs`
- 2-file cycle: `src-tauri/src/mqtt/packet/mod.rs -> src-tauri/src/mqtt/packet/reason.rs -> src-tauri/src/mqtt/packet/mod.rs`
- 3-file cycle: `src-tauri/src/grpc.rs -> src-tauri/src/grpc/schema.rs -> src-tauri/src/grpc/call.rs -> src-tauri/src/grpc.rs`
- 3-file cycle: `src-tauri/src/pubsub/auth/creds.rs -> src-tauri/src/pubsub/auth/mod.rs -> src-tauri/src/pubsub/auth/token.rs -> src-tauri/src/pubsub/auth/creds.rs`
- 3-file cycle: `src-tauri/src/mqtt.rs -> src-tauri/src/mqtt/connect.rs -> src-tauri/src/mqtt/link.rs -> src-tauri/src/mqtt.rs`
- 3-file cycle: `src-tauri/src/mqtt/packet/codec.rs -> src-tauri/src/mqtt/packet/mod.rs -> src-tauri/src/mqtt/packet/topic.rs -> src-tauri/src/mqtt/packet/codec.rs`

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

## Communities (263 total, 74 thin omitted)

### Community 0 - "lib/auth.ts"
Cohesion: 0.13
Nodes (22): BruBlock, BruEntry, dedent(), dictBlock(), dictEntries(), HTTP, keyOut(), listEntries() (+14 more)

### Community 1 - "creds.rs"
Cohesion: 0.08
Nodes (46): USER_AGENT, adc_path(), Creds, Impersonated, ServiceAccount, User, file_of(), gcloud_dir() (+38 more)

### Community 2 - "ResponseBody.tsx"
Cohesion: 0.16
Nodes (22): Read, read(), child(), children(), CMP, compile(), equal(), evaluate() (+14 more)

### Community 3 - "CodeArea.tsx"
Cohesion: 0.15
Nodes (33): CodeArea(), Folds, Args, useMultiCursor(), useMultiRefs(), goToProblem(), useVarHover(), CompleteMenu() (+25 more)

### Community 4 - "persist.ts"
Cohesion: 0.14
Nodes (22): uid(), count(), dataOf(), isRecord(), isSettingsRef(), isValidRequest(), isValidTab(), loadState() (+14 more)

### Community 5 - "bruno.ts"
Cohesion: 0.08
Nodes (45): parseBru(), awsOf(), brunoFormat, brunoPlan(), bySeq(), convertAuth(), convertBody(), convertItems() (+37 more)

### Community 6 - "packet/mod.rs"
Cohesion: 0.07
Nodes (34): MAX_STR, Ack, ConnAck, Connect, Disconnect, Packet, Auth, ConnAck (+26 more)

### Community 7 - "store/tabs.ts"
Cohesion: 0.14
Nodes (27): forgetCookies(), cloneNode(), insertNode(), mapTree(), nodeIds(), placeNode(), removeFromTree(), snapshotTab() (+19 more)

### Community 8 - "instant"
Cohesion: 0.06
Nodes (45): authorize_url(), browser_grant(), callback_bind(), FRAGMENT_PAGE, pkce_pair(), read_request_line(), respond(), respond_html() (+37 more)

### Community 9 - "cookies.rs"
Cohesion: 0.10
Nodes (16): CookieKey, CookieRow, CookieScope, Inner, Jar, JarFile, Jars, file_in() (+8 more)

### Community 10 - "assert.ts"
Cohesion: 0.14
Nodes (22): assertionAsPmTest(), assertionsAsScript(), assertName(), Body, checkAssertions(), deepEqual(), isAssertRule(), isAssertTarget() (+14 more)

### Community 11 - "pmComplete.ts"
Cohesion: 0.02
Nodes (6): DropWhere, GlobalBinding, promptNewCollection(), State, ExampleRef, RunnerRef

### Community 12 - "cookies/tests.rs"
Cohesion: 0.08
Nodes (23): API, AUTH, err_bad_domain(), err_empty_domain(), err_empty_name(), err_expires_in_the_past(), err_expires_not_a_date(), err_max_age_not_a_number() (+15 more)

### Community 13 - "sessions.ts"
Cohesion: 0.05
Nodes (66): RFC-6455, GqlSubDriver, gqlSubDriver(), GrpcEvent, stripJsonComments(), connectKafka(), kafkaClose(), kafkaPause() (+58 more)

### Community 14 - "incoming.rs"
Cohesion: 0.09
Nodes (15): Session, Outgoing, Session, MqttEvent, Close, Connected, Failed, Message (+7 more)

### Community 15 - "net/mod.rs"
Cohesion: 0.11
Nodes (13): doh_resolver(), ALWAYS_DIRECT, CONNECT_ATTEMPT_TIMEOUT, GENERATION, HAPPY_EYEBALLS_DELAY, Net, NET, net_configure() (+5 more)

### Community 16 - "postman.ts"
Cohesion: 0.07
Nodes (43): hoistVars(), mergeQuery(), SavedResponse, ImportTally, jwtAlgOf(), loopbackCallback(), scriptsOf(), scriptTag() (+35 more)

### Community 17 - "codegen.ts"
Cohesion: 0.06
Nodes (60): authNote(), CODE_LANGS, CodeLang, fetchJs(), generateCode(), goCode(), goStr(), headersOf() (+52 more)

### Community 18 - "AboutModal.tsx"
Cohesion: 0.08
Nodes (51): @tauri-apps/plugin-opener@^2, @tauri-apps/plugin-opener, DEV_BUILD, DevBuild, AboutModal(), BuildPanel(), Code(), HEADERS (+43 more)

### Community 19 - "SidebarTree.tsx"
Cohesion: 0.10
Nodes (58): CookieLine(), DomainHead(), FIRST_RUN_PICKS, ProjectCard(), Braces(), ChevronRight(), CopyPlus(), Ellipsis() (+50 more)

### Community 20 - "RunnerPane.tsx"
Cohesion: 0.12
Nodes (29): AllCheck(), DataPanel(), DataState, DropAt, extOf(), plural(), RequestList(), RunnerPane() (+21 more)

### Community 21 - "ws.rs"
Cohesion: 0.06
Nodes (29): build_request(), CLOSE_GRACE, Cmd, Close, Send, Handshake, header_list(), is_handshake_header() (+21 more)

### Community 22 - "kafka.rs"
Cohesion: 0.10
Nodes (27): Cmd, Close, Pause, Produce, Refresh, Seek, DEFAULT_TIMEOUT, FETCH_BYTES (+19 more)

### Community 23 - "parse"
Cohesion: 0.14
Nodes (13): decode(), Packet, parse(), put_bin(), put_str(), put_varint(), Reader, Reader<'a> (+5 more)

### Community 24 - "Link"
Cohesion: 0.08
Nodes (47): ChevronLeft(), Equal(), GitCompareArrows(), when(), canCompare(), Comparable(), ComparePicker(), CompareView() (+39 more)

### Community 25 - "activity.ts"
Cohesion: 0.17
Nodes (25): ActivityHeat(), fmtDay(), fmtMonth(), plural(), WEEKDAYS, ACTIVITY_KEEP_DAYS, addSend(), dayKey() (+17 more)

### Community 26 - "mqtt/tests.rs"
Cohesion: 0.11
Nodes (55): random_client_id(), a_broker_that_stops_reading_ends_the_session(), a_late_refusal_doesnt_forget_a_newer_subscribe(), a_refused_unsubscribe_is_reported_and_tried_again(), accept(), assigned_client_id_wins(), auth_from_the_broker_is_a_protocol_error(), Broker (+47 more)

### Community 27 - "openapiExport.ts"
Cohesion: 0.11
Nodes (31): uniqueName(), addBody(), addExample(), addParams(), addResponses(), camel(), exampleOf(), exportOpenApi() (+23 more)

### Community 28 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (41): Highlight(), Span, spansOf(), ArrowDownWideNarrow(), ArrowUpNarrowWide(), Filter(), Table2(), Cell() (+33 more)

### Community 29 - "inherit.ts"
Cohesion: 0.16
Nodes (26): ChainedScript, collectionLevel(), ENGINE_ONLY, flattenInherited(), folderLevel(), foldersTo(), InheritedHeader, inheritedHeaders() (+18 more)

### Community 30 - "CookieJarModal.tsx"
Cohesion: 0.15
Nodes (26): CookieJarModal(), message(), notify(), CircleAlert(), Cookie(), Eye(), EyeOff(), message() (+18 more)

### Community 31 - "voidHTTP Kafka Preview"
Cohesion: 0.11
Nodes (24): Kafka Advertised Listener Error, Kafka Client Settings (client id, read from, acks, compression, keep), voidHTTP Kafka Preview, Kafka Produce Record (key, partition, value), Read-from Seek Menu, Kafka SASL Login Failure State, Kafka SASL/TLS Auth, Preview Screen Switcher (data-screen) (+16 more)

### Community 32 - "brunoExport.ts"
Cohesion: 0.06
Nodes (44): Certificates design preview (certificates.html), Add client certificate form (CRT + KEY or PFX/P12), Trust custom CA certificates (.pem, on top of public CAs), CA file validation (private key rejected, expiry warning), Client certificates for mutual TLS (matched by host:port, wildcard hosts), Certificates screen router (data-screen + URL hash), Skip TLS verification notice (from Requests settings), Network settings design preview (network.html) (+36 more)

### Community 33 - "lib/auth.ts"
Cohesion: 0.08
Nodes (61): ADD_TO, AuthEditor(), AwsForm(), Help(), InheritCtx, JwtForm(), OAuth2Form(), Row() (+53 more)

### Community 34 - "grpc.rs"
Cohesion: 0.05
Nodes (45): needs, runs-on, steps, strategy, outputs, runs-on, steps, GITHUB_TOKEN (+37 more)

### Community 35 - "changes.ts"
Cohesion: 0.19
Nodes (18): blankRow(), Change, changesOf(), MESSAGE, PARTS, requestChanges(), rowCount(), rowKey() (+10 more)

### Community 36 - "server.rs"
Cohesion: 0.13
Nodes (13): operation_name(), allow_origin(), answer(), from_example(), json_error(), logged_body(), no_route(), plan() (+5 more)

### Community 37 - "keychain.rs"
Cohesion: 0.08
Nodes (18): attrs(), delete(), err(), failed(), FAILED, fdo_missing(), get(), NO_KEYRING (+10 more)

### Community 38 - "http/tests.rs"
Cohesion: 0.15
Nodes (23): a_cancelled_send_says_so(), a_challenge_without_auth_comes_back_as_is(), aws_presigns_in_the_query(), aws_signs_headers(), binary_body_sends_the_file_with_its_type(), binary_body_without_its_file_is_not_sent(), digest_answers_the_challenge(), get() (+15 more)

### Community 39 - "themes.ts"
Cohesion: 0.20
Nodes (20): useTheme(), alpha(), BUILTIN, BuiltinId, contrast(), findScheme(), fit(), Ghostty (+12 more)

### Community 40 - "sessions.test.ts"
Cohesion: 0.09
Nodes (12): @tauri-apps/api, KafkaEvent, PubsubEvent, hs, kv(), socketTab(), timing, Call (+4 more)

### Community 41 - "timing.rs"
Cohesion: 0.06
Nodes (33): urls(), body_end(), Connect, connect_end(), Connect<S>, connect_start(), ConnectLayer, dns_end() (+25 more)

### Community 42 - "bruno.ts"
Cohesion: 0.06
Nodes (40): concurrency, cancel-in-progress, group, run, if, runs-on, steps, jobs (+32 more)

### Community 43 - "platform_tests.rs"
Cohesion: 0.11
Nodes (36): absolute_unix(), absolute_windows(), dev_config_dir_prefers_env_then_file(), dev_config_dir_unset_or_relative_is_none(), env(), env_file_reads_config_dir(), expand_unix(), expand_unix_without_home_is_as_typed() (+28 more)

### Community 44 - "lib/runner.ts"
Cohesion: 0.18
Nodes (17): RFC-4180, cell(), csvRecords(), isPlainObject(), isRunnable(), notRunKind(), parseCsv(), parseDataFile() (+9 more)

### Community 45 - "scrub.ts"
Cohesion: 0.07
Nodes (72): allRequests(), ExampleModal(), key(), statusName(), addressLike(), basicKept(), blankHarEnv(), blankKv() (+64 more)

### Community 46 - "Timing.tsx"
Cohesion: 0.18
Nodes (15): CornerDownRight(), before(), cap(), CONNECTION, DURING, Facts(), HINT, LABEL (+7 more)

### Community 47 - "GqlSubResponse.tsx"
Cohesion: 0.14
Nodes (21): closeLabel(), InitFailed(), maskedPayload(), openSection(), Row, rowsOf(), Show, Sub (+13 more)

### Community 48 - "session/tests.rs"
Cohesion: 0.08
Nodes (19): C, Cmd, Conns, Conns<C>, RegGuard, RegGuard<'_, V>, Registry, Registry<V> (+11 more)

### Community 49 - "types.ts"
Cohesion: 0.08
Nodes (22): About voidHTTP drawn as a request / Settings Updates pipeline, New bundle id io.github.jimmyfish.voidhttp, Code editor features (folding, syntax check, Cmd+D multi-select, custom caret), gRPC (reflection or .proto, four call types, grpcurl), gRPC scripts (Postman gRPC pm names, post runs on cancel), Keep a Changelog + Semantic Versioning, Select several rows in the sidebar / Move to, 0.1.11 (2026-12-03) (+14 more)

### Community 50 - "formats/common.ts"
Cohesion: 0.05
Nodes (55): HarReview(), FileJson(), Check3(), FileCard(), Frame(), NoteText(), useTarget(), prune() (+47 more)

### Community 51 - "kafka/conn.rs"
Cohesion: 0.09
Nodes (11): FetchJob, ack_event(), chrono_now_ms(), produce_error(), record_event(), fetch_all(), Session, Step (+3 more)

### Community 52 - "Contributing Guide"
Cohesion: 0.06
Nodes (38): Contributor Covenant Code of Conduct v2.1, Community Impact Enforcement Ladder (Correction, Warning, Temporary Ban, Permanent Ban), Architecture, Import and export, Import/Export Pipeline (src/lib/formats, common.ts checks, files.rs), Network and TLS, Sending an HTTP request, State and persistence (+30 more)

### Community 53 - "doh.rs"
Cohesion: 0.19
Nodes (6): bootstrap(), custom_group(), Provider, PROVIDERS, system_lookup(), v4()

### Community 54 - "hoppscotch.ts"
Cohesion: 0.13
Nodes (29): blankJwt(), collectionLevel(), reqVarLines(), grantOf(), requestsOf(), convertAuth(), convertBody(), convertFolder() (+21 more)

### Community 55 - "session/mod.rs"
Cohesion: 0.13
Nodes (7): random_u16(), ack_event(), End, Client, Lost, Server, Session

### Community 56 - "pubsub/tests.rs"
Cohesion: 0.08
Nodes (35): SaKey, pubsub_list(), Fail, Session, b64url_decode(), durations_and_times(), google_errors_read_plainly(), jwt_has_the_claims_google_wants_and_verifies() (+27 more)

### Community 57 - "types.ts"
Cohesion: 0.04
Nodes (76): Found, editedTab(), fixture(), grpcDef(), kv(), example(), fixture(), req() (+68 more)

### Community 58 - "insomnia.ts"
Cohesion: 0.06
Nodes (42): yaml, Obj, HarRow, envData(), exportInsomnia(), idOf(), insAuth(), insBody() (+34 more)

### Community 59 - "Scale Icon (balance scales, README License section)"
Cohesion: 0.10
Nodes (27): voidHTTP About dialog design preview, About voidHTTP dialog (replaces native macOS About panel), License card: Apache-2.0 + Commons Clause, About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed), voidHTTP build tag design preview, About dialog GET /build card (dev channel), Address bar {{var}} / :param token painter with hover tip, DEV build channel tag (title strip pill) (+19 more)

### Community 60 - "kafka.ts"
Cohesion: 0.14
Nodes (10): b64(), isKafka(), KafkaFailure, kafkaRefresh(), KEY_TYPES, keyBytes(), PreparedKafka, ProduceRecord (+2 more)

### Community 61 - "codegen.ts"
Cohesion: 0.14
Nodes (18): certs.rs (single rustls ClientConfig, custom CAs, mTLS), grpc.rs Engine (reflection v1/v1alpha, protox, prost-reflect), HTTP Request Flow (prepare, send_request, show and keep), kafka.rs Engine (rskafka wire protocol, own connections, murmur2), Live connections, mqtt.rs Engine (own MQTT packet code, QoS flows, subscription diff), net.rs (DNS / DoH via hickory, SOCKS5/HTTP proxy, net_test), sio.rs Engine (Engine.IO / Socket.IO on ws.rs) (+10 more)

### Community 62 - "duration"
Cohesion: 0.10
Nodes (23): Cmd, Close, Publish, Subs, conn_info(), connect_and_run(), Handshake, handshake() (+15 more)

### Community 63 - "TypeScript Config"
Cohesion: 0.10
Nodes (27): [0.1.6] - 2026-11-16, Added, Assert tab, More auth types: OAuth 2.0, JWT Bearer, Digest, NTLM, AWS Signature, Changed, Fixed, Generate code (cURL, HTTPie, fetch, requests, Go), Globals and shared All-projects environments (+19 more)

### Community 64 - "0.1.6 (WebSocket, Socket.IO, GraphQL, Network, Certificates, Scripts, License)"
Cohesion: 0.07
Nodes (27): runs-on, steps, strategy, os, runner, target, jobs, build (+19 more)

### Community 65 - "pubsub.rs"
Cohesion: 0.14
Nodes (19): check_id(), check_request(), Cmd, Close, Pause, Publish, Pull, Refresh (+11 more)

### Community 66 - "bundle.mjs"
Cohesion: 0.11
Nodes (10): distinct, tag, versions, iconTsx, LINES, PROJECT_ICON_KEYS, used, FRESH (+2 more)

### Community 67 - "load.rs"
Cohesion: 0.13
Nodes (16): certs_in(), CertSummary, file_name(), FileInfo, info(), io_reason(), is_pem(), key_in() (+8 more)

### Community 68 - "MockPane.tsx"
Cohesion: 0.09
Nodes (30): CircleStop(), CodeXml(), Copy(), Radio(), SendHorizontal(), SlidersHorizontal(), ERROR_STATUSES, ExampleMenu() (+22 more)

### Community 69 - "JsonTable.tsx"
Cohesion: 0.11
Nodes (27): FolderFile, MAX_FOLDER_BYTES, MAX_FOLDER_DEPTH, MAX_FOLDER_FILES, MAX_READ, MAX_WRITE_FILES, own_data_dirs(), plain_part() (+19 more)

### Community 70 - "voidHTTP GraphQL Preview"
Cohesion: 0.10
Nodes (27): GraphQL Line Tokenizer, GraphQL Errors Panel, GraphQL Operation Picker, voidHTTP GraphQL Preview, GraphQL Schema Docs Explorer, GraphQL Schema Introspection, Preview Screen Switcher (data-screen), GraphQL Variables Panel (+19 more)

### Community 71 - "mock/tests.rs"
Cohesion: 0.17
Nodes (20): a_single_graphql_route_answers_without_operation_name(), choose_example_by_header_name_case_insensitive(), choose_example_takes_the_pick(), choose_example_unknown_header_falls_back_to_pick(), disabled_routes_are_still_returned(), equal_static_counts_fall_back_to_route_order(), example(), from() (+12 more)

### Community 72 - "Icon.tsx"
Cohesion: 0.06
Nodes (97): App(), AppStrip(), closeCurrentProject(), closeTabOrModal(), MENU, SIDEBAR_DEFAULT, SPLIT_PANES, SplitEntry (+89 more)

### Community 73 - "gRPC Previews"
Cohesion: 0.07
Nodes (27): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+19 more)

### Community 74 - "ntlm.rs"
Cohesion: 0.07
Nodes (37): AwsIn, Header, Query, challenge_params(), challenge_params_read_quoted_and_bare_values(), answer(), h(), pick() (+29 more)

### Community 75 - "RunnerResults.tsx"
Cohesion: 0.27
Nodes (15): CircleX(), Download(), BodyView(), Filter, ResultDetail(), ResultRow(), RunConsole(), RunList() (+7 more)

### Community 76 - "useDrawnCursor.ts"
Cohesion: 0.25
Nodes (16): useDrawnCursor(), boundary(), codeRows(), edgeText(), lineHeight(), paintBoxes(), paintSelection(), pointAt() (+8 more)

### Community 77 - "AssertEditor.tsx"
Cohesion: 0.22
Nodes (12): AssertEditor(), START, hasPath(), newAssertion(), noValue(), RULES, TARGETS, TYPES (+4 more)

### Community 78 - "Scripts Preview"
Cohesion: 0.08
Nodes (18): allSrc, appNames, body, here, iconTsx, missing, names, OWN (+10 more)

### Community 79 - "react"
Cohesion: 0.09
Nodes (11): <img src="docs/assets/icons/flask-conical.svg" width="20" height="20" align="top" alt="" /> Scripts (yes, your Postman ones), AssertionError, data(), deepEqual(), get(), inspect(), remove(), replaceIn() (+3 more)

### Community 80 - "runnerExport.ts"
Cohesion: 0.15
Nodes (22): runSummary(), byIteration(), failureMessage(), failures(), fullName(), html(), logLines(), REPORT_CSS (+14 more)

### Community 81 - "HttpState"
Cohesion: 0.15
Nodes (10): ClientKey, HttpState, cookies_clear(), cookies_delete(), cookies_forget(), cookies_list(), cookies_persist(), cookies_set() (+2 more)

### Community 82 - "Repo Doc Files"
Cohesion: 0.19
Nodes (19): amz_date(), amz_now(), aws_test_suite(), canonical_query(), canonical_uri(), Creds, date_format(), enc() (+11 more)

### Community 83 - "kafka/session.rs"
Cohesion: 0.12
Nodes (7): Conn, Leader, open_broker(), Session, Broker, Cluster, PartitionInfo

### Community 84 - "native.ts"
Cohesion: 0.06
Nodes (85): blankOAuth2(), exampleFrom(), arr(), asObj(), descriptionOf(), isObj(), str(), readHar() (+77 more)

### Community 86 - "Kv"
Cohesion: 0.13
Nodes (19): GraphQL Request (HTTP POST), drawing() sprite builder, voidHTTP restyle preview (base), Preview app shell (project tabs strip, rail, sidebar tree, request line, response), Environment menu (dot + name, env colours), Collapse/expand all (stand-in for Sidebar setAll), Method menu (custom menu replacing native select), Address bar token painter (paint, {{var}} and :param) (+11 more)

### Community 87 - "RequestDef"
Cohesion: 0.05
Nodes (42): ParsedGrpcurl, Kind, CoreSend, BrokerRecordMessage, GqlDef, GqlSubDef, GqlSubSession, GrpcEnd (+34 more)

### Community 88 - "Issue Template Config"
Cohesion: 0.12
Nodes (23): devDependencies, @biomejs/biome@2.6.10, esbuild@0.28.2, @tauri-apps/cli@^2.0.0, @types/bun@1.4.5, @types/react@^19.3.3, @types/react-dom@^19.3.0, typescript@^7.0.2 (+15 more)

### Community 89 - "start"
Cohesion: 0.33
Nodes (19): a_base64_example_goes_out_as_bytes(), a_disabled_route_is_a_404_off(), a_route_without_examples_is_a_501_noex(), cors_off_adds_no_allow_origin(), cors_preflight_is_204_and_not_a_hit(), error_rate_100_injects_the_error_status(), graphql_is_served_by_the_body_operation_name(), hit_seq_counts_up_from_one() (+11 more)

### Community 90 - "highlightLines"
Cohesion: 0.19
Nodes (18): EndRow(), esc(), GQL_KEYWORDS, highlightEnv(), highlightGraphql(), highlightJson(), highlightLines(), jsRuns() (+10 more)

### Community 91 - "PR Template"
Cohesion: 0.11
Nodes (20): setDensity (compact mode on html data-density), [0.1.3] - 2026-11-13, [0.1.4] - 2026-11-13, [0.1.5] - 2026-11-13, Added, Added, Added, Changed (+12 more)

### Community 92 - "verify.rs"
Cohesion: 0.21
Nodes (3): added_cert_fits(), AddedCertVerifier, NoVerify

### Community 93 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, react@^19.3.1, react-dom@^19.3.1, @tauri-apps/api@^2.0.0, @tauri-apps/plugin-dialog@^2.0.0, @tauri-apps/plugin-process@^2, @tauri-apps/plugin-updater@^2, yaml@2.9.1 (+4 more)

### Community 94 - "varsFormat.ts"
Cohesion: 0.33
Nodes (9): formatVars(), fromDotenv(), fromJson(), needsQuotes(), rowFor(), toDotenv(), toJson(), unquote() (+1 more)

### Community 95 - "TODO"
Cohesion: 0.13
Nodes (18): Void / Black-Hole Brand Motif, voidHTTP App Icon (blue tile, void rings, white slash), Lucide ban icon, Lucide code-xml icon, Lucide database icon, Lucide download icon, Lucide flask-conical icon, Left Activity Rail (Collections / History / Environments) (+10 more)

### Community 96 - "PingVoid.tsx"
Cohesion: 0.22
Nodes (18): Dice5(), Phase, PingVoid(), StatusOfDay(), kindColor(), anotherStatus(), landOutcome(), localDayNo() (+10 more)

### Community 97 - "pubsub/session.rs"
Cohesion: 0.14
Nodes (3): PULL_MAX, run(), Session

### Community 98 - "PubsubPane.tsx"
Cohesion: 0.25
Nodes (17): @tauri-apps/plugin-dialog, Cloud(), FileKey(), AuthEditor(), clock(), Group, listArgs(), listError() (+9 more)

### Community 99 - "names"
Cohesion: 0.15
Nodes (13): change_with_persist_saves(), clear_dotted_domain_keeps_host_only(), clear_one_domain_only(), delete_by_keys(), delete_unknown_key_is_harmless(), forget_drops_jar_and_file(), invalid_line_with_replace_leaves_original(), key() (+5 more)

### Community 100 - "packet/tests.rs"
Cohesion: 0.10
Nodes (14): body_file_info(), body_file_neighbours(), BodyFileInfo, BodyFileNeighbour, ext_of(), info_and_neighbours(), MAX_NEIGHBOURS, MAX_SCAN (+6 more)

### Community 101 - "grpc/tests.rs"
Cohesion: 0.08
Nodes (24): apply_metadata(), code_name(), emit_message(), find_method(), metadata_list(), parse_message(), run_call(), run_timed() (+16 more)

### Community 102 - "MockLog.tsx"
Cohesion: 0.07
Nodes (56): base64Bytes(), bodyText(), clock(), Detail(), Filter, IDLE, isError(), isMissed() (+48 more)

### Community 103 - "ResponsePane.tsx"
Cohesion: 0.11
Nodes (52): GqlSubResponsePane(), GRPC_LABELS, GrpcResponsePane(), Sub, UnaryBody(), ChevronUp(), CircleHelp(), Plug() (+44 more)

### Community 104 - "bundle.mjs"
Cohesion: 0.29
Nodes (7): css, here, lines, resolveModule(), root, seen, walk()

### Community 105 - "build-fake.mjs"
Cohesion: 0.25
Nodes (6): @faker-js/faker@10.6.0, @faker-js/faker, KEEP, missing, root, trimmed

### Community 106 - "Icon 71"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 107 - "script/tests.rs"
Cohesion: 0.06
Nodes (51): ABOUT, build(), CHECK_UPDATES, CLOSE_PROJECT, CLOSE_TAB, on_event(), check(), check_script() (+43 more)

### Community 108 - "fold.ts"
Cohesion: 0.23
Nodes (19): Args, useFolds(), MultiRefs, useCodeFold(), foldFill(), FoldRange, foldRanges(), foldView() (+11 more)

### Community 109 - "Apidog Reference"
Cohesion: 0.16
Nodes (13): Certs, certs_configure(), CERTS, certs_inspect_ca(), certs_inspect_client(), certs_set_passphrase(), client_id_for(), client_label() (+5 more)

### Community 110 - "pmComplete.ts"
Cohesion: 0.09
Nodes (36): Props, useCompletion(), EDGE, GAP, LIST_MAX, Popup, Props, ALIAS (+28 more)

### Community 111 - "Session"
Cohesion: 0.13
Nodes (14): description, label, options, placeholder, value, body, attributes, id (+6 more)

### Community 112 - "store.ts"
Cohesion: 0.13
Nodes (14): description, label, options, value, body, attributes, id, type (+6 more)

### Community 113 - "grpc.rs"
Cohesion: 0.11
Nodes (17): CallGuard, grpc_cancel(), grpc_describe(), grpc_end(), grpc_send(), GrpcState, MAX_MESSAGE, Call (+9 more)

### Community 115 - "link.rs"
Cohesion: 0.14
Nodes (8): Failure, hint_for(), Link, Stream, Ws, open_link(), MAX_IN, current()

### Community 116 - "Icon 64"
Cohesion: 0.14
Nodes (14): mimeType, text, body, method, name, parameters, settings, url (+6 more)

### Community 117 - "http/types.rs"
Cohesion: 0.14
Nodes (12): FieldKind, File, Text, HttpResponse, MultipartField, RequestBody, File, FormUrlEncoded (+4 more)

### Community 118 - "Store Logo"
Cohesion: 0.15
Nodes (13): PR Checklist (typecheck, cargo test, docs, no secrets), Pull Request Template, AI agents, Before you start, Checks, Code style, Commits and pull requests, Contributing to voidHTTP (+5 more)

### Community 120 - "engine"
Cohesion: 0.16
Nodes (11): parse_target(), http_connect(), MAX_CONNECT_HEAD, parse_proxy(), Proxy, ProxyKind, Http, Socks5 (+3 more)

### Community 121 - "App Icon SVG"
Cohesion: 0.23
Nodes (13): meta, meta, cookieJar, meta, name, meta, created, description (+5 more)

### Community 122 - "store.rs"
Cohesion: 0.12
Nodes (29): run(), set_dev_dock_icon(), app_data_dir(), copy_atomic(), dev_config_dir(), DEV_CONFIG_VAR, doc_path(), load_response() (+21 more)

### Community 123 - "fsutil/tests.rs"
Cohesion: 0.26
Nodes (11): a_blocking_write_leaves_exactly_the_bytes_and_no_temp_file(), a_blocking_write_replaces_what_was_there(), an_async_write_leaves_exactly_the_bytes_and_no_temp_file(), many_async_writes_to_one_file_all_succeed_and_one_wins_whole(), many_blocking_writes_from_threads_all_succeed_and_one_wins_whole(), names(), private_dir_is_owner_only_on_unix(), private_dir_makes_nested_folders_and_is_fine_when_they_exist() (+3 more)

### Community 124 - "Wishlist"
Cohesion: 0.19
Nodes (5): Api, ApiErr, DEFAULT_ENDPOINT, MAX_PAGES, PULL_WAIT

### Community 125 - "MqttResponse.tsx"
Cohesion: 0.12
Nodes (30): StatusLine(), StatusLine(), TriangleAlert(), Connection(), Failed(), StatusLine(), TopicView(), AckRow() (+22 more)

### Community 126 - "CodeArea.tsx"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 127 - "timing_tests.rs"
Cohesion: 0.16
Nodes (15): root_cause(), CallTiming, connect(), parse_address(), collect(), emit_sends_one_timing_event_only(), is_open(), phase() (+7 more)

### Community 128 - "with"
Cohesion: 0.17
Nodes (12): <img src="docs/assets/icons/folder-tree.svg" width="20" height="20" align="top" alt="" /> Projects, tabs, the whole workspace, <img src="docs/assets/icons/globe.svg" width="20" height="20" align="top" alt="" /> HTTP, done properly, <img src="docs/assets/icons/history.svg" width="20" height="20" align="top" alt="" /> History and examples, <img src="docs/assets/icons/messages-square.svg" width="20" height="20" align="top" alt="" /> Socket.IO, <img src="docs/assets/icons/network.svg" width="20" height="20" align="top" alt="" /> gRPC, <img src="docs/assets/icons/package.svg" width="20" height="20" align="top" alt="" /> Import and export, <img src="docs/assets/icons/palette.svg" width="20" height="20" align="top" alt="" /> Make it yours, <img src="docs/assets/icons/plug-zap.svg" width="20" height="20" align="top" alt="" /> WebSocket (+4 more)

### Community 129 - "grpc.ts"
Cohesion: 0.07
Nodes (50): tokenKeyFor(), clientStreams(), emit(), findMethod(), grpcCancel(), grpcEndSending(), grpcSend(), GRPCURL_VALUE (+42 more)

### Community 130 - "main.tsx"
Cohesion: 0.43
Nodes (7): installTabSlide(), measure(), pass(), schedule(), sized, watch(), watched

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
Nodes (46): FileBadge(), HardDrive(), Keyboard(), Link(), Network(), RotateCcw(), Timer(), Type() (+38 more)

### Community 136 - "AuthReq"
Cohesion: 0.22
Nodes (9): scripts, build, check, dev, fake, lint, tauri, test (+1 more)

### Community 137 - "grpc/codec.rs"
Cohesion: 0.15
Nodes (6): DynamicCodec, DynamicDecoder, DynamicEncoder, ReflectError, Other, Unimplemented

### Community 138 - "certs/tests.rs"
Cohesion: 0.19
Nodes (13): a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server(), an_openssl_self_signed_server_certificate_is_trusted_once_added(), ca_file_info_names_the_certificate(), configure(), entry(), handshake(), host_matching_prefers_exact_host_and_set_port(), Pki (+5 more)

### Community 140 - "GqlSchemaDocs.tsx"
Cohesion: 0.08
Nodes (48): Args(), DocsBrowser(), fieldCount(), FieldRow(), KIND_LABEL, kindLabel(), RootDoc(), SchemaDocs() (+40 more)

### Community 142 - "useStore"
Cohesion: 0.05
Nodes (126): GrpcMessageEditor(), GrpcRequestPane(), Props, Section, CircleCheck(), Lock(), LockOpen(), Send() (+118 more)

### Community 143 - "fake.ts"
Cohesion: 0.17
Nodes (7): fake(), faker, GEN, BUNDLE, LOCALE, FAKE_NAMES, FakeName

### Community 144 - "scope"
Cohesion: 0.26
Nodes (12): load_fills_the_store_a_provider_holds(), receive(), scope(), scoped_domain_cookie_reaches_subdomains(), scoped_persist_saves_set_cookie(), scoped_provider_sees_later_hand_edits(), scoped_providers_use_their_own_jar(), scoped_send_off_sends_nothing() (+4 more)

### Community 145 - "authentication"
Cohesion: 0.29
Nodes (6): collection, method, name, url, name, type

### Community 146 - "UrlInput.tsx"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 147 - "script.ts"
Cohesion: 0.08
Nodes (31): applyVarOps(), GRPC_SNIPPETS, grpcResponse(), runScript(), ScriptContext, ScriptOutput, ScriptProblem, SNIPPETS (+23 more)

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
Cohesion: 0.11
Nodes (14): mime_of(), build_multipart(), cancel_request(), drain(), execute(), normalize_url(), read_body_file(), Received (+6 more)

### Community 192 - "choose_example"
Cohesion: 0.36
Nodes (6): choose_example(), match_route(), path_score(), segments(), choose_example_without_examples_is_none(), no_routes_match_nothing()

### Community 193 - "Kv"
Cohesion: 0.05
Nodes (43): header_list(), Kv, FontList, list_fonts(), mono_names(), named_mono(), scan(), GrpcEvent (+35 more)

### Community 194 - ".new"
Cohesion: 0.17
Nodes (8): default_jar_is_never_written(), forget_unknown_jar_is_ok(), no_persist_neither_reads_nor_writes(), persist_off_without_file_is_ok(), persist_on_writes_the_jar_file(), set_dir_enables_saving(), TempDir, unsafe_jar_ids_are_never_written()

### Community 195 - "run_over"
Cohesion: 0.15
Nodes (10): dial(), dial_hint(), DialError, Io, not_tls(), Failure, hint_for(), open() (+2 more)

### Community 198 - "parse.rs"
Cohesion: 0.20
Nodes (6): BAD_DOMAIN, bare(), domain_ok(), parse_line(), row(), row_domain()

### Community 200 - "ImportModal.tsx"
Cohesion: 0.07
Nodes (35): fetchText(), FileTab(), Head(), ImportModal(), isUrl(), loadRef(), PasteTab(), Tab (+27 more)

### Community 202 - "row"
Cohesion: 0.29
Nodes (7): bad_domain_with_replace_leaves_original(), clear_touches_one_jar_only(), domain_attribute_overrides_domain_argument(), persisted_jar_loads_back_with_session_cookies(), row(), set_dotted_domain_makes_a_domain_cookie(), set_with_expires_lists_unix_ms()

### Community 204 - "KafkaResponse.tsx"
Cohesion: 0.08
Nodes (75): EndRow(), EventList(), EventRow(), MessageList(), MessageRow(), ArrowDown(), ArrowUp(), Clock() (+67 more)

### Community 206 - "sio/mod.rs"
Cohesion: 0.25
Nodes (7): Cmd, Close, Emit, sio_close(), sio_connect(), sio_emit(), SioState

### Community 207 - "MockOutcome"
Cohesion: 0.33
Nodes (6): MockOutcome, Inject, Miss, Noex, Off, Ok

### Community 208 - "load_identity"
Cohesion: 0.22
Nodes (7): load_identity(), CertFormat, Pem, Pfx, ClientCert, Identity, provider()

### Community 209 - "probe.rs"
Cohesion: 0.21
Nodes (7): connect_any(), matches_any(), net_test(), NetCheck, NetStep, step(), STEP_TIMEOUT

### Community 210 - "brunoAssert.ts"
Cohesion: 0.23
Nodes (10): normalPath(), pathAsJs(), RULE_TO_CHAI, assertFromBruno(), assertValue(), BRU_RULE, CHECK, CHECK_TYPE (+2 more)

### Community 211 - "baseName"
Cohesion: 0.33
Nodes (8): baseName(), clean(), dispositionName(), EXT, header(), responseFileName(), saveResponseToFile(), SaveToast

### Community 212 - "react"
Cohesion: 0.11
Nodes (40): react, CodeModal(), countLabel(), EnvMenu(), Ban(), BookmarkPlus(), Check(), ChevronDown() (+32 more)

### Community 213 - "jwt.rs"
Cohesion: 0.23
Nodes (13): args(), auth_jwt_sign(), claims_added_unless_set(), ed25519_signs_with_generated_key(), errors_are_plain(), hs256_matches_jwt_io(), JwtArgs, key_pem() (+5 more)

### Community 214 - "mock.rs"
Cohesion: 0.12
Nodes (19): EXAMPLE_HEADER, INJECTED, lan_ip(), MAX_LOGGED_BODY, mock_start(), mock_stop(), mock_update(), MockEvent (+11 more)

### Community 215 - "ico"
Cohesion: 0.14
Nodes (25): GqlQueryEditor(), GqlSubSettings(), Op, OperationPicker(), resolveForCheck(), via(), SchemaState(), ico (+17 more)

### Community 217 - "KafkaEvent"
Cohesion: 0.20
Nodes (10): KafkaEvent, Close, Connected, Failed, Message, Notice, Paused, Seeked (+2 more)

### Community 218 - "varComplete.ts"
Cohesion: 0.21
Nodes (14): BUILT_IN, dynamics(), find(), jsonComment(), openQuote(), rank(), SCOPE_ROLES, at() (+6 more)

### Community 219 - "json"
Cohesion: 0.50
Nodes (3): example(), scalar_example(), well_known_example()

### Community 221 - "store.ts"
Cohesion: 0.07
Nodes (40): zustand, SectionTab, capEnvironments(), capGrpcResult(), capRows(), serversFor(), APP_GLOBALS_ID, Budget (+32 more)

### Community 224 - "jsonc.ts"
Cohesion: 0.15
Nodes (16): CodeLang, Args, Problem, useSquiggle(), useSyntaxProblem(), charWidths, glyphBoxes, paintSquiggle() (+8 more)

### Community 225 - "kafka/tests.rs"
Cohesion: 0.47
Nodes (5): parse_brokers(), murmur2(), broker_lists(), murmur2_matches_the_java_client(), text_or_base64()

### Community 228 - "Reply"
Cohesion: 0.40
Nodes (3): dechunk(), parse(), Reply

### Community 268 - "sio/session.rs"
Cohesion: 0.08
Nodes (26): endpoint(), ACK, BINARY_ACK, BINARY_EVENT, CONNECT, CONNECT_ERROR, decode(), DISCONNECT (+18 more)

### Community 270 - "platform.ts"
Cohesion: 0.04
Nodes (82): BinaryBody(), Drop(), extOf(), FileInfo, fileInfo(), Neighbour, TYPES, CaRow() (+74 more)

### Community 278 - "kinds.ts"
Cohesion: 0.12
Nodes (27): FAILED, fixture(), gqlFromJson(), gqlPayload(), defaultGrpc(), defaultKafka(), BROKER, HTTP_SHORT_LABELS (+19 more)

### Community 284 - "ExportModal.tsx"
Cohesion: 0.10
Nodes (30): Envs, ExportModal(), RichText(), pickFolder(), pickSavePath(), writeNewFolder(), writeTextFile(), Ctx (+22 more)

## Ambiguous Edges - Review These
- `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` → `MQTT message stream with broker acks`  [AMBIGUOUS]
  .hallmark/preview/mqtt.html · relation: conceptually_related_to

## Knowledge Gaps
- **249 isolated node(s):** `Fetched`, `Command`, `RFC-6455`, `voidHTTP App Icon`, `#root Mount Element` (+244 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1541 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **74 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Architecture` connect `Contributing Guide` to `types.ts`, `PR Template`, `codegen.ts`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **What connects `Fetched`, `Command`, `RFC-6455` to the rest of the system?**
  _249 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lib/auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Why does `prepare()` connect `ImportModal.tsx` to `grpc.ts`, `GqlSchemaDocs.tsx`, `Contributing Guide`, `store.ts`, `inherit.ts`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Should `creds.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.08087431693989071 - nodes in this community are weakly interconnected._
- **Why does `Sending an HTTP request` connect `Contributing Guide` to `ImportModal.tsx`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `About update state cards (current, checking, available, long changelog, downloading, installing, ready, failed)` and `MQTT message stream with broker acks`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._