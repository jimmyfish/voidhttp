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

/// Whether a script parses, without running it: its first syntax error (`message`, `line`), or null.
/// The editor asks while the user types, so a mistake shows before Send.
#[tauri::command]
pub async fn check_script(code: String) -> Option<serde_json::Value> {
    tauri::async_runtime::spawn_blocking(move || check(&code))
        .await
        .ok()
        .flatten()
}

pub fn check(code: &str) -> Option<serde_json::Value> {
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
        Some(serde_json::json!({ "message": message, "line": line }))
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
mod tests {
    use super::*;
    use serde_json::{json, Value as J};

    fn go(code: &str, input: J) -> J {
        run(code, &input.to_string(), Duration::from_secs(2)).expect("run")
    }

    fn post() -> J {
        json!({
            "phase": "post",
            "request": { "method": "POST", "url": "{{baseUrl}}/v1/customers", "headers": [], "body": { "raw": "{}" } },
            "response": {
                "code": 201, "status": "Created", "responseTime": 142, "size": 40,
                "headers": [{ "key": "Content-Type", "value": "application/json" }],
                "body": "{\"id\":\"cus_8f2c41\",\"currency\":\"EUR\",\"items\":[1,2,3]}"
            },
            "environment": { "name": "Staging", "values": { "token": "abc" } },
            "collectionVariables": {},
            "inCollection": true
        })
    }

    #[test]
    fn tests_pass_and_fail_with_chai_messages() {
        let out = go(
            r#"
pm.test("Status is 201", () => pm.response.to.have.status(201));
const body = pm.response.json();
pm.test("Has id", () => { pm.expect(body.id).to.match(/^cus_/); });
pm.test("Currency is IDR", () => {
  pm.expect(body.currency).to.eql("IDR");
});
pm.test("Three items", () => pm.expect(body.items).to.have.length(3));
pm.test("Item count above 2", () => pm.expect(body.items).to.have.length.above(2));
pm.test("Has keys", () => pm.expect(body).to.include.keys("id"));
pm.test("Fast", () => pm.expect(pm.response.responseTime).to.be.below(500));
pm.test("Header", () => pm.response.to.have.header("content-type"));
pm.test("Not 404", () => pm.expect(pm.response.code).to.not.equal(404));
tests["legacy"] = responseCode.code === 201;
"#,
            post(),
        );
        let tests = out["tests"].as_array().unwrap();
        let failed: Vec<_> = tests.iter().filter(|t| t["passed"] == false).collect();
        assert_eq!(tests.len(), 10, "{out}");
        assert_eq!(failed.len(), 1, "{out}");
        assert_eq!(failed[0]["name"], "Currency is IDR");
        assert_eq!(
            failed[0]["error"],
            "AssertionError: expected 'EUR' to deeply equal 'IDR'"
        );
        assert_eq!(failed[0]["line"], 6);
        assert!(out["error"].is_null());
    }

    #[test]
    fn variable_changes_and_console_come_back() {
        let out = go(
            r#"
pm.environment.set("customerId", pm.response.json().id);
pm.collectionVariables.set("n", 5);
pm.variables.set("local", "x");
console.log("got", { id: 1 }, [1, "a"]);
"#,
            post(),
        );
        let vars = out["vars"].as_array().unwrap();
        assert_eq!(
            vars[0],
            json!({ "scope": "environment", "op": "set", "key": "customerId", "value": "cus_8f2c41" })
        );
        assert_eq!(vars[1]["value"], "5");
        assert_eq!(out["locals"]["local"], "x");
        let logs = out["logs"].as_array().unwrap();
        assert!(
            logs.iter()
                .any(|l| l["text"] == r#"got { id: 1 } [ 1, "a" ]"#),
            "{out}"
        );
    }

    #[test]
    fn pre_request_changes_the_request() {
        let out = go(
            r#"
pm.request.headers.add({ key: "X-Id", value: pm.variables.replaceIn("{{token}}-{{$guid}}") });
pm.request.url.query.add({ key: "page", value: 2 });
pm.request.body.raw = JSON.stringify({ a: 1 });
"#,
            json!({
                "phase": "pre",
                "request": { "method": "POST", "url": "{{baseUrl}}/v1/customers", "headers": [{ "key": "Accept", "value": "*/*" }], "body": { "raw": "{}" } },
                "environment": { "name": "Staging", "values": { "token": "abc" } },
                "collectionVariables": {},
                "inCollection": false
            }),
        );
        let req = &out["request"];
        assert_eq!(req["url"], "{{baseUrl}}/v1/customers?page=2");
        assert_eq!(req["headers"][1]["key"], "X-Id");
        assert!(req["headers"][1]["value"]
            .as_str()
            .unwrap()
            .starts_with("abc-"));
        assert_eq!(req["body"]["raw"], r#"{"a":1}"#);
    }

    #[test]
    fn untouched_request_is_not_returned() {
        let out = go(
            "1 + 1",
            json!({ "phase": "pre", "request": { "method": "GET", "url": "x", "headers": [], "body": null } }),
        );
        assert!(out["request"].is_null());
    }

    #[test]
    fn errors_carry_the_line() {
        let out = go("const a = 1;\n\nundefined.raw;", post());
        assert_eq!(out["error"]["name"], "TypeError");
        assert_eq!(out["error"]["line"], 3);
        let out = go("let x = ;", post());
        assert_eq!(out["error"]["name"], "SyntaxError");
    }

    #[test]
    fn app_globals_are_read_last() {
        let mut input = post();
        input["globals"] = json!({ "tenantId": "amarbank" });
        input["appGlobals"] = json!({ "tenantId": "app", "myApiKey": "k1" });
        let out = go(
            r#"pm.environment.set("seen", pm.variables.get("tenantId") + "," + pm.variables.get("myApiKey") + "," + pm.variables.replaceIn("{{myApiKey}}"));"#,
            input,
        );
        assert_eq!(out["vars"][0]["value"], "amarbank,k1,k1", "{out}");
    }

    #[test]
    fn globals_are_read_and_kept() {
        let mut input = post();
        input["globals"] = json!({ "tenantId": "amarbank", "token": "g" });
        let out = go(
            r#"
pm.globals.set("seen", pm.globals.get("tenantId"));
postman.setGlobalVariable("legacy", 1);
pm.globals.unset("token");
pm.environment.set("token", pm.variables.get("token") === "abc" ? "env-wins" : "no");
"#,
            input,
        );
        let vars = out["vars"].as_array().unwrap();
        assert_eq!(
            vars[0],
            json!({ "scope": "globals", "op": "set", "key": "seen", "value": "amarbank" }),
            "{out}"
        );
        assert_eq!(
            vars[1],
            json!({ "scope": "globals", "op": "set", "key": "legacy", "value": "1" })
        );
        assert_eq!(
            vars[2],
            json!({ "scope": "globals", "op": "unset", "key": "token" })
        );
        assert_eq!(vars[3]["value"], "env-wins");
        assert!(
            out["logs"]
                .as_array()
                .unwrap()
                .iter()
                .all(|l| l["level"] != "warn"),
            "{out}"
        );
    }

    #[test]
    fn no_environment_warns_instead_of_keeping() {
        let mut input = post();
        input["environment"] = J::Null;
        let out = go(r#"pm.environment.set("a", "1");"#, input);
        assert!(out["vars"].as_array().unwrap().is_empty());
        assert_eq!(out["logs"][0]["level"], "warn");
    }

    #[test]
    fn iteration_data_is_read() {
        let mut input = post();
        input["iterationData"] = json!({ "customerId": "cus_1", "amount": "250" });
        let out = go(
            r#"
const d = pm.iterationData;
pm.environment.set("seen", [d.get("customerId"), d.has("amount"), d.has("nope"), d.get("nope") === undefined].join(","));
pm.environment.set("all", JSON.stringify(d.toObject()));
pm.environment.set("json", JSON.stringify(d.toJSON()));
pm.environment.set("legacy", data.amount);
"#,
            input,
        );
        let vars = out["vars"].as_array().unwrap();
        assert_eq!(vars[0]["value"], "cus_1,true,false,true", "{out}");
        // serde_json keeps object keys sorted, so the row reaches the sandbox in key order
        assert_eq!(vars[1]["value"], r#"{"amount":"250","customerId":"cus_1"}"#);
        assert_eq!(vars[2]["value"], vars[1]["value"]);
        assert_eq!(vars[3]["value"], "250");
    }

    #[test]
    fn iteration_data_is_empty_without_a_run() {
        let out = go(
            r#"pm.environment.set("seen", JSON.stringify(pm.iterationData.toObject()) + "," + pm.iterationData.has("a"));"#,
            post(),
        );
        assert_eq!(out["vars"][0]["value"], "{},false", "{out}");
    }

    #[test]
    fn info_iteration_defaults_and_passed_values() {
        let code = r#"pm.environment.set("it", pm.info.iteration + "/" + pm.info.iterationCount);"#;
        let out = go(code, post());
        assert_eq!(out["vars"][0]["value"], "0/1", "{out}");
        let mut input = post();
        input["iteration"] = json!(2);
        input["iterationCount"] = json!(5);
        let out = go(code, input);
        assert_eq!(out["vars"][0]["value"], "2/5", "{out}");
    }

    #[test]
    fn iteration_data_sits_between_locals_and_environment() {
        let mut input = post();
        input["iterationData"] = json!({ "token": "row", "region": "eu", "only": "data" });
        input["locals"] = json!({ "region": "local" });
        input["collectionVariables"] = json!({ "only": "collection" });
        let out = go(
            r#"
const v = pm.variables;
pm.environment.set("seen", [v.get("token"), v.get("region"), v.get("only"), v.replaceIn("{{token}}-{{region}}"), v.toObject().token].join(","));
"#,
            input,
        );
        // token: the row beats the environment's "abc"; region: pm.variables beats the row; only: the row beats the collection
        assert_eq!(
            out["vars"][0]["value"], "row,local,data,row-local,row",
            "{out}"
        );
    }

    #[test]
    fn iteration_data_is_read_only() {
        let mut input = post();
        input["iterationData"] = json!({ "a": "1" });
        let out = go(
            r#"
pm.iterationData.set("a", "2");
pm.iterationData.set("b", "3");
pm.iterationData.unset("a");
pm.iterationData.clear();
pm.environment.set("seen", pm.iterationData.get("a") + "," + pm.iterationData.has("b") + "," + pm.variables.get("a"));
"#,
            input,
        );
        let vars = out["vars"].as_array().unwrap();
        assert_eq!(vars.len(), 1, "{out}");
        assert_eq!(vars[0]["value"], "1,false,1");
        let warns: Vec<_> = out["logs"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|l| l["level"] == "warn")
            .collect();
        assert_eq!(warns.len(), 4, "{out}");
        assert_eq!(
            warns[0]["text"],
            "pm.iterationData is read-only: iterationData.set a was not kept"
        );
        assert_eq!(
            warns[3]["text"],
            "pm.iterationData is read-only: iterationData.clear was not kept"
        );
        assert!(out["error"].is_null());
    }

    #[test]
    fn set_next_request_warns_and_does_nothing() {
        let out = go(
            r#"pm.execution.setNextRequest("Next"); postman.setNextRequest(null);"#,
            post(),
        );
        let logs = out["logs"].as_array().unwrap();
        assert_eq!(logs.len(), 2, "{out}");
        for l in logs {
            assert_eq!(l["level"], "warn");
            assert_eq!(l["text"], "pm.execution.setNextRequest does nothing: the voidHTTP runner always runs requests in its own order");
        }
        assert!(out["error"].is_null());
    }

    #[test]
    fn endless_loop_is_stopped() {
        let t = Instant::now();
        let out = run(
            "while (true) {}",
            &post().to_string(),
            Duration::from_millis(300),
        )
        .unwrap();
        assert!(t.elapsed() < Duration::from_secs(3));
        assert!(
            out["error"]["message"]
                .as_str()
                .unwrap()
                .contains("longer than"),
            "{out}"
        );
    }

    #[test]
    fn endless_promise_jobs_are_stopped() {
        let t = Instant::now();
        let code =
            "Promise.resolve().then(function f() { Promise.resolve().then(f); }); while (true) {}";
        let out = run(code, &post().to_string(), Duration::from_millis(300)).unwrap();
        assert!(t.elapsed() < Duration::from_secs(3));
        assert!(
            out["error"]["message"]
                .as_str()
                .unwrap()
                .contains("longer than"),
            "{out}"
        );
        let out = run(
            "Promise.resolve().then(function f() { Promise.resolve().then(f); });",
            &post().to_string(),
            Duration::from_millis(300),
        )
        .unwrap();
        assert!(
            out["error"]["message"]
                .as_str()
                .unwrap()
                .contains("longer than"),
            "{out}"
        );
    }

    #[test]
    fn unsettled_async_test_fails() {
        let out = go(r#"pm.test("never", () => new Promise(() => {}));"#, post());
        assert_eq!(out["tests"][0]["passed"], false, "{out}");
    }

    #[test]
    fn chai_edges() {
        let out = go(
            r#"
pm.test("multiset", () => pm.expect([1, 1, 2]).to.have.members([1, 2, 2]));
pm.test("not array", () => pm.expect("abc").to.have.members([]));
pm.test("chain", () => { pm.response.to.be.ok.and.have.status(201); });
pm.request.url.query.add({ key: "q", value: "a&b #c" });
"#,
            post(),
        );
        let t = out["tests"].as_array().unwrap();
        assert_eq!(t[0]["passed"], false, "{out}");
        assert_eq!(t[1]["passed"], false, "{out}");
        assert_eq!(t[2]["passed"], true, "{out}");
    }

    #[test]
    fn query_values_are_encoded() {
        let out = go(
            r#"pm.request.url.query.add({ key: "q", value: "a&b #c" }); pm.request.url.query.add({ key: "v", value: "{{token}}" });"#,
            json!({ "phase": "pre", "request": { "method": "GET", "url": "x", "headers": [], "body": null } }),
        );
        assert_eq!(out["request"]["url"], "x?q=a%26b%20%23c&v={{token}}");
    }

    #[test]
    fn console_is_capped() {
        let out = go("for (let i = 0; i < 5000; i++) console.log(i);", post());
        let logs = out["logs"].as_array().unwrap();
        assert!(logs.len() <= 1001, "{}", logs.len());
        assert!(logs.last().unwrap()["text"]
            .as_str()
            .unwrap()
            .contains("more lines"));
    }

    #[test]
    fn async_tests_settle() {
        let out = go(
            r#"pm.test("later", async () => { await null; pm.expect(1).to.equal(2); });"#,
            post(),
        );
        assert_eq!(out["tests"][0]["passed"], false, "{out}");
    }

    #[test]
    fn no_host_access() {
        let out = go(
            r#"pm.test("sandbox", () => { pm.expect(typeof fetch).to.equal("undefined"); pm.expect(typeof __TAURI__).to.equal("undefined"); }); require("fs");"#,
            post(),
        );
        assert_eq!(out["tests"][0]["passed"], true, "{out}");
        assert!(out["error"]["message"]
            .as_str()
            .unwrap()
            .contains("require('fs')"));
    }

    #[test]
    fn faker_names_resolve_and_load_only_on_use() {
        let out = go(
            r#"
pm.test("not loaded yet", () => pm.expect(typeof __voidFake).to.equal("undefined"));
const name = pm.variables.replaceIn("{{$randomFirstName}} {{$randomLastName}}");
pm.test("names", () => pm.expect(name).to.match(/^\S+ \S+$/).and.not.include("{{"));
pm.test("email", () => pm.expect(pm.variables.replaceIn("{{$randomEmail}}")).to.include("@"));
pm.test("date", () => pm.expect(pm.variables.replaceIn("{{$randomDatePast}}")).to.not.include("{{"));
pm.test("unknown stays", () => pm.expect(pm.variables.replaceIn("{{$randomNope}}")).to.equal("{{$randomNope}}"));
pm.test("built-in int", () => pm.expect(Number(pm.variables.replaceIn("{{$randomInt}}"))).to.be.within(0, 1000));
"#,
            post(),
        );
        let failed: Vec<_> = out["tests"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|t| t["passed"] == false)
            .collect();
        assert!(failed.is_empty(), "{out}");
        assert!(out["error"].is_null(), "{out}");
    }

    /// faker's svg data URI falls back to TextEncoder + btoa when there is no Buffer, as in QuickJS
    #[test]
    fn faker_image_data_uri_works_in_quickjs() {
        let out = go(
            r#"
let bad = null;
for (let i = 0; i < 50 && bad === null; i++) {
  const v = pm.variables.replaceIn("{{$randomImageDataUri}}");
  if (!v.startsWith("data:image/")) bad = v;
}
pm.test("data uri", () => pm.expect(bad).to.equal(null));
"#,
            post(),
        );
        assert!(out["error"].is_null(), "{out}");
        assert!(out["tests"][0]["passed"] == true, "{out}");
    }

    fn grpc_post() -> J {
        json!({
            "phase": "post",
            "grpc": { "methodPath": "customer.v1.CustomerService.WatchBalance", "stream": "server", "startedAt": 1794470400000u64 },
            "request": { "method": "GRPC", "url": "{{customerGrpc}}", "headers": [], "body": { "raw": "{\"account_id\":\"acc_1\"}" } },
            "response": {
                "code": 0, "status": "OK", "responseTime": 2410, "size": 60,
                "headers": [{ "key": "content-type", "value": "application/grpc" }],
                "body": "{\"balance\":\"1000\"}",
                "grpc": {
                    "trailers": [{ "key": "x-trace", "value": "t1" }],
                    "messages": [{ "json": "{\"balance\":\"1000\"}", "atMs": 5 }, { "json": "{\"balance\":\"1250\",\"meta\":{\"seq\":2}}", "atMs": 900 }],
                    "message": ""
                }
            },
            "environment": { "name": "Staging", "values": {} },
            "collectionVariables": {},
            "inCollection": true
        })
    }

    #[test]
    fn grpc_response_speaks_postman() {
        let out = go(
            r#"
pm.test("status", () => pm.response.to.have.statusCode(0));
pm.test("ok", () => pm.response.to.be.ok);
pm.test("code alias", () => pm.expect(pm.response.code).to.equal(pm.response.statusCode));
pm.test("metadata", () => pm.response.to.have.metadata("content-type", "application/grpc"));
pm.test("trailer", () => pm.response.to.have.trailer("x-trace"));
pm.test("trailers get", () => pm.expect(pm.response.trailers.get("x-trace")).to.equal("t1"));
pm.test("two messages", () => pm.expect(pm.response.messages.count()).to.equal(2));
pm.test("idx data", () => pm.expect(pm.response.messages.idx(1).data.balance).to.equal("1250"));
pm.test("timestamp", () => pm.expect(pm.response.messages.idx(0).timestamp.getTime()).to.equal(1794470400005));
pm.test("include", () => pm.response.messages.to.include({ meta: { seq: 2 } }));
pm.test("property", () => pm.response.messages.to.have.property("meta.seq", 2));
pm.test("message strict", () => pm.response.to.have.message({ balance: "1000" }));
pm.test("filter", () => pm.expect(pm.response.messages.filter({ balance: "1250" }).length).to.equal(1));
pm.test("json is first", () => pm.expect(pm.response.json().balance).to.equal("1000"));
pm.test("time", () => pm.response.to.have.responseTime.below(5000));
pm.test("methodPath", () => pm.expect(pm.request.methodPath).to.equal("customer.v1.CustomerService.WatchBalance"));
pm.test("not an error", () => pm.response.to.be.error);
"#,
            grpc_post(),
        );
        let failed: Vec<_> = out["tests"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|t| t["passed"] == false)
            .collect();
        assert_eq!(failed.len(), 1, "{out}");
        assert_eq!(failed[0]["name"], "not an error");
        assert!(out["error"].is_null(), "{out}");
    }

    #[test]
    fn grpc_failed_status_reads_as_not_ok() {
        let mut input = grpc_post();
        input["response"]["code"] = json!(5);
        input["response"]["status"] = json!("NOT_FOUND");
        input["response"]["grpc"]["message"] = json!("customer cus_x not found");
        let out = go(
            r#"
pm.test("ok", () => pm.response.to.be.ok);
pm.test("zero", () => pm.response.to.have.statusCode(0));
pm.test("says why", () => pm.expect(pm.response.statusMessage).to.include("not found"));
"#,
            input,
        );
        let t = out["tests"].as_array().unwrap();
        assert_eq!(t[0]["passed"], false);
        assert_eq!(
            t[1]["error"],
            "AssertionError: expected the response to have status code 0 but got 5 NOT_FOUND"
        );
        assert_eq!(t[2]["passed"], true, "{out}");
    }

    #[test]
    fn grpc_pre_request_changes_metadata_and_message() {
        let out = go(
            r#"
pm.request.metadata.add({ key: "x-request-id", value: "r1" });
const m = pm.request.messages.idx(0).data;
m.customer_id = pm.environment.get("customerId");
"#,
            json!({
                "phase": "pre",
                "grpc": { "methodPath": "customer.v1.CustomerService.GetCustomer", "stream": "unary" },
                "request": { "method": "GRPC", "url": "{{customerGrpc}}", "headers": [], "body": { "raw": "{\n  // who\n  \"customer_id\": \"x\",\n  \"view\": \"{{view}}\"\n}" } },
                "environment": { "name": "Staging", "values": { "customerId": "cus_8f2c41", "view": "FULL" } },
                "collectionVariables": {},
                "inCollection": false
            }),
        );
        assert!(out["error"].is_null(), "{out}");
        let req = &out["request"];
        assert_eq!(
            req["headers"][0],
            json!({ "key": "x-request-id", "value": "r1" })
        );
        let sent: J = serde_json::from_str(req["body"]["raw"].as_str().unwrap()).unwrap();
        assert_eq!(sent, json!({ "customer_id": "cus_8f2c41", "view": "FULL" }));
    }

    #[test]
    fn grpc_message_read_only_leaves_body_alone() {
        let out = go(
            r#"console.log(pm.request.messages.idx(0).data.customer_id);"#,
            json!({
                "phase": "pre",
                "grpc": { "methodPath": "a.B.C" },
                "request": { "method": "GRPC", "url": "x", "headers": [], "body": { "raw": "{\"customer_id\":\"{{id}}\"}" } },
                "environment": { "name": "Staging", "values": { "id": "cus_1" } }
            }),
        );
        assert!(out["request"].is_null(), "{out}");
        assert_eq!(out["logs"][0]["text"], "cus_1");
    }

    #[test]
    fn check_finds_syntax_errors_without_running() {
        // runs nothing: a valid script that would throw or loop is fine
        assert!(check("pm.test('a', () => {});\nthrow new Error('x');").is_none());
        assert!(check("while (true) {}").is_none());
        // sloppy mode, as the run: an undeclared assignment parses
        assert!(check("x = 1").is_none());
        let p = check("const a = 1;\n\nconst b = {\n  c: 1,,\n};").expect("a syntax error");
        assert_eq!(p["line"], 4, "{p}");
        assert!(p["message"].as_str().is_some_and(|m| !m.is_empty()), "{p}");
        let p = check("pm.test('a', () => {\n  pm.expect(1).to.eql(1);\n").expect("unclosed");
        assert!(p["line"].as_u64().is_some(), "{p}");
    }
}
