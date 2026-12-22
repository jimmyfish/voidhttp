//! Connection setup: checking/creating the topic, creating or inspecting the subscription, and
//! fetching Topic-tab facts.

use reqwest::Method;
use serde_json::{json, Value};

use crate::http::Kv;

use super::{
    session::{Fail, Session},
    values::{
        dead_letter_of, delivery, duration_label, nonempty, short, sub_info, sub_path, temp_name,
        topic_path,
    },
};

impl Session {
    /// The topic must exist. Reading its settings may be refused (a publisher-only account): that
    /// only leaves the Topic tab emptier. Returns the topic JSON when available so `facts()` can
    /// reuse it without a second GET.
    pub(super) async fn check_topic(&mut self) -> Result<Option<Value>, Fail> {
        let path = topic_path(&self.project, &self.topic);
        match self.api.get(&self.api.url(&path)).await {
            Ok(v) => Ok(Some(v)),
            Err(e) if e.status == 404 && self.api.emulator && self.req.create_topic => {
                let created = self
                    .api
                    .call(
                        Method::PUT,
                        &self.api.url(&path),
                        Some(json!({})),
                        self.api.timeout,
                    )
                    .await
                    .map_err(|e| Fail::new("topic", &e, None))?;
                self.notice(format!("Made the topic {} on the emulator", self.topic));
                Ok(Some(created))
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
                Ok(None)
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

    pub(super) async fn set_up_reading(&mut self) -> Result<(), Fail> {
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
                if let Ok(mut slot) = self.temp_sub.lock() {
                    *slot = Some(path.clone());
                }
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
    /// Uses `prefetched_topic` when already fetched by `check_topic` to avoid a duplicate GET.
    pub(super) async fn facts(&mut self, prefetched_topic: Option<Value>) {
        let path = topic_path(&self.project, &self.topic);
        let topic = match prefetched_topic {
            Some(v) => Some(v),
            None => self.api.get(&self.api.url(&path)).await.ok(),
        };
        if let Some(t) = topic {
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
}
