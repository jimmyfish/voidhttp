//! Error details: the google.rpc.Status in grpc-status-details-bin, decoded to JSON.

use base64::Engine;
use prost::Message as _;
use prost_reflect::{DescriptorPool, DynamicMessage};
use serde_json::{Map, Value};

use super::call::to_json;

// ---------- error details (grpc-status-details-bin) ----------

#[derive(Clone, PartialEq, prost::Message)]
pub(super) struct RpcStatus {
    #[prost(int32, tag = "1")]
    pub(super) code: i32,
    #[prost(string, tag = "2")]
    pub(super) message: String,
    #[prost(message, repeated, tag = "3")]
    pub(super) details: Vec<prost_types::Any>,
}

/// The standard error payloads, so ErrorInfo, BadRequest and friends read as JSON
/// even when the server's schema does not include them.
const ERROR_DETAILS_PROTO: &str = include_str!("error_details.proto");

pub(super) fn error_details_pool() -> Option<DescriptorPool> {
    use std::sync::OnceLock;
    static POOL: OnceLock<Option<DescriptorPool>> = OnceLock::new();
    POOL.get_or_init(|| {
        let mut resolver = protox::file::ChainFileResolver::new();
        resolver.add(EmbeddedFile {
            name: "google/rpc/error_details.proto",
            source: ERROR_DETAILS_PROTO,
        });
        resolver.add(protox::file::GoogleFileResolver::new());
        let mut compiler = protox::Compiler::with_file_resolver(resolver);
        compiler.include_imports(true);
        compiler.open_file("google/rpc/error_details.proto").ok()?;
        Some(compiler.descriptor_pool())
    })
    .clone()
}

struct EmbeddedFile {
    pub(super) name: &'static str,
    pub(super) source: &'static str,
}

impl protox::file::FileResolver for EmbeddedFile {
    fn open_file(&self, name: &str) -> Result<protox::file::File, protox::Error> {
        if name == self.name {
            protox::file::File::from_source(name, self.source)
        } else {
            Err(protox::Error::file_not_found(name))
        }
    }
}

pub(super) fn decode_details(bytes: &[u8], pool: &DescriptorPool) -> Option<String> {
    if bytes.is_empty() {
        return None;
    }
    let status = RpcStatus::decode(bytes).ok()?;
    if status.details.is_empty() {
        return None;
    }
    let fallback = error_details_pool();
    let list: Vec<Value> = status
        .details
        .iter()
        .map(|any| {
            let name = any.type_url.rsplit('/').next().unwrap_or("");
            let desc = pool
                .get_message_by_name(name)
                .or_else(|| fallback.as_ref().and_then(|p| p.get_message_by_name(name)));
            let decoded = desc
                .and_then(|d| DynamicMessage::decode(d, any.value.as_slice()).ok())
                .and_then(|m| serde_json::from_str::<Value>(&to_json(&m)).ok());
            let mut obj = Map::new();
            obj.insert("@type".into(), Value::String(any.type_url.clone()));
            match decoded {
                Some(Value::Object(fields)) => obj.extend(fields),
                _ => {
                    obj.insert(
                        "value".into(),
                        Value::String(base64::engine::general_purpose::STANDARD.encode(&any.value)),
                    );
                }
            }
            Value::Object(obj)
        })
        .collect();
    serde_json::to_string(&list).ok()
}
