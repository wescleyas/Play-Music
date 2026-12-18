import { describe, it, expect } from "vitest";
import {
  folderName,
  isMp3,
  youtubeId,
  collectionTracks,
  nextQueueIndex,
  findAlbum,
  renamedItem,
  mergeFolderFiles,
  indexMusic,
} from "./music";

describe("Music library rules", () => {
  it("indexed playlists preserve library order and suppress duplicate memberships", () => {
    const collections = [
      { id: "a", name: "Album", kind: "album" as const },
      { id: "p", name: "Playlist", kind: "playlist" as const },
    ];
    const tracks = ["1", "2", "3"].map((id) => ({
      id,
      album_id: "a",
      title: id,
      artist: "",
      duration: 0,
    }));
    const entries = ["3", "1", "3"].map((track_id) => ({ playlist_id: "p", track_id }));
    const indexed = indexMusic(collections, tracks, entries);
    expect(indexed.tracksByCollection.get("p")?.map((track) => track.id)).toEqual(["1", "3"]);
    expect(indexed.tracksByCollection.get("a")).toEqual(tracks);
    expect(indexed.collectionById.get("a")?.name).toBe("Album");
  });
  it("renames a folder without changing its identity or playlist membership", () => {
    const rows = [
      { id: "a", name: "Rock", kind: "album" },
      { id: "b", name: "Jazz", kind: "album" },
    ];
    expect(renamedItem(rows, "a", { name: "Favoritas" })).toEqual([
      { id: "a", name: "Favoritas", kind: "album" },
      rows[1],
    ]);
  });
  it("renames an external link without changing its URL", () => {
    const rows = [{ id: "link", title: "Antes", external_url: "https://youtu.be/dQw4w9WgXcQ" }];
    expect(renamedItem(rows, "link", { title: "Depois" })[0]).toEqual({
      id: "link",
      title: "Depois",
      external_url: "https://youtu.be/dQw4w9WgXcQ",
    });
  });
  it("stages MP3s from multiple folders and deduplicates repeated selections", () => {
    const rock = new File(["rock"], "song.mp3", { lastModified: 1 });
    const jazz = new File(["jazz"], "song.mp3", { lastModified: 1 });
    Object.defineProperty(rock, "webkitRelativePath", { value: "Rock/song.mp3" });
    Object.defineProperty(jazz, "webkitRelativePath", { value: "Jazz/song.mp3" });
    expect(
      mergeFolderFiles([rock], [rock, jazz, new File(["cover"], "cover.jpg")]).map(folderName),
    ).toEqual(["Rock", "Jazz"]);
  });
  it("retains folder names for organized imports", () => {
    expect(folderName({ name: "song.mp3", webkitRelativePath: "Rock/Album/song.mp3" })).toBe(
      "Album",
    );
  });
  it("splits a parent folder into one album per subfolder", () => {
    const files = ["Music/Album A/1.mp3", "Music/Album A/2.mp3", "Music/Album B/1.mp3"].map(
      (p) => folderName({ name: "x.mp3", webkitRelativePath: p }),
    );
    expect([...new Set(files)]).toEqual(["Album A", "Album B"]);
  });
  it("accepts MP3 files and ignores non-music files", () => {
    expect(isMp3({ name: "Faixa.MP3" })).toBe(true);
    expect(isMp3({ name: "capa.jpg" })).toBe(false);
  });
  it("recognizes real YouTube links without accepting spoofed hosts", () => {
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ")).toBe(null);
  });
  it("returns only the tracks added to a playlist", () => {
    const tracks = [
      { id: "1", album_id: "a", title: "One", artist: "", duration: 0 },
      { id: "2", album_id: "a", title: "Two", artist: "", duration: 0 },
    ];
    expect(
      collectionTracks("p", [{ id: "p", name: "Minha playlist", kind: "playlist" }], tracks, [
        { playlist_id: "p", track_id: "2" },
      ]).map((t) => t.id),
    ).toEqual(["2"]);
  });
  it("shuffle never repeats the current track when the queue has others", () => {
    for (const r of [0, 0.4, 0.99]) expect(nextQueueIndex(1, 3, 1, true, () => r)).not.toBe(1);
  });
  it("next and previous wrap around the queue", () => {
    expect(nextQueueIndex(2, 3, 1, false)).toBe(0);
    expect(nextQueueIndex(0, 3, -1, false)).toBe(2);
  });
  it("reuses a same-name album only in the same storage", () => {
    const albums = [
      { id: "c", name: "Meus arquivos", kind: "album" as const },
      { id: "d", name: "Meus arquivos", kind: "album" as const, local: true },
    ];
    expect(findAlbum(albums, "Meus arquivos", true)?.id).toBe("d");
    expect(findAlbum(albums, "Meus arquivos", false)?.id).toBe("c");
  });
});

import { moveUpcoming, removeUpcoming } from "./music";
describe("upcoming queue edits", () => {
  const q = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  it("moves an upcoming song up and down", () => {
    expect(moveUpcoming(q, "a", "c", -1).map((t) => t.id)).toEqual(["a", "c", "b", "d"]);
    expect(moveUpcoming(q, "a", "c", 1).map((t) => t.id)).toEqual(["a", "b", "d", "c"]);
  });
  it("never moves a song before or onto the current one", () => {
    expect(moveUpcoming(q, "b", "c", -1)).toBe(q);
    expect(moveUpcoming(q, "b", "a", 1)).toBe(q);
  });
  it("removes only upcoming songs", () => {
    expect(removeUpcoming(q, "b", "c").map((t) => t.id)).toEqual(["a", "b", "d"]);
    expect(removeUpcoming(q, "b", "b")).toBe(q);
    expect(removeUpcoming(q, "b", "a")).toBe(q);
  });
});

describe("youtube playlist links", () => {
  it("accepts a YouTube Music album playlist link", async () => {
    const { youtubeId, youtubeEmbedUrl } = await import("./music");
    const key = youtubeId(
      "https://music.youtube.com/playlist?list=OLAK5uy_nu5LPaftZO30gY3Lg00OtGLwBl5IG0pP0&si=QQ3hTzU25oSohVZ6",
    );
    expect(key).toBe("list:OLAK5uy_nu5LPaftZO30gY3Lg00OtGLwBl5IG0pP0");
    if (!key) throw new Error("Missing playlist key");
    expect(youtubeEmbedUrl(key, "https://x.app")).toContain(
      "/embed/videoseries?list=OLAK5uy_nu5LPaftZO30gY3Lg00OtGLwBl5IG0pP0&",
    );
  });
  it("retains the playlist and starting video when both are shared", async () => {
    const { youtubeId, youtubeEmbedUrl } = await import("./music");
    const key = youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890ab");
    expect(key).toBe(
      "list:PL1234567890ab:dQw4w9WgXcQ",
    );
    if (!key) throw new Error("Missing playlist key");
    expect(youtubeEmbedUrl(key, "https://x.app")).toContain("/embed/dQw4w9WgXcQ?list=PL1234567890ab&");
    expect(youtubeId("https://example.com/playlist?list=PL1234567890ab")).toBeNull();
  });
});

import { queueNext, queueLast } from "./music";
describe("queue additions", () => {
  const q = ["a", "b", "c"].map((id) => ({ id }));
  it("plays chosen songs right after the current one without duplicates", () => {
    expect(queueNext(q, "a", [{ id: "c" }, { id: "x" }]).map((t) => t.id)).toEqual(["a", "c", "x", "b"]);
  });
  it("never moves the current song", () => {
    expect(queueNext(q, "b", [{ id: "b" }, { id: "x" }]).map((t) => t.id)).toEqual(["a", "b", "x", "c"]);
  });
  it("adds songs to the end only once", () => {
    expect(queueLast(q, [{ id: "b" }, { id: "y" }]).map((t) => t.id)).toEqual(["a", "b", "c", "y"]);
  });
});
