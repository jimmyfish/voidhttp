//! Outgoing PUBLISH validation, encoding and tracking.

use tokio::time::Instant;

use crate::{
    mqtt::{
        packet::{self, Packet, Props, Publish, Version},
        types::{MqttEvent, MsgProps, PublishRequest},
        Emit,
    },
    session::text_or_b64,
};

use super::{ack_event, Outgoing, Session};

impl Session {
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
        let pid = if qos > 0 { Some(self.pid()?) } else { None };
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
        let (data, value_bin) = text_or_b64(&sent.payload);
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
}
