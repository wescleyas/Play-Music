import { expect, it } from "vitest";
import { deviceAlbumUsage, formatBytes, offlineStatus, offlineDownloadPlan } from "./device-usage";

const file = (size: number) => new File([new Uint8Array(size)], "a.mp3");

it("sums device album sizes and flags albums also in the cloud", () => {
  const usage = deviceAlbumUsage(
    [
      { id: "l1", name: "Rock", kind: "album", local: true },
      { id: "l2", name: "Jazz", kind: "album", local: true },
      { id: "c1", name: "rock", kind: "album" },
    ],
    [
      {
        id: "a",
        album_id: "l1",
        title: "A",
        artist: "",
        duration: 1,
        local: true,
        file: file(300),
      },
      {
        id: "b",
        album_id: "l1",
        title: "B",
        artist: "",
        duration: 1,
        local: true,
        file: file(200),
      },
      {
        id: "c",
        album_id: "l2",
        title: "C",
        artist: "",
        duration: 1,
        local: true,
        file: file(100),
      },
      { id: "d", album_id: "c1", title: "D", artist: "", duration: 1, storage_path: "x" },
    ],
  );
  expect(usage.map((u) => [u.name, u.songs, u.bytes, u.inCloud])).toEqual([
    ["Rock", 2, 500, true],
    ["Jazz", 1, 100, false],
  ]);
});

it("formats sizes in Portuguese", () => {
  expect(formatBytes(5 * 1024 * 1024)).toBe("5,0 MB");
});

it("counts stored bytes without an eagerly opened File", () => {
  const usage = deviceAlbumUsage([{ id: "a", name: "Stored", kind: "album", local: true }], [{ id: "t", album_id: "a", title: "T", artist: "", duration: 1, local: true, device_bytes: 1234 }]);
  expect(usage[0]?.bytes).toBe(1234);
});

it("counts how much of a cloud album is already saved for offline listening", () => {
  const cloud = [
    { id: "c1", album_id: "a", title: "1", artist: "", duration: 1, storage_path: "p1" },
    { id: "c2", album_id: "a", title: "2", artist: "", duration: 1, storage_path: "p2" },
  ];
  const copy = {
    id: "l1",
    album_id: "l",
    title: "1",
    artist: "",
    duration: 1,
    local: true,
    source_id: "c1",
  };
  expect(offlineStatus(cloud, [...cloud, copy])).toEqual({ total: 2, saved: 1, complete: false });
  expect(
    offlineStatus(cloud, [...cloud, copy, { ...copy, id: "l2", source_id: "c2" }]).complete,
  ).toBe(true);
});

it("plans several selected albums once and skips saved songs, local albums and unselected albums", () => {
  const collections = [
    { id: "a", name: "A", kind: "album" as const },
    { id: "b", name: "B", kind: "album" as const },
    { id: "hidden", name: "Hidden", kind: "album" as const },
    { id: "local", name: "Local", kind: "album" as const, local: true },
  ];
  const track = {
    id: "one",
    album_id: "a",
    title: "One",
    artist: "Artist",
    duration: 1,
    storage_path: "one.mp3",
  };
  const plan = offlineDownloadPlan(["a", "b", "a", "local"], collections, [
    track,
    track,
    { ...track, id: "saved" },
    { ...track, id: "copy", local: true, source_id: "saved" },
    { ...track, id: "two", album_id: "b" },
    { ...track, id: "hidden", album_id: "hidden" },
    { ...track, id: "local", album_id: "local", local: true },
  ]);
  expect(plan.albums.map((c) => c.id)).toEqual(["a", "b"]);
  expect(plan.tracks.map((t) => t.id)).toEqual(["one", "two"]);
});

it("excludes albums with no missing stored songs from the download selection", () => {
  const albums = [{ id: "a", name: "A", kind: "album" as const }];
  const track = {
    id: "song",
    album_id: "a",
    title: "Song",
    artist: "Artist",
    duration: 1,
    storage_path: "song.mp3",
  };
  expect(
    offlineDownloadPlan(["a"], albums, [
      track,
      { ...track, id: "copy", local: true, source_id: "song" },
    ]),
  ).toEqual({ albums: [], tracks: [] });
  expect(offlineDownloadPlan([], albums, [track]).tracks).toEqual([]);
});

it("counts no extra space for albums played straight from a device folder", () => {
  const [usage] = deviceAlbumUsage(
    [{ id: "f1", name: "Pasta", kind: "album", local: true, folder_root: "r1" }],
    [
      {
        id: "a",
        album_id: "f1",
        title: "A",
        artist: "",
        duration: 1,
        local: true,
        file: file(500),
        folder_ref: { root: "r1", path: "Pasta/a.mp3", size: 500, modified: 1 },
      },
    ],
  );
  expect(usage?.bytes).toBe(0);
  expect(usage?.inFolder).toBe(true);
});
