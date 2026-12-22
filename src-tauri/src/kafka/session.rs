//! The session: bootstrap, metadata, leaders, offsets and seeking.

use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
    time::Instant,
};

use rskafka::protocol::{
    error::Error as ApiError,
    messages::{
        IsolationLevel, ListOffsetsRequest, ListOffsetsRequestPartition, ListOffsetsRequestTopic,
        MetadataRequest, MetadataResponse, NORMAL_CONSUMER,
    },
    primitives::{Boolean, Int32, Int64, String_},
};

use super::{
    conn::{open, Conn, Failure, Opts},
    types::{Broker, Cluster, PartitionInfo, Seek},
};

// ---------- the session ----------

pub(super) struct Leader {
    pub(super) partition: i32,
    pub(super) leader: i32,
}

pub(super) struct Session {
    pub(super) opts: Arc<Opts>,
    pub(super) bootstraps: Vec<(String, u16)>,
    /// the connection metadata comes from, and its host:port
    meta: (Conn, String),
    pub(super) brokers: HashMap<i32, (String, u16)>,
    pub(super) conns: HashMap<i32, Conn>,
    pub(super) topic: String,
    pub(super) leaders: Vec<Leader>,
    /// where the next fetch of each partition starts; a partition not here is not read
    pub(super) positions: BTreeMap<i32, i64>,
    pub(super) paused: bool,
    /// produce without a key and without a partition: round robin
    pub(super) rr: usize,
    pub(super) started: Instant,
}

impl Session {
    pub(super) async fn start(
        opts: Arc<Opts>,
        bootstraps: Vec<(String, u16)>,
        topic: String,
        from: Seek,
    ) -> Result<(Self, Cluster), Failure> {
        let meta = Self::bootstrap(&opts, &bootstraps).await?;
        let mut s = Self {
            opts,
            bootstraps,
            meta,
            brokers: HashMap::new(),
            conns: HashMap::new(),
            topic,
            leaders: Vec::new(),
            positions: BTreeMap::new(),
            paused: false,
            rr: 0,
            started: Instant::now(),
        };
        let cluster = s.refresh().await?;
        s.seek(&from, &cluster)
            .await
            .map_err(|e| Failure::new("topic", None, e, None))?;
        s.started = Instant::now();
        Ok((s, cluster))
    }

    /// The first bootstrap broker that answers. Every failure is kept for the message.
    pub(super) async fn bootstrap(
        opts: &Opts,
        bootstraps: &[(String, u16)],
    ) -> Result<(Conn, String), Failure> {
        let mut last: Option<Failure> = None;
        for (host, port) in bootstraps {
            match open(opts, host, *port).await {
                Ok(c) => return Ok((c, format!("{host}:{port}"))),
                // a refused login won't get better on the next broker
                Err(f) if f.stage == "sasl" => return Err(f),
                Err(f) => last = Some(f),
            }
        }
        Err(last.unwrap_or_else(|| Failure::new("connect", None, "No broker to connect to", None)))
    }

    /// Metadata for every topic: no topic is named, so none is ever created on the way.
    async fn metadata(&mut self) -> Result<MetadataResponse, Failure> {
        let req = MetadataRequest {
            topics: None,
            allow_auto_topic_creation: None,
        };
        if let Ok(Ok(r)) = tokio::time::timeout(self.opts.timeout, self.meta.0.request(req)).await {
            return Ok(r);
        }
        // the metadata broker went away: any bootstrap broker will do
        self.meta = Self::bootstrap(&self.opts, &self.bootstraps).await?;
        let req = MetadataRequest {
            topics: None,
            allow_auto_topic_creation: None,
        };
        tokio::time::timeout(self.opts.timeout, self.meta.0.request(req))
            .await
            .map_err(|_| {
                Failure::new(
                    "connect",
                    Some(self.meta.1.clone()),
                    "Timed out waiting for metadata",
                    None,
                )
            })?
            .map_err(|e| Failure::new("connect", Some(self.meta.1.clone()), e.to_string(), None))
    }

    /// Metadata, a connection to every leader of the topic, and each partition's offsets.
    pub(super) async fn refresh(&mut self) -> Result<Cluster, Failure> {
        let md = self.metadata().await?;
        self.brokers = md
            .brokers
            .iter()
            .map(|b| (b.node_id.0, (b.host.0.clone(), b.port.0 as u16)))
            .collect();
        let mut topics: Vec<String> = md
            .topics
            .iter()
            .filter(|t| {
                !matches!(t.is_internal, Some(Boolean(true))) && !t.name.0.starts_with("__")
            })
            .map(|t| t.name.0.clone())
            .collect();
        topics.sort();
        let Some(t) = md.topics.iter().find(|t| t.name.0 == self.topic) else {
            let mut f = Failure::new(
                "topic",
                None,
                format!("Topic {} doesn't exist on this cluster", self.topic),
                Some("Check the topic name. voidHTTP never creates topics.".into()),
            );
            f.topics = topics;
            return Err(f);
        };
        if let Some(e) = &t.error {
            let hint = match e {
                ApiError::TopicAuthorizationFailed => {
                    Some(format!("This user may not read {}.", self.topic))
                }
                ApiError::UnknownTopicOrPartition => {
                    Some("Check the topic name. voidHTTP never creates topics.".into())
                }
                _ => None,
            };
            let mut f = Failure::new("topic", None, format!("{}: {e}", self.topic), hint);
            f.topics = topics;
            return Err(f);
        }

        let mut parts: Vec<PartitionInfo> = t
            .partitions
            .iter()
            .map(|p| PartitionInfo {
                partition: p.partition_index.0,
                leader: p.leader_id.0,
                replicas: p
                    .replica_nodes
                    .0
                    .clone()
                    .unwrap_or_default()
                    .into_iter()
                    .map(|x| x.0)
                    .collect(),
                isr: p
                    .isr_nodes
                    .0
                    .clone()
                    .unwrap_or_default()
                    .into_iter()
                    .map(|x| x.0)
                    .collect(),
                earliest: None,
                latest: None,
                error: p.error.as_ref().map(|e| e.to_string()),
            })
            .collect();
        parts.sort_by_key(|p| p.partition);
        self.leaders = parts
            .iter()
            .filter(|p| p.leader >= 0)
            .map(|p| Leader {
                partition: p.partition,
                leader: p.leader,
            })
            .collect();

        // a connection to every leader now, so an unreachable advertised address shows up front
        let mut ids: Vec<i32> = self.leaders.iter().map(|l| l.leader).collect();
        ids.sort();
        ids.dedup();
        let missing: Vec<(i32, String, u16)> = ids
            .into_iter()
            .filter(|id| !self.conns.contains_key(id))
            .map(|id| {
                self.brokers
                    .get(&id)
                    .cloned()
                    .map(|(h, p)| (id, h, p))
                    .ok_or_else(|| {
                        Failure::new(
                            "broker",
                            None,
                            format!("Broker {id} is not in the metadata"),
                            None,
                        )
                    })
            })
            .collect::<Result<_, _>>()?;
        let opened = futures_util::future::try_join_all(missing.into_iter().map(
            |(id, host, port)| {
                let opts = self.opts.clone();
                async move { open_broker(&opts, id, &host, port).await.map(|c| (id, c)) }
            },
        ))
        .await?;
        for (id, c) in opened {
            self.conns.insert(id, c);
        }

        let part_ids: Vec<i32> = parts.iter().map(|p| p.partition).collect();
        let ((earliest, bad_lo), (latest, bad_hi)) = tokio::join!(
            self.offsets_on(-2, &part_ids),
            self.offsets_on(-1, &part_ids),
        );
        for leader in bad_lo.into_iter().chain(bad_hi) {
            self.conns.remove(&leader);
        }
        for p in &mut parts {
            p.earliest = earliest.get(&p.partition).copied();
            p.latest = latest.get(&p.partition).copied();
        }

        let mut brokers: Vec<Broker> = md
            .brokers
            .iter()
            .map(|b| Broker {
                id: b.node_id.0,
                host: b.host.0.clone(),
                port: b.port.0,
                rack: b.rack.as_ref().and_then(|r| r.0.clone()),
            })
            .collect();
        brokers.sort_by_key(|b| b.id);
        Ok(Cluster {
            cluster_id: md.cluster_id.and_then(|c| c.0),
            controller_id: md.controller_id.map(|c| c.0).filter(|c| *c >= 0),
            brokers,
            topic: self.topic.clone(),
            partitions: parts,
            topics,
            bootstrap: self.meta.1.clone(),
            sasl: self.opts.sasl_label(),
            tls: self.opts.tls,
        })
    }

    /// ListOffsets for the given partitions: -2 earliest, -1 latest, else the first offset at or after that time.
    /// A partition whose leader can't answer is left out.
    pub(super) async fn offsets(&mut self, at: i64, partitions: &[i32]) -> HashMap<i32, i64> {
        let mut needed: Vec<i32> = self
            .leaders
            .iter()
            .filter(|l| partitions.contains(&l.partition))
            .map(|l| l.leader)
            .collect();
        needed.sort();
        needed.dedup();
        let missing: Vec<(i32, String, u16)> = needed
            .into_iter()
            .filter(|id| !self.conns.contains_key(id))
            .filter_map(|id| self.brokers.get(&id).cloned().map(|(h, p)| (id, h, p)))
            .collect();
        if !missing.is_empty() {
            let results = futures_util::future::join_all(missing.into_iter().map(
                |(id, host, port)| {
                    let opts = self.opts.clone();
                    async move { (id, open_broker(&opts, id, &host, port).await) }
                },
            ))
            .await;
            for (id, res) in results {
                if let Ok(c) = res {
                    self.conns.insert(id, c);
                }
            }
        }
        let (out, failed) = self.offsets_on(at, partitions).await;
        for leader in failed {
            self.conns.remove(&leader);
        }
        out
    }

    /// Queries ListOffsets in parallel across all leaders that currently have an open connection.
    async fn offsets_on(&self, at: i64, partitions: &[i32]) -> (HashMap<i32, i64>, Vec<i32>) {
        let mut by_leader: HashMap<i32, Vec<i32>> = HashMap::new();
        for l in &self.leaders {
            if partitions.contains(&l.partition) {
                by_leader.entry(l.leader).or_default().push(l.partition);
            }
        }
        let calls = by_leader.into_iter().filter_map(|(leader, parts)| {
            let conn = self.conns.get(&leader)?.clone();
            let topic = self.topic.clone();
            let timeout = self.opts.timeout;
            Some(async move {
                let req = ListOffsetsRequest {
                    replica_id: NORMAL_CONSUMER,
                    isolation_level: Some(IsolationLevel::ReadCommitted),
                    topics: vec![ListOffsetsRequestTopic {
                        name: String_(topic),
                        partitions: parts
                            .iter()
                            .map(|p| ListOffsetsRequestPartition {
                                partition_index: Int32(*p),
                                timestamp: Int64(at),
                                max_num_offsets: Some(Int32(1)),
                            })
                            .collect(),
                    }],
                };
                match tokio::time::timeout(timeout, conn.request(req)).await {
                    Ok(Ok(res)) => Ok((leader, res)),
                    _ => Err(leader),
                }
            })
        });
        let mut out = HashMap::new();
        let mut failed = Vec::new();
        for res in futures_util::future::join_all(calls).await {
            match res {
                Ok((_, r)) => {
                    for t in r.topics {
                        for p in t.partitions {
                            if p.error_code.is_some() {
                                continue;
                            }
                            let offset = p.offset.map(|o| o.0).or_else(|| {
                                p.old_style_offsets
                                    .and_then(|a| a.0)
                                    .and_then(|v| v.first().map(|o| o.0))
                            });
                            if let Some(o) = offset {
                                out.insert(p.partition_index.0, o);
                            }
                        }
                    }
                }
                Err(leader) => failed.push(leader),
            }
        }
        (out, failed)
    }

    /// Sets where each partition is read from.
    pub(super) async fn seek(&mut self, from: &Seek, cluster: &Cluster) -> Result<(), String> {
        let all: Vec<i32> = cluster.partitions.iter().map(|p| p.partition).collect();
        let earliest: HashMap<i32, i64> = cluster
            .partitions
            .iter()
            .filter_map(|p| Some((p.partition, p.earliest?)))
            .collect();
        let latest: HashMap<i32, i64> = cluster
            .partitions
            .iter()
            .filter_map(|p| Some((p.partition, p.latest?)))
            .collect();
        self.positions.clear();
        match from {
            Seek::Latest => self.positions.extend(latest),
            Seek::Earliest => self.positions.extend(earliest),
            Seek::Last { n } => {
                for (p, l) in &latest {
                    let lo = earliest.get(p).copied().unwrap_or(0);
                    self.positions.insert(*p, (l - n.max(&0)).max(lo));
                }
            }
            Seek::Time { ms } => {
                let found = self.offsets(*ms, &all).await;
                for p in &all {
                    // -1: nothing at or after that time, so start at the end
                    match found.get(p) {
                        Some(o) if *o >= 0 => {
                            self.positions.insert(*p, *o);
                        }
                        _ => {
                            if let Some(l) = latest.get(p) {
                                self.positions.insert(*p, *l);
                            }
                        }
                    }
                }
            }
            Seek::Offset { partition, offset } => {
                if !all.contains(partition) {
                    return Err(format!("{} has no partition {partition}", self.topic));
                }
                let lo = earliest.get(partition).copied().unwrap_or(0);
                let hi = latest.get(partition).copied().unwrap_or(*offset);
                self.positions
                    .insert(*partition, (*offset).clamp(lo, hi.max(lo)));
            }
        }
        Ok(())
    }

    pub(super) fn at_ms(&self) -> u64 {
        self.started.elapsed().as_millis() as u64
    }
}

/// Connects to an advertised broker, turning connect failures into advertised-listener hints.
async fn open_broker(opts: &Opts, id: i32, host: &str, port: u16) -> Result<Conn, Failure> {
    open(opts, host, port).await.map_err(|mut f| {
        if f.stage == "connect" {
            // the cluster answered, so this is the address the broker advertises
            f.stage = "broker";
            f.broker = Some(format!("{id} · {host}:{port}"));
            let why = "Kafka clients talk to each broker at the address it advertises, not the one you typed.";
            let fix = if host.contains('.') {
                format!("Broker {id} advertises {host}:{port}. Connect over the VPN, or add its domain to Settings › Network › Always use system DNS for.")
            } else {
                format!("Broker {id} advertises {host}:{port}, likely a Docker container name. Set the broker's advertised listener to an address this computer reaches, such as localhost:9092.")
            };
            f.hint = Some(format!("{why} {fix}"));
        }
        f
    })
}
