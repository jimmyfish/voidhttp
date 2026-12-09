import { describe, expect, it } from "bun:test";
import { jsoncProblem } from "./jsonc";

describe("jsoncProblem", () => {
  it("passes JSONC the send accepts", () => {
    expect(jsoncProblem("")).toBeNull();
    expect(jsoncProblem("  // nothing yet\n")).toBeNull();
    expect(jsoncProblem('{ "a": 1, "b": [true, null, -2.5e3, "x\\n\\u00e9"], }')).toBeNull();
    expect(jsoncProblem('{\n  // who\n  "id": {{userId}}, /* inline */ "pw": "{{password}}",\n  {{key}}: 1\n}')).toBeNull();
    expect(jsoncProblem("[1, 2, ]")).toBeNull();
    expect(jsoncProblem("{}")).toBeNull();
  });

  it("flags an unquoted key where it starts", () => {
    const src = '{\n  "username": "0076511d", kontol: true,\n  "app_id": "ambis"\n}';
    expect(jsoncProblem(src)).toEqual({ message: 'Keys need double quotes: "kontol"', line: 2, col: 27, at: src.indexOf("kontol"), len: 6 });
  });

  it("names the mistake", () => {
    expect(jsoncProblem('{ "a": 1 "b": 2 }')?.message).toBe("Missing , before \"");
    expect(jsoncProblem('{ "a" 1 }')?.message).toBe("Missing : after the key, before 1");
    expect(jsoncProblem('{ "a": }')?.message).toBe("Expected a value before }");
    expect(jsoncProblem('{ "a": hello }')?.message).toBe("hello is not a value: quote it if it is text");
    expect(jsoncProblem("{ 'a': 1 }")?.message).toBe("Keys need double quotes");
    expect(jsoncProblem('{ "a": 1')?.message).toBe("Missing } at the end");
    expect(jsoncProblem('{ "a": "b\n}')).toMatchObject({ message: 'This string is not closed: add "', line: 1, col: 8, len: 2 });
    // at the end of the text: the last character before it
    expect(jsoncProblem('{ "a": 1\n\n')).toMatchObject({ message: "Missing } at the end", line: 1, col: 8, len: 1 });
    expect(jsoncProblem('{} {}')?.message).toBe("Unexpected { after the end of the JSON");
    expect(jsoncProblem('{ "a": 01 }')?.message).toBe("01 is not a value");
    expect(jsoncProblem('{ "a": "\\x" }')?.message).toBe("\\x is not an escape JSON knows");
    expect(jsoncProblem('{ "a": {{v }')?.message).toBe("This variable is not closed: add }}");
    expect(jsoncProblem("/* open")?.message).toBe("This comment is not closed: add */");
  });
});
