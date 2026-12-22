//! Where the schema comes from: .proto files or server reflection, cached per target.

use std::{
    collections::{HashMap, VecDeque},
    path::PathBuf,
    time::UNIX_EPOCH,
};

use prost::Message as _;
use prost_reflect::DescriptorPool;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tonic::{transport::Channel, Status};

use crate::http::Kv;

use super::{
    call::{apply_metadata, code_name},
    conn::{connect, parse_address},
    example::example,
    types::{MethodInfo, SchemaInfo, SchemaSource, ServiceInfo, Target},
    GrpcState, MAX_MESSAGE,
};

const MAX_POOLS: usize = 64;

#[derive(Default)]
pub(super) struct PoolCache {
    entries: HashMap<String, DescriptorPool>,
    order: VecDeque<String>,
}

impl PoolCache {
    pub(super) fn get(&self, key: &str) -> Option<DescriptorPool> {
        self.entries.get(key).cloned()
    }

    pub(super) fn insert(&mut self, key: String, pool: DescriptorPool) {
        if self.entries.contains_key(&key) {
            self.order.retain(|k| k != &key);
        } else {
            while self.entries.len() >= MAX_POOLS {
                if let Some(oldest) = self.order.pop_front() {
                    self.entries.remove(&oldest);
                } else {
                    self.entries.clear();
                    break;
                }
            }
        }
        self.order.push_back(key.clone());
        self.entries.insert(key, pool);
    }
}

// ---------- schema ----------

pub(super) fn pool_key(target: &Target, schema: &SchemaSource) -> String {
    match schema {
        SchemaSource::Reflection => {
            let (authority, tls) = parse_address(&target.address, target.tls).unwrap_or_default();
            format!("reflection|{tls}|{authority}")
        }
        SchemaSource::Protos {
            files,
            import_paths,
        } => {
            let stamped: Vec<String> = files
                .iter()
                .map(|f| {
                    let expanded = crate::util::expand(f);
                    let mtime = std::fs::metadata(&expanded)
                        .and_then(|m| m.modified())
                        .ok()
                        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                        .map(|d| d.as_nanos())
                        .unwrap_or(0);
                    format!("{f}@{mtime}")
                })
                .collect();
            format!("protos|{}|{}", stamped.join(","), import_paths.join(","))
        }
    }
}

pub(super) async fn cached_pool(
    state: &GrpcState,
    target: &Target,
    schema: &SchemaSource,
) -> Result<DescriptorPool, String> {
    let key = pool_key(target, schema);
    if let Some(pool) = state.pools.lock().map_err(|e| e.to_string())?.get(&key) {
        return Ok(pool);
    }
    let pool = load_pool(target, schema).await?;
    state
        .pools
        .lock()
        .map_err(|e| e.to_string())?
        .insert(key, pool.clone());
    Ok(pool)
}

pub(super) async fn load_pool(
    target: &Target,
    schema: &SchemaSource,
) -> Result<DescriptorPool, String> {
    match schema {
        SchemaSource::Reflection => reflect(target).await,
        SchemaSource::Protos {
            files,
            import_paths,
        } => {
            let files = files.clone();
            let imports = import_paths.clone();
            tokio::task::spawn_blocking(move || compile_protos(&files, &imports))
                .await
                .map_err(|e| e.to_string())?
        }
    }
}

/// Compiles .proto files with protox. A file outside every import path brings its own folder in.
pub(super) fn compile_protos(
    files: &[String],
    import_paths: &[String],
) -> Result<DescriptorPool, String> {
    if files.is_empty() {
        return Err("Add at least one .proto file".into());
    }
    let files: Vec<PathBuf> = files.iter().map(|f| crate::util::expand(f)).collect();
    let mut includes: Vec<PathBuf> = import_paths
        .iter()
        .map(|p| crate::util::expand(p))
        .collect();
    for p in &files {
        if !includes.iter().any(|inc| p.starts_with(inc)) {
            if let Some(parent) = p.parent() {
                includes.push(parent.to_path_buf());
            }
        }
    }
    let mut compiler = protox::Compiler::new(&includes).map_err(|e| e.to_string())?;
    compiler.include_imports(true);
    compiler.open_files(&files).map_err(|e| e.to_string())?;
    Ok(compiler.descriptor_pool())
}

/// Server reflection: v1 first, then v1alpha, which many servers still only offer.
pub(super) async fn reflect(target: &Target) -> Result<DescriptorPool, String> {
    let channel = connect(target, None).await?;
    match reflect_v1(channel.clone(), &target.metadata).await {
        Ok(pool) => Ok(pool),
        Err(ReflectError::Unimplemented(_)) => reflect_v1alpha(channel, &target.metadata)
            .await
            .map_err(|e| e.to_string()),
        Err(e) => Err(e.to_string()),
    }
}

enum ReflectError {
    Unimplemented(String),
    Other(String),
}

impl std::fmt::Display for ReflectError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ReflectError::Unimplemented(m) | ReflectError::Other(m) => f.write_str(m),
        }
    }
}

impl From<Status> for ReflectError {
    fn from(s: Status) -> Self {
        let msg = format!(
            "{} {}: {}",
            s.code() as i32,
            code_name(s.code() as i32),
            s.message()
        );
        if s.code() == tonic::Code::Unimplemented {
            ReflectError::Unimplemented(msg)
        } else {
            ReflectError::Other(msg)
        }
    }
}

/// The same walk for both reflection versions: list services, fetch the file of each,
/// then every file those import that the server did not send along.
macro_rules! reflect_impl {
    ($name:ident, $pb:path) => {
        async fn $name(channel: Channel, metadata: &[Kv]) -> Result<DescriptorPool, ReflectError> {
            use pb::server_reflection_client::ServerReflectionClient;
            use pb::server_reflection_request::MessageRequest;
            use pb::server_reflection_response::MessageResponse;
            use $pb as pb;

            let mut client =
                ServerReflectionClient::new(channel).max_decoding_message_size(MAX_MESSAGE);
            let (tx, rx) = mpsc::channel::<pb::ServerReflectionRequest>(16);
            let mut req = tonic::Request::new(ReceiverStream::new(rx));
            apply_metadata(req.metadata_mut(), metadata).map_err(ReflectError::Other)?;
            let ask = |m: MessageRequest| pb::ServerReflectionRequest {
                host: String::new(),
                message_request: Some(m),
            };
            tx.send(ask(MessageRequest::ListServices(String::new())))
                .await
                .map_err(|_| ReflectError::Other("reflection stream closed".into()))?;
            let mut stream = client.server_reflection_info(req).await?.into_inner();

            let next =
                |m: Option<pb::ServerReflectionResponse>| -> Result<MessageResponse, ReflectError> {
                    match m.and_then(|r| r.message_response) {
                        Some(MessageResponse::ErrorResponse(e)) => {
                            Err(ReflectError::Other(format!(
                                "{} {}: {}",
                                e.error_code,
                                code_name(e.error_code),
                                e.error_message
                            )))
                        }
                        Some(r) => Ok(r),
                        None => Err(ReflectError::Other(
                            "the server closed reflection early".into(),
                        )),
                    }
                };

            let services = match next(stream.message().await?)? {
                MessageResponse::ListServicesResponse(l) => {
                    l.service.into_iter().map(|s| s.name).collect::<Vec<_>>()
                }
                _ => return Err(ReflectError::Other("unexpected reflection reply".into())),
            };

            let mut files: HashMap<String, prost_types::FileDescriptorProto> = HashMap::new();
            let take =
                |protos: Vec<Vec<u8>>,
                 files: &mut HashMap<String, prost_types::FileDescriptorProto>| {
                    for bytes in protos {
                        if let Ok(fd) = prost_types::FileDescriptorProto::decode(bytes.as_slice()) {
                            files.entry(fd.name().to_string()).or_insert(fd);
                        }
                    }
                };
            for svc in services
                .iter()
                .filter(|s| !s.starts_with("grpc.reflection."))
            {
                tx.send(ask(MessageRequest::FileContainingSymbol(svc.clone())))
                    .await
                    .map_err(|_| ReflectError::Other("reflection stream closed".into()))?;
                match next(stream.message().await?) {
                    Ok(MessageResponse::FileDescriptorResponse(r)) => {
                        take(r.file_descriptor_proto, &mut files)
                    }
                    Ok(_) => {}
                    // one broken service should not hide the others
                    Err(_) => {}
                }
            }
            // imports the server did not send along: ask by file name, else use protox's google/protobuf copies
            loop {
                let missing: Vec<String> = files
                    .values()
                    .flat_map(|f| f.dependency.iter().cloned())
                    .filter(|d| !files.contains_key(d))
                    .collect::<std::collections::BTreeSet<_>>()
                    .into_iter()
                    .collect();
                if missing.is_empty() {
                    break;
                }
                for name in missing {
                    tx.send(ask(MessageRequest::FileByFilename(name.clone())))
                        .await
                        .map_err(|_| ReflectError::Other("reflection stream closed".into()))?;
                    let got = match next(stream.message().await?) {
                        Ok(MessageResponse::FileDescriptorResponse(r)) => {
                            take(r.file_descriptor_proto, &mut files);
                            files.contains_key(&name)
                        }
                        _ => false,
                    };
                    if !got {
                        let google = protox::file::FileResolver::open_file(
                            &protox::file::GoogleFileResolver::new(),
                            &name,
                        )
                        .map_err(|_| {
                            ReflectError::Other(format!(
                                "the server did not send {name}, which its schema imports"
                            ))
                        })?;
                        files.insert(name.clone(), google.file_descriptor_proto().clone());
                    }
                }
            }
            drop(tx);

            let mut pool = DescriptorPool::new();
            pool.add_file_descriptor_protos(files.into_values())
                .map_err(|e| {
                    ReflectError::Other(format!("the server's schema is not valid: {e}"))
                })?;
            Ok(pool)
        }
    };
}

reflect_impl!(reflect_v1, tonic_reflection::pb::v1);
reflect_impl!(reflect_v1alpha, tonic_reflection::pb::v1alpha);

pub(super) fn describe(pool: &DescriptorPool) -> SchemaInfo {
    let mut services: Vec<ServiceInfo> = pool
        .services()
        .filter(|s| !s.full_name().starts_with("grpc.reflection."))
        .map(|s| ServiceInfo {
            name: s.full_name().to_string(),
            methods: s
                .methods()
                .map(|m| MethodInfo {
                    name: m.name().to_string(),
                    stream: match (m.is_client_streaming(), m.is_server_streaming()) {
                        (false, false) => "unary",
                        (false, true) => "server",
                        (true, false) => "client",
                        (true, true) => "bidi",
                    },
                    input_type: m.input().full_name().to_string(),
                    output_type: m.output().full_name().to_string(),
                    example: serde_json::to_string_pretty(&example(&m.input(), 0))
                        .unwrap_or_else(|_| "{}".into()),
                })
                .collect(),
        })
        .collect();
    services.sort_by(|a, b| a.name.cmp(&b.name));
    SchemaInfo { services }
}
