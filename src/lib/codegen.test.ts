import { describe, expect, test } from "bun:test";
import type { Prepared } from "./http";
import { CODE_LANGS, type CodeLang, generateCode } from "./codegen";
import { toCurl } from "./curl";

const opts = { timeoutMs: 30000, followRedirects: true, insecure: false };
const strict = { timeoutMs: 1500, followRedirects: false, insecure: true };

function prep(p: Partial<Prepared> = {}): Prepared {
  return { method: "GET", url: "https://api.example.com/items", headers: [], body: null, options: opts, ...p };
}

const jsonPost = prep({
  method: "POST",
  headers: [{ key: "Content-Type", value: "application/json" }],
  body: { type: "text", content: '{"name":"Jo","ok":true,"none":null,"n":[1,2]}' },
});
const formPost = prep({ method: "POST", body: { type: "formUrlEncoded", fields: [{ key: "a", value: "1" }, { key: "b", value: "x y" }] } });
const multipart = prep({
  method: "POST",
  headers: [{ key: "Content-Type", value: "multipart/form-data" }, { key: "X-Id", value: "7" }],
  body: { type: "multipart", fields: [{ key: "title", value: "Hi", kind: "text" }, { key: "doc", value: "/tmp/dir/report.pdf", kind: "file" }] },
});
const binary = prep({ method: "PUT", body: { type: "file", path: "/tmp/blob.bin" } });
const digest = prep({ auth: { type: "digest", username: "u", password: "p" } });
const ntlm = prep({ auth: { type: "ntlm", username: "u", password: "p", domain: "CORP", workstation: "" } });
const aws = prep({ auth: { type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "TOK", region: "eu-west-1", service: "s3", in: "header" } });
/** Every quote style a language has to escape, in URL, header and body. */
const tricky = prep({
  method: "POST",
  url: `https://x.test/?q="a"&r='b'`,
  headers: [{ key: "X-Q", value: `say "hi" it's \\ ok` }, { key: "Content-Type", value: "text/plain" }],
  body: { type: "text", content: `line "1"\nit's \`2\`` },
});

const gen = (lang: CodeLang, p: Prepared, o = opts) => generateCode(lang, p, o);

test("CODE_LANGS lists every language generateCode takes", () => {
  expect(CODE_LANGS.map((l) => l.id)).toEqual(["curl", "httpie", "fetch", "python", "go"]);
  for (const { id } of CODE_LANGS) for (const p of [prep(), jsonPost, formPost, multipart, binary, digest, ntlm, aws, tricky]) expect(typeof gen(id, p)).toBe("string");
});

describe("curl", () => {
  test("is toCurl with the options", () => {
    for (const p of [prep(), jsonPost, multipart, aws]) expect(gen("curl", p, strict)).toBe(toCurl(p, strict));
  });
});

describe("HTTPie", () => {
  test("command, switches, method and URL on the first line; one header per line", () => {
    expect(gen("httpie", prep({ headers: [{ key: "Accept", value: "*/*" }] }))).toBe("http --follow --timeout=30 GET 'https://api.example.com/items' \\\n  'Accept:*/*'");
    expect(gen("httpie", prep(), strict)).toBe("http --verify=no --timeout=1.5 GET 'https://api.example.com/items'");
  });

  test("bodies", () => {
    expect(gen("httpie", jsonPost)).toContain(`--raw '{"name":"Jo","ok":true,"none":null,"n":[1,2]}'`);
    const form = gen("httpie", formPost);
    expect(form.startsWith("http --form ")).toBe(true);
    expect(form).toContain("'a=1' \\\n  'b=x y'");
    const mp = gen("httpie", multipart);
    expect(mp.startsWith("http --multipart ")).toBe(true);
    expect(mp).toContain("'title=Hi'");
    expect(mp).toContain("'doc@/tmp/dir/report.pdf'");
    expect(mp).not.toContain("Content-Type");
    expect(mp).toContain("'X-Id:7'");
    expect(gen("httpie", binary)).toContain("< '/tmp/blob.bin'");
  });

  test("Digest and NTLM as -A; NTLM notes its plugin; AWS notes it is not sent", () => {
    expect(gen("httpie", digest)).toContain("-A digest -a 'u:p'");
    const n = gen("httpie", ntlm);
    expect(n.split("\n")[0]).toBe("# NTLM needs the httpie-ntlm plugin: pip install httpie-ntlm");
    expect(n).toContain("-A ntlm -a 'CORP\\u:p'");
    expect(gen("httpie", aws).split("\n")[0]).toBe("# AWS Signature: HTTPie has no built-in support, so this sends without it.");
  });

  test("single quotes are shell-escaped", () => {
    const out = gen("httpie", tricky);
    expect(out).toContain(`'https://x.test/?q="a"&r='\\''b'\\'''`);
    expect(out).toContain(`'X-Q:say "hi" it'\\''s \\ ok'`);
  });

  // HTTPie reads "Name:" as "remove this header"; "Name;" sends it empty
  test("an empty header value is sent as 'Name;'", () => {
    expect(gen("httpie", prep({ headers: [{ key: "X-Empty", value: "" }] }))).toContain("'X-Empty;'");
  });
});

describe("JavaScript fetch", () => {
  test("a GET", () => {
    expect(gen("fetch", prep({ headers: [{ key: "Accept", value: "application/json" }] }))).toBe(
      [
        `const response = await fetch("https://api.example.com/items", {`,
        `  method: "GET",`,
        "  headers: {",
        `    "Accept": "application/json",`,
        "  },",
        "  signal: AbortSignal.timeout(30000),",
        "});",
        "",
        "console.log(response.status);",
        "console.log(await response.text());",
      ].join("\n"),
    );
  });

  test("a JSON body is written as an object literal", () => {
    const out = gen("fetch", jsonPost);
    expect(out).toContain(`  body: JSON.stringify({\n    "name": "Jo",\n    "ok": true,\n    "none": null,\n    "n": [\n      1,\n      2\n    ]\n  }),`);
  });

  test("JSON by look when there is no Content-Type; not JSON when it does not parse", () => {
    expect(gen("fetch", prep({ method: "POST", body: { type: "text", content: "[1]" } }))).toContain("body: JSON.stringify([\n    1\n  ]),");
    expect(gen("fetch", prep({ method: "POST", headers: [{ key: "Content-Type", value: "application/json" }], body: { type: "text", content: "{bad" } }))).toContain(`body: "{bad",`);
  });

  test("GET and HEAD send no body", () => {
    expect(gen("fetch", prep({ method: "GET", body: { type: "text", content: "x" } }))).not.toContain("body:");
    expect(gen("fetch", prep({ method: "HEAD", body: { type: "text", content: "x" } }))).not.toContain("body:");
  });

  test("form, multipart and file bodies", () => {
    expect(gen("fetch", formPost)).toContain(`body: new URLSearchParams([["a", "1"], ["b", "x y"]]),`);
    const mp = gen("fetch", multipart);
    expect(mp.startsWith(`import { openAsBlob } from "node:fs";\n\nconst form = new FormData();`)).toBe(true);
    expect(mp).toContain(`form.append("title", "Hi");`);
    expect(mp).toContain(`form.append("doc", await openAsBlob("/tmp/dir/report.pdf"), "report.pdf");`);
    expect(mp).toContain("  body: form,");
    expect(mp).not.toContain("multipart/form-data");
    expect(gen("fetch", binary)).toContain(`body: await openAsBlob("/tmp/blob.bin"),`);
  });

  test("no redirects, TLS and engine auth become manual redirect and comments", () => {
    const out = gen("fetch", digest, strict);
    expect(out).toContain(`redirect: "manual",`);
    expect(out).toContain("signal: AbortSignal.timeout(1500),");
    expect(out).toContain("// Digest auth: fetch has no built-in support, so this sends without it.");
    expect(out).toContain("// voidHTTP skips TLS verification for this request; fetch has no switch for it.");
    expect(gen("fetch", ntlm)).toContain("// NTLM: fetch has no built-in support");
  });

  test("quotes and newlines are escaped as JS strings", () => {
    const out = gen("fetch", tricky);
    expect(out).toContain(`fetch("https://x.test/?q=\\"a\\"&r='b'", {`);
    expect(out).toContain(`"X-Q": "say \\"hi\\" it's \\\\ ok",`);
    expect(out).toContain(`body: "line \\"1\\"\\nit's \`2\`",`);
  });
});

describe("Python requests", () => {
  test("a GET", () => {
    expect(gen("python", prep({ headers: [{ key: "Accept", value: "*/*" }] }))).toBe(
      ["import requests", "", `url = "https://api.example.com/items"`, `headers = {\n    "Accept": "*/*",\n}`, "", "response = requests.get(url, headers=headers, timeout=30)", "print(response.status_code)", "print(response.text)"].join("\n"),
    );
  });

  test("JSON as a Python literal with True, False and None", () => {
    const out = gen("python", jsonPost);
    expect(out).toContain(`payload = {\n    "name": "Jo",\n    "ok": True,\n    "none": None,\n    "n": [\n        1,\n        2,\n    ],\n}`);
    expect(out).toContain("requests.post(url, headers=headers, json=payload, timeout=30)");
    expect(gen("python", prep({ method: "POST", body: { type: "text", content: '{"a":false,"e":{},"l":[]}' } }))).toContain(`payload = {\n    "a": False,\n    "e": {},\n    "l": [],\n}`);
  });

  test("text, form, multipart and file bodies", () => {
    expect(gen("python", prep({ method: "POST", body: { type: "text", content: "hi" } }))).toContain(`payload = "hi"`);
    expect(gen("python", formPost)).toContain(`payload = {\n    "a": "1",\n    "b": "x y",\n}`);
    const mp = gen("python", multipart);
    expect(mp).toContain(`payload = {\n    "title": "Hi",\n}`);
    expect(mp).toContain(`files = [\n    ("doc", open("/tmp/dir/report.pdf", "rb")),\n]`);
    expect(mp).toContain("data=payload, files=files");
    expect(mp).not.toContain("multipart/form-data");
    expect(gen("python", binary)).toContain(`requests.put(url, data=open("/tmp/blob.bin", "rb"), timeout=30)`);
  });

  test("repeated names become a list of pairs", () => {
    const out = gen("python", prep({ headers: [{ key: "X-A", value: "1" }, { key: "X-A", value: "2" }] }));
    expect(out).toContain(`headers = [\n    ("X-A", "1"),\n    ("X-A", "2"),\n]`);
  });

  test("an unusual method goes through requests.request", () => {
    expect(gen("python", prep({ method: "PURGE" }))).toContain(`response = requests.request("PURGE", url, timeout=30)`);
  });

  test("options and engine auth", () => {
    expect(gen("python", prep(), strict)).toContain("requests.get(url, allow_redirects=False, verify=False, timeout=1.5)");
    const d = gen("python", digest);
    expect(d).toContain("from requests.auth import HTTPDigestAuth");
    expect(d).toContain(`auth=HTTPDigestAuth("u", "p")`);
    expect(gen("python", ntlm)).toContain(`auth=HttpNtlmAuth("CORP\\\\u", "p")`);
    const a = gen("python", aws);
    expect(a).toContain("from requests_aws4auth import AWS4Auth");
    expect(a).toContain(`auth=AWS4Auth("AK", "SK", "eu-west-1", "s3", session_token="TOK")`);
  });

  test("quotes and newlines are escaped", () => {
    const out = gen("python", tricky);
    expect(out).toContain(`url = "https://x.test/?q=\\"a\\"&r='b'"`);
    expect(out).toContain(`"X-Q": "say \\"hi\\" it's \\\\ ok",`);
    expect(out).toContain(`payload = "line \\"1\\"\\nit's \`2\`"`);
  });
});

describe("Go net/http", () => {
  test("a GET: sorted imports, a client with the timeout", () => {
    const out = gen("go", prep({ headers: [{ key: "Accept", value: "*/*" }] }));
    expect(out.startsWith(`package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"\n\t"time"\n)\n\nfunc main() {\n`)).toBe(true);
    expect(out).toContain(`\treq, err := http.NewRequest("GET", "https://api.example.com/items", nil)`);
    expect(out).toContain(`\treq.Header.Add("Accept", "*/*")`);
    expect(out).toContain("\t\tTimeout: 30 * time.Second,");
    expect(out.endsWith("\tfmt.Println(string(out))\n}")).toBe(true);
  });

  test("a timeout that is not whole seconds is in milliseconds", () => {
    expect(gen("go", prep(), strict)).toContain("\t\tTimeout: 1500 * time.Millisecond,");
  });

  test("no redirects and no TLS check", () => {
    const out = gen("go", prep(), strict);
    expect(out).toContain("CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },");
    expect(out).toContain("Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}},");
    expect(out).toContain(`\t"crypto/tls"\n`);
  });

  test("a multi-line JSON body is a raw string", () => {
    const out = gen("go", jsonPost);
    expect(out).toContain('\tpayload := strings.NewReader(`{\n  "name": "Jo",');
    expect(out).toContain(`\t"strings"\n`);
    expect(out).toContain(`http.NewRequest("POST", "https://api.example.com/items", payload)`);
  });

  test("a body with a backtick or CR is a quoted string", () => {
    expect(gen("go", tricky)).toContain('\tpayload := strings.NewReader("line \\"1\\"\\nit\'s `2`")');
    expect(gen("go", prep({ method: "POST", body: { type: "text", content: "a\r\nb" } }))).toContain('strings.NewReader("a\\r\\nb")');
    expect(gen("go", prep({ method: "POST", body: { type: "text", content: "one line" } }))).toContain('strings.NewReader("one line")');
  });

  test("a form body sets its Content-Type unless one is given", () => {
    const out = gen("go", formPost);
    expect(out).toContain(`\tform.Add("b", "x y")`);
    expect(out).toContain("strings.NewReader(form.Encode())");
    expect(out).toContain(`\treq.Header.Set("Content-Type", "application/x-www-form-urlencoded")`);
    expect(out).toContain(`\t"net/url"\n`);
    const own = gen("go", prep({ ...formPost, headers: [{ key: "content-type", value: "application/x-www-form-urlencoded; charset=utf-8" }] }));
    expect(own).not.toContain("req.Header.Set");
  });

  test("multipart: fields, files and the writer's Content-Type", () => {
    const out = gen("go", multipart);
    expect(out).toContain(`\tmw.WriteField("title", "Hi")`);
    expect(out).toContain(`\t\tf, err := os.Open("/tmp/dir/report.pdf")`);
    expect(out).toContain(`\t\tpart, _ := mw.CreateFormFile("doc", filepath.Base(f.Name()))`);
    expect(out).toContain(`\treq.Header.Set("Content-Type", mw.FormDataContentType())`);
    expect(out).not.toContain("multipart/form-data");
    expect(out).toContain('http.NewRequest("POST", "https://api.example.com/items", &buf)');
    for (const i of ["bytes", "mime/multipart", "os", "path/filepath"]) expect(out).toContain(`\t"${i}"\n`);
  });

  test("a file body", () => {
    const out = gen("go", binary);
    expect(out).toContain(`\tfile, err := os.Open("/tmp/blob.bin")`);
    expect(out).toContain('http.NewRequest("PUT", "https://api.example.com/items", file)');
  });

  test("GET drops the body; engine auth becomes a comment", () => {
    expect(gen("go", prep({ body: { type: "text", content: "x" } }))).not.toContain("payload");
    expect(gen("go", aws)).toContain("\t// AWS Signature: net/http has no built-in support, so this sends without it.");
  });

  test("quotes in URL and headers are escaped", () => {
    const out = gen("go", tricky);
    expect(out).toContain(`http.NewRequest("POST", "https://x.test/?q=\\"a\\"&r='b'", payload)`);
    expect(out).toContain(`req.Header.Add("X-Q", "say \\"hi\\" it's \\\\ ok")`);
  });
});
