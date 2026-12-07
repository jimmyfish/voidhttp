import { describe, expect, test } from "bun:test";
import type { Prepared } from "./http";
import { looksLikeCurl, ntlmUser, parseCurl, shellWords, toCurl } from "./curl";

const opts = { timeoutMs: 30000, followRedirects: true, insecure: false };

function prep(p: Partial<Prepared> = {}): Prepared {
  return { method: "GET", url: "https://api.example.com/items", headers: [], body: null, options: opts, ...p };
}

/** Key/value rows as [key, value] pairs, ids dropped. */
const rows = (l: { key: string; value: string }[]) => l.map((r) => [r.key, r.value]);

describe("toCurl", () => {
  test("method and URL first, one option per continued line", () => {
    expect(toCurl(prep())).toBe("curl -X GET 'https://api.example.com/items'");
    expect(toCurl(prep({ headers: [{ key: "Accept", value: "application/json" }] }))).toBe("curl -X GET 'https://api.example.com/items' \\\n  -H 'Accept: application/json'");
  });

  test("options become -L, -k and --max-time in seconds", () => {
    expect(toCurl(prep(), { timeoutMs: 30000, followRedirects: true, insecure: true })).toBe("curl -X GET 'https://api.example.com/items' \\\n  -L \\\n  -k \\\n  --max-time 30");
    expect(toCurl(prep(), { timeoutMs: 1550, followRedirects: false, insecure: false })).toBe("curl -X GET 'https://api.example.com/items' \\\n  --max-time 1.6");
  });

  test("single quotes in URL, headers and body are closed, escaped and reopened", () => {
    const out = toCurl(prep({ method: "POST", url: "https://x.test/?q=it's", headers: [{ key: "X-Note", value: "don't" }], body: { type: "text", content: "{'a': 1}" } }));
    expect(out).toContain("'https://x.test/?q=it'\\''s'");
    expect(out).toContain("-H 'X-Note: don'\\''t'");
    expect(out).toContain("--data-raw '{'\\''a'\\'': 1}'");
  });

  test("shell metacharacters stay inside single quotes", () => {
    const out = toCurl(prep({ url: "https://x.test/?a=1&b=$HOME`id`" }));
    expect(out).toBe("curl -X GET 'https://x.test/?a=1&b=$HOME`id`'");
  });

  test("bodies: form fields url-encoded, multipart text and file, binary file", () => {
    expect(toCurl(prep({ method: "POST", body: { type: "formUrlEncoded", fields: [{ key: "a", value: "1 2" }, { key: "b", value: "x&y" }] } }))).toBe(
      "curl -X POST 'https://api.example.com/items' \\\n  --data-urlencode 'a=1 2' \\\n  --data-urlencode 'b=x&y'",
    );
    expect(
      toCurl(prep({ method: "POST", body: { type: "multipart", fields: [{ key: "name", value: "v", kind: "text" }, { key: "doc", value: "/tmp/a b.pdf", kind: "file" }] } })),
    ).toBe("curl -X POST 'https://api.example.com/items' \\\n  -F 'name=v' \\\n  -F 'doc=@/tmp/a b.pdf'");
    expect(toCurl(prep({ method: "PUT", body: { type: "file", path: "/tmp/blob.bin" } }))).toBe("curl -X PUT 'https://api.example.com/items' \\\n  --data-binary '@/tmp/blob.bin'");
    expect(toCurl(prep({ method: "PUT", body: { type: "file", path: "" } }))).toBe("curl -X PUT 'https://api.example.com/items'");
  });

  test("engine auth in curl's own words", () => {
    expect(toCurl(prep({ auth: { type: "digest", username: "u", password: "p'w" } }))).toBe("curl -X GET 'https://api.example.com/items' \\\n  --digest \\\n  -u 'u:p'\\''w'");
    expect(toCurl(prep({ auth: { type: "ntlm", username: "u", password: "p", domain: "CORP", workstation: "" } }))).toContain("--ntlm \\\n  -u 'CORP\\u:p'");
    const aws = toCurl(prep({ auth: { type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "TOK", region: "eu-west-1", service: "s3", in: "header" } }));
    expect(aws).toContain("--aws-sigv4 'aws:amz:eu-west-1:s3'");
    expect(aws).toContain("-u 'AK:SK'");
    expect(aws).toContain("-H 'x-amz-security-token: TOK'");
    const noToken = toCurl(prep({ auth: { type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "", region: "us-east-1", service: "execute-api", in: "header" } }));
    expect(noToken).not.toContain("x-amz-security-token");
  });

  // curl drops a header whose value is empty ("Name:" removes it); "Name;" is how curl sends an empty one
  test("an empty header value is sent as -H 'Name;'", () => {
    expect(toCurl(prep({ headers: [{ key: "X-Empty", value: "" }] }))).toContain("-H 'X-Empty;'");
  });

  // -F reads a leading @ or < as a file to upload; a text field must go as --form-string to stay literal
  test("a multipart text field starting with @ or < is sent literally", () => {
    const out = toCurl(prep({ method: "POST", body: { type: "multipart", fields: [{ key: "handle", value: "@alice", kind: "text" }] } }));
    expect(out).toContain("--form-string 'handle=@alice'");
  });

  // --data-urlencode "name=content" encodes only the content: curl expects the name already encoded
  test("a form field name with reserved characters is url-encoded", () => {
    const out = toCurl(prep({ method: "POST", body: { type: "formUrlEncoded", fields: [{ key: "a b&c", value: "1" }] } }));
    expect(out).toContain("--data-urlencode 'a%20b%26c=1'");
  });
});

describe("ntlmUser", () => {
  test("DOMAIN\\user, or the bare user", () => {
    expect(ntlmUser({ domain: "CORP", username: "jo" })).toBe("CORP\\jo");
    expect(ntlmUser({ domain: "", username: "jo" })).toBe("jo");
  });
});

describe("looksLikeCurl", () => {
  test("curl and curl.exe followed by whitespace", () => {
    expect(looksLikeCurl("curl https://x")).toBe(true);
    expect(looksLikeCurl("  CURL.exe -X GET x")).toBe(true);
    expect(looksLikeCurl("curl\nhttps://x")).toBe(true);
    expect(looksLikeCurl("https://curl.se")).toBe(false);
    expect(looksLikeCurl("curlx https://x")).toBe(false);
    expect(looksLikeCurl("curl")).toBe(false);
  });
});

describe("shellWords", () => {
  test("single quotes are literal", () => {
    expect(shellWords("a 'b c' 'd\\n$e'")).toEqual(["a", "b c", "d\\n$e"]);
  });

  test("the '\\'' idiom joins into one word with a quote", () => {
    expect(shellWords("'it'\\''s'")).toEqual(["it's"]);
  });

  test("double quotes escape only \" \\ $ ` and newline", () => {
    expect(shellWords('"a \\"b\\" \\$c \\\\ \\n"')).toEqual(['a "b" $c \\ \\n']);
    expect(shellWords('"one\\\ntwo"')).toEqual(["onetwo"]);
  });

  test("ANSI-C $'…' quoting", () => {
    expect(shellWords("$'a\\nb\\t\\'c\\x41\\u00e9\\\\'")).toEqual(["a\nb\t'cAé\\"]);
    expect(shellWords("$'\\q'")).toEqual(["\\q"]);
  });

  test("backslash outside quotes escapes the next character", () => {
    expect(shellWords("a\\ b c\\'d")).toEqual(["a b", "c'd"]);
  });

  test("line continuations, LF and CRLF", () => {
    expect(shellWords("curl \\\n  -H x \\\r\n  url")).toEqual(["curl", "-H", "x", "url"]);
  });

  test("adjacent quoted parts form one word; runs of whitespace separate", () => {
    expect(shellWords("a'b'\"c\"d   \t e")).toEqual(["abcd", "e"]);
    expect(shellWords("''")).toEqual([""]);
    expect(shellWords("   ")).toEqual([]);
  });

  test("an unclosed quote runs to the end", () => {
    expect(shellWords("a 'b c")).toEqual(["a", "b c"]);
    expect(shellWords('a "b c')).toEqual(["a", "b c"]);
  });

  test("Windows cmd ^ escapes and ^ line continuations", () => {
    expect(shellWords('curl ^"https://x.test/?a=1^&b=2^" ^\n  -H ^"Accept: */*^"')).toEqual(["curl", "https://x.test/?a=1&b=2", "-H", "Accept: */*"]);
  });
});

describe("parseCurl", () => {
  test("not curl, or no URL: null", () => {
    expect(parseCurl("wget https://x")).toBeNull();
    expect(parseCurl("")).toBeNull();
    expect(parseCurl("curl -s -L")).toBeNull();
    expect(parseCurl("curl -o out.json")).toBeNull();
  });

  test("a bare GET", () => {
    const r = parseCurl("curl https://api.example.com/items?page=2&q=a%20b")!;
    expect(r.method).toBe("GET");
    expect(r.url).toBe("https://api.example.com/items?page=2&q=a%20b");
    expect(rows(r.params)).toEqual([["page", "2"], ["q", "a%20b"]]);
    expect(r.headers).toEqual([]);
    expect(r.body).toEqual({ mode: "none", raw: "", form: [], multipart: [] });
    expect(r.auth).toEqual({ type: "none" });
  });

  test("curl.exe works too", () => {
    expect(parseCurl("curl.exe https://x.test")?.url).toBe("https://x.test");
  });

  test("-X, --request, and bundled -XPOST; the method is upper-cased", () => {
    expect(parseCurl("curl -X delete https://x.test")!.method).toBe("DELETE");
    expect(parseCurl("curl --request PATCH https://x.test")!.method).toBe("PATCH");
    expect(parseCurl("curl -XPOST https://x.test")!.method).toBe("POST");
  });

  test("bundled switches, and a bundled value option ends the bundle", () => {
    const r = parseCurl("curl -sSLk -HAccept:text/html https://x.test")!;
    expect(rows(r.headers)).toEqual([["Accept", "text/html"]]);
    expect(r.url).toBe("https://x.test");
  });

  test("options that take a value don't leave it as the URL", () => {
    const r = parseCurl("curl -o out.json --max-time 5 --compressed -w '%{http_code}' https://x.test/a")!;
    expect(r.url).toBe("https://x.test/a");
  });

  test("--url, and a plausible URL over another positional", () => {
    expect(parseCurl("curl --url https://a.test https://b.test")!.url).toBe("https://a.test");
    expect(parseCurl("curl nonsense api.example.com/x")!.url).toBe("api.example.com/x");
    expect(parseCurl("curl {{base}}/users")!.url).toBe("{{base}}/users");
    expect(parseCurl("curl localhost:8080/health")!.url).toBe("localhost:8080/health");
  });

  test("headers: trimmed, 'Name:' dropped, 'Name;' empty", () => {
    const r = parseCurl("curl -H 'X-A:  1 ' -H 'X-Remove:' -H 'X-Empty;' -H 'nocolon' --header 'X-B: a:b' https://x.test")!;
    expect(rows(r.headers)).toEqual([["X-A", "1"], ["X-Empty", ""], ["X-B", "a:b"]]);
  });

  test("-A, -e and -b become headers; -b with a file is ignored", () => {
    const r = parseCurl("curl -A 'Bot/1' -e 'https://ref.test;auto' -b 'a=1; b=2' -b cookies.txt https://x.test")!;
    expect(rows(r.headers)).toEqual([["User-Agent", "Bot/1"], ["Referer", "https://ref.test"], ["Cookie", "a=1; b=2"]]);
  });

  test("-u and --user are basic auth; the first colon splits", () => {
    expect(parseCurl("curl -u alice:pa:ss https://x.test")!.auth).toEqual({ type: "basic", username: "alice", password: "pa:ss" });
    expect(parseCurl("curl --user alice https://x.test")!.auth).toEqual({ type: "basic", username: "alice", password: "" });
    expect(parseCurl("curl --oauth2-bearer t0k https://x.test")!.auth).toEqual({ type: "bearer", token: "t0k" });
  });

  test("JSON data: POST, pretty-printed", () => {
    const r = parseCurl(`curl https://x.test -H 'Content-Type: application/json' --data-raw '{"a":1,"b":[true]}'`)!;
    expect(r.method).toBe("POST");
    expect(r.body.mode).toBe("json");
    expect(r.body.raw).toBe('{\n  "a": 1,\n  "b": [\n    true\n  ]\n}');
  });

  test("JSON by look, without a Content-Type", () => {
    const r = parseCurl(`curl https://x.test -d '[1,2]'`)!;
    expect(r.body.mode).toBe("json");
    expect(r.body.raw).toBe("[\n  1,\n  2\n]");
  });

  test("JSON Content-Type with a body that does not parse keeps the text", () => {
    const r = parseCurl(`curl https://x.test -H 'content-type: application/json' -d '{oops'`)!;
    expect(r.body.mode).toBe("json");
    expect(r.body.raw).toBe("{oops");
  });

  test("--json adds Content-Type and Accept unless given", () => {
    const r = parseCurl(`curl --json '{"a":1}' https://x.test`)!;
    expect(rows(r.headers)).toEqual([["Content-Type", "application/json"], ["Accept", "application/json"]]);
    expect(r.body.mode).toBe("json");
    const r2 = parseCurl(`curl --json '{}' -H 'Accept: */*' https://x.test`)!;
    expect(rows(r2.headers)).toEqual([["Accept", "*/*"], ["Content-Type", "application/json"]]);
  });

  test("form data: several -d joined with &, values decoded", () => {
    const r = parseCurl("curl https://x.test -d 'a=1&b=two+words' --data 'c=%26' -d flag")!;
    expect(r.method).toBe("POST");
    expect(r.body.mode).toBe("form");
    expect(rows(r.body.form)).toEqual([["a", "1"], ["b", "two words"], ["c", "&"], ["flag", ""]]);
  });

  test("a malformed percent escape is kept as written", () => {
    const r = parseCurl("curl https://x.test -d 'a=100%'")!;
    expect(rows(r.body.form)).toEqual([["a", "100%"]]);
  });

  test("--data-urlencode encodes the content part", () => {
    const r = parseCurl("curl https://x.test --data-urlencode 'q=a b&c=d' --data-urlencode '=x'")!;
    expect(r.body.mode).toBe("form");
    expect(rows(r.body.form)).toEqual([["q", "a b&c=d"], ["x", ""]]);
    // the bare form encodes everything, so a space is no longer form-shaped text
    const r2 = parseCurl("curl https://x.test -H 'Content-Type: text/plain' --data-urlencode 'a b'")!;
    expect(r2.body).toMatchObject({ mode: "text", raw: "a%20b" });
  });

  test("XML by Content-Type, text otherwise", () => {
    expect(parseCurl("curl https://x.test -H 'Content-Type: text/xml' -d '<a>1</a>'")!.body).toMatchObject({ mode: "xml", raw: "<a>1</a>" });
    expect(parseCurl("curl https://x.test -H 'Content-Type: text/plain' -d 'a=1'")!.body).toMatchObject({ mode: "text", raw: "a=1" });
    expect(parseCurl("curl https://x.test -d 'hello world'")!.body).toMatchObject({ mode: "text", raw: "hello world" });
  });

  test("-G moves the data into the query", () => {
    const r = parseCurl("curl -G https://x.test/s?x=1 -d 'q=a' -d 'n=2'")!;
    expect(r.method).toBe("GET");
    expect(r.url).toBe("https://x.test/s?x=1&q=a&n=2");
    expect(rows(r.params)).toEqual([["x", "1"], ["q", "a"], ["n", "2"]]);
    expect(r.body.mode).toBe("none");
  });

  test("-I is HEAD; an explicit -X wins", () => {
    expect(parseCurl("curl -I https://x.test")!.method).toBe("HEAD");
    expect(parseCurl("curl --head -X GET https://x.test")!.method).toBe("GET");
  });

  test("-F: text and file fields, ;type= stripped from a file; --form-string is literal", () => {
    const r = parseCurl("curl https://x.test -F 'name=Jo' -F 'avatar=@/tmp/me.png;type=image/png' --form-string 'raw=@lit' -F novalue")!;
    expect(r.method).toBe("POST");
    expect(r.body.mode).toBe("multipart");
    expect(r.body.multipart.map((f) => [f.key, f.value, f.kind])).toEqual([
      ["name", "Jo", "text"],
      ["avatar", "/tmp/me.png", "file"],
      ["raw", "@lit", "text"],
      ["novalue", "", "text"],
    ]);
  });

  test("--data-binary @file and -T make a binary body", () => {
    const r = parseCurl("curl https://x.test --data-binary @/tmp/a.bin")!;
    expect(r.method).toBe("POST");
    expect(r.body.mode).toBe("binary");
    expect(r.body.file).toEqual({ path: "/tmp/a.bin" });
    const t = parseCurl("curl -T /tmp/up.txt https://x.test/up")!;
    expect(t.method).toBe("PUT");
    expect(t.body.file).toEqual({ path: "/tmp/up.txt" });
    expect(parseCurl("curl -X POST --upload-file f.txt https://x.test")!.method).toBe("POST");
    // stdin can't be imported
    expect(parseCurl("curl -T - https://x.test")!.body.mode).toBe("none");
  });

  test("--data-binary without @ is data", () => {
    expect(parseCurl("curl https://x.test --data-binary 'a=1'")!.body.mode).toBe("form");
  });

  test("a Chrome 'Copy as cURL (bash)' command", () => {
    const text = [
      "curl 'https://api.example.com/v1/users?limit=10' \\",
      "  -H 'accept: application/json' \\",
      "  -H 'authorization: Bearer abc' \\",
      "  -H 'content-type: application/json' \\",
      `  --data-raw $'{"name":"O\\'Brien"}' \\`,
      "  --compressed",
    ].join("\n");
    const r = parseCurl(text)!;
    expect(r.method).toBe("POST");
    expect(r.url).toBe("https://api.example.com/v1/users?limit=10");
    expect(rows(r.headers)).toEqual([["accept", "application/json"], ["authorization", "Bearer abc"], ["content-type", "application/json"]]);
    expect(JSON.parse(r.body.raw)).toEqual({ name: "O'Brien" });
  });

  test("a Chrome 'Copy as cURL (cmd)' command", () => {
    const text = 'curl ^"https://api.example.com/x?a=1^&b=2^" ^\n  -H ^"accept: */*^" ^\n  --data-raw ^"^{^\\^"k^\\^":1^}^"';
    const r = parseCurl(text)!;
    expect(r.url).toBe("https://api.example.com/x?a=1&b=2");
    expect(rows(r.headers)).toEqual([["accept", "*/*"]]);
    expect(r.body.mode).toBe("json");
    expect(JSON.parse(r.body.raw)).toEqual({ k: 1 });
  });
});

describe("toCurl then parseCurl", () => {
  const round = (p: Partial<Prepared>) => parseCurl(toCurl(prep(p), opts))!;

  test("method, URL and headers survive, quotes included", () => {
    const r = round({ method: "DELETE", url: "https://x.test/a?n=it's", headers: [{ key: "X-Q", value: `say "hi" it's` }, { key: "Accept", value: "*/*" }] });
    expect(r.method).toBe("DELETE");
    expect(r.url).toBe("https://x.test/a?n=it's");
    expect(rows(r.headers)).toEqual([["X-Q", `say "hi" it's`], ["Accept", "*/*"]]);
  });

  test("a JSON body", () => {
    const r = round({ method: "POST", headers: [{ key: "Content-Type", value: "application/json" }], body: { type: "text", content: '{"a":"b\'c","n":[1,2]}' } });
    expect(r.body.mode).toBe("json");
    expect(JSON.parse(r.body.raw)).toEqual({ a: "b'c", n: [1, 2] });
  });

  test("a multi-line text body keeps its newlines", () => {
    const r = round({ method: "POST", headers: [{ key: "Content-Type", value: "text/plain" }], body: { type: "text", content: "line 1\nline 'two'\n\tend" } });
    expect(r.body).toMatchObject({ mode: "text", raw: "line 1\nline 'two'\n\tend" });
  });

  test("form fields with reserved characters", () => {
    const r = round({ method: "POST", body: { type: "formUrlEncoded", fields: [{ key: "q", value: "a b&c=d+e%" }, { key: "x", value: "" }] } });
    expect(r.body.mode).toBe("form");
    expect(rows(r.body.form)).toEqual([["q", "a b&c=d+e%"], ["x", ""]]);
  });

  test("multipart text and file fields", () => {
    const r = round({ method: "POST", body: { type: "multipart", fields: [{ key: "t", value: "v w", kind: "text" }, { key: "f", value: "/tmp/it's.png", kind: "file" }] } });
    expect(r.body.multipart.map((f) => [f.key, f.value, f.kind])).toEqual([["t", "v w", "text"], ["f", "/tmp/it's.png", "file"]]);
  });

  test("a form field name with reserved characters", () => {
    const r = round({ method: "POST", body: { type: "formUrlEncoded", fields: [{ key: "a b&c=d", value: "1" }] } });
    expect(rows(r.body.form)).toEqual([["a b&c=d", "1"]]);
  });

  test("multipart text that -F would read as a file or part options", () => {
    const r = round({ method: "POST", body: { type: "multipart", fields: [{ key: "h", value: "@alice", kind: "text" }, { key: "l", value: "<b>", kind: "text" }, { key: "t", value: "x;type=text/plain", kind: "text" }] } });
    expect(r.body.multipart.map((f) => [f.key, f.value, f.kind])).toEqual([["h", "@alice", "text"], ["l", "<b>", "text"], ["t", "x;type=text/plain", "text"]]);
  });

  test("an empty header stays, sent empty", () => {
    const r = round({ headers: [{ key: "X-Empty", value: "" }] });
    expect(rows(r.headers)).toEqual([["X-Empty", ""]]);
  });

  test("a binary file body", () => {
    const r = round({ method: "PUT", body: { type: "file", path: "/tmp/a b.bin" } });
    expect(r.method).toBe("PUT");
    expect(r.body.file).toEqual({ path: "/tmp/a b.bin" });
  });
});
