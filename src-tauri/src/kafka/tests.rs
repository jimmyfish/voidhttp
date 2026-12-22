//! Unit tests: the key hash, broker lists, and text or base64.

use crate::session::text_or_b64;

use super::{conn::parse_brokers, records::murmur2};

#[test]
fn murmur2_matches_the_java_client() {
    // vectors from Kafka's UtilsTest
    assert_eq!(murmur2(b"21"), -973932308);
    assert_eq!(murmur2(b"foobar"), -790332482);
    assert_eq!(murmur2(b"a-little-bit-long-string"), -985981536);
    assert_eq!(murmur2(b"a-little-bit-longer-string"), -1486304829);
    assert_eq!(
        murmur2(b"lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8"),
        -58897971
    );
    assert_eq!(murmur2(b"abc"), 479470107);
}

#[test]
fn broker_lists() {
    assert_eq!(
        parse_brokers("a:9092, b:9093").unwrap(),
        vec![("a".into(), 9092), ("b".into(), 9093)]
    );
    assert_eq!(
        parse_brokers("localhost").unwrap(),
        vec![("localhost".into(), 9092)]
    );
    assert_eq!(
        parse_brokers("kafka://b-1.x.internal:9096\nSSL://b-2:9094").unwrap(),
        vec![("b-1.x.internal".into(), 9096), ("b-2".into(), 9094)]
    );
    assert_eq!(
        parse_brokers("[::1]:9092").unwrap(),
        vec![("::1".into(), 9092)]
    );
    assert!(parse_brokers("  ").is_err());
    assert!(parse_brokers("a:port").is_err());
}

#[test]
fn text_or_base64() {
    assert_eq!(text_or_b64(b"hello"), ("hello".to_string(), false));
    assert_eq!(text_or_b64(&[0xff, 0x00]), ("/wA=".to_string(), true));
}
