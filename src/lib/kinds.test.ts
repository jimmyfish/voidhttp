import { describe, expect, test } from "bun:test";
import { isNonHttp, kindName } from "./kinds";

describe("isNonHttp", () => {
  test("gRPC, the sockets and the brokers are not HTTP", () => {
    for (const m of ["GRPC", "WS", "SIO", "KAFKA", "MQTT", "PUBSUB"]) expect(isNonHttp(m)).toBe(true);
  });

  test("plain methods and GraphQL are HTTP", () => {
    for (const m of ["GET", "POST", "PUT", "DELETE", "GQL", "HEAD", "PROPFIND"]) expect(isNonHttp(m)).toBe(false);
  });

  test("a typed-in method that names a prototype key is HTTP", () => {
    for (const m of ["constructor", "toString", "hasOwnProperty", "__proto__", ""]) expect(isNonHttp(m)).toBe(false);
  });

  test("case matters: methods are stored upper case", () => {
    expect(isNonHttp("grpc")).toBe(false);
  });
});

describe("kindName", () => {
  test("each kind's display name", () => {
    expect(kindName("GQL")).toBe("GraphQL");
    expect(kindName("GRPC")).toBe("gRPC");
    expect(kindName("WS")).toBe("WebSocket");
    expect(kindName("SIO")).toBe("Socket.IO");
    expect(kindName("KAFKA")).toBe("Kafka");
    expect(kindName("MQTT")).toBe("MQTT");
    expect(kindName("PUBSUB")).toBe("Pub/Sub");
  });

  test("anything else comes back as it is", () => {
    for (const m of ["GET", "POST", "PROPFIND", "constructor", "toString", ""]) expect(kindName(m)).toBe(m);
  });
});
