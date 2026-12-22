//! Socket.IO packet codec and binary-attachment placeholder substitution.

use base64::Engine;
use serde_json::Value;

/// A Socket.IO packet: `<type>[<attachments>-][<nsp>,][<id>][<json>]`.
#[derive(Debug, PartialEq)]
pub(super) struct Packet {
    pub(super) kind: u8,
    pub(super) attachments: usize,
    pub(super) nsp: String,
    pub(super) id: Option<u64>,
    pub(super) data: Option<Value>,
}

pub(super) const CONNECT: u8 = 0;
pub(super) const DISCONNECT: u8 = 1;
pub(super) const EVENT: u8 = 2;
pub(super) const ACK: u8 = 3;
pub(super) const CONNECT_ERROR: u8 = 4;
pub(super) const BINARY_EVENT: u8 = 5;
pub(super) const BINARY_ACK: u8 = 6;

pub(super) fn decode(s: &str) -> Option<Packet> {
    let b = s.as_bytes();
    let kind = b.first()?.checked_sub(b'0').filter(|k| *k <= 6)?;
    let mut i = 1;
    let mut attachments = 0;
    if kind == BINARY_EVENT || kind == BINARY_ACK {
        let dash = s[i..].find('-')? + i;
        attachments = s[i..dash].parse().ok()?;
        i = dash + 1;
    }
    let mut nsp = "/".to_string();
    if b.get(i) == Some(&b'/') {
        let end = s[i..].find(',').map(|e| e + i).unwrap_or(s.len());
        // Socket.IO 2 may carry a query on the namespace: /chat?token=x
        nsp = s[i..end].split('?').next().unwrap_or("/").to_string();
        i = (end + 1).min(s.len());
    }
    let digits = s[i..].bytes().take_while(u8::is_ascii_digit).count();
    let id = if digits > 0 {
        s[i..i + digits].parse().ok()
    } else {
        None
    };
    i += digits;
    let rest = &s[i..];
    let data = if rest.is_empty() {
        None
    } else {
        Some(serde_json::from_str(rest).ok()?)
    };
    Some(Packet {
        kind,
        attachments,
        nsp,
        id,
        data,
    })
}

pub(super) fn encode(kind: u8, nsp: &str, id: Option<u64>, data: Option<&Value>) -> String {
    let mut s = kind.to_string();
    if nsp != "/" {
        s.push_str(nsp);
        s.push(',');
    }
    if let Some(id) = id {
        s.push_str(&id.to_string());
    }
    if let Some(d) = data {
        s.push_str(&d.to_string());
    }
    s
}

/// Puts each attachment where its placeholder is, as `{"$binary": base64, "size": n}`.
pub(super) fn fill_placeholders(v: &mut Value, bins: &[Vec<u8>]) {
    match v {
        Value::Object(o) if o.get("_placeholder") == Some(&Value::Bool(true)) => {
            let bin = o
                .get("num")
                .and_then(Value::as_u64)
                .and_then(|n| bins.get(n as usize));
            if let Some(b) = bin {
                *v = serde_json::json!({
                    "$binary": base64::engine::general_purpose::STANDARD.encode(b),
                    "size": b.len()
                });
            }
        }
        Value::Object(o) => o.values_mut().for_each(|x| fill_placeholders(x, bins)),
        Value::Array(a) => a.iter_mut().for_each(|x| fill_placeholders(x, bins)),
        _ => {}
    }
}
