//! What crosses the IPC boundary: targets, schemas and invoke requests in, call events out.

use serde::{Deserialize, Serialize};

use crate::http::Kv;

// ---------- wire types (camelCase to the webview) ----------

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    /// host:port, optionally with http:// or https:// (which then decides TLS)
    pub address: String,
    pub tls: bool,
    #[serde(default)]
    pub insecure: bool,
    #[serde(default)]
    pub metadata: Vec<Kv>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "source"
)]
pub enum SchemaSource {
    Reflection,
    Protos {
        files: Vec<String>,
        #[serde(default)]
        import_paths: Vec<String>,
    },
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaInfo {
    pub services: Vec<ServiceInfo>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceInfo {
    pub name: String,
    pub methods: Vec<MethodInfo>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MethodInfo {
    pub name: String,
    pub stream: &'static str,
    pub input_type: String,
    pub output_type: String,
    /// every field of the input with a sample value, as pretty JSON
    pub example: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvokeRequest {
    /// client id, used to send further messages, end sending, and cancel
    pub id: String,
    pub target: Target,
    pub schema: SchemaSource,
    /// full service name, e.g. customer.v1.CustomerService
    pub service: String,
    pub method: String,
    /// the request message for unary and server-streaming calls; ignored when the client streams
    pub message: String,
    /// deadline for unary calls; streams run until ended or cancelled
    pub timeout_ms: u64,
}

#[derive(Debug, Serialize, Clone)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "type"
)]
pub enum GrpcEvent {
    /// the server's response headers
    Headers { metadata: Vec<Kv> },
    Message {
        /// "in" from the server, "out" to it
        dir: &'static str,
        json: String,
        size: usize,
        at_ms: u64,
    },
    End {
        code: i32,
        status: String,
        message: String,
        /// google.rpc.Status details, decoded when the types are known
        details: Option<String>,
        trailers: Vec<Kv>,
        elapsed_ms: u64,
    },
    /// where the time went, once per call before its End: up to the response headers for a
    /// stream, the whole exchange for a unary call
    Timing { timing: crate::timing::Timing },
}
