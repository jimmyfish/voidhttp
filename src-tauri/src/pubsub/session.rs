//! The connection: pulling, acking, publishing and pausing until Disconnect.

use super::*;

// ---------- the connection ----------

struct Fail {
    pub(super) stage: &'static str,
    pub(super) message: String,
    pub(super) hint: Option<String>,
}

impl Fail {
    pub(super) fn new(stage: &'static str, e: &ApiErr, hint: Option<String>) -> Self {
        Self {
            stage: if e.status == 401 { "auth" } else { stage },
            message: e.message.clone(),
            hint,
        }
    }
}

struct Session {
    pub(super) api: Arc<Api>,
    pub(super) req: PubsubRequest,
    pub(super) project: String,
    pub(super) topic: String,
    /// the full subscription path being read
    pub(super) sub: Option<String>,
    /// the subscription is ours: delete it on the way out
    pub(super) temp: bool,
    pub(super) info: Info,
    started: Instant,
    pub(super) emit: Emit,
}

pub(super) async fn run(
    api: Arc<Api>,
    req: PubsubRequest,
    mut rx: mpsc::Receiver<Cmd>,
    emit: Emit,
) {
    let started = Instant::now();
    let elapsed = move || started.elapsed().as_millis() as u64;
    // Disconnect while signing in stops it; anything else sent before then has nowhere to go
    let cancelled = async {
        loop {
            match rx.recv().await {
                Some(Cmd::Close) | None => return,
                Some(_) => {}
            }
        }
    };
    let setup = tokio::select! {
        s = Session::start(api, req, started, emit.clone()) => s,
        _ = cancelled => {
            emit(PubsubEvent::Close { by: "client", reason: "Cancelled".into(), elapsed_ms: elapsed() });
            return;
        }
    };
    let mut session = match setup {
        Ok(s) => s,
        Err(f) => {
            emit(PubsubEvent::Failed {
                stage: f.stage,
                message: f.message,
                hint: f.hint,
                elapsed_ms: elapsed(),
            });
            return;
        }
    };
    emit(PubsubEvent::Connected {
        info: session.info.clone(),
        elapsed_ms: elapsed(),
    });
    session.run(&mut rx).await;
}

impl Session {
    pub(super) async fn start(
        api: Arc<Api>,
        req: PubsubRequest,
        started: Instant,
        emit: Emit,
    ) -> Result<Self, Fail> {
        let project = req.project.trim().to_string();
        let topic = req.topic.trim().to_string();
        let token = api.token().await.map_err(|e| Fail {
            stage: "auth",
            message: e.message,
            hint: e.hint,
        })?;
        let identity = match (auth::identity(&req.auth), &token) {
            (Some(id), _) => Some(id),
            (None, Some(t)) => auth::token_email(&api.clients, t).await,
            (None, None) => None,
        };
        let mut s = Session {
            info: Info {
                project: project.clone(),
                topic: topic.clone(),
                endpoint: api.host.clone(),
                emulator: api.emulator,
                identity,
                auth_kind: req.auth.kind.clone(),
                mode: req.mode.clone(),
                ..Default::default()
            },
            api,
            project,
            topic,
            sub: None,
            temp: false,
            started,
            emit,
            req,
        };
        s.check_topic().await?;
        s.set_up_reading().await?;
        s.facts().await;
        Ok(s)
    }

    pub(super) fn at(&self) -> u64 {
        self.started.elapsed().as_millis() as u64
    }

    fn notice(&self, message: String) {
        (self.emit)(PubsubEvent::Notice { message });
    }

    /// The topic must exist. Reading its settings may be refused (a publisher-only account): that
    /// only leaves the Topic tab emptier.
    async fn check_topic(&mut self) -> Result<(), Fail> {
        let path = topic_path(&self.project, &self.topic);
        match self.api.get(&self.api.url(&path)).await {
            Ok(_) => Ok(()),
            Err(e) if e.status == 404 && self.api.emulator && self.req.create_topic => {
                self.api
                    .call(
                        Method::PUT,
                        &self.api.url(&path),
                        Some(json!({})),
                        self.api.timeout,
                    )
                    .await
                    .map_err(|e| Fail::new("topic", &e, None))?;
                self.notice(format!("Made the topic {} on the emulator", self.topic));
                Ok(())
            }
            Err(e) if e.status == 404 => Err(Fail::new(
                "topic",
                &e,
                Some(format!(
                    "There is no topic {} in {}. Check the topic name and the project ID.",
                    self.topic, self.project
                )),
            )),
            Err(e) if e.status == 403 => {
                self.notice(format!(
                    "Can't read the topic's settings ({}); publishing and reading may still work.",
                    e.message
                ));
                Ok(())
            }
            Err(e) => Err(Fail::new(
                "topic",
                &e,
                (e.status == 0).then(|| {
                    format!(
                        "Couldn't reach {}. Check the network or proxy settings.",
                        self.api.host
                    )
                }),
            )),
        }
    }

    async fn set_up_reading(&mut self) -> Result<(), Fail> {
        match self.req.mode.as_str() {
            "temp" => {
                let name = temp_name();
                let path = sub_path(&self.project, &name);
                let mut body = json!({
                    "topic": topic_path(&self.project, &self.topic),
                    "ackDeadlineSeconds": self.req.ack_deadline.clamp(10, 600),
                    "enableMessageOrdering": self.req.ordering,
                    "expirationPolicy": { "ttl": "86400s" },
                    "messageRetentionDuration": "600s",
                    "labels": { "created-by": "voidhttp" },
                });
                if !self.req.filter.trim().is_empty() {
                    body["filter"] = json!(self.req.filter.trim());
                }
                self.api.call(Method::PUT, &self.api.url(&path), Some(body), self.api.timeout).await.map_err(|e| {
                    let hint = match e.status {
                        403 => Some(format!(
                            "The account may not create subscriptions in {}. Ask for Pub/Sub Editor, or Peek an existing subscription instead (Pub/Sub Subscriber is enough).",
                            self.project
                        )),
                        400 if !self.req.filter.trim().is_empty() => Some("Check the filter, e.g. attributes.eventType = \"transfer.completed\".".into()),
                        _ => None,
                    };
                    Fail::new("subscription", &e, hint)
                })?;
                self.sub = Some(path);
                self.temp = true;
                self.info.subscription = Some(name);
            }
            "peek" | "consume" => {
                let name = self.req.subscription.trim().to_string();
                let path = sub_path(&self.project, &name);
                match self.api.get(&self.api.url(&path)).await {
                    Ok(v) => {
                        let d = delivery(&v);
                        if d != "Pull" {
                            return Err(Fail {
                                stage: "subscription",
                                message: format!(
                                    "{name} is a {d} subscription and can't be pulled"
                                ),
                                hint: Some(
                                    "Peek and Consume work on Pull subscriptions only.".into(),
                                ),
                            });
                        }
                        let want = topic_path(&self.project, &self.topic);
                        if let Some(t) = v
                            .get("topic")
                            .and_then(Value::as_str)
                            .filter(|t| *t != want)
                        {
                            self.notice(format!(
                                "{name} reads {}, not {}. Publish still goes to {}.",
                                short(t),
                                self.topic,
                                self.topic
                            ));
                        }
                        self.info.dead_letter = dead_letter_of(&v);
                    }
                    Err(e) if e.status == 404 => {
                        return Err(Fail::new(
                            "subscription",
                            &e,
                            Some(format!(
                                "There is no subscription {name} in {}.",
                                self.project
                            )),
                        ));
                    }
                    // Pub/Sub Subscriber may pull but not read the settings: go on without them
                    Err(e) if e.status == 403 => self.notice(format!(
                        "Can't read {name}'s settings ({}); pulling may still work.",
                        e.message
                    )),
                    Err(e) => return Err(Fail::new("subscription", &e, None)),
                }
                self.sub = Some(path);
                self.info.subscription = Some(name);
            }
            _ => {}
        }
        Ok(())
    }

    /// The Topic tab: the topic's settings and its subscriptions, each as far as allowed.
    pub(super) async fn facts(&mut self) {
        let path = topic_path(&self.project, &self.topic);
        if let Ok(t) = self.api.get(&self.api.url(&path)).await {
            self.info.retention = t
                .get("messageRetentionDuration")
                .and_then(Value::as_str)
                .and_then(duration_label);
            self.info.schema =
                nonempty(&t, "/schemaSettings/schema").map(|s| short(&s).to_string());
            self.info.kms = nonempty(&t, "/kmsKeyName");
            self.info.labels = t
                .get("labels")
                .and_then(Value::as_object)
                .map(|o| {
                    o.iter()
                        .map(|(k, v)| Kv {
                            key: k.clone(),
                            value: v.as_str().unwrap_or_default().into(),
                        })
                        .collect()
                })
                .unwrap_or_default();
        }
        match self.api.subscriptions(&self.project).await {
            Ok(subs) => {
                self.info.subscriptions = Some(
                    subs.iter()
                        .filter(|s| s.get("topic").and_then(Value::as_str) == Some(path.as_str()))
                        .filter_map(sub_info)
                        .collect(),
                );
                self.info.subs_error = None;
            }
            Err(e) => {
                self.info.subscriptions = None;
                self.info.subs_error = Some(e.message);
            }
        }
    }

    fn reads_live(&self) -> bool {
        matches!(self.req.mode.as_str(), "temp" | "consume") && self.sub.is_some()
    }

    /// Pulls until cancelled, acking what it showed. Runs beside the command loop so a publish
    /// never waits behind a long poll.
    fn start_reader(
        &self,
        lost: mpsc::UnboundedSender<String>,
    ) -> (CancellationToken, tokio::task::JoinHandle<()>) {
        let token = CancellationToken::new();
        let (api, sub, emit, started, stop) = (
            self.api.clone(),
            self.sub.clone().unwrap_or_default(),
            self.emit.clone(),
            self.started,
            token.clone(),
        );
        let handle = tokio::spawn(async move {
            let mut fails = 0;
            loop {
                let res = tokio::select! {
                    _ = stop.cancelled() => return,
                    r = api.pull(&sub, PULL_MAX, false) => r,
                };
                match res {
                    Ok(msgs) => {
                        fails = 0;
                        let at = started.elapsed().as_millis() as u64;
                        let mut ids = Vec::new();
                        for rm in &msgs {
                            if let Some((ev, ack, _)) = received(rm, "acked", at) {
                                emit(ev);
                                ids.push(ack);
                            }
                        }
                        if let Err(e) = api.ack(&sub, ids).await {
                            emit(PubsubEvent::Notice {
                                message: format!(
                                    "Couldn't ack: {}. Those messages will come again.",
                                    e.message
                                ),
                            });
                        }
                    }
                    // a long poll that heard nothing
                    Err(e) if e.timeout => {}
                    Err(e) => {
                        fails += 1;
                        if fails >= MAX_FAILS || matches!(e.status, 401 | 403 | 404) {
                            let _ = lost.send(e.message);
                            return;
                        }
                        tokio::select! {
                            _ = stop.cancelled() => return,
                            _ = tokio::time::sleep(Duration::from_secs(1)) => {}
                        }
                    }
                }
            }
        });
        (token, handle)
    }

    pub(super) async fn run(&mut self, rx: &mut mpsc::Receiver<Cmd>) {
        let (lost_tx, mut lost_rx) = mpsc::unbounded_channel::<String>();
        let mut reader = self
            .reads_live()
            .then(|| self.start_reader(lost_tx.clone()));
        let mut seen: HashSet<String> = HashSet::new();
        let mut pulls = 0u32;
        let (by, reason) = loop {
            tokio::select! {
                cmd = rx.recv() => match cmd {
                    None | Some(Cmd::Close) => break ("client", "Disconnected".to_string()),
                    Some(Cmd::Publish(p)) => self.publish(p),
                    Some(Cmd::Pull(max)) => {
                        if self.req.mode == "peek" {
                            pulls += 1;
                            self.peek(pulls, max.clamp(1, 1000), &mut seen).await;
                        } else {
                            self.notice("Pull is for Peek; this connection reads on its own.".into());
                        }
                    }
                    Some(Cmd::Pause(paused)) => {
                        if paused {
                            if let Some((t, h)) = reader.take() {
                                t.cancel();
                                let _ = h.await;
                            }
                        } else if reader.is_none() && self.reads_live() {
                            reader = Some(self.start_reader(lost_tx.clone()));
                        }
                        (self.emit)(PubsubEvent::Paused { paused, at_ms: self.at() });
                    }
                    Some(Cmd::Refresh) => {
                        self.facts().await;
                        (self.emit)(PubsubEvent::Topic { info: self.info.clone() });
                    }
                },
                Some(why) = lost_rx.recv() => break ("lost", why),
            }
        };
        if let Some((t, h)) = reader.take() {
            t.cancel();
            let _ = h.await;
        }
        let reason = match self.delete_temp().await {
            Err(e) => format!(
                "{reason}. The temporary subscription {} could not be deleted ({e}); Google removes it after 24 hours unused.",
                self.info.subscription.clone().unwrap_or_default()
            ),
            Ok(()) => reason,
        };
        (self.emit)(PubsubEvent::Close {
            by,
            reason,
            elapsed_ms: self.at(),
        });
    }

    async fn delete_temp(&mut self) -> Result<(), String> {
        if !self.temp {
            return Ok(());
        }
        let Some(path) = self.sub.clone() else {
            return Ok(());
        };
        self.temp = false;
        match self
            .api
            .call(Method::DELETE, &self.api.url(&path), None, self.api.timeout)
            .await
        {
            Ok(_) => Ok(()),
            Err(e) if e.status == 404 => Ok(()),
            Err(e) => Err(e.message),
        }
    }

    /// Shows the message, then Google's answer under it (its message ID, or why not).
    pub(super) fn publish(&self, p: Publish) {
        let at = self.at();
        let key = p
            .ordering_key
            .as_deref()
            .map(str::trim)
            .filter(|k| !k.is_empty())
            .map(String::from);
        let attrs: Vec<Kv> = p
            .attributes
            .into_iter()
            .filter(|a| !a.key.trim().is_empty())
            .collect();
        (self.emit)(PubsubEvent::Message {
            dir: "out",
            kind: "record",
            size: p.data.len(),
            data: p.data.clone(),
            value_bin: false,
            message_id: None,
            key: key.clone(),
            headers: attrs.clone(),
            ts: None,
            attempt: None,
            handed: None,
            ack_id: Some(p.seq),
            ack_ms: None,
            error: None,
            at_ms: at,
        });
        let mut msg =
            json!({ "data": base64::engine::general_purpose::STANDARD.encode(p.data.as_bytes()) });
        if !attrs.is_empty() {
            let m: serde_json::Map<String, Value> = attrs
                .iter()
                .map(|a| (a.key.trim().to_string(), json!(a.value)))
                .collect();
            msg["attributes"] = Value::Object(m);
        }
        if let Some(k) = &key {
            msg["orderingKey"] = json!(k);
        }
        let (api, emit, started, seq) = (self.api.clone(), self.emit.clone(), self.started, p.seq);
        let url = self.api.url(&format!(
            "{}:publish",
            topic_path(&self.project, &self.topic)
        ));
        tokio::spawn(async move {
            let sent = Instant::now();
            let res = api
                .call(
                    Method::POST,
                    &url,
                    Some(json!({ "messages": [msg] })),
                    api.timeout,
                )
                .await;
            let (message_id, error) = match res {
                Ok(v) => (
                    v.pointer("/messageIds/0")
                        .and_then(Value::as_str)
                        .map(String::from),
                    None,
                ),
                Err(e) => (None, Some(e.message)),
            };
            emit(PubsubEvent::Message {
                dir: "in",
                kind: "ack",
                data: String::new(),
                value_bin: false,
                message_id,
                key: None,
                headers: Vec::new(),
                ts: None,
                attempt: None,
                handed: None,
                ack_id: Some(seq),
                ack_ms: Some(sent.elapsed().as_millis() as u64),
                error,
                size: 0,
                at_ms: started.elapsed().as_millis() as u64,
            });
        });
    }

    /// One Peek: pull, show what's new, hand everything back at once.
    pub(super) async fn peek(&self, n: u32, max: u32, seen: &mut HashSet<String>) {
        let Some(sub) = self.sub.clone() else { return };
        let msgs = match self.api.pull(&sub, max, true).await {
            Ok(m) => m,
            Err(e) => return self.notice(format!("Pull {n} failed: {}", e.message)),
        };
        let at = self.at();
        let mut fresh = Vec::new();
        let mut ids = Vec::new();
        let mut skipped = 0;
        for rm in &msgs {
            let Some((ev, ack, id)) = received(rm, "returned", at) else {
                continue;
            };
            ids.push(ack);
            if seen.insert(id) {
                fresh.push(ev);
            } else {
                skipped += 1;
            }
        }
        (self.emit)(PubsubEvent::Pulled {
            n,
            count: fresh.len(),
            skipped,
            at_ms: at,
        });
        for ev in fresh {
            (self.emit)(ev);
        }
        if let Err(e) = self.api.hand_back(&sub, ids).await {
            self.notice(format!(
                "Couldn't hand the messages back ({}); they return after the ack deadline.",
                e.message
            ));
        }
    }
}
