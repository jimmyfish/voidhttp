//! Session registry tests: `Conns` open/get/send/close, the guard that removes a connection, `until_close`,
//! and `text_or_b64`. A tiny command enum stands in for each protocol's own.

use super::*;
use std::time::Duration;
use tokio::sync::mpsc;

#[derive(Debug, PartialEq)]
enum TestCmd {
    Send(String),
    Close,
}

impl Cmd for TestCmd {
    fn close() -> Self {
        TestCmd::Close
    }
    fn is_close(&self) -> bool {
        matches!(self, TestCmd::Close)
    }
}

#[tokio::test]
async fn closing_a_missing_connection_is_ok() {
    let conns = Conns::<TestCmd>::default();
    assert_eq!(conns.close("nope").await, Ok(()));
}

#[tokio::test]
async fn sending_on_a_missing_connection_says_it_is_closed() {
    let conns = Conns::<TestCmd>::default();
    assert_eq!(
        conns.send("nope", TestCmd::Send("hi".into())).await,
        Err("The connection is closed".to_string())
    );
}

#[tokio::test]
async fn sending_on_a_connection_whose_receiver_is_gone_says_it_is_closed() {
    let conns = Conns::<TestCmd>::default();
    let (rx, _guard) = conns.open("c1").unwrap();
    drop(rx);
    assert_eq!(
        conns.send("c1", TestCmd::Send("hi".into())).await,
        Err("The connection is closed".to_string())
    );
    // a close on a channel that already ended is not an error
    assert_eq!(conns.close("c1").await, Ok(()));
}

#[test]
fn an_open_connection_is_found_until_its_guard_drops() {
    let conns = Conns::<TestCmd>::default();
    let (_rx, guard) = conns.open("c1").unwrap();
    assert!(conns.get("c1").is_some());
    assert!(conns.get("c2").is_none());
    drop(guard);
    assert!(conns.get("c1").is_none());
}

#[tokio::test]
async fn send_delivers_the_command() {
    let conns = Conns::<TestCmd>::default();
    let (mut rx, _guard) = conns.open("c1").unwrap();
    conns.send("c1", TestCmd::Send("hi".into())).await.unwrap();
    assert_eq!(rx.recv().await, Some(TestCmd::Send("hi".into())));
}

#[tokio::test]
async fn close_delivers_a_close_and_until_close_returns() {
    let conns = Conns::<TestCmd>::default();
    let (mut rx, _guard) = conns.open("c1").unwrap();
    // other commands before the close are passed over
    conns.send("c1", TestCmd::Send("a".into())).await.unwrap();
    assert_eq!(conns.close("c1").await, Ok(()));
    tokio::time::timeout(Duration::from_secs(5), until_close(&mut rx))
        .await
        .expect("until_close resolves once a close arrives");
}

#[tokio::test]
async fn until_close_returns_when_the_channel_ends() {
    let (tx, mut rx) = mpsc::channel::<TestCmd>(4);
    tx.send(TestCmd::Send("a".into())).await.unwrap();
    drop(tx);
    tokio::time::timeout(Duration::from_secs(5), until_close(&mut rx))
        .await
        .expect("until_close resolves once every sender is gone");
}

#[tokio::test]
async fn until_close_waits_while_only_other_commands_arrive() {
    let (tx, mut rx) = mpsc::channel::<TestCmd>(4);
    tx.send(TestCmd::Send("a".into())).await.unwrap();
    let waited = tokio::time::timeout(Duration::from_millis(50), until_close(&mut rx)).await;
    assert!(waited.is_err(), "no close yet, so it is still waiting");
    drop(tx);
}

#[test]
fn utf8_bytes_show_as_text() {
    assert_eq!(text_or_b64(b"hello"), ("hello".to_string(), false));
    assert_eq!(
        text_or_b64("héllo ✓".as_bytes()),
        ("héllo ✓".to_string(), false)
    );
    assert_eq!(text_or_b64(b""), (String::new(), false));
}

#[test]
fn other_bytes_show_as_standard_base64() {
    let bytes = [0xff, 0xfe, 0x00, 0x80, 0x3f];
    let (shown, b64) = text_or_b64(&bytes);
    assert!(b64);
    assert_eq!(
        shown,
        base64::engine::general_purpose::STANDARD.encode(bytes)
    );
    // STANDARD keeps its padding and alphabet
    assert_eq!(text_or_b64(&[0xfb, 0xff]), ("+/8=".to_string(), true));
}

#[tokio::test]
async fn conns_guard_drop_does_not_remove_a_newer_connection() {
    let conns = Conns::<TestCmd>::default();
    let (_rx1, guard1) = conns.open("c1").unwrap();
    let (mut rx2, guard2) = conns.open("c1").unwrap();
    drop(guard1);
    assert!(conns.get("c1").is_some());
    conns.send("c1", TestCmd::Send("second".into())).await.unwrap();
    assert_eq!(rx2.recv().await, Some(TestCmd::Send("second".into())));
    drop(guard2);
    assert!(conns.get("c1").is_none());
}

#[test]
fn registry_guard_prevents_aba_removal_and_returns_displaced() {
    let reg = Registry::<u32>::default();
    let (prev1, guard1) = reg.insert("k".into(), 1).unwrap();
    assert_eq!(prev1, None);
    let (prev2, guard2) = reg.insert("k".into(), 2).unwrap();
    assert_eq!(prev2, Some(1));
    // stale guard update and drop must leave the newer entry intact
    guard1.update(|v| *v = 99);
    assert_eq!(reg.with("k", |v| *v).unwrap(), Some(2));
    drop(guard1);
    assert_eq!(reg.with("k", |v| *v).unwrap(), Some(2));
    guard2.update(|v| *v = 42);
    assert_eq!(reg.with("k", |v| *v).unwrap(), Some(42));
    drop(guard2);
    assert_eq!(reg.with("k", |v| *v).unwrap(), None);
}

#[tokio::test]
async fn connect_with_cancel_reports_ready_failed_and_cancelled() {
    let (_tx, mut rx) = mpsc::channel::<TestCmd>(4);
    let (out, _) = connect_with_cancel(&mut rx, async { Ok::<_, &str>(7) }).await;
    assert!(matches!(out, ConnectOutcome::Ready(7)));

    let (out, _) = connect_with_cancel(&mut rx, async { Err::<i32, _>("boom") }).await;
    assert!(matches!(out, ConnectOutcome::Failed("boom")));

    let (tx, mut rx) = mpsc::channel::<TestCmd>(4);
    tx.send(TestCmd::Close).await.unwrap();
    let (out, _) = connect_with_cancel(&mut rx, std::future::pending::<Result<(), ()>>()).await;
    assert!(matches!(out, ConnectOutcome::Cancelled));
}
