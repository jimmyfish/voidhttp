use super::*;

const MAX: usize = 1 << 20;

fn round(p: Packet, v: Version) {
    let bytes = p.encode(v);
    let (back, used) = decode(&bytes, v, MAX).unwrap().unwrap();
    assert_eq!(used, bytes.len(), "{} took every byte", p.name());
    assert_eq!(back, p, "{} round trip on {}", p.name(), v.label());
    // every shorter prefix is "not all there yet", never an error
    for cut in 0..bytes.len() {
        assert_eq!(
            decode(&bytes[..cut], v, MAX).unwrap(),
            None,
            "{} cut at {cut}",
            p.name()
        );
    }
}

fn full_props() -> Props {
    Props {
        payload_format: Some(1),
        message_expiry: Some(60),
        content_type: Some("application/json".into()),
        response_topic: Some("a/reply".into()),
        correlation: Some(vec![1, 2, 3]),
        subscription_ids: vec![7, 300],
        user: vec![
            ("site".into(), "JKT-07".into()),
            ("site".into(), "dup keys allowed".into()),
        ],
        ..Default::default()
    }
}

#[test]
fn varint_edges() {
    for (n, bytes) in [
        (0usize, vec![0x00]),
        (127, vec![0x7F]),
        (128, vec![0x80, 0x01]),
        (16_383, vec![0xFF, 0x7F]),
        (16_384, vec![0x80, 0x80, 0x01]),
        (2_097_151, vec![0xFF, 0xFF, 0x7F]),
        (2_097_152, vec![0x80, 0x80, 0x80, 0x01]),
        (268_435_455, vec![0xFF, 0xFF, 0xFF, 0x7F]),
    ] {
        let mut out = Vec::new();
        put_varint(&mut out, n);
        assert_eq!(out, bytes, "{n}");
        let mut r = Reader { b: &bytes, at: 0 };
        assert_eq!(r.varint().unwrap(), n);
    }
    let mut r = Reader {
        b: &[0xFF, 0xFF, 0xFF, 0xFF, 0x01],
        at: 0,
    };
    assert!(r.varint().is_err());
}

#[test]
fn connect_bytes_match_the_spec() {
    // MQTT 3.1.1 spec 3.1.2.10 example: "MQTT", level 4, clean session, keep alive 10, client id "a"
    let c = Packet::Connect(Connect {
        version: Version::V311,
        client_id: "a".into(),
        clean_start: true,
        keep_alive: 10,
        username: None,
        password: None,
        will: None,
        props: Props::default(),
    });
    assert_eq!(
        c.encode(Version::V311),
        vec![
            0x10, 0x0D, 0x00, 0x04, b'M', b'Q', b'T', b'T', 0x04, 0x02, 0x00, 0x0A, 0x00, 0x01,
            b'a'
        ]
    );
    // the same on MQTT 5: level 5 and an empty property block
    let c5 = Packet::Connect(Connect {
        version: Version::V5,
        ..match c {
            Packet::Connect(c) => c,
            _ => unreachable!(),
        }
    });
    assert_eq!(
        c5.encode(Version::V5),
        vec![
            0x10, 0x0E, 0x00, 0x04, b'M', b'Q', b'T', b'T', 0x05, 0x02, 0x00, 0x0A, 0x00, 0x00,
            0x01, b'a'
        ]
    );
}

#[test]
fn every_packet_round_trips() {
    for v in [Version::V311, Version::V5] {
        let p = |x: Props| {
            if v == Version::V5 {
                x
            } else {
                Props::default()
            }
        };
        round(
            Packet::Connect(Connect {
                version: v,
                client_id: "voidhttp-1".into(),
                clean_start: false,
                keep_alive: 60,
                username: Some("ops".into()),
                password: Some(b"s3cret".to_vec()),
                will: Some(Will {
                    topic: "atm/x/status".into(),
                    payload: b"{\"state\":\"OFFLINE\"}".to_vec(),
                    qos: 1,
                    retain: true,
                    props: p(Props {
                        will_delay: Some(5),
                        ..Default::default()
                    }),
                }),
                props: p(Props {
                    session_expiry: Some(300),
                    receive_max: Some(20),
                    ..Default::default()
                }),
            }),
            v,
        );
        round(
            Packet::ConnAck(ConnAck {
                session_present: true,
                code: 0,
                props: p(Props {
                    assigned_client_id: Some("auto-1".into()),
                    max_qos: Some(1),
                    server_keep_alive: Some(30),
                    ..Default::default()
                }),
            }),
            v,
        );
        round(
            Packet::Publish(Publish {
                dup: false,
                qos: 0,
                retain: true,
                topic: "a/b".into(),
                pid: None,
                props: p(full_props()),
                payload: b"hello".to_vec(),
            }),
            v,
        );
        round(
            Packet::Publish(Publish {
                dup: true,
                qos: 2,
                retain: false,
                topic: "a/b".into(),
                pid: Some(65535),
                props: Props::default(),
                payload: vec![0, 159, 146, 150],
            }),
            v,
        );
        round(
            Packet::Publish(Publish {
                dup: false,
                qos: 1,
                retain: false,
                topic: "a".into(),
                pid: Some(1),
                props: Props::default(),
                payload: Vec::new(),
            }),
            v,
        );
        for make in [
            Packet::PubAck as fn(Ack) -> Packet,
            Packet::PubRec,
            Packet::PubRel,
            Packet::PubComp,
        ] {
            round(make(Ack::ok(42)), v);
            if v == Version::V5 {
                round(
                    make(Ack {
                        pid: 9,
                        code: 0x10,
                        props: Props::default(),
                    }),
                    v,
                );
                round(
                    make(Ack {
                        pid: 9,
                        code: 0x87,
                        props: Props {
                            reason_string: Some("no".into()),
                            ..Default::default()
                        },
                    }),
                    v,
                );
            }
        }
        round(
            Packet::Subscribe(Subscribe {
                pid: 3,
                props: p(Props {
                    subscription_ids: vec![1],
                    ..Default::default()
                }),
                filters: vec![
                    ("atm/+/status".into(), SubOpts::qos(1)),
                    (
                        "x/#".into(),
                        if v == Version::V5 {
                            SubOpts {
                                qos: 2,
                                no_local: true,
                                retain_as_published: true,
                                retain_handling: 2,
                            }
                        } else {
                            SubOpts::qos(2)
                        },
                    ),
                ],
            }),
            v,
        );
        round(
            Packet::SubAck(SubAck {
                pid: 3,
                props: Props::default(),
                codes: vec![1, 0x80],
            }),
            v,
        );
        round(
            Packet::Unsubscribe(Unsubscribe {
                pid: 4,
                props: Props::default(),
                filters: vec!["a".into(), "b/#".into()],
            }),
            v,
        );
        round(
            Packet::UnsubAck(SubAck {
                pid: 4,
                props: Props::default(),
                codes: if v == Version::V5 {
                    vec![0, 0x11]
                } else {
                    vec![]
                },
            }),
            v,
        );
        round(Packet::PingReq, v);
        round(Packet::PingResp, v);
        round(
            Packet::Disconnect(Disconnect {
                code: 0,
                props: Props::default(),
            }),
            v,
        );
        if v == Version::V5 {
            round(
                Packet::Disconnect(Disconnect {
                    code: 0x8E,
                    props: Props {
                        reason_string: Some("taken over".into()),
                        ..Default::default()
                    },
                }),
                v,
            );
            round(
                Packet::Auth(Disconnect {
                    code: 0x18,
                    props: Props {
                        auth_method: Some("SCRAM-SHA-1".into()),
                        auth_data: Some(vec![1]),
                        ..Default::default()
                    },
                }),
                v,
            );
        }
    }
}

#[test]
fn short_mqtt5_acks_mean_success() {
    // PUBACK with only a packet id (remaining length 2) is Success on MQTT 5
    let (p, _) = decode(&[0x40, 0x02, 0x00, 0x07], Version::V5, MAX)
        .unwrap()
        .unwrap();
    assert_eq!(p, Packet::PubAck(Ack::ok(7)));
    // a reason code without properties
    let (p, _) = decode(&[0x40, 0x03, 0x00, 0x07, 0x10], Version::V5, MAX)
        .unwrap()
        .unwrap();
    assert_eq!(
        p,
        Packet::PubAck(Ack {
            pid: 7,
            code: 0x10,
            props: Props::default()
        })
    );
    // an empty DISCONNECT is a normal one
    let (p, _) = decode(&[0xE0, 0x00], Version::V5, MAX).unwrap().unwrap();
    assert_eq!(
        p,
        Packet::Disconnect(Disconnect {
            code: 0,
            props: Props::default()
        })
    );
    // CONNACK with no property length at all (some brokers on refusal)
    let (p, _) = decode(&[0x20, 0x02, 0x00, 0x86], Version::V5, MAX)
        .unwrap()
        .unwrap();
    assert_eq!(
        p,
        Packet::ConnAck(ConnAck {
            session_present: false,
            code: 0x86,
            props: Props::default()
        })
    );
}

#[test]
fn two_packets_back_to_back() {
    let mut bytes = Packet::PingResp.encode(Version::V5);
    bytes.extend(Packet::PubAck(Ack::ok(1)).encode(Version::V5));
    let (a, n) = decode(&bytes, Version::V5, MAX).unwrap().unwrap();
    assert_eq!(a, Packet::PingResp);
    let (b, m) = decode(&bytes[n..], Version::V5, MAX).unwrap().unwrap();
    assert_eq!(b, Packet::PubAck(Ack::ok(1)));
    assert_eq!(n + m, bytes.len());
}

#[test]
fn broken_packets_are_errors() {
    let v = Version::V5;
    // QoS 3
    assert!(decode(&[0x36, 0x05, 0x00, 0x01, b'a', 0x00, 0x01], v, MAX).is_err());
    // PUBREL with flags 0
    assert!(decode(&[0x60, 0x02, 0x00, 0x01], v, MAX).is_err());
    // a string running past the end
    assert!(decode(&[0x30, 0x03, 0x00, 0x09, b'a'], v, MAX).is_err());
    // unknown property
    assert!(decode(&[0x30, 0x06, 0x00, 0x01, b'a', 0x02, 0x7E, 0x00], v, MAX).is_err());
    // a property twice
    assert!(decode(
        &[0x30, 0x08, 0x00, 0x01, b'a', 0x04, 0x01, 0x00, 0x01, 0x01],
        v,
        MAX
    )
    .is_err());
    // invalid UTF-8 in a topic
    assert!(decode(&[0x30, 0x05, 0x00, 0x02, 0xC3, 0x28, 0x00], v, MAX).is_err());
    // packet type 0
    assert!(decode(&[0x00, 0x00], v, MAX).is_err());
    // too large
    assert_eq!(
        decode(&[0x30, 0xFF, 0x7F], v, 100),
        Err(Error::TooLarge(3 + 16_383))
    );
    // AUTH on 3.1.1
    assert!(decode(&[0xF0, 0x00], Version::V311, MAX).is_err());
    // 3.1.1 PUBACK with bytes left over
    assert!(decode(&[0x40, 0x03, 0x00, 0x01, 0x00], Version::V311, MAX).is_err());
}

#[test]
fn filters_and_names() {
    for ok in [
        "a",
        "a/b",
        "+",
        "#",
        "a/+/c",
        "a/#",
        "+/+",
        "/",
        "$SYS/#",
        "$share/g/a/+",
        "$share/g/#",
    ] {
        assert_eq!(topic_filter_problem(ok), None, "{ok}");
    }
    for no in [
        "",
        "a#",
        "a/#/b",
        "a+",
        "a/b+/c",
        "#/a",
        "$share/",
        "$share/g",
        "$share//a",
        "$share/g+/a",
        "$share/g/",
    ] {
        assert!(topic_filter_problem(no).is_some(), "{no}");
    }
    assert_eq!(topic_name_problem("atm/1/status"), None);
    assert!(topic_name_problem("").is_some());
    assert!(topic_name_problem("a/+").is_some());
    assert!(topic_name_problem("a/#").is_some());
}

#[test]
fn matching() {
    assert!(matches("atm/+/status", "atm/0142/status"));
    assert!(!matches("atm/+/status", "atm/0142/x/status"));
    assert!(matches("atm/#", "atm"));
    assert!(matches("atm/#", "atm/1/2/3"));
    assert!(matches("#", "a/b"));
    assert!(!matches("#", "$SYS/broker"));
    assert!(!matches("+/broker", "$SYS/broker"));
    assert!(matches("$SYS/#", "$SYS/broker/uptime"));
    assert!(matches("$share/ops/atm/+/alerts", "atm/0388/alerts"));
    assert!(matches("a/+", "a/"));
    assert!(!matches("a/b", "a/b/c"));
    assert!(matches("/+", "/x"));
}

#[test]
fn reason_words() {
    assert_eq!(
        connack_reason(Version::V311, 4),
        "Bad user name or password"
    );
    assert_eq!(
        connack_reason(Version::V5, 0x86),
        "Bad User Name or Password"
    );
    assert_eq!(reason(0x8E), "Session taken over");
}
