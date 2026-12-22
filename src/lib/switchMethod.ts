/**
 * What picking method `m` in the method menu changes on a request. gRPC, WebSocket, Socket.IO, Kafka, MQTT and Pub/Sub
 * bring their own settings and a message body; GraphQL takes a JSON body that already is one ({ "query": … }),
 * and leaving it for a plain method keeps its payload as the JSON body.
 */
import type { BodyMode, RequestDef } from "../types";
import { defaultGql, gqlFromJson, gqlPayload, isGql } from "./graphql";
import { defaultGrpc } from "./grpc";
import { defaultWs } from "./ws";
import { defaultSio } from "./sio";
import { defaultKafka } from "./kafka";
import { defaultMqtt } from "./mqtt";
import { defaultPubsub } from "./pubsub";
import { isNonHttp, kindOf, PROTOCOL_BAGS } from "./kinds";

/** Clears any protocol bag that does not belong to `targetMethod` so dead bags never linger or leak ghost variables. */
function clearOtherBags(req: RequestDef, targetMethod: string): Partial<RequestDef> {
  const keep = kindOf(targetMethod).bag;
  const clear: Partial<RequestDef> = {};
  for (const bag of PROTOCOL_BAGS) {
    if (bag !== keep && req[bag] !== undefined) clear[bag] = undefined;
  }
  return clear;
}

export function switchMethod(req: RequestDef, m: string): Partial<RequestDef> {
  const cleared = clearOtherBags(req, m);
  if (m === "GQL") return { ...cleared, method: "GQL", gql: req.gql ?? (req.body.mode === "json" ? gqlFromJson(req.body.raw) : null) ?? defaultGql() };
  if (isGql(req) && !isNonHttp(m) && req.body.mode === "none") return { ...cleared, method: m, body: { ...req.body, mode: "json", raw: gqlPayload(req.gql ?? defaultGql()) } };
  if (m === "GRPC") return { ...cleared, method: "GRPC", grpc: req.grpc ?? defaultGrpc(req.url), body: { ...req.body, mode: "json" } };
  // a message body: text stays text, anything else becomes JSON
  const mode: BodyMode = req.body.mode === "text" ? "text" : "json";
  const body = { ...req.body, mode };
  switch (m) {
    case "WS":
      return { ...cleared, method: "WS", ws: req.ws ?? defaultWs(), body };
    case "SIO":
      return { ...cleared, method: "SIO", sio: req.sio ?? defaultSio(), body };
    case "KAFKA":
      return { ...cleared, method: "KAFKA", kafka: req.kafka ?? defaultKafka(), body };
    case "MQTT":
      return { ...cleared, method: "MQTT", mqtt: req.mqtt ?? defaultMqtt(), body };
    case "PUBSUB":
      return { ...cleared, method: "PUBSUB", pubsub: req.pubsub ?? defaultPubsub(), body };
  }
  return { ...cleared, method: m };
}
