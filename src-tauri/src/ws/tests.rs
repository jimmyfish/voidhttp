use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use futures_util::{SinkExt, StreamExt};
use tauri::ipc::Channel as IpcChannel;
use tokio::sync::mpsc;
use tokio_tungstenite::Connector;

use crate::http::Kv;

use super::{build_request, normalize_url, run, Cmd, WsEvent, WsRequest};

fn req(url: &str) -> WsRequest {
    WsRequest {
        id: "t".into(),
        url: url.into(),
        headers: vec![],
        subprotocols: vec![],
        insecure: false,
        ping_sec: 0,
        timeout_ms: 0,
    }
}

#[test]
fn url_schemes() {
    assert_eq!(normalize_url("wss://a.b/x").unwrap(), "wss://a.b/x");
    assert_eq!(normalize_url("https://a.b/x").unwrap(), "wss://a.b/x");
    assert_eq!(normalize_url("http://a.b").unwrap(), "ws://a.b");
    assert_eq!(
        normalize_url("localhost:8080/ws").unwrap(),
        "ws://localhost:8080/ws"
    );
    assert_eq!(
        normalize_url("echo.example.com").unwrap(),
        "wss://echo.example.com"
    );
    assert!(normalize_url("ftp://a").is_err());
    assert!(normalize_url("  ").is_err());
}

#[test]
fn handshake_headers_are_kept_and_extras_added() {
    let mut r = req("ws://localhost:9/ws");
    r.headers = vec![
        Kv {
            key: "Authorization".into(),
            value: "Bearer x".into(),
        },
        Kv {
            key: "Upgrade".into(),
            value: "nope".into(),
        },
    ];
    r.subprotocols = vec!["graphql-ws".into(), " ".into(), "json".into()];
    let built = build_request(&r).unwrap();
    let h = built.headers();
    assert_eq!(h["authorization"], "Bearer x");
    assert_eq!(h["upgrade"], "websocket");
    assert_eq!(h["sec-websocket-protocol"], "graphql-ws, json");
    assert!(h.contains_key("sec-websocket-key"));
    assert!(h.contains_key("user-agent"));
}

#[test]
fn bad_header_is_an_error() {
    let mut r = req("ws://localhost:9");
    r.headers = vec![Kv {
        key: "bad header".into(),
        value: "x".into(),
    }];
    assert!(build_request(&r).is_err());
}

/// A local echo server: open, echo, close by either side.
#[tokio::test]
async fn echo_and_close() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let mut ws = tokio_tungstenite::accept_async(tcp).await.unwrap();
        while let Some(Ok(m)) = ws.next().await {
            if m.is_text() || m.is_binary() {
                ws.send(m).await.unwrap();
            }
        }
    });

    let req = build_request(&req(&format!("ws://{addr}/"))).unwrap();
    let (socket, res) =
        tokio_tungstenite::connect_async_tls_with_config(req, None, true, Some(Connector::Plain))
            .await
            .unwrap();
    assert_eq!(res.status().as_u16(), 101);

    let (tx, rx) = mpsc::channel(8);
    let seen = Arc::new(Mutex::new(Vec::<WsEvent>::new()));
    let sink = seen.clone();
    let events: IpcChannel<WsEvent> = IpcChannel::new(move |body| {
        if let tauri::ipc::InvokeResponseBody::Json(j) = body {
            let v: serde_json::Value = serde_json::from_str(&j).unwrap();
            let e = match v["type"].as_str().unwrap() {
                "message" => WsEvent::Message {
                    dir: if v["dir"] == "in" { "in" } else { "out" },
                    kind: "text",
                    data: v["data"].as_str().unwrap().into(),
                    size: 0,
                    at_ms: 0,
                },
                _ => WsEvent::Close {
                    code: v["code"].as_u64().unwrap() as u16,
                    reason: String::new(),
                    by: if v["by"] == "client" {
                        "client"
                    } else {
                        "other"
                    },
                    elapsed_ms: 0,
                },
            };
            sink.lock().unwrap().push(e);
        }
        Ok(())
    });
    let runner = tokio::spawn(async move { run(socket, rx, &events, 0).await });
    tx.send(Cmd::Send("hello".into())).await.unwrap();
    tokio::time::sleep(Duration::from_millis(100)).await;
    tx.send(Cmd::Close).await.unwrap();
    runner.await.unwrap();

    let seen = seen.lock().unwrap();
    let texts: Vec<_> = seen
        .iter()
        .filter_map(|e| match e {
            WsEvent::Message { dir, data, .. } => Some(format!("{dir}:{data}")),
            _ => None,
        })
        .collect();
    assert_eq!(texts, ["out:hello", "in:hello"]);
    assert!(matches!(
        seen.last(),
        Some(WsEvent::Close {
            code: 1000,
            by: "client",
            ..
        })
    ));
}
