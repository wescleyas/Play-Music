import { expect, it } from "vitest";
import "fake-indexeddb/auto";
import { deviceLibrary, deviceMeta } from "./device-library";

it("saves device albums without session-only file links", () => {
  const file = new File(["x"], "a.mp3");
  const meta = deviceMeta(
    [{ id: "c", name: "Álbum", kind: "album", local: true }],
    [
      {
        id: "t",
        album_id: "c",
        title: "A",
        artist: "B",
        duration: 3,
        file,
        local_url: "blob:1",
        cover: "blob:2",
        cover_file: new Blob(["image"], { type: "image/png" }),
      },
    ],
    [],
  );
  expect(meta.tracks[0]).toEqual({
    id: "t",
    album_id: "c",
    title: "A",
    artist: "B",
    duration: 3,
    local: true,
    device_bytes: 6,
  });
});

it("commits several albums and file bytes together before reporting offline availability", async () => {
  const tracks = ["a", "b"].map((id) => ({
    id: `saved-${id}`,
    album_id: id,
    title: id,
    artist: "Artist",
    duration: 1,
    local: true,
    source_id: `cloud-${id}`,
    file: new File([id], `${id}.mp3`),
  }));
  const meta = deviceMeta(
    ["a", "b"].map((id) => ({ id, name: id, kind: "album" as const, local: true })),
    tracks,
    [],
  );
  await deviceLibrary.saveDownloadBatch(meta, tracks);
  expect(await deviceLibrary.loadMeta()).toEqual(meta);
  expect(await deviceLibrary.fileIds()).toEqual(["saved-a", "saved-b"]);
  expect((await deviceLibrary.loadFile("saved-b"))?.name).toBe("b.mp3");
});

it("rolls back all file and metadata changes when one offline copy cannot be saved", async () => {
  const before = await deviceLibrary.loadMeta();
  const valid = {
    id: "rollback",
    album_id: "a",
    title: "A",
    artist: "Artist",
    duration: 1,
    file: new File(["x"], "x.mp3"),
  };
  const invalid = { id: "missing-file", album_id: "a", title: "B", artist: "Artist", duration: 1 };
  await expect(
    deviceLibrary.saveDownloadBatch(deviceMeta([], [valid, invalid], []), [valid, invalid]),
  ).rejects.toThrow();
  expect(await deviceLibrary.loadMeta()).toEqual(before);
  expect(await deviceLibrary.loadFile("rollback")).toBeUndefined();
});

it("reads several saved songs at once and skips ones that are missing", async () => {
  await deviceLibrary.saveFile("batch-1", new File(["1"], "1.mp3"), "1.mp3");
  await deviceLibrary.saveFile("batch-2", new File(["2"], "2.mp3"), "2.mp3");
  const files = await deviceLibrary.loadFiles(["batch-1", "gone", "batch-2"]);
  expect([...files.keys()]).toEqual(["batch-1", "batch-2"]);
  expect(files.get("batch-2")?.name).toBe("2.mp3");
});

it("appends only new metadata rows atomically without removing older saved tracks", async () => {
  const before = await deviceLibrary.loadMeta();
  const track = { id: "append", album_id: "a", title: "New", artist: "Artist", duration: 2, file: new File(["new"], "new.mp3") };
  await deviceLibrary.saveDownloadBatch(deviceMeta(before?.collections ?? [], [track], before?.entries ?? []), [track], true);
  const after = await deviceLibrary.loadMeta();
  expect(after?.tracks.map((row) => row.id)).toEqual([...(before?.tracks.map((row) => row.id) ?? []), "append"]);
  expect((await deviceLibrary.loadFile("append"))?.name).toBe("new.mp3");
});

describe("músicas só para ouvir agora", () => {
  it("nunca são guardadas no aparelho", () => {
    const meta = deviceMeta(
      [{ id: "a", name: "A", kind: "album", transient: true }, { id: "b", name: "B", kind: "album" }],
      [
        { id: "t1", album_id: "a", title: "x", artist: "y", duration: 1, transient: true },
        { id: "t2", album_id: "b", title: "x", artist: "y", duration: 1 },
      ],
      [{ playlist_id: "p", track_id: "t1" }],
    );
    expect(meta.collections.map((c) => c.id)).toEqual(["b"]);
    expect(meta.tracks.map((t) => t.id)).toEqual(["t2"]);
    expect(meta.entries).toEqual([]);
  });
});
