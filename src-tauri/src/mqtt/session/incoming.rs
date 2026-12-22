//! Incoming packets from the broker: publishes, QoS handshakes, subscription answers, disconnects.

use crate::session::text_or_b64;

use super::{ack_event, End, Outgoing, Session};
use crate::mqtt::{
    packet::{self, Ack, Packet, Props, Publish, Version},
    types::{MqttEvent, MsgProps, SubResult},
    Emit,
};

impl Session {
    /// One packet from the broker. Some(end) when it ends the session.
    pub(super) async fn on_packet(&mut self, p: Packet, emit: Emit<'_>) -> Result<Option<End>, String> {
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
        let (data, value_bin) = text_or_b64(&m.payload);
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
}
