//! MQTT 5 properties.

use super::{
    bad,
    codec::{put_bin, put_str, put_varint, Reader},
    Error,
};

/// Every MQTT 5 property a client meets. Absent = None / empty.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Props {
    pub payload_format: Option<u8>,
    pub message_expiry: Option<u32>,
    pub content_type: Option<String>,
    pub response_topic: Option<String>,
    pub correlation: Option<Vec<u8>>,
    pub subscription_ids: Vec<u32>,
    pub session_expiry: Option<u32>,
    pub assigned_client_id: Option<String>,
    pub server_keep_alive: Option<u16>,
    pub auth_method: Option<String>,
    pub auth_data: Option<Vec<u8>>,
    pub request_problem_info: Option<u8>,
    pub will_delay: Option<u32>,
    pub request_response_info: Option<u8>,
    pub response_info: Option<String>,
    pub server_reference: Option<String>,
    pub reason_string: Option<String>,
    pub receive_max: Option<u16>,
    pub topic_alias_max: Option<u16>,
    pub topic_alias: Option<u16>,
    pub max_qos: Option<u8>,
    pub retain_available: Option<u8>,
    pub user: Vec<(String, String)>,
    pub max_packet_size: Option<u32>,
    pub wildcard_available: Option<u8>,
    pub sub_ids_available: Option<u8>,
    pub shared_available: Option<u8>,
}

impl Props {
    pub fn is_empty(&self) -> bool {
        *self == Props::default()
    }

    pub(super) fn write(&self, out: &mut Vec<u8>) {
        let mut b = Vec::new();
        let u8p = |b: &mut Vec<u8>, id: u8, v: Option<u8>| {
            if let Some(v) = v {
                b.push(id);
                b.push(v);
            }
        };
        let u16p = |b: &mut Vec<u8>, id: u8, v: Option<u16>| {
            if let Some(v) = v {
                b.push(id);
                b.extend_from_slice(&v.to_be_bytes());
            }
        };
        let u32p = |b: &mut Vec<u8>, id: u8, v: Option<u32>| {
            if let Some(v) = v {
                b.push(id);
                b.extend_from_slice(&v.to_be_bytes());
            }
        };
        let strp = |b: &mut Vec<u8>, id: u8, v: &Option<String>| {
            if let Some(v) = v {
                b.push(id);
                put_str(b, v);
            }
        };
        let binp = |b: &mut Vec<u8>, id: u8, v: &Option<Vec<u8>>| {
            if let Some(v) = v {
                b.push(id);
                put_bin(b, v);
            }
        };
        u8p(&mut b, 0x01, self.payload_format);
        u32p(&mut b, 0x02, self.message_expiry);
        strp(&mut b, 0x03, &self.content_type);
        strp(&mut b, 0x08, &self.response_topic);
        binp(&mut b, 0x09, &self.correlation);
        for id in &self.subscription_ids {
            b.push(0x0B);
            put_varint(&mut b, *id as usize);
        }
        u32p(&mut b, 0x11, self.session_expiry);
        strp(&mut b, 0x12, &self.assigned_client_id);
        u16p(&mut b, 0x13, self.server_keep_alive);
        strp(&mut b, 0x15, &self.auth_method);
        binp(&mut b, 0x16, &self.auth_data);
        u8p(&mut b, 0x17, self.request_problem_info);
        u32p(&mut b, 0x18, self.will_delay);
        u8p(&mut b, 0x19, self.request_response_info);
        strp(&mut b, 0x1A, &self.response_info);
        strp(&mut b, 0x1C, &self.server_reference);
        strp(&mut b, 0x1F, &self.reason_string);
        u16p(&mut b, 0x21, self.receive_max);
        u16p(&mut b, 0x22, self.topic_alias_max);
        u16p(&mut b, 0x23, self.topic_alias);
        u8p(&mut b, 0x24, self.max_qos);
        u8p(&mut b, 0x25, self.retain_available);
        for (k, v) in &self.user {
            b.push(0x26);
            put_str(&mut b, k);
            put_str(&mut b, v);
        }
        u32p(&mut b, 0x27, self.max_packet_size);
        u8p(&mut b, 0x28, self.wildcard_available);
        u8p(&mut b, 0x29, self.sub_ids_available);
        u8p(&mut b, 0x2A, self.shared_available);
        put_varint(out, b.len());
        out.extend_from_slice(&b);
    }

    pub(super) fn read(r: &mut Reader) -> Result<Self, Error> {
        let len = r.varint()?;
        let mut p = r.sub(len)?;
        let mut out = Props::default();
        fn once<T>(slot: &mut Option<T>, v: T, id: u8) -> Result<(), Error> {
            if slot.is_some() {
                return bad(format!("property 0x{id:02X} appears twice"));
            }
            *slot = Some(v);
            Ok(())
        }
        while !p.done() {
            let id = p.u8()?;
            match id {
                0x01 => once(&mut out.payload_format, p.u8()?, id)?,
                0x02 => once(&mut out.message_expiry, p.u32()?, id)?,
                0x03 => once(&mut out.content_type, p.string()?, id)?,
                0x08 => once(&mut out.response_topic, p.string()?, id)?,
                0x09 => once(&mut out.correlation, p.bin()?, id)?,
                0x0B => out.subscription_ids.push(p.varint()? as u32),
                0x11 => once(&mut out.session_expiry, p.u32()?, id)?,
                0x12 => once(&mut out.assigned_client_id, p.string()?, id)?,
                0x13 => once(&mut out.server_keep_alive, p.u16()?, id)?,
                0x15 => once(&mut out.auth_method, p.string()?, id)?,
                0x16 => once(&mut out.auth_data, p.bin()?, id)?,
                0x17 => once(&mut out.request_problem_info, p.u8()?, id)?,
                0x18 => once(&mut out.will_delay, p.u32()?, id)?,
                0x19 => once(&mut out.request_response_info, p.u8()?, id)?,
                0x1A => once(&mut out.response_info, p.string()?, id)?,
                0x1C => once(&mut out.server_reference, p.string()?, id)?,
                0x1F => once(&mut out.reason_string, p.string()?, id)?,
                0x21 => once(&mut out.receive_max, p.u16()?, id)?,
                0x22 => once(&mut out.topic_alias_max, p.u16()?, id)?,
                0x23 => once(&mut out.topic_alias, p.u16()?, id)?,
                0x24 => once(&mut out.max_qos, p.u8()?, id)?,
                0x25 => once(&mut out.retain_available, p.u8()?, id)?,
                0x26 => {
                    let k = p.string()?;
                    let v = p.string()?;
                    out.user.push((k, v));
                }
                0x27 => once(&mut out.max_packet_size, p.u32()?, id)?,
                0x28 => once(&mut out.wildcard_available, p.u8()?, id)?,
                0x29 => once(&mut out.sub_ids_available, p.u8()?, id)?,
                0x2A => once(&mut out.shared_available, p.u8()?, id)?,
                other => return bad(format!("unknown property 0x{other:02X}")),
            }
        }
        Ok(out)
    }
}
