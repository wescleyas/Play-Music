import { expect, it } from "vitest";
import { canFetchArtwork, matchingArtwork } from "./album-artwork";
it("chooses the exact album and artist, tolerating accents", () => {
  expect(
    matchingArtwork("Zé Vaqueiro", "Balaio 2", [
      { artist: "Outro", album: "Balaio 2", url: "https://example.com/wrong.jpg" },
      { artist: "Ze Vaqueiro", album: "Balaio 2", url: "https://example.com/right.jpg" },
    ]),
  ).toBe("https://example.com/right.jpg");
});
it("falls back to the exact artist portrait, never an unrelated album", () => {
  expect(
    matchingArtwork("Banda", "Álbum", [
      { artist: "Banda", album: "Outro álbum", url: "https://example.com/other.jpg" },
      { artist: "Banda", url: "https://example.com/artist.jpg" },
    ]),
  ).toBe("https://example.com/artist.jpg");
});
it("leaves unidentified albums without an invented cover", () => {
  expect(matchingArtwork("Artista desconhecido", "Meus arquivos", [])).toBeNull();
  expect(
    matchingArtwork("Banda", "Álbum", [
      { artist: "Outra banda", url: "https://example.com/other.jpg" },
    ]),
  ).toBeNull();
});
it("does not fetch covers offline", () => {
  expect(canFetchArtwork(false, false)).toBe(false);
  expect(canFetchArtwork(false, true)).toBe(false);
});
it("allows cover downloads on mobile data as well as Wi-Fi", () => {
  expect(canFetchArtwork(true, true)).toBe(true);
  expect(canFetchArtwork(true, false)).toBe(true);
});
