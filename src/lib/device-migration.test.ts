// @vitest-environment node
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { deviceLibrary } from "./device-library";

it("upgrades v3 metadata, preserves track order, file bytes and embedded artwork", async () => {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("music-online-device", 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ["meta", "files", "folders", "artwork"]) db.createObjectStore(name);
      const tx = request.transaction;
      if (!tx) throw new Error("Missing upgrade transaction");
      tx.objectStore("meta").put({ collections: [{ id: "a", name: "Old", kind: "album", local: true }, { id: "custom", name: "Custom", kind: "album", local: true, cover_custom: true }], tracks: [...["z", "a"].map((id) => ({ id, album_id: "a", title: id, artist: "", duration: 1 })), { id: "custom-track", album_id: "custom", title: "C", artist: "", duration: 1 }], entries: [] }, "library");
      tx.objectStore("files").put({ file: new Blob(["audio"]), name: "z.mp3", cover: new Blob(["cover"]) }, "z");
      tx.objectStore("artwork").put(new Blob(["chosen image"]), "custom");
      tx.objectStore("files").put({ file: new Blob(["audio"]), name: "custom.mp3", cover: new Blob(["embedded"]) }, "custom-track");
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const meta = await deviceLibrary.loadMeta();
  expect(meta?.tracks.map((row) => row.id)).toEqual(["z", "a", "custom-track"]);
  expect(meta?.tracks[0]?.device_bytes).toBe(10);
  expect((await deviceLibrary.loadFile("z"))?.name).toBe("z.mp3");
  expect((await deviceLibrary.loadArtwork("a"))?.size).toBe(5);
  expect((await deviceLibrary.loadArtwork("custom"))?.size).toBe(12);
});