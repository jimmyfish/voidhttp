//! Names and values: resource paths, subscription facts, durations, timestamps and received messages.

use base64::Engine;
use serde_json::Value;

use crate::http::Kv;

use super::types::{DeadLetter, PubsubEvent, SubInfo};

// ---------- names and values ----------

pub fn topic_path(project: &str, topic: &str) -> String {
    format!("projects/{project}/topics/{topic}")
}

pub fn sub_path(project: &str, sub: &str) -> String {
    format!("projects/{project}/subscriptions/{sub}")
}

/// "projects/p/topics/t" -> "t"
pub fn short(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

pub(super) fn plural(n: usize, word: &str) -> String {
    match n {
        0 => "none".into(),
        1 => format!("1 {word}"),
        _ => format!("{n} {word}s"),
    }
}

pub(super) fn nonempty(v: &Value, ptr: &str) -> Option<String> {
    v.pointer(ptr)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

/// How a subscription delivers: only Pull ones can be read here.
pub fn delivery(sub: &Value) -> &'static str {
    if nonempty(sub, "/pushConfig/pushEndpoint").is_some() {
        "Push"
    } else if nonempty(sub, "/bigqueryConfig/table").is_some() {
        "BigQuery"
    } else if nonempty(sub, "/cloudStorageConfig/bucket").is_some() {
        "Cloud Storage"
    } else {
        "Pull"
    }
}

pub(super) fn dead_letter_of(sub: &Value) -> Option<DeadLetter> {
    let topic = nonempty(sub, "/deadLetterPolicy/deadLetterTopic")?;
    let max = sub
        .pointer("/deadLetterPolicy/maxDeliveryAttempts")
        .and_then(Value::as_u64)
        .unwrap_or(5) as u32;
    Some(DeadLetter {
        topic: short(&topic).to_string(),
        max_attempts: max,
    })
}

pub fn sub_info(sub: &Value) -> Option<SubInfo> {
    let d = delivery(sub);
    Some(SubInfo {
        name: short(sub.get("name")?.as_str()?).to_string(),
        delivery: d,
        endpoint: match d {
            "Push" => nonempty(sub, "/pushConfig/pushEndpoint").map(|e| {
                reqwest::Url::parse(&e)
                    .ok()
                    .and_then(|u| u.host_str().map(String::from))
                    .unwrap_or(e)
            }),
            "BigQuery" => nonempty(sub, "/bigqueryConfig/table"),
            "Cloud Storage" => nonempty(sub, "/cloudStorageConfig/bucket"),
            _ => None,
        },
        ack_deadline: sub
            .get("ackDeadlineSeconds")
            .and_then(Value::as_u64)
            .unwrap_or(10) as u32,
        filter: nonempty(sub, "/filter"),
        dead_letter: dead_letter_of(sub).map(|d| format!("{} · {}", d.topic, d.max_attempts)),
        ordering: sub
            .get("enableMessageOrdering")
            .and_then(Value::as_bool)
            .unwrap_or(false),
    })
}

/// "604800s" -> "7 days"; "3600.5s" -> "1 hour"
pub fn duration_label(s: &str) -> Option<String> {
    let secs = s.trim().trim_end_matches('s').parse::<f64>().ok()? as u64;
    if secs == 0 {
        return None;
    }
    let unit = |n: u64, w: &str| {
        if n == 1 {
            format!("1 {w}")
        } else {
            format!("{n} {w}s")
        }
    };
    Some(if secs.is_multiple_of(86_400) {
        unit(secs / 86_400, "day")
    } else if secs.is_multiple_of(3600) {
        unit(secs / 3600, "hour")
    } else if secs.is_multiple_of(60) {
        unit(secs / 60, "minute")
    } else {
        unit(secs, "second")
    })
}

/// RFC 3339 in UTC as Google writes it ("2026-11-18T03:14:07.312345Z") -> ms since the epoch.
pub fn rfc3339_ms(s: &str) -> Option<i64> {
    let s = s.trim();
    let (date, rest) = s.split_once('T')?;
    let mut d = date.split('-');
    let (y, m, day): (i64, i64, i64) = (
        d.next()?.parse().ok()?,
        d.next()?.parse().ok()?,
        d.next()?.parse().ok()?,
    );
    let (time, offset_min) = if let Some(t) = rest.strip_suffix('Z') {
        (t, 0)
    } else {
        // +07:00 / -05:30
        let at = rest.rfind(['+', '-'])?;
        let (t, off) = rest.split_at(at);
        let sign = if off.starts_with('-') { -1 } else { 1 };
        let (oh, om) = off[1..].split_once(':')?;
        (
            t,
            sign * (oh.parse::<i64>().ok()? * 60 + om.parse::<i64>().ok()?),
        )
    };
    let (hms, frac) = time.split_once('.').unwrap_or((time, ""));
    let mut t = hms.split(':');
    let (hh, mm, ss): (i64, i64, i64) = (
        t.next()?.parse().ok()?,
        t.next()?.parse().ok()?,
        t.next()?.parse().ok()?,
    );
    let ms: i64 = if frac.is_empty() {
        0
    } else {
        format!("{:0<3}", &frac[..frac.len().min(3)]).parse().ok()?
    };
    // days from 1970-01-01 (Howard Hinnant's days_from_civil)
    let yy = if m <= 2 { y - 1 } else { y };
    let era = if yy >= 0 { yy } else { yy - 399 } / 400;
    let yoe = yy - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    Some(((days * 86_400 + hh * 3600 + mm * 60 + ss - offset_min * 60) * 1000) + ms)
}

/// Google's base64 data as the list shows it: text when it is UTF-8, else base64 with `bin`.
fn data_of(b64: &str) -> (String, bool, usize) {
    match base64::engine::general_purpose::STANDARD.decode(b64.trim()) {
        Ok(bytes) => {
            let n = bytes.len();
            match String::from_utf8(bytes) {
                Ok(t) => (t, false, n),
                Err(_) => (b64.trim().to_string(), true, n),
            }
        }
        Err(_) => (b64.to_string(), true, b64.len()),
    }
}

fn attributes_of(msg: &Value) -> Vec<Kv> {
    let mut out: Vec<Kv> = msg
        .get("attributes")
        .and_then(Value::as_object)
        .map(|o| {
            o.iter()
                .map(|(k, v)| Kv {
                    key: k.clone(),
                    value: v.as_str().unwrap_or_default().to_string(),
                })
                .collect()
        })
        .unwrap_or_default();
    out.sort_by(|a, b| a.key.cmp(&b.key));
    out
}

/// A received message as an event, and its ack id.
pub(super) fn received(
    rm: &Value,
    handed: &'static str,
    at_ms: u64,
) -> Option<(PubsubEvent, String, String)> {
    let ack_id = rm.get("ackId")?.as_str()?.to_string();
    let msg = rm.get("message")?;
    let id = msg
        .get("messageId")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let (data, value_bin, size) = data_of(msg.get("data").and_then(Value::as_str).unwrap_or(""));
    let ev = PubsubEvent::Message {
        dir: "in",
        kind: "record",
        data,
        value_bin,
        message_id: Some(id.clone()),
        key: nonempty(msg, "/orderingKey"),
        headers: attributes_of(msg),
        ts: msg
            .get("publishTime")
            .and_then(Value::as_str)
            .and_then(rfc3339_ms),
        attempt: rm
            .get("deliveryAttempt")
            .and_then(Value::as_u64)
            .map(|n| n as u32),
        handed: Some(handed),
        ack_id: None,
        ack_ms: None,
        error: None,
        size,
        at_ms,
    };
    Some((ev, ack_id, id))
}

/// "temp" -> a fresh name nobody else uses
pub(super) fn temp_name() -> String {
    use ring::rand::SecureRandom;
    let mut b = [0u8; 3];
    let _ = ring::rand::SystemRandom::new().fill(&mut b);
    format!("voidhttp-{:02x}{:02x}{:02x}", b[0], b[1], b[2])
}
