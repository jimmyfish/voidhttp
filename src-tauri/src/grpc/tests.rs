//! Unit tests: wire names, metadata, schemas from .proto files, examples and error details.

use std::{
    sync::Arc,
    time::{Duration, Instant},
};

use prost::Message as _;
use prost_reflect::{DescriptorPool, DynamicMessage};
use serde_json::{json, Value};
use tauri::ipc::Channel as IpcChannel;
use tokio::sync::mpsc;

use super::{
    call::{find_method, parse_message, run_call, to_json},
    conn::parse_address,
    schema::{compile_protos, describe, reflect},
    status::{decode_details, error_details_pool, RpcStatus},
    GrpcEvent, InvokeRequest, SchemaSource, Target,
};

#[test]
fn wire_names_are_camel_case() {
    let s: SchemaSource =
        serde_json::from_value(json!({"source":"protos","files":["a.proto"],"importPaths":["/x"]}))
            .unwrap();
    assert!(
        matches!(s, SchemaSource::Protos { ref import_paths, .. } if import_paths == &vec!["/x".to_string()])
    );
    let e = serde_json::to_value(GrpcEvent::Message {
        dir: "in",
        json: "{}".into(),
        size: 2,
        at_ms: 5,
    })
    .unwrap();
    assert_eq!(
        e,
        json!({"type":"message","dir":"in","json":"{}","size":2,"atMs":5})
    );
}

/// A real .proto from disk, as a pasted grpcurl command names it:
/// `VOIDHTTP_PROTO=/path/a.proto VOIDHTTP_METHOD=pkg.Service/Method cargo test -- --ignored local_proto`
#[test]
#[ignore]
fn local_proto_compiles_and_takes_the_message() {
    let file = std::env::var("VOIDHTTP_PROTO").expect("set VOIDHTTP_PROTO");
    let target = std::env::var("VOIDHTTP_METHOD").expect("set VOIDHTTP_METHOD");
    let dir = std::path::Path::new(&file)
        .parent()
        .unwrap()
        .to_string_lossy()
        .into_owned();
    let pool = compile_protos(&[file], &[dir]).unwrap();
    let (service, method) = target.rsplit_once('/').unwrap();
    let m = find_method(&pool, service, method).unwrap();
    let shape = describe(&pool)
        .services
        .into_iter()
        .flat_map(|s| s.methods)
        .find(|x| x.name == method)
        .unwrap();
    println!(
        "{service}/{method}: {} → {} ({})\nexample: {}",
        m.input().full_name(),
        m.output().full_name(),
        shape.stream,
        shape.example
    );
    if let Ok(msg) = std::env::var("VOIDHTTP_MESSAGE") {
        let parsed = parse_message(m.input(), &msg).unwrap();
        println!("message ok: {}", to_json(&parsed));
    }
}

#[test]
fn address_gets_scheme_and_port() {
    assert_eq!(
        parse_address("localhost:50051", false).unwrap(),
        ("localhost:50051".into(), false)
    );
    assert_eq!(
        parse_address("api.example.com", true).unwrap(),
        ("api.example.com:443".into(), true)
    );
    assert_eq!(
        parse_address("https://api.example.com/x", false).unwrap(),
        ("api.example.com:443".into(), true)
    );
    assert_eq!(
        parse_address("http://10.0.0.1", true).unwrap(),
        ("10.0.0.1:80".into(), false)
    );
    assert_eq!(
        parse_address("[::1]:9000", false).unwrap(),
        ("[::1]:9000".into(), false)
    );
    assert!(parse_address("  ", true).is_err());
}

fn sample_pool() -> DescriptorPool {
    let dir = std::env::temp_dir().join(format!("voidhttp-grpc-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("demo.proto");
    std::fs::write(
        &file,
        r#"syntax = "proto3";
package demo.v1;
import "google/protobuf/timestamp.proto";
enum View { VIEW_UNSPECIFIED = 0; VIEW_FULL = 1; }
message Req { string id = 1; View view = 2; repeated int64 ids = 3; map<string, Inner> tags = 4;
  oneof pick { string a = 5; string b = 6; } google.protobuf.Timestamp at = 7; optional bool flag = 8; }
message Inner { bool on = 1; }
service Demo { rpc Get(Req) returns (Inner); rpc Watch(Req) returns (stream Inner); rpc Sync(stream Req) returns (stream Inner); }
"#,
    )
    .unwrap();
    compile_protos(&[file.to_string_lossy().into_owned()], &[]).unwrap()
}

#[test]
fn protos_compile_and_describe() {
    let info = describe(&sample_pool());
    let svc = &info.services[0];
    assert_eq!(svc.name, "demo.v1.Demo");
    let shapes: Vec<_> = svc
        .methods
        .iter()
        .map(|m| (m.name.as_str(), m.stream))
        .collect();
    assert_eq!(
        shapes,
        vec![("Get", "unary"), ("Watch", "server"), ("Sync", "bidi")]
    );
    let ex: Value = serde_json::from_str(&svc.methods[0].example).unwrap();
    assert_eq!(ex["view"], "VIEW_FULL");
    assert_eq!(ex["ids"], json!(["0"]));
    assert_eq!(ex["tags"]["key"]["on"], false);
    assert_eq!(ex["at"], "2026-01-01T00:00:00Z");
    assert!(
        ex.get("a").is_some() && ex.get("b").is_none(),
        "one field per oneof"
    );
    assert_eq!(ex["flag"], false);
}

#[test]
fn messages_round_trip_through_json() {
    let pool = sample_pool();
    let req = pool.get_message_by_name("demo.v1.Req").unwrap();
    let msg = parse_message(req.clone(), r#"{"id":"x","view":"VIEW_FULL","ids":["5"]}"#).unwrap();
    let back: Value = serde_json::from_str(&to_json(&msg)).unwrap();
    assert_eq!(back["id"], "x");
    assert_eq!(back["view"], "VIEW_FULL");
    assert_eq!(back["ids"], json!(["5"]));
    assert!(parse_message(req.clone(), r#"{"nope":1}"#).is_err());
    assert!(parse_message(req, "{} trailing").is_err());
}

#[test]
fn error_details_decode() {
    let pool = DescriptorPool::new();
    let info = error_details_pool()
        .unwrap()
        .get_message_by_name("google.rpc.ErrorInfo")
        .unwrap();
    let mut m = DynamicMessage::new(info);
    m.set_field_by_name(
        "reason",
        prost_reflect::Value::String("CUSTOMER_NOT_FOUND".into()),
    );
    let status = RpcStatus {
        code: 5,
        message: "nope".into(),
        details: vec![prost_types::Any {
            type_url: "type.googleapis.com/google.rpc.ErrorInfo".into(),
            value: m.encode_to_vec(),
        }],
    };
    let out: Value =
        serde_json::from_str(&decode_details(&status.encode_to_vec(), &pool).unwrap()).unwrap();
    assert_eq!(out[0]["@type"], "type.googleapis.com/google.rpc.ErrorInfo");
    assert_eq!(out[0]["reason"], "CUSTOMER_NOT_FOUND");
}
/// The one timing event of a call's events, sent before its end: its phases, and whether a
/// download phase is there (a unary reply) or not (a streamed one).
fn one_timing(ev: &[Value], download: bool) {
    let at: Vec<_> = ev
        .iter()
        .enumerate()
        .filter(|(_, e)| e["type"] == "timing")
        .map(|(i, _)| i)
        .collect();
    assert_eq!(at.len(), 1, "one timing event: {ev:?}");
    let end = ev
        .iter()
        .position(|e| e["type"] == "end")
        .expect("an end event");
    assert!(at[0] < end, "timing before the end: {ev:?}");
    let timing = &ev[at[0]]["timing"];
    let names: Vec<_> = timing["phases"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["name"].as_str().unwrap())
        .collect();
    assert!(
        names.contains(&"tcp") && names.contains(&"wait"),
        "{names:?}"
    );
    assert_eq!(names.contains(&"download"), download, "{names:?}");
    assert_eq!(timing["reused"], false, "{timing}");
}

/// Talks to grpcb.in, a public test server: `cargo test -- --ignored live_`
#[tokio::test]
#[ignore]
async fn live_reflection_and_calls() {
    use std::sync::Mutex as StdMutex;
    for (address, tls) in [("grpcb.in:9000", false), ("grpcb.in:9001", true)] {
        let target = Target {
            address: address.into(),
            tls,
            insecure: false,
            metadata: vec![],
        };
        let pool = reflect(&target)
            .await
            .unwrap_or_else(|e| panic!("{address}: {e}"));
        let names: Vec<_> = describe(&pool)
            .services
            .into_iter()
            .map(|s| s.name)
            .collect();
        assert!(names.iter().any(|n| n == "hello.HelloService"), "{names:?}");

        let events = Arc::new(StdMutex::new(Vec::<Value>::new()));
        let sink = events.clone();
        let channel: IpcChannel<GrpcEvent> = IpcChannel::new(move |body| {
            if let tauri::ipc::InvokeResponseBody::Json(j) = body {
                sink.lock().unwrap().push(serde_json::from_str(&j).unwrap());
            }
            Ok(())
        });
        let run = |method: &str, message: &str| InvokeRequest {
            id: "t".into(),
            target: target.clone(),
            schema: SchemaSource::Reflection,
            service: "hello.HelloService".into(),
            method: method.into(),
            message: message.into(),
            timeout_ms: 10_000,
        };
        // unary
        let from = events.lock().unwrap().len();
        let req = run("SayHello", r#"{"greeting":"void"}"#);
        let m = find_method(&pool, &req.service, &req.method).unwrap();
        let (tx, rx) = mpsc::channel(4);
        tx.send(parse_message(m.input(), &req.message).unwrap())
            .await
            .unwrap();
        drop(tx);
        run_call(&req, &m, rx, &channel, Instant::now())
            .await
            .unwrap();
        one_timing(&events.lock().unwrap()[from..], true);
        // server streaming
        let from = events.lock().unwrap().len();
        let req = run("LotsOfReplies", r#"{"greeting":"void"}"#);
        let m = find_method(&pool, &req.service, &req.method).unwrap();
        let (tx, rx) = mpsc::channel(4);
        tx.send(parse_message(m.input(), &req.message).unwrap())
            .await
            .unwrap();
        drop(tx);
        run_call(&req, &m, rx, &channel, Instant::now())
            .await
            .unwrap();
        one_timing(&events.lock().unwrap()[from..], false);

        // bidi: two messages a moment apart, then end sending
        let req = run("BidiHello", "");
        let m = find_method(&pool, &req.service, &req.method).unwrap();
        assert!(m.is_client_streaming() && m.is_server_streaming());
        let (tx, rx) = mpsc::channel(4);
        let input = m.input();
        tokio::spawn(async move {
            for word in ["one", "two"] {
                tx.send(
                    parse_message(input.clone(), &format!(r#"{{"greeting":"{word}"}}"#)).unwrap(),
                )
                .await
                .unwrap();
                tokio::time::sleep(Duration::from_millis(200)).await;
            }
        });
        run_call(&req, &m, rx, &channel, Instant::now())
            .await
            .unwrap();

        // an error status reaches the end event with its code and message
        let req = InvokeRequest {
            service: "grpcbin.GRPCBin".into(),
            ..run("SpecificError", r#"{"code":5,"reason":"nope"}"#)
        };
        let m = find_method(&pool, &req.service, &req.method).unwrap();
        let (tx, rx) = mpsc::channel(1);
        tx.send(parse_message(m.input(), &req.message).unwrap())
            .await
            .unwrap();
        drop(tx);
        run_call(&req, &m, rx, &channel, Instant::now())
            .await
            .unwrap();
        {
            let ev = events.lock().unwrap();
            let last = ev.last().unwrap();
            assert_eq!(
                (last["code"].as_i64(), last["status"].as_str()),
                (Some(5), Some("NOT_FOUND")),
                "{last}"
            );
            println!("{address} error: {last}");
        }
        events.lock().unwrap().pop();

        let ev = events.lock().unwrap().clone();
        println!("{address}: {}", serde_json::to_string(&ev).unwrap());
        let ends: Vec<_> = ev.iter().filter(|e| e["type"] == "end").collect();
        assert!(
            ev.iter().any(|e| e.get("atMs").is_some()),
            "camelCase fields"
        );
        assert_eq!(ends.len(), 3);
        assert!(
            ev.iter()
                .any(|e| e["type"] == "message" && e["json"].as_str().unwrap().contains("two")),
            "bidi reply to the second message"
        );
        assert!(ends.iter().all(|e| e["code"] == 0), "{ends:?}");
        let replies = ev
            .iter()
            .filter(|e| e["type"] == "message" && e["dir"] == "in")
            .count();
        assert!(
            replies >= 3,
            "unary reply plus several streamed ones, got {replies}"
        );
    }
}
