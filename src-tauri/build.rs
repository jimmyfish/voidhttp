use std::path::PathBuf;
use std::{env, fs};

fn main() {
    tauri_build::build();
    compress_fake();
}

/// Stores faker (src/script/fake.js, ~450 KB of JS) brotli-compressed in OUT_DIR; script.rs embeds
/// the result and decodes it the first time a script asks for faker.
/// tauri_build already prints its own rerun-if-changed lines (tauri.conf.json, capabilities, icons…),
/// so adding ours here does not stop Tauri's own rebuild triggers.
fn compress_fake() {
    const SRC: &str = "src/script/fake.js";
    println!("cargo:rerun-if-changed={SRC}");
    let js = fs::read(SRC).unwrap_or_else(|e| panic!("read {SRC}: {e}"));
    let params = brotli::enc::BrotliEncoderParams {
        quality: 11,
        lgwin: 22,
        size_hint: js.len(),
        ..Default::default()
    };
    let mut out = Vec::new();
    brotli::BrotliCompress(&mut js.as_slice(), &mut out, &params)
        .unwrap_or_else(|e| panic!("compress {SRC}: {e}"));
    let dest = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR")).join("fake.js.br");
    fs::write(&dest, out).unwrap_or_else(|e| panic!("write {}: {e}", dest.display()));
}
