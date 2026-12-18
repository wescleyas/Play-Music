import { describe, expect, it } from "vitest";
import {
  latestCatalogAlbums,
  permittedLicense,
  catalogFiles,
  safeCatalogName,
  groupCatalogArtists,
  artistSearchQuery,
  normalizeArtist,
  mergeCatalogArtists,
  latestDiscoveryAlbums,
  isAlbumRelease,
  catalogSections,
  authorizedFreeAlbum,
} from "./music-catalog";
describe("authorized album catalog", () => {
  it("separates licensed free downloads from listening-only metadata", () => {
    const base = { id: "release", artist: "Captive Portal", title: "Toy Sounds", date: "2023-09-08", license: "https://creativecommons.org/licenses/by-nc-sa/4.0/" };
    const result = catalogSections([
      { ...base, source: "deezer", id: "deezer:1" },
      { ...base, source: "archive", archiveCollection: "enough_records" },
    ]);
    expect(result.downloads.map((row) => row.id)).toEqual(["release"]);
    expect(result.listening.map((row) => row.id)).toEqual(["deezer:1"]);
  });
  it("does not grant free download status without a recognized license", () => {
    expect(authorizedFreeAlbum({ id: "release", artist: "A", title: "B", date: "2026-01-01", source: "archive", license: "" })).toBe(false);
  });
  it("searches artist-owned Enough Records releases without query injection", () => {
    expect(artistSearchQuery("Captive Portal", "enough_records")).toBe("mediatype:audio AND collection:enough_records AND creator:(captive* AND portal*)");
  });
  it("keeps album results instead of one-song singles", () => {
    expect(isAlbumRelease("Tu Pode Falar Mal - Single", 1)).toBe(false);
    expect(isAlbumRelease("Meu Forró É Mundo (Ao Vivo)", 12)).toBe(true);
  });
  it("merges Wesley Safadão across multiple providers", () => {
    const result = mergeCatalogArtists([
      { name: "Wesley Safadão", albums: [], providers: [{ source: "apple", id: "631718514" }] },
      { name: "Wesley Safadao", albums: [], providers: [{ source: "musicbrainz", id: "artist" }] },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.providers).toHaveLength(2);
  });
  it("allows unlicensed metadata but preserves the seven-release limit", () => {
    const rows = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year) => ({
      id: String(year),
      artist: "Wesley Safadão",
      title: String(year),
      date: `${year}-01-01`,
      license: "",
      source: "apple" as const,
    }));
    expect(latestDiscoveryAlbums(rows).map((row) => row.id)).toEqual(["2025", "2024", "2023", "2022", "2021", "2020", "2019"]);
    expect(latestCatalogAlbums(rows)).toEqual([]);
  });
  it("keeps a wider candidate list so the same album from two sources does not hide a third release", () => {
    const rows = [
      { id: "d1", artist: "", title: "Balaio 2", date: "2026-11-19", license: "" },
      { id: "d2", artist: "", title: "Diamante", date: "2026-11-05", license: "" },
      { id: "a2", artist: "Zé Vaqueiro", title: "Diamante", date: "2026-11-05", license: "" },
      { id: "d3", artist: "", title: "Muído 2", date: "2026-07-02", license: "" },
    ];
    const candidates = latestDiscoveryAlbums(rows, 40).map((row) => ({
      ...row,
      artist: row.artist || "Zé Vaqueiro",
    }));
    expect(latestDiscoveryAlbums(candidates).map((row) => row.title)).toEqual([
      "Balaio 2",
      "Diamante",
      "Muído 2",
    ]);
  });
  const album = (artist: string, date = "2025-01-01") => ({
    id: artist + date,
    title: "Album",
    artist,
    date,
    license: "https://creativecommons.org/licenses/by/4.0/",
  });
  it("matches partial artist names and omitted words", () => {
    expect(groupCatalogArtists([album("Tha Silent Partner")], "sil part")[0]?.name).toBe(
      "Tha Silent Partner",
    );
  });
  it("ignores accents, capitalization, punctuation and extra spaces", () => {
    expect(normalizeArtist("  ÁRTÍSTA & BANDA  ")).toBe("artista banda");
    expect(groupCatalogArtists([album("Ártista & Banda")], "artista banda")).toHaveLength(1);
  });
  it("prioritizes the individual artist over collaborations for a partial name", () => {
    expect(
      groupCatalogArtists(
        [album("C-Doc & Tha Silent Partner"), album("Tha Silent Partner")],
        "sil part",
      )[0]?.name,
    ).toBe("Tha Silent Partner");
  });
  it("ranks exact names first and never mixes different artists' albums", () => {
    const matches = groupCatalogArtists(
      [album("Band Two"), album("Band"), album("Band One")],
      "Band",
    );
    expect(matches.map((row) => row.name)).toEqual(["Band", "Band One", "Band Two"]);
    expect(matches[0]?.albums.map((row) => row.artist)).toEqual(["Band"]);
  });
  it("keeps the latest seven releases for each matching artist", () => {
    const matches = groupCatalogArtists(
      [2020, 2024, 2022, 2025].map((year) => album("Band", `${year}-01-01`)),
      "band",
    );
    expect(matches[0]?.albums.map((row) => row.date)).toEqual([
      "2025-01-01",
      "2024-01-01",
      "2022-01-01",
      "2020-01-01",
    ]);
  });
  it("does not match unrelated names or query syntax", () => {
    expect(groupCatalogArtists([album("Another Artist")], "Band")).toEqual([]);
    expect(artistSearchQuery('Silent" OR collection:*')).toBe(
      "mediatype:audio AND collection:blocsonic AND creator:(silent* AND or* AND collection*)",
    );
  });
  it("returns only the seven most recent releases", () => {
    const rows = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year) => ({
      id: String(year),
      title: "Album",
      artist: "Band",
      date: `${year}-01-01`,
      license: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    }));
    expect(latestCatalogAlbums(rows).map((r) => r.id)).toEqual(["2025", "2024", "2023", "2022", "2021", "2020", "2019"]);
  });
  it("rejects missing or unrecognized download licenses", () => {
    expect(permittedLicense("https://example.com/all-rights-reserved")).toBe(false);
    expect(permittedLicense("https://creativecommons.org.evil.test/licenses/by/4.0/")).toBe(false);
    expect(permittedLicense("http://creativecommons.org/licenses/by-nc-nd/3.0/")).toBe(true);
  });
  it("avoids duplicate encodings of the same track", () => {
    expect(
      catalogFiles([
        { name: "a.mp3", size: 2, track: "1", source: "original" },
        { name: "b.mp3", size: 5, track: "1", source: "original" },
        { name: "derived.mp3", size: 8, track: "1", source: "derivative" },
      ]).map((f) => f.name),
    ).toEqual(["b.mp3"]);
  });
  it("keeps archive names inside the intended album folder", () => {
    expect(safeCatalogName("../Band/Album")).toBe("__Band_Album");
  });
});

import { suaMusicaSearchUrl } from "./music-catalog";
it("Baixar CD points to the Sua Música search for the artist", () => {
  expect(suaMusicaSearchUrl(" Zé Vaqueiro ")).toBe(
    "https://suamusica.com.br/busca/Z%C3%A9%20Vaqueiro",
  );
});
