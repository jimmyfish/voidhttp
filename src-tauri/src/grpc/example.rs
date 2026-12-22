//! Example messages: a JSON body for a message type, filled with placeholder values.

use prost_reflect::{FieldDescriptor, Kind, MessageDescriptor};
use serde_json::{json, Map, Value};

// ---------- example messages ----------

/// A message with every field filled with a plausible value, in proto JSON form.
/// Only the first field of each oneof is filled; nesting stops after a few levels.
pub(super) fn example(desc: &MessageDescriptor, depth: usize) -> Value {
    if let Some(v) = well_known_example(desc.full_name()) {
        return v;
    }
    let mut obj = Map::new();
    if depth > 4 {
        return Value::Object(obj);
    }
    let mut oneofs_seen = std::collections::HashSet::new();
    for field in desc.fields() {
        if let Some(o) = field.containing_oneof() {
            // proto3 optional fields sit in a synthetic oneof of their own
            if !o.is_synthetic() && !oneofs_seen.insert(o.full_name().to_string()) {
                continue;
            }
        }
        let value = if field.is_map() {
            let entry = match field.kind() {
                Kind::Message(m) => m,
                _ => continue,
            };
            let key = entry.map_entry_key_field();
            let val = entry.map_entry_value_field();
            let key_text = match key.kind() {
                Kind::String => "key".to_string(),
                Kind::Bool => "true".to_string(),
                _ => "0".to_string(),
            };
            let mut m = Map::new();
            m.insert(key_text, scalar_example(&val, depth));
            Value::Object(m)
        } else if field.is_list() {
            Value::Array(vec![scalar_example(&field, depth)])
        } else {
            scalar_example(&field, depth)
        };
        obj.insert(field.name().to_string(), value);
    }
    Value::Object(obj)
}

fn scalar_example(field: &FieldDescriptor, depth: usize) -> Value {
    match field.kind() {
        Kind::Double | Kind::Float => json!(0.0),
        Kind::Int32 | Kind::Sint32 | Kind::Sfixed32 | Kind::Uint32 | Kind::Fixed32 => json!(0),
        // proto JSON writes 64-bit integers as strings
        Kind::Int64 | Kind::Sint64 | Kind::Sfixed64 | Kind::Uint64 | Kind::Fixed64 => json!("0"),
        Kind::Bool => json!(false),
        Kind::String => json!(""),
        Kind::Bytes => json!(""),
        Kind::Enum(e) => {
            let v = e
                .values()
                .find(|v| v.number() != 0)
                .or_else(|| e.values().next());
            v.map(|v| json!(v.name())).unwrap_or(Value::Null)
        }
        Kind::Message(m) => example(&m, depth + 1),
    }
}

fn well_known_example(name: &str) -> Option<Value> {
    Some(match name {
        "google.protobuf.Timestamp" => json!("2026-01-01T00:00:00Z"),
        "google.protobuf.Duration" => json!("1s"),
        "google.protobuf.FieldMask" => json!(""),
        "google.protobuf.Struct" => json!({}),
        "google.protobuf.Value" => Value::Null,
        "google.protobuf.ListValue" => json!([]),
        "google.protobuf.Empty" => json!({}),
        "google.protobuf.Any" => json!({}),
        "google.protobuf.StringValue" | "google.protobuf.BytesValue" => json!(""),
        "google.protobuf.BoolValue" => json!(false),
        "google.protobuf.Int64Value" | "google.protobuf.UInt64Value" => json!("0"),
        "google.protobuf.Int32Value" | "google.protobuf.UInt32Value" => json!(0),
        "google.protobuf.DoubleValue" | "google.protobuf.FloatValue" => json!(0.0),
        _ => return None,
    })
}
