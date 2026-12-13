//! Records and acks as events, produce errors in words, and the Java client's key hash.

use super::*;

pub(super) fn produce_error(e: ApiError) -> String {
    match e {
        ApiError::NotEnoughReplicas | ApiError::NotEnoughReplicasAfterAppend => format!(
            "{e}: fewer in-sync replicas than the topic's min.insync.replicas. Try Acks: Leader."
        ),
        ApiError::MessageTooLarge | ApiError::RecordListTooLarge => {
            format!("{e}: the record is bigger than the topic allows")
        }
        ApiError::TopicAuthorizationFailed => format!("{e}: this user may not write to the topic"),
        other => other.to_string(),
    }
}

pub(super) fn chrono_now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Text when the bytes are UTF-8, else base64 and a flag.
pub(super) fn show(bytes: &[u8]) -> (String, bool) {
    match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_string(), false),
        Err(_) => (
            base64::engine::general_purpose::STANDARD.encode(bytes),
            true,
        ),
    }
}

pub(super) fn record_event(
    dir: &'static str,
    partition: i32,
    offset: Option<i64>,
    ts: Option<i64>,
    r: WireRecord,
    ack_id: Option<u64>,
    at_ms: u64,
) -> KafkaEvent {
    let size = r.key.as_ref().map_or(0, Vec::len)
        + r.value.as_ref().map_or(0, Vec::len)
        + r.headers
            .iter()
            .map(|h| h.key.len() + h.value.len())
            .sum::<usize>();
    let (key, key_bin) = match &r.key {
        Some(k) => {
            let (s, b) = show(k);
            (Some(s), b)
        }
        None => (None, false),
    };
    let (data, value_bin) = r.value.as_deref().map(show).unwrap_or_default();
    KafkaEvent::Message {
        dir,
        kind: "record",
        partition,
        offset,
        ts,
        key,
        key_bin,
        data,
        value_bin,
        value_null: r.value.is_none(),
        headers: r
            .headers
            .into_iter()
            .map(|h| {
                let (value, bin) = show(&h.value);
                Header {
                    key: h.key,
                    value,
                    bin,
                }
            })
            .collect(),
        ack_id,
        ack_ms: None,
        acks: None,
        error: None,
        size,
        at_ms,
    }
}

pub(super) fn ack_event(
    seq: u64,
    partition: i32,
    offset: Option<i64>,
    ms: Option<u64>,
    error: Option<String>,
    acks: i16,
    at_ms: u64,
) -> KafkaEvent {
    KafkaEvent::Message {
        dir: "in",
        kind: "ack",
        partition,
        offset,
        ts: None,
        key: None,
        key_bin: false,
        data: String::new(),
        value_bin: false,
        value_null: false,
        headers: Vec::new(),
        ack_id: Some(seq),
        ack_ms: ms,
        acks: Some(acks),
        error,
        size: 0,
        at_ms,
    }
}

/// Kafka's default partitioner hash (murmur2, as in the Java client), so a key lands on the
/// partition the services producing it would pick.
pub(super) fn murmur2(data: &[u8]) -> i32 {
    const SEED: u32 = 0x9747_b28c;
    const M: u32 = 0x5bd1_e995;
    const R: u32 = 24;
    let len = data.len();
    let mut h: u32 = SEED ^ (len as u32);
    let chunks = len / 4;
    for i in 0..chunks {
        let j = i * 4;
        let mut k = u32::from_le_bytes([data[j], data[j + 1], data[j + 2], data[j + 3]]);
        k = k.wrapping_mul(M);
        k ^= k >> R;
        k = k.wrapping_mul(M);
        h = h.wrapping_mul(M);
        h ^= k;
    }
    let tail = chunks * 4;
    let rest = len % 4;
    if rest == 3 {
        h ^= (data[tail + 2] as u32) << 16;
    }
    if rest >= 2 {
        h ^= (data[tail + 1] as u32) << 8;
    }
    if rest >= 1 {
        h ^= data[tail] as u32;
        h = h.wrapping_mul(M);
    }
    h ^= h >> 13;
    h = h.wrapping_mul(M);
    h ^= h >> 15;
    h as i32
}
