import { expect, it } from "vitest";
import { artistCoverOptions, preferredAlbumCover, preferredTrackCover, reviewAlbumCovers, validateCoverImage } from "./album-cover-review";

it("returns only the requested artist's covers with the matching album first", () => {
  const options = artistCoverOptions("Banda", "Meu disco", [
    { artist: "Banda", album: "Outro disco", url: "https://example.com/other.jpg" },
    { artist: "BANDA", album: "Meu disco", url: "https://example.com/exact.jpg" },
    { artist: "Outra Banda", album: "Meu disco", url: "https://example.com/wrong.jpg" },
    { artist: "Banda", url: "http://example.com/insecure.jpg" },
    { artist: "Banda", album: "Meu disco", url: "https://example.com/exact.jpg" },
  ]);
  expect(options.map((option) => option.url)).toEqual(["https://example.com/exact.jpg", "https://example.com/other.jpg"]);
});
it("reviews albums without exposing hidden playlists", () => {
  const rows = reviewAlbumCovers(
    [
      { id: "a", name: "Sem capa", kind: "album", local: true },
      { id: "b", name: "Com capa", kind: "album" },
      { id: "p", name: "Playlist", kind: "playlist" },
    ],
    [
      {
        id: "t",
        album_id: "b",
        title: "Música",
        artist: "Banda",
        duration: 1,
        cover: "blob:cover",
      },
    ],
  );
  expect(rows.map((r) => r.album.id)).toEqual(["a", "b"]);
  expect(rows.filter((r) => !r.cover).map((r) => r.album.id)).toEqual(["a"]);
});
it("keeps a saved replacement ahead of embedded or automatic artwork", () => {
  expect(preferredAlbumCover(true, "blob:chosen", "blob:embedded")).toBe("blob:chosen");
  expect(preferredAlbumCover(false, "blob:automatic", "blob:embedded")).toBe("blob:embedded");
});
it("rejects non-image and empty cover files", () => {
  expect(() => validateCoverImage({ type: "audio/mpeg", size: 100 })).toThrow();
  expect(() => validateCoverImage({ type: "image/png", size: 0 })).toThrow();
  expect(() => validateCoverImage({ type: "image/png", size: 100 })).not.toThrow();
});
it("includes collaborations of the requested artist", () => {
  const options = artistCoverOptions("Xand Avião", "Ao vivo", [
    { artist: "Xand Avião & Wesley Safadão", album: "Juntos", url: "https://example.com/duo.jpg" },
    { artist: "Xand Aviãozinho", album: "Outro", url: "https://example.com/no.jpg" },
  ]);
  expect(options.map((option) => option.url)).toEqual(["https://example.com/duo.jpg"]);
});
it("never gives an external link the shared collection's cover", () => {
  const track = { id: "first", album_id: "links", title: "Samyra Show", artist: "Link externo", duration: 0, external_url: "https://youtu.be/dQw4w9WgXcQ" };
  expect(preferredTrackCover(track, undefined, "blob:shared-album")).toBeUndefined();
  expect(preferredTrackCover(track, "blob:individual", "blob:shared-album")).toBe("blob:individual");
});
it("includes the Links collection for independent general artwork replacement", () => {
  const rows = reviewAlbumCovers([
    { id: "links", name: "Links externos", kind: "album" },
    { id: "music", name: "Álbum", kind: "album" },
  ], [{ id: "one", album_id: "links", title: "Samyra Show", artist: "Link externo", duration: 0, external_url: "https://youtu.be/dQw4w9WgXcQ" }]);
  expect(rows.map((r) => r.album.id)).toEqual(["links", "music"]);
  expect(rows[0]?.cover).toBeUndefined();
  const general = reviewAlbumCovers([{ id: "links", name: "Links", kind: "album" }], [], { links: "blob:general" });
  expect(general[0]?.cover).toBe("blob:general");
});
