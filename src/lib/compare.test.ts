import { describe, expect, test } from "bun:test";
import type { Collection, Example, FolderNode, RequestNode, RequestTab } from "../types";
import { examplesOf } from "./compare";
import { newRequest } from "./model";

const req = (id: string, partial: Partial<RequestNode> = {}): RequestNode => ({ ...newRequest({ id, name: id, url: "grpc://localhost:50051" }), type: "request", ...partial });
const example = (id: string): Example => ({ id, name: id, savedAt: 0 }) as Example;

function fixture(): Collection[] {
  const withExamples = req("with", { examples: [example("e1")] });
  const folder: FolderNode = { type: "folder", id: "f1", name: "Folder", children: [req("bare"), withExamples] };
  return [{ id: "c1", name: "Shop", variables: [], children: [folder] }];
}

const tab = (savedRef?: RequestTab["savedRef"]): RequestTab => ({ kind: "request", id: "t1", request: newRequest({ id: "r", name: "r", url: "" }), savedRef }) as RequestTab;

describe("examplesOf", () => {
  // ComparePicker reads it inside useStore: zustand 5 re-renders on every new reference, so a fresh []
  // on each call loops until React gives up ("Maximum update depth exceeded") and the window goes blank
  test.each([
    ["an unsaved tab", tab()],
    ["a missing collection", tab({ collectionId: "gone", nodeId: "bare" })],
    ["a missing request", tab({ collectionId: "c1", nodeId: "gone" })],
    ["a folder, not a request", tab({ collectionId: "c1", nodeId: "f1" })],
    ["a request with no examples", tab({ collectionId: "c1", nodeId: "bare" })],
  ])("returns the same empty list on every call for %s", (_, t) => {
    const first = examplesOf(fixture(), t);
    expect(first).toEqual([]);
    expect(examplesOf(fixture(), t)).toBe(first);
  });

  test("returns the request's own examples list, not a copy", () => {
    const cols = fixture();
    const t = tab({ collectionId: "c1", nodeId: "with" });
    const node = (cols[0].children[0] as FolderNode).children[1] as RequestNode;
    expect(examplesOf(cols, t)).toBe(node.examples!);
    expect(examplesOf(cols, t)).toBe(examplesOf(cols, t));
  });
});
