import { describe, expect, it, vi } from "vitest";
import { parseResume, parseRecent, recordRecent, resumeStore } from "./music-resume";

describe("recently played", () => {
  it("puts the latest song first without duplicates", () => {
    expect(recordRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });
  it("keeps at most the limit", () => {
    expect(recordRecent(["a", "b", "c"], "d", 3)).toEqual(["d", "a", "b"]);
  });
  it("ignores broken saved history", () => {
    expect(parseRecent("{oops")).toEqual([]);
    expect(parseRecent('["a", 2, "b"]')).toEqual(["a", "b"]);
  });
});

describe("continue listening", () => {
  it("persists position without rewriting queue membership and keeps legacy compatibility", () => {
    const write = vi.spyOn(Storage.prototype, "setItem");
    resumeStore.clear();
    resumeStore.save({ trackId: "t", queueIds: ["t", "u"], at: 1 });
    resumeStore.savePosition("t", 42);
    expect(resumeStore.load()).toEqual({ trackId: "t", queueIds: ["t", "u"], at: 42 });
    expect(write.mock.calls.filter(([key]) => key === "music-online:resume")).toHaveLength(1);
    expect(write.mock.calls.filter(([key]) => key === "music-online:position")).toHaveLength(1);
    resumeStore.clear();
    write.mockRestore();
  });
  it("reads a saved song and position", () => {
    expect(parseResume('{"trackId":"t","queueIds":["t","u"],"at":42.5}')).toEqual({
      trackId: "t",
      queueIds: ["t", "u"],
      at: 42.5,
    });
  });
  it("rejects invalid saved positions", () => {
    expect(parseResume('{"trackId":"t","queueIds":[],"at":-1}')).toBeNull();
    expect(parseResume('{"trackId":1,"queueIds":[],"at":3}')).toBeNull();
    expect(parseResume("nope")).toBeNull();
  });
});

import { recordPlay, mostPlayed, parsePlays } from "./music-resume";
describe("most played", () => {
  it("counts plays and lists songs played at least twice, most first", () => {
    let c: Record<string, number> = {};
    for (const id of ["a", "b", "b", "c", "c", "c"]) c = recordPlay(c, id);
    expect(mostPlayed(c)).toEqual(["c", "b"]);
  });
  it("ignores broken stored data", () => {
    expect(parsePlays("[1]")).toEqual({});
    expect(parsePlays('{"a":2,"b":"x"}')).toEqual({ a: 2 });
  });
});
