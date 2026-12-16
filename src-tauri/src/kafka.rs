//! Kafka client. One connection per tab: `kafka_connect` reads a topic until Disconnect, and
//! records, produce acks and topic facts arrive on an IPC channel. `kafka_produce`, `kafka_seek`,
//! `kafka_pause`, `kafka_refresh` and `kafka_close` reach the running connection through a queue.
//!
//! It reads WITHOUT a consumer group: every partition is fetched directly from its leader and no
//! offset is ever committed, so a service reading the same topic never loses a record and no
//! rebalance starts. rskafka supplies the wire protocol (messages, record batches, compression,
//! SASL); the connections are our own, so Settings > Network (secure DNS, proxy) and
//! Settings > Certificates apply to every broker, the same as for HTTP, WebSocket and gRPC.

mod conn;
mod records;
mod run;
mod session;
mod types;

use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
    time::{Duration, Instant},
};

use base64::Engine;
use rskafka::{
    client::{Credentials, SaslConfig},
    messenger::Messenger,
    protocol::{
        error::Error as ApiError,
        messages::{
            FetchRequest, FetchRequestPartition, FetchRequestTopic, FetchResponsePartition,
            IsolationLevel, ListOffsetsRequest, ListOffsetsRequestPartition,
            ListOffsetsRequestTopic, MetadataRequest, MetadataResponse, ProduceRequest,
            ProduceRequestPartitionData, ProduceRequestTopicData, NORMAL_CONSUMER,
        },
        primitives::{Boolean, Int16, Int32, Int64, NullableString, Records, String_},
        record::{
            ControlBatchOrRecords, Record as WireRecord, RecordBatch, RecordBatchCompression,
            RecordBatchTimestampType, RecordHeader,
        },
    },
};
use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel as IpcChannel, State};
use tokio::sync::mpsc;

use crate::session::{text_or_b64, until_close, Conns};
use conn::*;
use records::*;
use session::*;
pub use types::*;

/// Largest frame a broker may send us (a fetch answer included).
const MAX_FRAME: usize = 64 * 1024 * 1024;
/// How long a fetch waits on the broker for new records before it answers empty.
const FETCH_WAIT_MS: i32 = 500;
/// Bytes asked for per partition and per fetch.
const PARTITION_BYTES: i32 = 512 * 1024;
const FETCH_BYTES: i32 = 4 * 1024 * 1024;
/// While paused, how often the count of records waiting on the topic is refreshed.
const PAUSED_TICK: Duration = Duration::from_secs(3);
/// Fetch failures in a row before the connection counts as lost.
const MAX_FAILS: u32 = 3;
/// Limit when Settings has none (0).
const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

// ---------- state ----------

enum Cmd {
    Produce(Produce),
    Seek(Seek),
    Pause(bool),
    Refresh,
    Close,
}

impl crate::session::Cmd for Cmd {
    fn close() -> Self {
        Cmd::Close
    }
    fn is_close(&self) -> bool {
        matches!(self, Cmd::Close)
    }
}

#[derive(Default)]
pub struct KafkaState {
    conns: Conns<Cmd>,
}

// ---------- commands ----------

/// Connects, finds the topic, then reads until Disconnect. Err only for input that can't be used
/// (no broker, bad port); a cluster that can't be reached ends with a Failed event instead.
#[tauri::command]
pub async fn kafka_connect(
    state: State<'_, KafkaState>,
    request: KafkaRequest,
    on_event: IpcChannel<KafkaEvent>,
) -> Result<(), String> {
    let bootstraps = parse_brokers(&request.brokers)?;
    let topic = request.topic.trim().to_string();
    if topic.is_empty() {
        return Err("Enter a topic".into());
    }
    let (mut rx, _guard) = state.conns.open(&request.id)?;
    let opts = Arc::new(Opts::from(&request)?);
    let started = Instant::now();

    // Disconnect while connecting stops it; anything else sent before the topic is found has nowhere to go
    let setup = tokio::select! {
        s = Session::start(opts.clone(), bootstraps, topic, request.from.clone()) => s,
        _ = until_close(&mut rx) => {
            let _ = on_event.send(KafkaEvent::Close { by: "client", reason: "Cancelled".into(), elapsed_ms: started.elapsed().as_millis() as u64 });
            return Ok(());
        }
    };
    let (mut session, cluster) = match setup {
        Ok(s) => s,
        Err(f) => {
            let _ = on_event.send(f.event(started));
            return Ok(());
        }
    };
    let _ = on_event.send(KafkaEvent::Connected {
        cluster,
        from: request.from,
        elapsed_ms: started.elapsed().as_millis() as u64,
    });
    session.run(&mut rx, &on_event).await;
    Ok(())
}

#[tauri::command]
pub async fn kafka_produce(
    state: State<'_, KafkaState>,
    id: String,
    record: Produce,
) -> Result<(), String> {
    state.conns.send(&id, Cmd::Produce(record)).await
}

#[tauri::command]
pub async fn kafka_seek(
    state: State<'_, KafkaState>,
    id: String,
    from: Seek,
) -> Result<(), String> {
    state.conns.send(&id, Cmd::Seek(from)).await
}

#[tauri::command]
pub async fn kafka_pause(
    state: State<'_, KafkaState>,
    id: String,
    paused: bool,
) -> Result<(), String> {
    state.conns.send(&id, Cmd::Pause(paused)).await
}

#[tauri::command]
pub async fn kafka_refresh(state: State<'_, KafkaState>, id: String) -> Result<(), String> {
    state.conns.send(&id, Cmd::Refresh).await
}

/// Disconnect, or stop a connect still running.
#[tauri::command]
pub async fn kafka_close(state: State<'_, KafkaState>, id: String) -> Result<(), String> {
    state.conns.close(&id).await
}

#[cfg(test)]
mod tests;
