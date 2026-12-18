import { describe, expect, it } from "vitest";
import { cloudStorageUsage } from "./cloud-storage-usage";
import type { MusicTrack } from "./music";

const collections = [
  { id: "album", name: "Na nuvem", kind: "album" as const },
  { id: "device", name: "No aparelho", kind: "album" as const, local: true },
];
const tracks: MusicTrack[] = [
  {
    id: "t",
    album_id: "album",
    title: "Música",
    artist: "Artista",
    duration: 1,
    storage_path: "owner/album/t.mp3",
  },
];
describe("cloud storage accounting", () => {
  it("counts stored songs and covers, excludes other owners and deduplicates paths", () => {
    const usage = cloudStorageUsage(
      "owner",
      [
        { path: "owner/album/t.mp3", bytes: 2048 },
        { path: "owner/album/cover", bytes: 512 },
        { path: "owner/album/t.mp3", bytes: 2048 },
        { path: "someone/album/t.mp3", bytes: 9000 },
        { path: "owner-other/album/t.mp3", bytes: 8000 },
      ],
      collections,
      tracks,
    );
    expect(usage.bytes).toBe(2560);
    expect(usage.files).toBe(2);
    expect(usage.albums).toEqual([
      { id: "album", name: "Na nuvem", bytes: 2560, files: 2, songs: 1, unknown: 0 },
    ]);
  });
  it("accounts for unlinked files without attributing them to device albums", () => {
    const usage = cloudStorageUsage(
      "owner",
      [{ path: "owner/device/orphan.mp3", bytes: 1024 }],
      collections,
      tracks,
    );
    expect(usage.albums[0]?.id).toBe("other");
    expect(usage.bytes).toBe(1024);
  });
  it("does not invent a quota or treat unknown file sizes as complete usage", () => {
    const usage = cloudStorageUsage(
      "owner",
      [{ path: "owner/album/cover", bytes: null }],
      collections,
      tracks,
    );
    expect(usage.capacity).toBeNull();
    expect(usage.unknown).toBe(1);
    expect(usage.files).toBe(1);
  });
});
