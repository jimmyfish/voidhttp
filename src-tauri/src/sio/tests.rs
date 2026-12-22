use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use futures_util::{SinkExt, StreamExt};
use serde_json::Value;
use tauri::ipc::Channel as IpcChannel;
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::Message;

use super::{
    endpoint,
    packet::{decode, encode, fill_placeholders, Packet},
    session::{run, Session},
    Cmd, SioEvent,
};

#[test]
fn endpoints() {
    let e = |u: &str, p: &str, n: &str, v: u8| endpoint(u, p, n, v).unwrap();
    assert_eq!(
        e("https://a.b", "", "", 4),
        (
            "wss://a.b/socket.io/?EIO=4&transport=websocket".into(),
            "/".into()
        )
    );
    assert_eq!(
        e("http://localhost:3000/chat", "", "", 4),
        (
            "ws://localhost:3000/socket.io/?EIO=4&transport=websocket".into(),
            "/chat".into()
        )
    );
    assert_eq!(
        e("https://a.b/chat?token=x", "/rt/", "admin", 3),
        (
            "wss://a.b/rt/?token=x&EIO=3&transport=websocket".into(),
            "/admin".into()
        )
    );
    // a pasted Engine.IO URL is not a namespace
    assert_eq!(
        e("wss://a.b/socket.io/?EIO=3&transport=polling", "", "/", 4),
        (
            "wss://a.b/socket.io/?EIO=4&transport=websocket".into(),
            "/".into()
        )
    );
}

#[test]
fn packets() {
    assert_eq!(
        decode("0"),
        Some(Packet {
            kind: 0,
            attachments: 0,
            nsp: "/".into(),
            id: None,
            data: None
        })
    );
    assert_eq!(
        decode("0/chat,{\"sid\":\"x\"}").unwrap().data.unwrap()["sid"],
        "x"
    );
    let p = decode("2/chat,12[\"ev\",1]").unwrap();
    assert_eq!((p.kind, p.nsp.as_str(), p.id), (2, "/chat", Some(12)));
    let p = decode("51-/up,[\"f\",{\"_placeholder\":true,\"num\":0}]").unwrap();
    assert_eq!((p.kind, p.attachments, p.nsp.as_str()), (5, 1, "/up"));
    assert_eq!(decode("0/chat?token=x,").unwrap().nsp, "/chat");
    assert_eq!(
        decode("4\"Not authorized\"").unwrap().data.unwrap(),
        "Not authorized"
    );
    assert!(decode("9").is_none());
    assert!(decode("2[oops").is_none());
    assert_eq!(
        encode(2, "/", Some(0), Some(&serde_json::json!(["a", 1]))),
        "20[\"a\",1]"
    );
    assert_eq!(encode(1, "/chat", None, None), "1/chat,");
    let mut v = serde_json::json!(["f", {"_placeholder": true, "num": 0}]);
    fill_placeholders(&mut v, &[vec![1, 2, 3]]);
    assert_eq!(v[1]["size"], 3);
}

fn collect() -> (IpcChannel<SioEvent>, Arc<Mutex<Vec<Value>>>) {
    let seen = Arc::new(Mutex::new(Vec::<Value>::new()));
    let sink = seen.clone();
    let ch = IpcChannel::new(move |body| {
        if let tauri::ipc::InvokeResponseBody::Json(j) = body {
            sink.lock().unwrap().push(serde_json::from_str(&j).unwrap());
        }
        Ok(())
    });
    (ch, seen)
}

/// A local Engine.IO 4 server: open, join with auth, emit with ack, a server event, client disconnect.
#[tokio::test]
async fn join_emit_ack_disconnect() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let mut ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
        ws.send(Message::text(r#"0{"sid":"eio1","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}"#)).await.unwrap();
        let mut got = vec![];
        while let Some(Ok(m)) = ws.next().await {
            let Message::Text(t) = m else { continue };
            let t = t.as_str().to_string();
            got.push(t.clone());
            if t.starts_with("40/chat,") {
                ws.send(Message::text(r#"40/chat,{"sid":"s1"}"#))
                    .await
                    .unwrap();
            } else if t.starts_with("42/chat,0") {
                ws.send(Message::text(r#"43/chat,0[{"ok":true}]"#))
                    .await
                    .unwrap();
                ws.send(Message::text(r#"42/chat,["news","x",2]"#))
                    .await
                    .unwrap();
            }
        }
        got
    });

    let url = format!("ws://{addr}/socket.io/?EIO=4&transport=websocket");
    let (socket, _) = tokio_tungstenite::connect_async(url).await.unwrap();
    let (tx, rx) = mpsc::channel(8);
    let (events, seen) = collect();
    let session = Session {
        eio: 4,
        nsp: "/chat".into(),
        auth: Some(serde_json::json!({"token": "t"})),
    };
    let runner = tokio::spawn(async move { run(socket, rx, &events, session).await });
    tokio::time::sleep(Duration::from_millis(100)).await;
    tx.send(Cmd::Emit {
        event: "hi".into(),
        args: vec![serde_json::json!({"a": 1})],
        ack_ms: Some(5000),
    })
    .await
    .unwrap();
    tokio::time::sleep(Duration::from_millis(100)).await;
    tx.send(Cmd::Close).await.unwrap();
    runner.await.unwrap();

    let got = server.await.unwrap();
    assert_eq!(
        got,
        [
            r#"40/chat,{"token":"t"}"#,
            r#"42/chat,0["hi",{"a":1}]"#,
            "41/chat,"
        ]
    );
    let seen = seen.lock().unwrap();
    let kinds: Vec<String> = seen
        .iter()
        .map(|e| {
            format!(
                "{}{}",
                e["type"].as_str().unwrap(),
                e["kind"]
                    .as_str()
                    .map(|k| format!(":{k}"))
                    .unwrap_or_default()
            )
        })
        .collect();
    assert_eq!(
        kinds,
        [
            "engine",
            "joined",
            "message:event",
            "message:ack",
            "message:event",
            "close"
        ]
    );
    assert_eq!(seen[1]["sid"], "s1");
    assert_eq!(seen[3]["data"], r#"[{"ok":true}]"#);
    assert_eq!(seen[4]["event"], "news");
    assert_eq!(seen[4]["argc"], 2);
    assert_eq!(seen[5]["reason"], "io client disconnect");
}

/// Engine.IO 3: / is joined by the server; a refused namespace ends the connection.
#[tokio::test]
async fn v2_connect_error() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let mut ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
        ws.send(Message::text(
            r#"0{"sid":"eio1","upgrades":[],"pingInterval":25000,"pingTimeout":5000}"#,
        ))
        .await
        .unwrap();
        ws.send(Message::text("40")).await.unwrap();
        while let Some(Ok(m)) = ws.next().await {
            if m.to_text().unwrap_or_default() == "40/admin," {
                ws.send(Message::text(r#"44/admin,"Not authorized""#))
                    .await
                    .unwrap();
            }
        }
    });
    let url = format!("ws://{addr}/socket.io/?EIO=3&transport=websocket");
    let (socket, _) = tokio_tungstenite::connect_async(url).await.unwrap();
    let (_tx, rx) = mpsc::channel(8);
    let (events, seen) = collect();
    run(
        socket,
        rx,
        &events,
        Session {
            eio: 3,
            nsp: "/admin".into(),
            auth: None,
        },
    )
    .await;
    let seen = seen.lock().unwrap();
    let types: Vec<&str> = seen.iter().map(|e| e["type"].as_str().unwrap()).collect();
    assert_eq!(types, ["engine", "connectError", "close"]);
    assert_eq!(seen[1]["message"], "Not authorized");
    assert_eq!(seen[2]["reason"], "connect_error");
    assert_eq!(seen[2]["by"], "server");
}

/// Against real servers: `SIO_LIVE=<port> SIO_EIO=4|3 cargo test live_server -- --ignored`.
/// Heartbeats over a few ping intervals, join with auth, emit with ack, events with several
/// arguments and a binary attachment, then a server disconnect; and a refused join (Engine.IO 4).
#[tokio::test]
#[ignore]
async fn live_server() {
    let port: u16 = std::env::var("SIO_LIVE").unwrap().parse().unwrap();
    let eio: u8 = std::env::var("SIO_EIO")
        .map(|v| v.parse().unwrap())
        .unwrap_or(4);
    let (url, nsp) = endpoint(&format!("http://localhost:{port}/chat"), "", "", eio).unwrap();
    let run_with = |auth: Option<Value>, script: Vec<Cmd>| {
        let url = url.clone();
        let nsp = nsp.clone();
        async move {
            let (socket, _) = tokio_tungstenite::connect_async(url).await.unwrap();
            let (tx, rx) = mpsc::channel(8);
            let (events, seen) = collect();
            let runner =
                tokio::spawn(
                    async move { run(socket, rx, &events, Session { eio, nsp, auth }).await },
                );
            // past pingInterval + pingTimeout (1 s + 1 s): the heartbeat must keep it open
            tokio::time::sleep(Duration::from_millis(3000)).await;
            for c in script {
                tx.send(c).await.unwrap();
                tokio::time::sleep(Duration::from_millis(300)).await;
            }
            tokio::time::timeout(Duration::from_secs(5), runner)
                .await
                .unwrap()
                .unwrap();
            let seen = seen.lock().unwrap().clone();
            seen
        }
    };
    let seen = run_with(
        Some(serde_json::json!({"token": "t"})),
        vec![
            Cmd::Emit {
                event: "hi".into(),
                args: vec![serde_json::json!({"a": 1})],
                ack_ms: Some(2000),
            },
            Cmd::Emit {
                event: "bye".into(),
                args: vec![],
                ack_ms: None,
            },
        ],
    )
    .await;
    for e in &seen {
        println!("{e}");
    }
    let kinds: Vec<String> = seen
        .iter()
        .map(|e| {
            format!(
                "{}{}",
                e["type"].as_str().unwrap(),
                e["event"]
                    .as_str()
                    .map(|k| format!(":{k}"))
                    .unwrap_or_default()
            )
        })
        .collect();
    assert_eq!(
        kinds,
        [
            "engine",
            "joined",
            "message:hi",
            "message",
            "message:news",
            "message:file",
            "message:bye",
            "close"
        ]
    );
    assert_eq!(seen[3]["data"], r#"[{"got":{"a":1},"ok":true}]"#);
    assert_eq!(seen[4]["argc"], 2);
    assert_eq!(seen[5]["data"], r#"[{"$binary":"AQID","size":3}]"#);
    assert_eq!(seen[7]["reason"], "io server disconnect");

    if eio >= 4 {
        let seen = run_with(Some(serde_json::json!({"token": "nope"})), vec![]).await;
        assert_eq!(seen[1]["type"], "connectError");
        assert_eq!(seen[1]["message"], "Not authorized");
        assert_eq!(seen[1]["data"], r#"{"code":"TOKEN_EXPIRED"}"#);
    }
}
