import { describe, expect, it } from "vitest";
import { browseCollections } from "./music-browse";
import type { MusicCollection } from "./music";

const rows: MusicCollection[] = [
  { id: "c1", name: "Ao Vivo", kind: "album" },
  { id: "l1", name: "ao vivo", kind: "album", local: true },
  { id: "c2", name: "Só Nuvem", kind: "album" },
];
describe("Todos", () => {
  it("shows the local album instead of the cloud duplicate", () => {
    expect(browseCollections(rows, "", "all", "original").map((r) => r.id)).toEqual(["l1", "c2"]);
  });
});
