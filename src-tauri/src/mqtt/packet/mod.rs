//! MQTT control packets, 3.1.1 (protocol level 4) and 5.0 (level 5), both ways: the client
//! writes CONNECT, PUBLISH, SUBSCRIBE and reads the broker's answers; the tests play broker with
//! the same code. Specs: <https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/mqtt-v3.1.1.html> and
//! <https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html>.

mod codec;
mod props;
mod reason;
mod topic;

use std::fmt;

pub use codec::{decode, MAX_STR};
#[cfg(test)]
pub(crate) use codec::put_varint;
pub use props::Props;
pub use reason::{connack_reason, reason};
#[cfg(test)]
pub use topic::matches;
pub use topic::{topic_filter_problem, topic_name_problem};

#[cfg(test)]
use codec::Reader;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Version {
    V311,
    V5,
}

impl Version {
    pub fn level(self) -> u8 {
        match self {
            Version::V311 => 4,
            Version::V5 => 5,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Version::V311 => "3.1.1",
            Version::V5 => "5.0",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    /// the bytes break the protocol
    Malformed(String),
    /// the packet is bigger than we accept
    TooLarge(usize),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Malformed(m) => write!(f, "Malformed packet: {m}"),
            Error::TooLarge(n) => write!(f, "Packet of {n} bytes is over the limit"),
        }
    }
}

pub(super) fn bad<T>(m: impl Into<String>) -> Result<T, Error> {
    Err(Error::Malformed(m.into()))
}

// ---------- packets ----------

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Will {
    pub topic: String,
    pub payload: Vec<u8>,
    pub qos: u8,
    pub retain: bool,
    pub props: Props,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Connect {
    pub version: Version,
    pub client_id: String,
    pub clean_start: bool,
    pub keep_alive: u16,
    pub username: Option<String>,
    pub password: Option<Vec<u8>>,
    pub will: Option<Will>,
    pub props: Props,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConnAck {
    pub session_present: bool,
    /// MQTT 5 reason code; for 3.1.1 the return code (0-5)
    pub code: u8,
    pub props: Props,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Publish {
    pub dup: bool,
    pub qos: u8,
    pub retain: bool,
    pub topic: String,
    /// only for QoS 1 and 2
    pub pid: Option<u16>,
    pub props: Props,
    pub payload: Vec<u8>,
}

/// PUBACK, PUBREC, PUBREL, PUBCOMP
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ack {
    pub pid: u16,
    pub code: u8,
    pub props: Props,
}

impl Ack {
    pub fn ok(pid: u16) -> Self {
        Self {
            pid,
            code: 0,
            props: Props::default(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubOpts {
    pub qos: u8,
    pub no_local: bool,
    pub retain_as_published: bool,
    /// 0 send retained, 1 only for a new subscription, 2 never
    pub retain_handling: u8,
}

impl SubOpts {
    pub fn qos(qos: u8) -> Self {
        Self {
            qos,
            no_local: false,
            retain_as_published: false,
            retain_handling: 0,
        }
    }
    pub(super) fn byte(&self, v: Version) -> u8 {
        match v {
            Version::V311 => self.qos & 3,
            Version::V5 => {
                (self.qos & 3)
                    | (self.no_local as u8) << 2
                    | (self.retain_as_published as u8) << 3
                    | (self.retain_handling & 3) << 4
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Subscribe {
    pub pid: u16,
    pub props: Props,
    pub filters: Vec<(String, SubOpts)>,
}

/// SUBACK and UNSUBACK: one code per filter (3.1.1 UNSUBACK has none)
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubAck {
    pub pid: u16,
    pub props: Props,
    pub codes: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Unsubscribe {
    pub pid: u16,
    pub props: Props,
    pub filters: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Disconnect {
    pub code: u8,
    pub props: Props,
}

#[derive(Debug, Clone, PartialEq, Eq)]
// CONNECT is the big one and is built once per connection; boxing it buys nothing
#[allow(clippy::large_enum_variant)]
pub enum Packet {
    Connect(Connect),
    ConnAck(ConnAck),
    Publish(Publish),
    PubAck(Ack),
    PubRec(Ack),
    PubRel(Ack),
    PubComp(Ack),
    Subscribe(Subscribe),
    SubAck(SubAck),
    Unsubscribe(Unsubscribe),
    UnsubAck(SubAck),
    PingReq,
    PingResp,
    Disconnect(Disconnect),
    /// MQTT 5 enhanced auth
    Auth(Disconnect),
}

impl Packet {
    pub fn name(&self) -> &'static str {
        match self {
            Packet::Connect(_) => "CONNECT",
            Packet::ConnAck(_) => "CONNACK",
            Packet::Publish(_) => "PUBLISH",
            Packet::PubAck(_) => "PUBACK",
            Packet::PubRec(_) => "PUBREC",
            Packet::PubRel(_) => "PUBREL",
            Packet::PubComp(_) => "PUBCOMP",
            Packet::Subscribe(_) => "SUBSCRIBE",
            Packet::SubAck(_) => "SUBACK",
            Packet::Unsubscribe(_) => "UNSUBSCRIBE",
            Packet::UnsubAck(_) => "UNSUBACK",
            Packet::PingReq => "PINGREQ",
            Packet::PingResp => "PINGRESP",
            Packet::Disconnect(_) => "DISCONNECT",
            Packet::Auth(_) => "AUTH",
        }
    }
}

#[cfg(test)]
mod tests;
