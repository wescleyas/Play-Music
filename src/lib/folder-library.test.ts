import { describe, expect, it } from "vitest";
import {
  diffFolderScan,
  excludeAlbum,
  excludeSong,
  folderAlbumName,
  groupFolderEntries,
  type FolderEntry,
} from "./folder-library";

const entry = (path: string, size = 10, modified = 1): FolderEntry => ({
  root: "r1",
  rootName: "Música",
  path,
  size,
  modified,
});

describe("folder albums", () => {
  it("checks a large unchanged scan in linear work rather than searching it once per song", () => {
    let pathReads = 0;
    const scanned = Array.from({ length: 1000 }, (_, i): FolderEntry => ({
      ...entry(`Album/${i}.mp3`),
      get path() { pathReads++; return `Album/${i}.mp3`; },
    }));
    const known = Array.from({ length: 1000 }, (_, i) => ({
      id: String(i), folder_ref: { root: "r1", path: `Album/${i}.mp3`, size: 10, modified: 1 },
    }));
    const diff = diffFolderScan(known, scanned, "r1");
    expect(diff).toEqual({ added: [], removedIds: [] });
    expect(pathReads).toBeLessThan(6000);
  });
  it("uses each song's own folder as the album, and the root name for loose files", () => {
    expect(folderAlbumName(entry("Rock/Banda/01.mp3"))).toBe("Banda");
    expect(folderAlbumName(entry("Jazz/02.mp3"))).toBe("Jazz");
    expect(folderAlbumName(entry("solta.mp3"))).toBe("Música");
  });

  it("groups one album per subfolder in track order and skips removed albums", () => {
    const groups = groupFolderEntries(
      [entry("Jazz/10.mp3"), entry("Jazz/2.mp3"), entry("Rock/1.mp3")],
      ["rock"],
    );
    expect([...groups.keys()]).toEqual(["Jazz"]);
    expect(groups.get("Jazz")?.map((e) => e.path)).toEqual(["Jazz/2.mp3", "Jazz/10.mp3"]);
  });

  it("finds new, deleted and changed files without touching unchanged ones", () => {
    const existing = [
      { id: "a", folder_ref: { root: "r1", path: "A/1.mp3", size: 10, modified: 1 } },
      { id: "b", folder_ref: { root: "r1", path: "A/2.mp3", size: 10, modified: 1 } },
      { id: "c", folder_ref: { root: "r1", path: "A/3.mp3", size: 10, modified: 1 } },
      { id: "x", folder_ref: { root: "other", path: "A/9.mp3", size: 10, modified: 1 } },
    ];
    const diff = diffFolderScan(
      existing,
      [entry("A/1.mp3"), entry("A/3.mp3", 20, 2), entry("A/4.mp3")],
      "r1",
    );
    expect(diff.added.map((e) => e.path)).toEqual(["A/3.mp3", "A/4.mp3"]);
    expect(diff.removedIds.sort()).toEqual(["b", "c"]);
  });

  it("keeps a removed song hidden when the folder is scanned again", () => {
    const root = excludeSong(
      { id: "r1", name: "Música", kind: "desktop", excluded: [] },
      "Jazz/1.mp3",
    );
    const groups = groupFolderEntries(
      [entry("Jazz/1.mp3"), entry("Jazz/2.mp3")],
      root.excluded,
      root.excludedPaths,
    );
    expect(groups.get("Jazz")?.map((e) => e.path)).toEqual(["Jazz/2.mp3"]);
  });

  it("remembers a removed album once", () => {
    const root = { id: "r1", name: "Música", kind: "desktop" as const, excluded: [] };
    expect(excludeAlbum(excludeAlbum(root, "Rock"), "rock").excluded).toEqual(["Rock"]);
  });
});
