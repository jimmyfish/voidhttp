//! Wire encoding, decoding and byte-reading primitives for MQTT control packets.

use super::{
    bad, Ack, ConnAck, Connect, Disconnect, Error, Packet, Props, Publish, SubAck, SubOpts,
    Subscribe, Unsubscribe, Version, Will,
};

impl Packet {
    /// The packet as bytes on the wire.
    pub fn encode(&self, v: Version) -> Vec<u8> {
        let v5 = v == Version::V5;
        let mut body = Vec::new();
        let first: u8 = match self {
            Packet::Connect(c) => {
                put_str(&mut body, "MQTT");
                body.push(c.version.level());
                let mut flags = 0u8;
                if c.username.is_some() {
                    flags |= 0x80;
                }
                if c.password.is_some() {
                    flags |= 0x40;
                }
                if let Some(w) = &c.will {
                    flags |= 0x04 | (w.qos & 3) << 3;
                    if w.retain {
                        flags |= 0x20;
                    }
                }
                if c.clean_start {
                    flags |= 0x02;
                }
                body.push(flags);
                body.extend_from_slice(&c.keep_alive.to_be_bytes());
                if c.version == Version::V5 {
                    c.props.write(&mut body);
                }
                put_str(&mut body, &c.client_id);
                if let Some(w) = &c.will {
                    if c.version == Version::V5 {
                        w.props.write(&mut body);
                    }
                    put_str(&mut body, &w.topic);
                    put_bin(&mut body, &w.payload);
                }
                if let Some(u) = &c.username {
                    put_str(&mut body, u);
                }
                if let Some(p) = &c.password {
                    put_bin(&mut body, p);
                }
                0x10
            }
            Packet::ConnAck(a) => {
                body.push(a.session_present as u8);
                body.push(a.code);
                if v5 {
                    a.props.write(&mut body);
                }
                0x20
            }
            Packet::Publish(p) => {
                put_str(&mut body, &p.topic);
                if p.qos > 0 {
                    body.extend_from_slice(&p.pid.unwrap_or(0).to_be_bytes());
                }
                if v5 {
                    p.props.write(&mut body);
                }
                body.extend_from_slice(&p.payload);
                0x30 | (p.dup as u8) << 3 | (p.qos & 3) << 1 | p.retain as u8
            }
            Packet::PubAck(a) | Packet::PubRec(a) | Packet::PubRel(a) | Packet::PubComp(a) => {
                body.extend_from_slice(&a.pid.to_be_bytes());
                // MQTT 5 leaves out a Success code with no properties
                if v5 && (a.code != 0 || !a.props.is_empty()) {
                    body.push(a.code);
                    if !a.props.is_empty() {
                        a.props.write(&mut body);
                    }
                }
                match self {
                    Packet::PubAck(_) => 0x40,
                    Packet::PubRec(_) => 0x50,
                    Packet::PubRel(_) => 0x62,
                    _ => 0x70,
                }
            }
            Packet::Subscribe(s) => {
                body.extend_from_slice(&s.pid.to_be_bytes());
                if v5 {
                    s.props.write(&mut body);
                }
                for (f, o) in &s.filters {
                    put_str(&mut body, f);
                    body.push(o.byte(v));
                }
                0x82
            }
            Packet::SubAck(a) | Packet::UnsubAck(a) => {
                body.extend_from_slice(&a.pid.to_be_bytes());
                if v5 {
                    a.props.write(&mut body);
                }
                if v5 || matches!(self, Packet::SubAck(_)) {
                    body.extend_from_slice(&a.codes);
                }
                if matches!(self, Packet::SubAck(_)) {
                    0x90
                } else {
                    0xB0
                }
            }
            Packet::Unsubscribe(u) => {
                body.extend_from_slice(&u.pid.to_be_bytes());
                if v5 {
                    u.props.write(&mut body);
                }
                for f in &u.filters {
                    put_str(&mut body, f);
                }
                0xA2
            }
            Packet::PingReq => 0xC0,
            Packet::PingResp => 0xD0,
            Packet::Disconnect(d) | Packet::Auth(d) => {
                if v5 && (d.code != 0 || !d.props.is_empty()) {
                    body.push(d.code);
                    if !d.props.is_empty() {
                        d.props.write(&mut body);
                    }
                }
                if matches!(self, Packet::Disconnect(_)) {
                    0xE0
                } else {
                    0xF0
                }
            }
        };
        let mut out = Vec::with_capacity(body.len() + 5);
        out.push(first);
        put_varint(&mut out, body.len());
        out.extend_from_slice(&body);
        out
    }
}

/// Reads one packet from the front of `buf`. Ok(None) while it is not all there yet;
/// otherwise the packet and how many bytes it took. `max` caps the whole packet.
pub fn decode(buf: &[u8], v: Version, max: usize) -> Result<Option<(Packet, usize)>, Error> {
    if buf.len() < 2 {
        return Ok(None);
    }
    let first = buf[0];
    // remaining length: up to four 7-bit groups
    let mut len: usize = 0;
    let mut i = 1;
    loop {
        if i > 4 {
            return bad("remaining length longer than 4 bytes");
        }
        let Some(&b) = buf.get(i) else {
            return Ok(None);
        };
        len |= ((b & 0x7F) as usize) << (7 * (i - 1));
        i += 1;
        if b & 0x80 == 0 {
            break;
        }
    }
    let total = i + len;
    if total > max {
        return Err(Error::TooLarge(total));
    }
    if buf.len() < total {
        return Ok(None);
    }
    let mut r = Reader {
        b: &buf[i..total],
        at: 0,
    };
    let packet = parse(first, &mut r, v)?;
    Ok(Some((packet, total)))
}

fn parse(first: u8, r: &mut Reader, v: Version) -> Result<Packet, Error> {
    let v5 = v == Version::V5;
    let kind = first >> 4;
    let flags = first & 0x0F;
    let want_flags = |want: u8| -> Result<(), Error> {
        if flags != want {
            return bad(format!(
                "wrong fixed-header flags {flags:#06b} for packet type {kind}"
            ));
        }
        Ok(())
    };
    let props = |r: &mut Reader| -> Result<Props, Error> {
        if v5 {
            Props::read(r)
        } else {
            Ok(Props::default())
        }
    };
    let packet = match kind {
        1 => {
            want_flags(0)?;
            let name = r.string()?;
            let level = r.u8()?;
            if name != "MQTT" && name != "MQIsdp" {
                return bad(format!("protocol name {name:?}"));
            }
            let version = match level {
                4 => Version::V311,
                5 => Version::V5,
                l => return bad(format!("protocol level {l}")),
            };
            let f = r.u8()?;
            if f & 1 != 0 {
                return bad("reserved connect flag set");
            }
            let keep_alive = r.u16()?;
            let props = if version == Version::V5 {
                Props::read(r)?
            } else {
                Props::default()
            };
            let client_id = r.string()?;
            let will = if f & 0x04 != 0 {
                let wprops = if version == Version::V5 {
                    Props::read(r)?
                } else {
                    Props::default()
                };
                let topic = r.string()?;
                let payload = r.bin()?;
                Some(Will {
                    topic,
                    payload,
                    qos: (f >> 3) & 3,
                    retain: f & 0x20 != 0,
                    props: wprops,
                })
            } else {
                None
            };
            let username = if f & 0x80 != 0 {
                Some(r.string()?)
            } else {
                None
            };
            let password = if f & 0x40 != 0 { Some(r.bin()?) } else { None };
            Packet::Connect(Connect {
                version,
                client_id,
                clean_start: f & 0x02 != 0,
                keep_alive,
                username,
                password,
                will,
                props,
            })
        }
        2 => {
            want_flags(0)?;
            let ack_flags = r.u8()?;
            if ack_flags & 0xFE != 0 {
                return bad("reserved connack flags set");
            }
            let code = r.u8()?;
            let props = if v5 && !r.done() {
                Props::read(r)?
            } else {
                Props::default()
            };
            Packet::ConnAck(ConnAck {
                session_present: ack_flags & 1 != 0,
                code,
                props,
            })
        }
        3 => {
            let qos = (flags >> 1) & 3;
            if qos == 3 {
                return bad("PUBLISH with QoS 3");
            }
            let topic = r.string()?;
            let pid = if qos > 0 { Some(r.u16()?) } else { None };
            if pid == Some(0) {
                return bad("PUBLISH with packet id 0");
            }
            let props = props(r)?;
            let payload = r.rest().to_vec();
            Packet::Publish(Publish {
                dup: flags & 0x08 != 0,
                qos,
                retain: flags & 1 != 0,
                topic,
                pid,
                props,
                payload,
            })
        }
        4..=7 => {
            want_flags(if kind == 6 { 2 } else { 0 })?;
            let pid = r.u16()?;
            let code = if v5 && !r.done() { r.u8()? } else { 0 };
            let props = if v5 && !r.done() {
                Props::read(r)?
            } else {
                Props::default()
            };
            let a = Ack { pid, code, props };
            match kind {
                4 => Packet::PubAck(a),
                5 => Packet::PubRec(a),
                6 => Packet::PubRel(a),
                _ => Packet::PubComp(a),
            }
        }
        8 => {
            want_flags(2)?;
            let pid = r.u16()?;
            let props = props(r)?;
            let mut filters = Vec::new();
            while !r.done() {
                let f = r.string()?;
                let b = r.u8()?;
                let qos = b & 3;
                if qos == 3 {
                    return bad("subscription with QoS 3");
                }
                let o = if v5 {
                    SubOpts {
                        qos,
                        no_local: b & 0x04 != 0,
                        retain_as_published: b & 0x08 != 0,
                        retain_handling: (b >> 4) & 3,
                    }
                } else {
                    SubOpts::qos(qos)
                };
                filters.push((f, o));
            }
            if filters.is_empty() {
                return bad("SUBSCRIBE without a topic filter");
            }
            Packet::Subscribe(Subscribe {
                pid,
                props,
                filters,
            })
        }
        9 | 11 => {
            want_flags(0)?;
            let pid = r.u16()?;
            let props = props(r)?;
            let codes = r.rest().to_vec();
            let a = SubAck { pid, props, codes };
            if kind == 9 {
                Packet::SubAck(a)
            } else {
                Packet::UnsubAck(a)
            }
        }
        10 => {
            want_flags(2)?;
            let pid = r.u16()?;
            let props = props(r)?;
            let mut filters = Vec::new();
            while !r.done() {
                filters.push(r.string()?);
            }
            if filters.is_empty() {
                return bad("UNSUBSCRIBE without a topic filter");
            }
            Packet::Unsubscribe(Unsubscribe {
                pid,
                props,
                filters,
            })
        }
        12 => {
            want_flags(0)?;
            Packet::PingReq
        }
        13 => {
            want_flags(0)?;
            Packet::PingResp
        }
        14 | 15 => {
            want_flags(0)?;
            if kind == 15 && !v5 {
                return bad("AUTH on MQTT 3.1.1");
            }
            let code = if v5 && !r.done() { r.u8()? } else { 0 };
            let props = if v5 && !r.done() {
                Props::read(r)?
            } else {
                Props::default()
            };
            let d = Disconnect { code, props };
            if kind == 14 {
                Packet::Disconnect(d)
            } else {
                Packet::Auth(d)
            }
        }
        _ => return bad(format!("packet type {kind}")),
    };
    // a 3.1.1 packet with bytes left over is broken; MQTT 5 parsing read everything above
    if !r.done() {
        return bad(format!(
            "{} has {} bytes left over",
            packet.name(),
            r.b.len() - r.at
        ));
    }
    Ok(packet)
}

// ---------- primitives ----------

/// The longest string or binary field MQTT carries (a two-byte length).
pub const MAX_STR: usize = u16::MAX as usize;

pub fn put_varint(out: &mut Vec<u8>, mut n: usize) {
    loop {
        let mut b = (n % 128) as u8;
        n /= 128;
        if n > 0 {
            b |= 0x80;
        }
        out.push(b);
        if n == 0 {
            break;
        }
    }
}

pub(super) fn put_str(out: &mut Vec<u8>, s: &str) {
    put_bin(out, s.as_bytes());
}

pub(super) fn put_bin(out: &mut Vec<u8>, b: &[u8]) {
    let n = b.len().min(u16::MAX as usize);
    out.extend_from_slice(&(n as u16).to_be_bytes());
    out.extend_from_slice(&b[..n]);
}

pub(super) struct Reader<'a> {
    pub(super) b: &'a [u8],
    pub(super) at: usize,
}

impl<'a> Reader<'a> {
    pub(super) fn done(&self) -> bool {
        self.at >= self.b.len()
    }
    fn take(&mut self, n: usize) -> Result<&'a [u8], Error> {
        if self.b.len() - self.at < n {
            return bad("packet ends early");
        }
        let s = &self.b[self.at..self.at + n];
        self.at += n;
        Ok(s)
    }
    pub(super) fn sub(&mut self, n: usize) -> Result<Reader<'a>, Error> {
        Ok(Reader {
            b: self.take(n)?,
            at: 0,
        })
    }
    fn rest(&mut self) -> &'a [u8] {
        let s = &self.b[self.at..];
        self.at = self.b.len();
        s
    }
    pub(super) fn u8(&mut self) -> Result<u8, Error> {
        Ok(self.take(1)?[0])
    }
    pub(super) fn u16(&mut self) -> Result<u16, Error> {
        let s = self.take(2)?;
        Ok(u16::from_be_bytes([s[0], s[1]]))
    }
    pub(super) fn u32(&mut self) -> Result<u32, Error> {
        let s = self.take(4)?;
        Ok(u32::from_be_bytes([s[0], s[1], s[2], s[3]]))
    }
    pub(super) fn varint(&mut self) -> Result<usize, Error> {
        let mut n = 0usize;
        for i in 0..4 {
            let b = self.u8()?;
            n |= ((b & 0x7F) as usize) << (7 * i);
            if b & 0x80 == 0 {
                return Ok(n);
            }
        }
        bad("variable byte integer longer than 4 bytes")
    }
    pub(super) fn bin(&mut self) -> Result<Vec<u8>, Error> {
        let n = self.u16()? as usize;
        Ok(self.take(n)?.to_vec())
    }
    pub(super) fn string(&mut self) -> Result<String, Error> {
        let n = self.u16()? as usize;
        let s = self.take(n)?;
        String::from_utf8(s.to_vec()).map_err(|_| Error::Malformed("string is not UTF-8".into()))
    }
}
