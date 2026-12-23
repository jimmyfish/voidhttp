//! The session's loop: fetching from every leader, commands from the tab, producing.

use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

use base64::Engine;
use rskafka::protocol::{
    error::Error as ApiError,
    messages::{
        FetchRequest, FetchRequestPartition, FetchRequestTopic, FetchResponsePartition,
        IsolationLevel, ProduceRequest, ProduceRequestPartitionData, ProduceRequestTopicData,
        NORMAL_CONSUMER,
    },
    primitives::{Int16, Int32, Int64, NullableString, Records, String_},
    record::{
        ControlBatchOrRecords, Record as WireRecord, RecordBatch, RecordBatchTimestampType,
        RecordHeader,
    },
};
use tauri::ipc::Channel as IpcChannel;
use tokio::sync::mpsc;

use super::{
    conn::FetchJob,
    records::{ack_event, chrono_now_ms, murmur2, produce_error, record_event},
    session::Session,
    types::{KafkaEvent, Produce},
    Cmd, FETCH_BYTES, FETCH_WAIT_MS, MAX_FAILS, PARTITION_BYTES, PAUSED_TICK,
};

// ---------- reading and producing ----------

impl Session {
    pub(super) async fn run(&mut self, rx: &mut mpsc::Receiver<Cmd>, out: &IpcChannel<KafkaEvent>) {
        let mut fails = 0u32;
        loop {
            if self.paused || self.positions.is_empty() {
                // nothing to fetch: wait for a command, and while paused count what is piling up
                let tick = tokio::time::sleep(if self.paused {
                    PAUSED_TICK
                } else {
                    Duration::from_secs(3600)
                });
                tokio::select! {
                    cmd = rx.recv() => {
                        if !self.command(cmd, out).await {
                            return;
                        }
                    }
                    _ = tick => {
                        if self.paused {
                            let parts: Vec<i32> = self.positions.keys().copied().collect();
                            let latest = self.offsets(-1, &parts).await;
                            let count: i64 = self.positions.iter().map(|(p, pos)| (latest.get(p).copied().unwrap_or(*pos) - pos).max(0)).sum();
                            let _ = out.send(KafkaEvent::Waiting { count });
                        }
                    }
                }
                continue;
            }

            let round = fetch_all(
                self.fetch_jobs(),
                self.topic.clone(),
                self.opts.timeout + Duration::from_millis(FETCH_WAIT_MS as u64),
            );
            tokio::pin!(round);
            let step = loop {
                tokio::select! {
                    res = &mut round => break Step::Fetched(res),
                    cmd = rx.recv() => {
                        // produce while a fetch runs; a seek, pause, refresh or close drops the fetch,
                        // whose records would land in the wrong place
                        match cmd {
                            Some(Cmd::Produce(p)) => self.produce(p, out),
                            other => break Step::Command(other),
                        }
                    }
                }
            };
            match step {
                Step::Fetched(Ok(parts)) => {
                    fails = 0;
                    self.take(parts, out).await;
                }
                Step::Fetched(Err(e)) => {
                    fails += 1;
                    if fails >= MAX_FAILS {
                        let _ = out.send(KafkaEvent::Close {
                            by: "lost",
                            reason: e,
                            elapsed_ms: self.at_ms(),
                        });
                        return;
                    }
                    // a leader moved or a connection dropped: look again
                    self.conns.clear();
                    tokio::time::sleep(Duration::from_millis(300 * fails as u64)).await;
                    if let Err(f) = self.refresh().await {
                        let _ = out.send(KafkaEvent::Close {
                            by: "lost",
                            reason: f.message,
                            elapsed_ms: self.at_ms(),
                        });
                        return;
                    }
                }
                Step::Command(cmd) => {
                    if !self.command(cmd, out).await {
                        return;
                    }
                }
            }
        }
    }

    /// What one fetch round asks each leader for: its partitions and where they stand.
    fn fetch_jobs(&self) -> Vec<FetchJob> {
        let mut by_leader: HashMap<i32, Vec<(i32, i64)>> = HashMap::new();
        for l in &self.leaders {
            if let Some(pos) = self.positions.get(&l.partition) {
                by_leader
                    .entry(l.leader)
                    .or_default()
                    .push((l.partition, *pos));
            }
        }
        by_leader
            .into_iter()
            .map(|(id, parts)| (id, self.conns.get(&id).cloned(), parts))
            .collect()
    }

    /// Records of one fetch round onto the channel; each partition moves past what it got.
    async fn take(&mut self, parts: Vec<FetchResponsePartition>, out: &IpcChannel<KafkaEvent>) {
        let at_ms = self.at_ms();
        let mut reset = Vec::new();
        let mut moved = false;
        for p in parts {
            let partition = p.partition_index.0;
            let Some(&from) = self.positions.get(&partition) else {
                continue;
            };
            match p.error_code {
                // retention removed what we were about to read: start at what is kept
                Some(ApiError::OffsetOutOfRange) => {
                    reset.push(partition);
                    continue;
                }
                Some(ApiError::NotLeaderOrFollower)
                | Some(ApiError::LeaderNotAvailable)
                | Some(ApiError::FencedLeaderEpoch)
                | Some(ApiError::UnknownTopicOrPartition) => {
                    moved = true;
                    continue;
                }
                Some(_) => continue,
                None => {}
            }
            let mut next = from;
            for batch in p.records.0 {
                let RecordBatch {
                    base_offset,
                    first_timestamp,
                    records,
                    ..
                } = batch;
                let ControlBatchOrRecords::Records(records) = records else {
                    // a transaction marker: nothing to show, but it takes an offset
                    next = next.max(base_offset + 1);
                    continue;
                };
                for r in records {
                    let offset = base_offset + r.offset_delta as i64;
                    if offset < from {
                        continue;
                    }
                    next = next.max(offset + 1);
                    let _ = out.send(record_event(
                        "in",
                        partition,
                        Some(offset),
                        Some(first_timestamp + r.timestamp_delta),
                        r,
                        None,
                        at_ms,
                    ));
                }
            }
            self.positions.insert(partition, next);
        }
        if !reset.is_empty() {
            let earliest = self.offsets(-2, &reset).await;
            for p in reset {
                if let Some(o) = earliest.get(&p) {
                    self.positions.insert(p, *o);
                }
            }
        }
        if moved {
            self.conns.clear();
            let _ = self.refresh().await;
        }
    }

    /// Handles a command from the tab. False when the session ends.
    pub(super) async fn command(&mut self, cmd: Option<Cmd>, out: &IpcChannel<KafkaEvent>) -> bool {
        match cmd {
            Some(Cmd::Produce(p)) => {
                self.produce(p, out);
                true
            }
            Some(Cmd::Seek(from)) => {
                match self.refresh().await {
                    Ok(cluster) => match self.seek(&from, &cluster).await {
                        Ok(()) => {
                            // reading starts over, so a pause ends too
                            self.paused = false;
                            let _ = out.send(KafkaEvent::Topic { cluster });
                            let _ = out.send(KafkaEvent::Seeked {
                                from,
                                at_ms: self.at_ms(),
                            });
                        }
                        Err(message) => {
                            // reading carries on where it was
                            let _ = out.send(KafkaEvent::Notice { message });
                        }
                    },
                    Err(f) => {
                        let _ = out.send(KafkaEvent::Close {
                            by: "lost",
                            reason: f.message,
                            elapsed_ms: self.at_ms(),
                        });
                        return false;
                    }
                }
                true
            }
            Some(Cmd::Pause(paused)) => {
                self.paused = paused;
                let _ = out.send(KafkaEvent::Paused {
                    paused,
                    at_ms: self.at_ms(),
                });
                true
            }
            Some(Cmd::Refresh) => {
                match self.refresh().await {
                    Ok(cluster) => {
                        let _ = out.send(KafkaEvent::Topic { cluster });
                    }
                    Err(f) => {
                        let _ = out.send(KafkaEvent::Close {
                            by: "lost",
                            reason: f.message,
                            elapsed_ms: self.at_ms(),
                        });
                        return false;
                    }
                }
                true
            }
            Some(Cmd::Close) | None => {
                let _ = out.send(KafkaEvent::Close {
                    by: "client",
                    reason: "Disconnected".into(),
                    elapsed_ms: self.at_ms(),
                });
                false
            }
        }
    }

    /// Shows the record as sent, then produces it on its own task; the ack (or the error) follows.
    pub(super) fn produce(&mut self, p: Produce, out: &IpcChannel<KafkaEvent>) {
        let at_ms = self.at_ms();
        let key = match p
            .key
            .as_deref()
            .map(|k| base64::engine::general_purpose::STANDARD.decode(k))
        {
            Some(Ok(k)) => Some(k),
            Some(Err(_)) => {
                let _ = out.send(ack_event(
                    p.seq,
                    -1,
                    None,
                    None,
                    Some("The key is not valid base64".into()),
                    self.opts.acks,
                    at_ms,
                ));
                return;
            }
            None => None,
        };
        let n = self.leaders.len().max(1);
        let partition = match p.partition {
            Some(x) => x,
            None => match &key {
                Some(k) => ((murmur2(k) & 0x7fff_ffff) as usize % n) as i32,
                None => {
                    self.rr = self.rr.wrapping_add(1);
                    (self.rr % n) as i32
                }
            },
        };
        let value = p.value.map(String::into_bytes);
        let headers: Vec<(String, Vec<u8>)> = p
            .headers
            .into_iter()
            .filter(|h| !h.key.is_empty())
            .map(|h| (h.key, h.value.into_bytes()))
            .collect();
        let build = || WireRecord {
            timestamp_delta: 0,
            offset_delta: 0,
            key: key.clone(),
            value: value.clone(),
            headers: headers
                .iter()
                .map(|(k, v)| RecordHeader {
                    key: k.clone(),
                    value: v.clone(),
                })
                .collect(),
        };
        let record = build();
        let now = chrono_now_ms();
        let _ = out.send(record_event(
            "out",
            partition,
            None,
            Some(now),
            build(),
            Some(p.seq),
            at_ms,
        ));

        let leader = self
            .leaders
            .iter()
            .find(|l| l.partition == partition)
            .map(|l| l.leader);
        let conn = leader.and_then(|l| self.conns.get(&l).cloned());
        let (seq, acks, topic, compression, timeout, out, started) = (
            p.seq,
            self.opts.acks,
            self.topic.clone(),
            self.opts.compression,
            self.opts.timeout,
            out.clone(),
            self.started,
        );
        let Some(conn) = conn else {
            let msg = if leader.is_none() {
                format!("{topic} has no partition {partition}")
            } else {
                format!("No connection to the leader of partition {partition}")
            };
            let _ = out.send(ack_event(
                seq,
                partition,
                None,
                None,
                Some(msg),
                acks,
                at_ms,
            ));
            return;
        };
        tokio::spawn(async move {
            let sent = Instant::now();
            let req = ProduceRequest {
                transactional_id: NullableString(None),
                acks: Int16(acks),
                timeout_ms: Int32(timeout.as_millis().min(i32::MAX as u128) as i32),
                topic_data: vec![ProduceRequestTopicData {
                    name: String_(topic),
                    partition_data: vec![ProduceRequestPartitionData {
                        index: Int32(partition),
                        records: Records(vec![RecordBatch {
                            base_offset: 0,
                            partition_leader_epoch: 0,
                            last_offset_delta: 0,
                            first_timestamp: now,
                            max_timestamp: now,
                            producer_id: -1,
                            producer_epoch: -1,
                            base_sequence: -1,
                            records: ControlBatchOrRecords::Records(vec![record]),
                            compression,
                            is_transactional: false,
                            timestamp_type: RecordBatchTimestampType::CreateTime,
                        }]),
                    }],
                }],
            };
            let at = || started.elapsed().as_millis() as u64;
            if acks == 0 {
                // no answer comes with acks 0: the record is on the wire, that's all we learn
                let _ = tokio::time::timeout(Duration::from_millis(200), conn.request(req)).await;
                let _ = out.send(ack_event(
                    seq,
                    partition,
                    None,
                    Some(sent.elapsed().as_millis() as u64),
                    None,
                    acks,
                    at(),
                ));
                return;
            }
            let res = tokio::time::timeout(timeout, conn.request(req)).await;
            let ms = Some(sent.elapsed().as_millis() as u64);
            let ev = match res {
                Err(_) => ack_event(
                    seq,
                    partition,
                    None,
                    ms,
                    Some(format!("No answer within {} ms", timeout.as_millis())),
                    acks,
                    at(),
                ),
                Ok(Err(e)) => ack_event(seq, partition, None, ms, Some(e.to_string()), acks, at()),
                Ok(Ok(r)) => {
                    let p = r
                        .responses
                        .into_iter()
                        .flat_map(|t| t.partition_responses)
                        .next();
                    match p {
                        Some(p) => match p.error {
                            None => ack_event(
                                seq,
                                partition,
                                Some(p.base_offset.0),
                                ms,
                                None,
                                acks,
                                at(),
                            ),
                            Some(err) => ack_event(
                                seq,
                                partition,
                                None,
                                ms,
                                Some(produce_error(err)),
                                acks,
                                at(),
                            ),
                        },
                        None => ack_event(
                            seq,
                            partition,
                            None,
                            ms,
                            Some("The broker answered without the partition".into()),
                            acks,
                            at(),
                        ),
                    }
                }
            };
            let _ = out.send(ev);
        });
    }
}

enum Step {
    Fetched(Result<Vec<FetchResponsePartition>, String>),
    Command(Option<Cmd>),
}

/// One fetch per leader, all at once. Err when a leader could not be asked at all.
async fn fetch_all(
    jobs: Vec<FetchJob>,
    topic: String,
    timeout: Duration,
) -> Result<Vec<FetchResponsePartition>, String> {
    let calls = jobs.into_iter().map(|(id, conn, parts)| {
        let topic = topic.clone();
        async move {
            let conn = conn.ok_or_else(|| format!("No connection to broker {id}"))?;
            let req = FetchRequest {
                replica_id: NORMAL_CONSUMER,
                max_wait_ms: Int32(FETCH_WAIT_MS),
                min_bytes: Int32(1),
                max_bytes: Some(Int32(FETCH_BYTES)),
                isolation_level: Some(IsolationLevel::ReadCommitted),
                topics: vec![FetchRequestTopic {
                    topic: String_(topic),
                    partitions: parts
                        .iter()
                        .map(|(p, o)| FetchRequestPartition {
                            partition: Int32(*p),
                            fetch_offset: Int64(*o),
                            partition_max_bytes: Int32(PARTITION_BYTES),
                        })
                        .collect(),
                }],
            };
            let res = tokio::time::timeout(timeout, conn.request(req))
                .await
                .map_err(|_| format!("Broker {id} stopped answering"))?
                .map_err(|e| format!("Broker {id}: {e}"))?;
            Ok::<_, String>(
                res.responses
                    .into_iter()
                    .flat_map(|t| t.partitions)
                    .collect::<Vec<_>>(),
            )
        }
    });
    let mut all = Vec::new();
    for r in futures_util::future::join_all(calls).await {
        all.extend(r?);
    }
    Ok(all)
}
