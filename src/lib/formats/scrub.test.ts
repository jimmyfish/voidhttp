import { describe, expect, test } from "bun:test";
import type { Auth, Collection, FolderNode, RequestBody, RequestNode, TreeNode } from "../../types";
import { blankJwt, blankOAuth2 } from "../auth";
import { kv, newRequest, uid } from "../model";
import { blankHarEnv, blankSecretKv, blankValues, scrubRequest, secretVarNames, stripUserinfo } from "./scrub";

const req = (partial: Partial<RequestNode> = {}): RequestNode => ({ type: "request", ...newRequest(partial), ...partial });
const folder = (name: string, children: TreeNode[], extra: Partial<FolderNode> = {}): FolderNode => ({ type: "folder", id: uid(), name, children, ...extra });
const collection = (children: TreeNode[], extra: Partial<Collection> = {}): Collection => ({ id: uid(), name: "C", children, variables: [], ...extra });
const body = (b: Partial<RequestBody>): RequestBody => ({ mode: "none", raw: "", form: [], multipart: [], ...b });
const pairs = (list: { key: string; value: string }[]) => list.map((r) => [r.key, r.value]);

describe("stripUserinfo", () => {
  test("a URL without credentials comes back exactly as it was", () => {
    for (const u of ["https://host/x", "https://{{host}}:{{port}}/x", "host/path?q=1", "not a url at all", ""]) expect(stripUserinfo(u)).toBe(u);
  });

  test("a literal password goes, the user name stays", () => {
    expect(stripUserinfo("https://user:pass@host/x")).toBe("https://user@host/x");
    expect(stripUserinfo("  https://u:pw12345@h  ")).toBe("https://u@h/");
  });

  test("a user name standing alone as a token goes", () => {
    expect(stripUserinfo("https://tok@host")).toBe("https://host/");
    expect(stripUserinfo("https://u:@host")).toBe("https://host/");
    expect(stripUserinfo("https://tok:x-oauth-basic@host/a")).toBe("https://host/a");
    // a password of three characters or fewer is read as a placeholder
    expect(stripUserinfo("http://a:b%40c@h/")).toBe("http://h/");
  });

  test("{{variables}} stay", () => {
    expect(stripUserinfo("https://{{u}}:{{p}}@host")).toBe("https://{{u}}:{{p}}@host");
    // a variable password may be empty once filled in: the literal user name is the credential
    expect(stripUserinfo("https://u:{{p}}@host")).toBe("https://:{{p}}@host/");
  });

  test("templates the URL parser refuses are scanned", () => {
    expect(stripUserinfo("user:secretpw@{{host}}:{{port}}/x")).toBe("user@{{host}}:{{port}}/x");
    expect(stripUserinfo("https://u:longpass@{{host}}:{{port}}/p?q=1")).toBe("https://u@{{host}}:{{port}}/p?q=1");
  });
});

describe("blankSecretKv", () => {
  test("empties secret-looking rows unless they hold a variable", () => {
    const rows = [kv("Authorization", "Bearer abc"), kv("X-Api-Key", "{{k}}"), kv("Accept", "json"), kv("client_secret", "s"), kv("PIN", "1234")];
    expect(pairs(blankSecretKv(rows))).toEqual([
      ["Authorization", ""],
      ["X-Api-Key", "{{k}}"],
      ["Accept", "json"],
      ["client_secret", ""],
      ["PIN", ""],
    ]);
  });
});

describe("scrubRequest", () => {
  test("URL query, params, headers and form rows", () => {
    const r = scrubRequest(
      newRequest({
        url: "https://h/x?api_key=abc&page=2&token={{t}}",
        headers: [kv("Authorization", "Bearer abc"), kv("X-Token", "{{tok}}"), kv("Accept", "json")],
        params: [kv("api_key", "abc"), kv("page", "2")],
        body: body({ mode: "form", form: [kv("password", "x"), kv("user", "ada")] }),
      }),
    );
    expect(r.url).toBe("https://h/x?api_key&page=2&token={{t}}");
    expect(pairs(r.params)).toEqual([
      ["api_key", ""],
      ["page", "2"],
    ]);
    expect(pairs(r.headers)).toEqual([
      ["Authorization", ""],
      ["X-Token", "{{tok}}"],
      ["Accept", "json"],
    ]);
    expect(pairs(r.body.form)).toEqual([
      ["password", ""],
      ["user", "ada"],
    ]);
  });

  test("a URL with nothing secret is untouched", () => {
    expect(scrubRequest(newRequest({ url: "https://h/x?page=2" })).url).toBe("https://h/x?page=2");
  });

  test("JSON body: secret fields, nested values, numbers, comments and unquoted variables", () => {
    const raw = '{"password": "p", "user": "u", "nested": {"secret": ["a", {"x": "b"}]}, "pin": 1234, "tokenCount": 5, "ok": "{{v}}", "apiKey": {{k}} // c\n}';
    expect(scrubRequest(newRequest({ body: body({ mode: "json", raw }) })).body.raw).toBe(
      '{"password": "", "user": "u", "nested": {"secret": ["", {"x": ""}]}, "pin": "", "tokenCount": 5, "ok": "{{v}}", "apiKey": {{k}} // c\n}',
    );
  });

  test("a variable in a secret field stays", () => {
    const raw = '{"token": "{{t}}", "password": ""}';
    expect(scrubRequest(newRequest({ body: body({ mode: "json", raw }) })).body.raw).toBe(raw);
  });

  test("XML body: secret elements emptied, variables kept", () => {
    const raw = "<a><password>pw</password><ns:apiKey a='1'>k</ns:apiKey><name>Ada</name><token>{{t}}</token></a>";
    expect(scrubRequest(newRequest({ body: body({ mode: "xml", raw }) })).body.raw).toBe("<a><password></password><ns:apiKey a='1'></ns:apiKey><name>Ada</name><token>{{t}}</token></a>");
  });

  test("plain text stays; text that looks like JSON is scrubbed", () => {
    expect(scrubRequest(newRequest({ body: body({ mode: "text", raw: "password=abc" }) })).body.raw).toBe("password=abc");
    expect(scrubRequest(newRequest({ body: body({ mode: "text", raw: '{"secret":"s"}' }) })).body.raw).toBe('{"secret":""}');
  });

  test("auth: literal secrets emptied, variables and identifiers kept", () => {
    const scrub = (auth: Auth) => scrubRequest(newRequest({ auth })).auth;
    expect(scrub({ type: "bearer", token: "lit" })).toEqual({ type: "bearer", token: "" });
    expect(scrub({ type: "bearer", token: "{{t}}" })).toEqual({ type: "bearer", token: "{{t}}" });
    expect(scrub({ type: "basic", username: "ada", password: "hunter22" })).toEqual({ type: "basic", username: "ada", password: "" });
    // `curl -u sk_live_…:` — the user name is the key itself
    expect(scrub({ type: "basic", username: "sk_live_abc", password: "" })).toEqual({ type: "basic", username: "", password: "" });
    expect(scrub({ type: "basic", username: "{{u}}", password: "{{p}}" })).toEqual({ type: "basic", username: "{{u}}", password: "{{p}}" });
    expect(scrub({ type: "apikey", key: "X-Key", value: "v", in: "header" })).toEqual({ type: "apikey", key: "X-Key", value: "", in: "header" });
    expect(scrub({ ...blankOAuth2(), clientId: "cid", clientSecret: "cs", password: "{{pw}}" })).toMatchObject({ clientId: "cid", clientSecret: "", password: "{{pw}}" });
    expect(scrub({ ...blankJwt(), secret: "shh", payload: '{"sub":"1","password":"p"}' })).toMatchObject({ secret: "", payload: '{"sub":"1","password":""}' });
    expect(scrub({ type: "digest", username: "u", password: "p" })).toEqual({ type: "digest", username: "u", password: "" });
    expect(scrub({ type: "awsv4", accessKey: "AK", secretKey: "SK", sessionToken: "{{st}}", region: "r", service: "s", in: "header" })).toMatchObject({ accessKey: "AK", secretKey: "", sessionToken: "{{st}}" });
  });

  test("GraphQL variables and subscription payloads are scrubbed like JSON", () => {
    const r = scrubRequest(newRequest({ method: "GQL", gql: { query: "{ me }", variables: '{"token":"abc","n":1}', sub: { protocol: "graphql-ws", payload: '{"authToken":"x"}' } } }));
    expect(r.gql?.variables).toBe('{"token":"","n":1}');
    expect(r.gql?.sub?.payload).toBe('{"authToken":""}');
  });

  test("a password in the URL goes too", () => {
    expect(scrubRequest(newRequest({ url: "https://ada:hunter22@h/x" })).url).toBe("https://ada@h/x");
  });
});

describe("secretVarNames", () => {
  test("finds credential variables whatever they are called, following values through", () => {
    const c = collection(
      [
        folder("F", [req({ url: "{{base}}/a", auth: { type: "bearer", token: "{{jwt}}" }, body: body({ mode: "json", raw: '{"password":"{{bp}}"}' }) })], {
          auth: { type: "basic", username: "{{fu}}", password: "" },
        }),
      ],
      {
        auth: { type: "bearer", token: "{{colTok}}" },
        headers: [kv("X-Api-Key", "{{hk}}")],
        variables: [kv("jwt", "Bearer {{inner}}"), kv("inner", "abcdefgh"), kv("base", "https://u:{{pw}}@h/x"), kv("plain", "hello")],
      },
    );
    expect([...secretVarNames(c)].sort()).toEqual(["bp", "colTok", "fu", "hk", "inner", "jwt", "pw"]);
  });

  test("an environment layer is followed too", () => {
    const c = collection([req({ auth: { type: "bearer", token: "{{tok}}" } })]);
    expect([...secretVarNames(c, [kv("tok", "{{real}}")])].sort()).toEqual(["real", "tok"]);
  });

  test("an empty collection has none", () => {
    expect(secretVarNames(collection([])).size).toBe(0);
  });
});

describe("blankValues", () => {
  const c = collection(
    [
      folder("F", [req({ name: "r", url: "{{base}}/a", auth: { type: "bearer", token: "{{jwt}}" }, headers: [kv("Authorization", "Bearer lit")] })], {
        auth: { type: "basic", username: "u", password: "folderpw" },
        headers: [kv("X-Secret", "lit"), kv("X-Plain", "p")],
      }),
    ],
    {
      auth: { type: "apikey", key: "k", value: "literal", in: "header" },
      variables: [
        kv("jwt", "Bearer {{inner}}"),
        kv("inner", "abcdefgh"),
        kv("base", "https://u:{{pw}}@h/x?api_key=lit"),
        kv("plain", "hello"),
        kv("password", "lit"),
        kv("json", '{"secret":"s","a":"b"}'),
        kv("email", "alice@example.com"),
        kv("addr", "user:pass@db.example.com:5432"),
      ],
    },
  );
  const out = blankValues(c, [{ id: uid(), name: "E", variables: [kv("x", "1"), kv("y", "2")] }]);

  test("environment values are all emptied", () => {
    expect(pairs(out.environments[0].variables)).toEqual([
      ["x", ""],
      ["y", ""],
    ]);
  });

  test("collection variables: credentials emptied, addresses and JSON scrubbed, the rest kept", () => {
    expect(pairs(out.collection.variables)).toEqual([
      ["jwt", ""],
      ["inner", ""],
      ["base", "https://:{{pw}}@h/x?api_key"],
      ["plain", "hello"],
      ["password", ""],
      ["json", '{"secret":"","a":"b"}'],
      // an e-mail address is no URL with a password
      ["email", "alice@example.com"],
      ["addr", "user@db.example.com:5432"],
    ]);
  });

  test("collection and folder levels and requests are scrubbed", () => {
    expect(out.collection.auth).toEqual({ type: "apikey", key: "k", value: "", in: "header" });
    const f = out.collection.children[0] as FolderNode;
    expect(f.auth).toEqual({ type: "basic", username: "u", password: "" });
    expect(pairs(f.headers!)).toEqual([
      ["X-Secret", ""],
      ["X-Plain", "p"],
    ]);
    const r = f.children[0] as RequestNode;
    expect(r.auth).toEqual({ type: "bearer", token: "{{jwt}}" });
    expect(pairs(r.headers)).toEqual([["Authorization", ""]]);
  });

  test("does not change the input", () => {
    expect(c.variables[1].value).toBe("abcdefgh");
    expect((c.auth as { value: string }).value).toBe("literal");
  });

  test("example requests are scrubbed and the response URL is the scrubbed template", () => {
    const r = req({ name: "r", url: "https://h/x?token=abc" });
    r.examples = [
      {
        id: uid(),
        name: "OK",
        savedAt: 0,
        masked: [],
        request: newRequest({ url: "https://h/x?token=abc" }),
        response: { status: 200, statusText: "OK", httpVersion: "HTTP/1.1", url: "https://h/x?token=abc", headers: [], body: "{}", bodyEncoding: "utf8", size: 2, elapsedMs: 1 },
      },
    ];
    const back = blankValues(collection([r]), []).collection.children[0] as RequestNode;
    expect(back.url).toBe("https://h/x?token");
    expect(back.examples?.[0].request.url).toBe("https://h/x?token");
    expect(back.examples?.[0].response?.url).toBe("https://h/x?token");
  });
});

describe("blankHarEnv", () => {
  test("credential variables emptied, addresses keep their host", () => {
    const c = collection([req({ auth: { type: "bearer", token: "{{jwt}}" } })]);
    expect(pairs(blankHarEnv(c, [kv("jwt", "Bearer xyz"), kv("host", "https://h"), kv("api_token", "t"), kv("url", "https://a:b@h/?token=zz&x=1")]))).toEqual([
      ["jwt", ""],
      ["host", "https://h"],
      ["api_token", ""],
      ["url", "https://h/?token&x=1"],
    ]);
  });
});
