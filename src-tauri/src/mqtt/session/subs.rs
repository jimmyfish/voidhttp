//! Subscription diffing: SUBSCRIBE new or changed filters, UNSUBSCRIBE removed ones.

use std::collections::BTreeMap;

use crate::mqtt::{
    packet::{self, Packet, Props, SubOpts, Subscribe, Unsubscribe, Version},
    types::{MqttEvent, SubRequest, SubResult},
    Emit,
};

use super::Session;

impl Session {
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
            let pid = self.pid()?;
            for (f, _) in &gone {
                self.subs.remove(f);
            }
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
            let pid = self.pid()?;
            for (f, o) in &new {
                self.denied.remove(f);
                self.subs.insert(f.clone(), o.clone());
            }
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
