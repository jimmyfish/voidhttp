//! Pre-request and post-response scripts: Postman-style JavaScript run in QuickJS.
//!
//! Each run gets a fresh runtime with a memory cap, a stack cap and a deadline. The sandbox has no
//! network, file system or Tauri access: the script sees the request, the response and the variables
//! passed in as JSON, and hands back test results, console lines, variable changes and (before the send)
//! a changed request. The `pm` API lives in `script/prelude.js`; the app applies what comes back.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};

use rquickjs::context::EvalOptions;
use rquickjs::{Context, Ctx, Function, Runtime, Value};

const PRELUDE: &str = include_str!("script/prelude.js");
/// faker (English) for {{$random…}}, built by scripts/build-fake.mjs; evaluated only when a script first asks for one.
/// Stored brotli-compressed (build.rs writes it to OUT_DIR) and decoded by `fake()` on that first use.
const FAKE_BR: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/fake.js.br"));
const MEMORY_LIMIT: usize = 64 << 20;
const STACK_LIMIT: usize = 1 << 20;
const TIMEOUT: Duration = Duration::from_secs(10);

/// The faker source, decoded from `FAKE_BR` once, the first time any script needs it; never at startup.
fn fake() -> &'static str {
    static FAKE: OnceLock<String> = OnceLock::new();
    FAKE.get_or_init(|| {
        let mut js = String::new();
        std::io::Read::read_to_string(
            &mut brotli_decompressor::Decompressor::new(FAKE_BR, 64 << 10),
            &mut js,
        )
        .expect("fake.js.br is made by build.rs and must decode to UTF-8 JavaScript");
        js
    })
}

/// Runs one script. `input` is what the prelude reads (phase, request, response, variables);
/// the result is the prelude's `__finish()` JSON, with `error` set when the script threw.
#[tauri::command]
pub async fn run_script(
    code: String,
    input: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let input = input.to_string();
    tauri::async_runtime::spawn_blocking(move || run(&code, &input, TIMEOUT))
        .await
        .map_err(|e| format!("The script stopped unexpectedly: {e}"))?
}

#[derive(Debug, serde::Serialize)]
pub struct SyntaxError {
    pub message: String,
    pub line: Option<u32>,
}

/// Whether a script parses, without running it: its first syntax error (`message`, `line`), or null.
/// The editor asks while the user types, so a mistake shows before Send.
#[tauri::command]
pub async fn check_script(code: String) -> Option<SyntaxError> {
    tauri::async_runtime::spawn_blocking(move || check(&code))
        .await
        .ok()
        .flatten()
}

pub fn check(code: &str) -> Option<SyntaxError> {
    // a NUL in the text: QuickJS reads C strings, and nothing it could say would help
    let src = std::ffi::CString::new(code).ok()?;
    let rt = Runtime::new().ok()?;
    rt.set_memory_limit(MEMORY_LIMIT);
    rt.set_max_stack_size(STACK_LIMIT);
    let ctx = Context::full(&rt).ok()?;
    ctx.with(|ctx| {
        // compiled as the run compiles it (global, sloppy mode, named "script"), but never run
        let flags =
            (rquickjs::qjs::JS_EVAL_TYPE_GLOBAL | rquickjs::qjs::JS_EVAL_FLAG_COMPILE_ONLY) as i32;
        // SAFETY: `src` is NUL-terminated and outlives the call; the returned value is owned and freed on drop
        let compiled = unsafe {
            let v = rquickjs::qjs::JS_Eval(
                ctx.as_raw().as_ptr(),
                src.as_ptr(),
                code.len() as _,
                c"script".as_ptr(),
                flags,
            );
            Value::from_raw(ctx.clone(), v)
        };
        if !compiled.is_exception() {
            return None;
        }
        let err = ctx.catch();
        let obj = err.as_object()?;
        let message: String = obj.get("message").unwrap_or_default();
        let stack: String = obj.get("stack").unwrap_or_default();
        let line = stack.split("script:").nth(1).and_then(|s| {
            s.split(|c: char| !c.is_ascii_digit())
                .next()?
                .parse::<u32>()
                .ok()
        });
        Some(SyntaxError { message, line })
    })
}

fn opts(filename: &str) -> EvalOptions {
    let mut o = EvalOptions::default();
    // Postman scripts are sloppy-mode code: `x = 1` without a declaration must work
    o.strict = false;
    o.filename = Some(filename.into());
    o
}

/// What a thrown value says, through the prelude's `__fail` so the output carries it.
fn fail<'js>(ctx: &Ctx<'js>, err: Value<'js>, message: Option<&str>) -> rquickjs::Result<()> {
    let f: Function = ctx.globals().get("__fail")?;
    f.call((err, message))
}

pub fn run(code: &str, input: &str, timeout: Duration) -> Result<serde_json::Value, String> {
    let rt = Runtime::new().map_err(|e| e.to_string())?;
    rt.set_memory_limit(MEMORY_LIMIT);
    rt.set_max_stack_size(STACK_LIMIT);
    let deadline = Instant::now() + timeout;
    // the handler stops the script once the deadline passes; disarmed so the prelude can still report
    let armed = Arc::new(AtomicBool::new(true));
    let watch = armed.clone();
    rt.set_interrupt_handler(Some(Box::new(move || {
        watch.load(Ordering::Relaxed) && Instant::now() > deadline
    })));
    let ctx = Context::full(&rt).map_err(|e| e.to_string())?;
    let secs = timeout.as_secs();
    let stopped = || format!("The script ran longer than {secs} s and was stopped");
    // reporting runs JS too: past the deadline the handler would stop it at once, so it is disarmed
    // for the report only, and armed again so nothing after it (promise jobs) escapes the limit
    let report = |ctx: &Ctx<'_>, over: bool| -> Result<(), String> {
        let err = ctx.catch();
        armed.store(false, Ordering::Relaxed);
        let msg = over.then(stopped);
        let r = fail(ctx, err, msg.as_deref()).map_err(|e| e.to_string());
        armed.store(true, Ordering::Relaxed);
        r
    };

    ctx.with(|ctx| -> Result<(), String> {
        ctx.globals()
            .set("__input", input)
            .map_err(|e| e.to_string())?;
        // the prelude calls this once, on the first {{$random…}}: most scripts never pay for faker
        let load_fake = Function::new(ctx.clone(), |ctx: Ctx<'_>| {
            ctx.eval_with_options::<(), _>(fake(), opts("faker"))
        })
        .map_err(|e| e.to_string())?;
        ctx.globals()
            .set("__loadFake", load_fake)
            .map_err(|e| e.to_string())?;
        if ctx
            .eval_with_options::<(), _>(PRELUDE, opts("prelude"))
            .is_err()
        {
            let e = format!("{:?}", ctx.catch());
            return Err(if e.contains("out of memory") {
                "The response is too large for scripts to read".into()
            } else {
                format!("The script sandbox did not start: {e}")
            });
        }
        if let Err(rquickjs::Error::Exception) =
            ctx.eval_with_options::<(), _>(code, opts("script"))
        {
            report(&ctx, Instant::now() > deadline)?;
        }
        Ok(())
    })?;

    // settle promises (async tests, `.then` chains); a job that throws is reported like a script error
    // the deadline holds here too: a job that keeps queueing jobs stops when time is up
    while Instant::now() <= deadline {
        match rt.execute_pending_job() {
            Ok(true) => continue,
            Ok(false) => break,
            Err(job) => job.0.with(|ctx| report(&ctx, Instant::now() > deadline))?,
        }
    }
    if Instant::now() > deadline && rt.is_job_pending() {
        ctx.with(|ctx| {
            armed.store(false, Ordering::Relaxed);
            let msg = stopped();
            fail(&ctx, Value::new_undefined(ctx.clone()), Some(&msg)).map_err(|e| e.to_string())
        })?;
    }

    armed.store(false, Ordering::Relaxed);
    ctx.with(|ctx| {
        let json: String = ctx
            .eval("__finish()")
            .map_err(|_| format!("The script's results could not be read: {:?}", ctx.catch()))?;
        serde_json::from_str(&json).map_err(|e| e.to_string())
    })
}

#[cfg(test)]
mod tests;
