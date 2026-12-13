//! The session after CONNACK: publishes, acks, subscriptions, keep-alive and the end of it.

use super::*;

// ---------- the session ----------

/// A publish of ours waiting for the broker.
pub(super) struct Outgoing {
    pub(super) seq: u64,
    pub(super) sent: Instant,
    /// QoS 2: PUBREC came, PUBREL went, waiting for PUBCOMP
    released: bool,
}

pub(super) struct Session {
    pub(super) link: Link,
    pub(super) v: Version,
    pub(super) buf: Vec<u8>,
    pub(super) since: Instant,
    next_pid: u16,
    pub(super) out: HashMap<u16, Outgoing>,
    /// QoS 2 messages received, waiting for the broker's PUBREL
    in_q2: HashSet<u16>,
    pending_sub: HashMap<u16, Vec<(String, SubOpts)>>,
    pending_unsub: HashMap<u16, Vec<(String, SubOpts)>>,
    /// filters subscribed (or on their way), with the options they were sent with
    pub(super) subs: BTreeMap<String, SubOpts>,
    /// filters the broker refused with these options; not sent again until the options change
    pub(super) denied: BTreeMap<String, SubOpts>,
    aliases: HashMap<u16, String>,
    pub(super) keep_alive: Duration,
    last_sent: Instant,
    ping_sent: Option<Instant>,
    /// from CONNACK (MQTT 5)
    max_out: Option<usize>,
    pub(super) receive_max: usize,
    pub(super) max_qos: u8,
    retain_ok: bool,
    wildcards_ok: bool,
    shared_ok: bool,
    /// a write that takes longer than this means the broker stopped reading
    write_limit: Duration,
}

enum End {
    Client,
    Server(u8, String),
    Lost(String),
}

impl Session {
    pub(super) fn new(link: Link, opts: &Opts, hs: &Handshake, keep_alive: u16) -> Self {
        let p = &hs.ack.props;
        let now = Instant::now();
        let keep = Duration::from_secs(keep_alive as u64);
        Self {
            link,
            v: opts.version,
            buf: hs.rest.clone(),
            since: now,
            // a resumed session may still hold ids from the last connection: don't start where it did
            next_pid: random_u16(),
            out: HashMap::new(),
            in_q2: HashSet::new(),
            pending_sub: HashMap::new(),
            pending_unsub: HashMap::new(),
            subs: BTreeMap::new(),
            denied: BTreeMap::new(),
            aliases: HashMap::new(),
            keep_alive: keep,
            last_sent: hs.connect_sent,
            ping_sent: None,
            max_out: p.max_packet_size.map(|n| n as usize),
            receive_max: p.receive_max.map(|n| n as usize).unwrap_or(65_535).max(1),
            max_qos: p.max_qos.unwrap_or(2),
            retain_ok: p.retain_available != Some(0),
            wildcards_ok: p.wildcard_available != Some(0),
            shared_ok: p.shared_available != Some(0),
            write_limit: if keep.is_zero() {
                opts.timeout
            } else {
                opts.timeout.max(keep + keep / 2)
            },
        }
    }

    pub(super) fn at_ms(&self) -> u64 {
        self.since.elapsed().as_millis() as u64
    }

    pub(super) async fn run(
        mut self,
        subs: &[SubRequest],
        rx: &mut mpsc::Receiver<Cmd>,
        emit: Emit<'_>,
    ) {
        let end = self.drive(subs, rx, emit).await;
        let elapsed_ms = self.at_ms();
        let event = match end {
            End::Client => {
                let bye = Packet::Disconnect(Disconnect {
                    code: 0,
                    props: Props::default(),
                })
                .encode(self.v);
                let _ = tokio::time::timeout(Duration::from_secs(2), self.link.write(bye)).await;
                MqttEvent::Close {
                    by: "client",
                    code: None,
                    reason: "Disconnected".into(),
                    elapsed_ms,
                }
            }
            End::Server(code, reason) => MqttEvent::Close {
                by: "server",
                code: Some(code),
                reason,
                elapsed_ms,
            },
            End::Lost(reason) => MqttEvent::Close {
                by: "lost",
                code: None,
                reason,
                elapsed_ms,
            },
        };
        let _ = tokio::time::timeout(Duration::from_secs(2), self.link.shutdown()).await;
        emit(event);
    }

    async fn drive(
        &mut self,
        subs: &[SubRequest],
        rx: &mut mpsc::Receiver<Cmd>,
        emit: Emit<'_>,
    ) -> End {
        if let Err(e) = self.sync(subs, emit).await {
            return End::Lost(e);
        }
        loop {
            // drain whole packets already read
            loop {
                match packet::decode(&self.buf, self.v, MAX_IN) {
                    Ok(Some((p, used))) => {
                        self.buf.drain(..used);
                        match self.on_packet(p, emit).await {
                            Ok(None) => {}
                            Ok(Some(end)) => return end,
                            Err(e) => return End::Lost(e),
                        }
                    }
                    Ok(None) => break,
                    Err(e) => {
                        // a broken packet ends the connection; MQTT 5 says why first
                        let code = if matches!(e, packet::Error::TooLarge(_)) {
                            0x95
                        } else {
                            0x81
                        };
                        self.say_bye(code).await;
                        return End::Lost(format!(
                            "The broker sent a packet voidHTTP can't read. {e}"
                        ));
                    }
                }
            }
            let tick = self.next_tick();
            tokio::select! {
                r = self.link.read(&mut self.buf) => match r {
                    Ok(true) => {}
                    Ok(false) => return End::Lost("The broker closed the connection".into()),
                    Err(e) => return End::Lost(format!("The connection broke: {e}")),
                },
                cmd = rx.recv() => {
                    let res = match cmd {
                        Some(Cmd::Publish(p)) => self.publish(p, emit).await,
                        Some(Cmd::Subs(list)) => self.sync(&list, emit).await,
                        Some(Cmd::Close) | None => return End::Client,
                    };
                    if let Err(e) = res {
                        return End::Lost(e);
                    }
                }
                _ = tokio::time::sleep_until(tick) => {
                    if let Some(sent) = self.ping_sent {
                        if sent.elapsed() >= self.ping_wait() {
                            return End::Lost(format!("No answer to the keep-alive ping in {} s", self.ping_wait().as_secs()));
                        }
                    } else if !self.keep_alive.is_zero() && self.last_sent.elapsed() >= self.keep_alive {
                        if let Err(e) = self.write(Packet::PingReq).await {
                            return End::Lost(e);
                        }
                        self.ping_sent = Some(Instant::now());
                    }
                }
            }
        }
    }

    /// How long a PINGRESP may take.
    fn ping_wait(&self) -> Duration {
        self.keep_alive.max(Duration::from_secs(5))
    }

    /// When the keep-alive needs a look next.
    fn next_tick(&self) -> Instant {
        if let Some(sent) = self.ping_sent {
            return sent + self.ping_wait();
        }
        if self.keep_alive.is_zero() {
            return Instant::now() + Duration::from_secs(3600);
        }
        self.last_sent + self.keep_alive
    }

    pub(super) async fn write(&mut self, p: Packet) -> Result<(), String> {
        self.send_bytes(p.encode(self.v), p.name()).await
    }

    /// Writes, or gives up when the broker stops taking bytes (nothing else runs meanwhile).
    async fn send_bytes(&mut self, bytes: Vec<u8>, what: &str) -> Result<(), String> {
        match tokio::time::timeout(self.write_limit, self.link.write(bytes)).await {
            Ok(Ok(())) => {
                self.last_sent = Instant::now();
                Ok(())
            }
            Ok(Err(e)) => Err(format!("Sending {what} failed: {e}")),
            Err(_) => Err(format!(
                "The broker stopped taking data: sending {what} stalled for {} s",
                self.write_limit.as_secs()
            )),
        }
    }

    /// MQTT 5: tell the broker why we hang up.
    async fn say_bye(&mut self, code: u8) {
        if self.v == Version::V5 {
            let _ = self
                .write(Packet::Disconnect(Disconnect {
                    code,
                    props: Props::default(),
                }))
                .await;
        }
    }

    pub(super) fn pid(&mut self) -> u16 {
        loop {
            self.next_pid = self.next_pid.wrapping_add(1);
            let id = self.next_pid;
            if id != 0
                && !self.out.contains_key(&id)
                && !self.pending_sub.contains_key(&id)
                && !self.pending_unsub.contains_key(&id)
            {
                return id;
            }
        }
    }

    /// One packet from the broker. Some(end) when it ends the session.
    async fn on_packet(&mut self, p: Packet, emit: Emit<'_>) -> Result<Option<End>, String> {
        match p {
            Packet::Publish(mut m) => {
                // MQTT 5 topic aliases: a topic once, a number after
                if let Some(alias) = m.props.topic_alias {
                    if m.topic.is_empty() {
                        match self.aliases.get(&alias) {
                            Some(t) => m.topic = t.clone(),
                            None => {
                                self.say_bye(0x94).await;
                                return Ok(Some(End::Lost(format!(
                                    "The broker used topic alias {alias} before naming it"
                                ))));
                            }
                        }
                    } else {
                        self.aliases.insert(alias, m.topic.clone());
                    }
                }
                match (m.qos, m.pid) {
                    (1, Some(pid)) => {
                        self.received(&m, emit);
                        self.write(Packet::PubAck(Ack::ok(pid))).await?;
                    }
                    (2, Some(pid)) => {
                        // a QoS 2 message comes once; a resend before PUBREL is the same message
                        if self.in_q2.insert(pid) {
                            self.received(&m, emit);
                        }
                        self.write(Packet::PubRec(Ack::ok(pid))).await?;
                    }
                    _ => self.received(&m, emit),
                }
            }
            Packet::PubRel(a) => {
                self.in_q2.remove(&a.pid);
                self.write(Packet::PubComp(Ack::ok(a.pid))).await?;
            }
            Packet::PubAck(a) => {
                if let Some(o) = self.out.remove(&a.pid) {
                    self.acked(o, &a, "PUBACK", emit);
                }
            }
            Packet::PubRec(a) => {
                if a.code >= 0x80 {
                    if let Some(o) = self.out.remove(&a.pid) {
                        self.acked(o, &a, "PUBREC", emit);
                    }
                } else if let Some(o) = self.out.get_mut(&a.pid) {
                    o.released = true;
                    self.write(Packet::PubRel(Ack::ok(a.pid))).await?;
                } else {
                    // not ours (any more): MQTT 5 says so, 3.1.1 just releases it
                    let code = if self.v == Version::V5 { 0x92 } else { 0 };
                    self.write(Packet::PubRel(Ack {
                        pid: a.pid,
                        code,
                        props: Props::default(),
                    }))
                    .await?;
                }
            }
            Packet::PubComp(a) => {
                if let Some(o) = self.out.remove(&a.pid) {
                    let label = if o.released {
                        "PUBREC → PUBCOMP"
                    } else {
                        "PUBCOMP"
                    };
                    self.acked(o, &a, label, emit);
                }
            }
            Packet::SubAck(a) => {
                if let Some(asked) = self.pending_sub.remove(&a.pid) {
                    let mut results = Vec::new();
                    for (i, (filter, o)) in asked.into_iter().enumerate() {
                        let code = a.codes.get(i).copied();
                        let r = match code {
                            Some(c) if c < 0x80 => SubResult {
                                filter,
                                qos: o.qos,
                                granted: Some(c),
                                error: None,
                            },
                            Some(c) => {
                                // a later SUBSCRIBE of the same filter with other options may be on its way: leave that one be
                                if self.subs.get(&filter) == Some(&o) {
                                    self.subs.remove(&filter);
                                    self.denied.insert(filter.clone(), o.clone());
                                }
                                let words = if self.v == Version::V5 {
                                    packet::reason(c)
                                } else {
                                    "Failure"
                                };
                                let why = a
                                    .props
                                    .reason_string
                                    .as_ref()
                                    .map(|r| format!(": {r}"))
                                    .unwrap_or_default();
                                SubResult {
                                    filter,
                                    qos: o.qos,
                                    granted: None,
                                    error: Some(format!("0x{c:02X} {words}{why}")),
                                }
                            }
                            None => SubResult {
                                filter,
                                qos: o.qos,
                                granted: None,
                                error: Some("The broker didn't answer for this filter".into()),
                            },
                        };
                        results.push(r);
                    }
                    emit(MqttEvent::Subscribed {
                        results,
                        at_ms: self.at_ms(),
                    });
                }
            }
            Packet::UnsubAck(a) => {
                if let Some(asked) = self.pending_unsub.remove(&a.pid) {
                    let mut gone = Vec::new();
                    let mut refused = Vec::new();
                    for (i, (filter, o)) in asked.into_iter().enumerate() {
                        // 3.1.1 has no codes; 0x11 No subscription existed is as good as gone
                        match a.codes.get(i).copied() {
                            Some(c) if c >= 0x80 && self.v == Version::V5 => {
                                // still subscribed: keep it, so the next change tries again
                                if !self.subs.contains_key(&filter) {
                                    self.subs.insert(filter.clone(), o.clone());
                                }
                                refused.push(SubResult {
                                    filter,
                                    qos: o.qos,
                                    granted: None,
                                    error: Some(format!(
                                        "Unsubscribe refused: 0x{c:02X} {}",
                                        packet::reason(c)
                                    )),
                                });
                            }
                            _ => gone.push(filter),
                        }
                    }
                    if !gone.is_empty() {
                        emit(MqttEvent::Unsubscribed {
                            filters: gone,
                            at_ms: self.at_ms(),
                        });
                    }
                    if !refused.is_empty() {
                        emit(MqttEvent::Subscribed {
                            results: refused,
                            at_ms: self.at_ms(),
                        });
                    }
                }
            }
            Packet::PingResp => self.ping_sent = None,
            Packet::Disconnect(d) => {
                let mut reason = if self.v == Version::V5 {
                    packet::reason(d.code).to_string()
                } else {
                    "The broker disconnected".into()
                };
                if let Some(r) = d.props.reason_string {
                    reason.push_str(&format!(": {r}"));
                }
                if let Some(s) = d.props.server_reference {
                    reason.push_str(&format!(" · use {s}"));
                }
                return Ok(Some(End::Server(d.code, reason)));
            }
            Packet::Auth(_) => {
                // we sent no authentication method, so an AUTH is a protocol error (MQTT 5 4.12)
                self.say_bye(0x82).await;
                return Ok(Some(End::Lost("The broker asked to re-authenticate (MQTT 5 AUTH), which voidHTTP doesn't do yet".into())));
            }
            other => {
                self.say_bye(0x82).await;
                return Ok(Some(End::Lost(format!(
                    "The broker sent {}, which a broker never sends",
                    other.name()
                ))));
            }
        }
        Ok(None)
    }

    pub(super) fn received(&self, m: &Publish, emit: Emit<'_>) {
        let (data, value_bin) = show(&m.payload);
        emit(MqttEvent::Message {
            dir: "in",
            kind: "publish",
            topic: Some(m.topic.clone()),
            qos: m.qos,
            retain: m.retain,
            dup: m.dup,
            data,
            value_bin,
            props: MsgProps::of(&m.props),
            ack_id: None,
            ack_ms: None,
            ack: None,
            packet_id: m.pid,
            reason: None,
            error: None,
            size: m.payload.len(),
            at_ms: self.at_ms(),
        });
    }

    fn acked(&self, o: Outgoing, a: &Ack, label: &str, emit: Emit<'_>) {
        let why = a
            .props
            .reason_string
            .as_ref()
            .map(|r| format!(": {r}"))
            .unwrap_or_default();
        let (reason, error) = if a.code >= 0x80 {
            (
                None,
                Some(format!(
                    "{label} 0x{:02X} {}{why}",
                    a.code,
                    packet::reason(a.code)
                )),
            )
        } else if a.code != 0 {
            (
                Some(format!("0x{:02X} {}{why}", a.code, packet::reason(a.code))),
                None,
            )
        } else {
            (None, None)
        };
        emit(ack_event(
            o.seq,
            Some(o.sent.elapsed().as_millis() as u64),
            Some(label.into()),
            Some(a.pid),
            reason,
            error,
            self.at_ms(),
        ));
    }

    pub(super) async fn publish(
        &mut self,
        r: PublishRequest,
        emit: Emit<'_>,
    ) -> Result<(), String> {
        let seq = r.seq;
        let fail = |why: String, s: &Self| {
            emit(ack_event(seq, None, None, None, None, Some(why), s.at_ms()))
        };
        let topic = r.topic.trim().to_string();
        if let Some(p) = packet::topic_name_problem(&topic) {
            fail(p.into(), self);
            return Ok(());
        }
        let qos = r.qos.min(2);
        if qos > self.max_qos {
            fail(
                format!(
                    "The broker takes QoS {} at most (Connection tab)",
                    self.max_qos
                ),
                self,
            );
            return Ok(());
        }
        if r.retain && !self.retain_ok {
            fail(
                "The broker doesn't keep retained messages. Turn Retain off.".into(),
                self,
            );
            return Ok(());
        }
        if qos > 0 && self.out.len() >= self.receive_max {
            fail(
                format!(
                    "{} publishes are still waiting for the broker (its receive maximum)",
                    self.out.len()
                ),
                self,
            );
            return Ok(());
        }
        let v5 = self.v == Version::V5;
        let props = if v5 {
            Props {
                content_type: (!r.content_type.trim().is_empty())
                    .then(|| r.content_type.trim().to_string()),
                payload_format: r.utf8.map(|u| u as u8),
                message_expiry: r.message_expiry,
                response_topic: (!r.response_topic.trim().is_empty())
                    .then(|| r.response_topic.trim().to_string()),
                correlation: (!r.correlation.is_empty()).then(|| r.correlation.as_bytes().to_vec()),
                user: r
                    .user
                    .iter()
                    .filter(|u| !u.key.is_empty())
                    .map(|u| (u.key.clone(), u.value.clone()))
                    .collect(),
                ..Default::default()
            }
        } else {
            Props::default()
        };
        let too_long = [
            (
                "Content type",
                props.content_type.as_deref().unwrap_or("").len(),
            ),
            (
                "Correlation data",
                props.correlation.as_ref().map_or(0, |c| c.len()),
            ),
        ]
        .into_iter()
        .chain(
            props
                .user
                .iter()
                .flat_map(|(k, v)| [("A user property", k.len()), ("A user property", v.len())]),
        )
        .find(|(_, n)| *n > packet::MAX_STR);
        if let Some((what, _)) = too_long {
            fail(
                format!("{what} is longer than 65 535 bytes, the most MQTT carries"),
                self,
            );
            return Ok(());
        }
        if let Some(rt) = &props.response_topic {
            if let Some(p) = packet::topic_name_problem(rt) {
                fail(format!("Response topic: {p}"), self);
                return Ok(());
            }
        }
        let payload = r.payload.into_bytes();
        let pid = (qos > 0).then(|| self.pid());
        let shown_props = MsgProps::of(&props);
        let p = Packet::Publish(Publish {
            dup: false,
            qos,
            retain: r.retain,
            topic: topic.clone(),
            pid,
            props,
            payload,
        });
        let bytes = p.encode(self.v);
        if let Some(max) = self.max_out {
            if bytes.len() > max {
                fail(
                    format!(
                        "The message is {} bytes; the broker takes {} at most",
                        bytes.len(),
                        max
                    ),
                    self,
                );
                return Ok(());
            }
        }
        let Packet::Publish(sent) = &p else {
            unreachable!()
        };
        let (data, value_bin) = show(&sent.payload);
        emit(MqttEvent::Message {
            dir: "out",
            kind: "publish",
            topic: Some(topic),
            qos,
            retain: r.retain,
            dup: false,
            data,
            value_bin,
            props: shown_props,
            ack_id: Some(r.seq),
            ack_ms: None,
            ack: None,
            packet_id: pid,
            reason: None,
            error: None,
            size: sent.payload.len(),
            at_ms: self.at_ms(),
        });
        self.send_bytes(bytes, "PUBLISH").await?;
        if let Some(pid) = pid {
            self.out.insert(
                pid,
                Outgoing {
                    seq: r.seq,
                    sent: Instant::now(),
                    released: false,
                },
            );
        }
        Ok(())
    }

    /// Makes the broker's subscriptions match `list`: SUBSCRIBE what's new or changed,
    /// UNSUBSCRIBE what's gone. Filters that can't be sent are answered right here.
    pub(super) async fn sync(&mut self, list: &[SubRequest], emit: Emit<'_>) -> Result<(), String> {
        let v5 = self.v == Version::V5;
        let mut want: BTreeMap<String, SubOpts> = BTreeMap::new();
        let mut local: Vec<SubResult> = Vec::new();
        for s in list {
            let filter = s.filter.trim().to_string();
            if filter.is_empty() || want.contains_key(&filter) {
                continue;
            }
            let qos = s.qos.min(2);
            let shared = filter.starts_with("$share/");
            let problem = packet::topic_filter_problem(&filter)
                .or_else(|| {
                    (v5 && s.no_local && shared)
                        .then(|| "No local can't be used on a shared subscription".to_string())
                })
                // MQTT 5: sending what the broker said it lacks is a protocol error that drops the connection
                .or_else(|| {
                    (!self.wildcards_ok && filter.contains(['+', '#'])).then(|| {
                        "The broker doesn't take wildcard subscriptions (Connection tab)"
                            .to_string()
                    })
                })
                .or_else(|| {
                    (!self.shared_ok && shared).then(|| {
                        "The broker doesn't take shared subscriptions (Connection tab)".to_string()
                    })
                });
            if let Some(p) = problem {
                local.push(SubResult {
                    filter,
                    qos,
                    granted: None,
                    error: Some(p),
                });
                continue;
            }
            let o = if v5 {
                SubOpts {
                    qos,
                    no_local: s.no_local,
                    retain_as_published: s.retain_as_published,
                    retain_handling: s.retain_handling.min(2),
                }
            } else {
                SubOpts::qos(qos)
            };
            want.insert(filter, o);
        }
        if !local.is_empty() {
            emit(MqttEvent::Subscribed {
                results: local,
                at_ms: self.at_ms(),
            });
        }

        // a refused filter that's gone was never subscribed: nothing to send, but the list forgets it
        let forgotten: Vec<String> = self
            .denied
            .keys()
            .filter(|f| !want.contains_key(*f))
            .cloned()
            .collect();
        self.denied.retain(|f, _| want.contains_key(f));
        if !forgotten.is_empty() {
            emit(MqttEvent::Unsubscribed {
                filters: forgotten,
                at_ms: self.at_ms(),
            });
        }
        let gone: Vec<(String, SubOpts)> = self
            .subs
            .iter()
            .filter(|(f, _)| !want.contains_key(*f))
            .map(|(f, o)| (f.clone(), o.clone()))
            .collect();
        let new: Vec<(String, SubOpts)> = want
            .into_iter()
            .filter(|(f, o)| self.subs.get(f) != Some(o) && self.denied.get(f) != Some(o))
            .collect();

        if !gone.is_empty() {
            for (f, _) in &gone {
                self.subs.remove(f);
            }
            let pid = self.pid();
            let filters = gone.iter().map(|(f, _)| f.clone()).collect();
            self.pending_unsub.insert(pid, gone);
            self.write(Packet::Unsubscribe(Unsubscribe {
                pid,
                props: Props::default(),
                filters,
            }))
            .await?;
        }
        if !new.is_empty() {
            for (f, o) in &new {
                self.denied.remove(f);
                self.subs.insert(f.clone(), o.clone());
            }
            let pid = self.pid();
            self.pending_sub.insert(pid, new.clone());
            self.write(Packet::Subscribe(Subscribe {
                pid,
                props: Props::default(),
                filters: new,
            }))
            .await?;
        }
        Ok(())
    }
}

fn ack_event(
    seq: u64,
    ack_ms: Option<u64>,
    ack: Option<String>,
    packet_id: Option<u16>,
    reason: Option<String>,
    error: Option<String>,
    at_ms: u64,
) -> MqttEvent {
    MqttEvent::Message {
        dir: "in",
        kind: "ack",
        topic: None,
        qos: 0,
        retain: false,
        dup: false,
        data: String::new(),
        value_bin: false,
        props: None,
        ack_id: Some(seq),
        ack_ms,
        ack,
        packet_id,
        reason,
        error,
        size: 0,
        at_ms,
    }
}

/// Bytes as text when they are UTF-8, else base64 (and true).
pub(super) fn show(bytes: &[u8]) -> (String, bool) {
    match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_string(), false),
        Err(_) => (
            base64::engine::general_purpose::STANDARD.encode(bytes),
            true,
        ),
    }
}
