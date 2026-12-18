import { expect, it } from "vitest";
import { hasIndependentDeviceAlbum, independentDeviceAlbumIds, matchingTransferAlbum } from "./album-transfer";
import { albumStatusIndex, offlineDownloadPlan } from "./device-usage";
import { indexMusic } from "./music";

it("matches the same destination album despite case and spacing without mixing destinations", () => {
  const albums = [{ id: "cloud", name: "  Meu   Álbum ", kind: "album" as const }];
  expect(matchingTransferAlbum(albums, "meu álbum", false)?.id).toBe("cloud");
  expect(matchingTransferAlbum(albums, "meu álbum", true)).toBeUndefined();
});

it("blocks cloud downloading when an independently imported album already exists on device", () => {
  const albums = [{ id: "c", name: "Meu Álbum", kind: "album" as const },
    { id: "l", name: " meu álbum ", kind: "album" as const, local: true }];
  const track = { id: "song", album_id: "c", title: "Song", artist: "", duration: 1, storage_path: "p" };
  expect(offlineDownloadPlan(["c"], albums, [track])).toEqual({ albums: [], tracks: [] });
});

it("resumes a linked incomplete download without repeating its saved songs", () => {
  const albums = [{ id: "c", name: "Album", kind: "album" as const },
    { id: "l", name: "Album", kind: "album" as const, local: true }];
  const track = { id: "one", album_id: "c", title: "Song", artist: "", duration: 1, storage_path: "p" };
  const plan = offlineDownloadPlan(["c"], albums, [track, { ...track, id: "two" },
    { ...track, id: "copy", album_id: "l", local: true, source_id: "one" }]);
  expect(plan.tracks.map((t) => t.id)).toEqual(["two"]);
});
it("finds independent device albums in one pass with the same rule as the single-album check", () => {
  const albums = [
    { id: "linked", name: "Album", kind: "album" as const },
    { id: "blocked", name: "Outro", kind: "album" as const },
    { id: "free", name: "Só na nuvem", kind: "album" as const },
    { id: "l1", name: "album", kind: "album" as const, local: true },
    { id: "l2", name: " OUTRO ", kind: "album" as const, local: true },
  ];
  const base = { title: "S", artist: "", duration: 1, storage_path: "p" };
  const tracks = [
    { ...base, id: "a1", album_id: "linked" },
    { ...base, id: "b1", album_id: "blocked" },
    { ...base, id: "f1", album_id: "free" },
    { ...base, id: "copy", album_id: "l1", local: true, source_id: "a1" },
  ];
  const ids = independentDeviceAlbumIds(albums, tracks);
  for (const album of albums.filter((a) => !a.local))
    expect(ids.has(album.id)).toBe(hasIndependentDeviceAlbum(album, albums, tracks));
  expect([...ids].filter((id) => !id.startsWith("l"))).toEqual(["blocked"]);
});

it("reports offline progress and duplicate transfers for each album at once", () => {
  const albums = [
    { id: "c", name: "Album", kind: "album" as const },
    { id: "l", name: "album", kind: "album" as const, local: true },
    { id: "d", name: "album", kind: "album" as const, local: true, cloud_album_id: "c" },
  ];
  const base = { title: "S", artist: "", duration: 1, album_id: "c", storage_path: "p" };
  const tracks = [
    { ...base, id: "one" },
    { ...base, id: "two" },
    { ...base, id: "copy", album_id: "d", local: true, source_id: "one", storage_path: null },
  ];
  const status = albumStatusIndex(albums, tracks, indexMusic(albums, tracks, []).tracksByCollection);
  expect(status.get("c")?.offline).toEqual({ total: 2, saved: 1, complete: false });
  expect(status.get("l")?.alreadyInCloud).toBe(true);
  expect(status.get("d")?.alreadyInCloud).toBe(false);
  expect(status.get("c")?.alreadyOnDevice).toBe(true);
});
