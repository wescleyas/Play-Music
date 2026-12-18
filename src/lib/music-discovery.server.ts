import { z } from "zod";
import { createPublicCatalogCache } from "./public-catalog-cache";
const publicMetadata = createPublicCatalogCache();
import {
  normalizeArtist,
  isAlbumRelease,
  type CatalogAlbum,
  type CatalogArtist,
} from "./music-catalog";

async function read(url: URL) {
  return publicMetadata.read(url.href, async () => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15_000),
    headers: { "User-Agent": "MusicOnline/1.0 (https://songbird-cloud-library.lovable.app)" },
  });
  if (!response.ok) throw new Error("Fonte temporariamente indisponível.");
  return response.json();
  });
}

/** Keeps every valid row and skips malformed ones, so one bad entry never empties a source. */
function items<T>(rows: unknown[], schema: z.ZodType<T>) {
  return rows.flatMap((row) => {
    const parsed = schema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}
const deezerAlbum = z.object({
  id: z.number(),
  title: z.string(),
  link: z.string().url(),
  cover_medium: z.string().url().nullish(),
  release_date: z.string(),
  record_type: z.string(),
});
const appleArtist = z.object({ artistId: z.number(), artistName: z.string() });
const appleAlbum = z.object({
  collectionId: z.number(),
  collectionName: z.string(),
  artistName: z.string(),
  artistId: z.number(),
  releaseDate: z.string(),
  trackCount: z.number(),
  collectionViewUrl: z.string().url(),
});

export async function searchAppleArtists(term: string): Promise<CatalogArtist[]> {
  const url = new URL("https://itunes.apple.com/search");
  url.search = new URLSearchParams({
    term,
    entity: "musicArtist",
    country: "BR",
    limit: "20",
  }).toString();
  const rows = z.object({ results: z.array(z.unknown()) }).parse(await read(url)).results;
  return rows.flatMap((row) => {
    const parsed = appleArtist.safeParse(row);
    return parsed.success
      ? [
          {
            name: parsed.data.artistName,
            albums: [],
            providers: [{ source: "apple" as const, id: String(parsed.data.artistId) }],
          },
        ]
      : [];
  });
}

export async function searchMusicBrainzArtists(term: string): Promise<CatalogArtist[]> {
  const words = normalizeArtist(term).split(" ").filter(Boolean);
  if (!words.length) return [];
  const url = new URL("https://musicbrainz.org/ws/2/artist/");
  url.search = new URLSearchParams({
    query: words.map((word) => `artist:${word}~`).join(" AND "),
    fmt: "json",
    limit: "15",
  }).toString();
  const result = z
    .object({ artists: z.array(z.object({ id: z.string().uuid(), name: z.string() })) })
    .parse(await read(url));
  return result.artists.map((artist) => ({
    name: artist.name,
    albums: [],
    providers: [{ source: "musicbrainz", id: artist.id }],
  }));
}

export async function searchDeezerArtists(term: string): Promise<CatalogArtist[]> {
  const url = new URL("https://api.deezer.com/search/artist");
  url.search = new URLSearchParams({ q: term, limit: "15" }).toString();
  const result = z
    .object({ data: z.array(z.object({ id: z.number(), name: z.string() })) })
    .parse(await read(url));
  return result.data.map((artist) => ({
    name: artist.name,
    albums: [],
    providers: [{ source: "deezer" as const, id: String(artist.id) }],
  }));
}

async function discogs(path: string, params: Record<string, string>) {
  const token = process.env["DISCOGS_TOKEN"];
  if (!token) throw new Error("Discogs não configurado.");
  const url = new URL(`https://api.discogs.com${path}`);
  url.search = new URLSearchParams(params).toString();
  return publicMetadata.read(url.href, async () => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Discogs token=${token}`,
      "User-Agent": "MusicOnline/1.0 +https://songbird-cloud-library.lovable.app",
    },
  });
  if (!response.ok) {
    console.error(`Discogs request failed [${response.status}]: ${await response.text()}`);
    throw new Error("Discogs temporariamente indisponível.");
  }
  return response.json();
  });
}

export async function searchDiscogsArtists(term: string): Promise<CatalogArtist[]> {
  const result = z
    .object({ results: z.array(z.object({ id: z.number(), title: z.string() })) })
    .parse(await discogs("/database/search", { q: term, type: "artist", per_page: "10" }));
  return result.results.map((artist) => ({
    name: artist.title.replace(/\s\(\d+\)$/, ""),
    albums: [],
    providers: [{ source: "discogs" as const, id: String(artist.id) }],
  }));
}

/** Last.fm finds artists by name; albums come from MusicBrainz through the artist's MBID. */
export async function searchLastfmArtists(term: string): Promise<CatalogArtist[]> {
  const key = process.env["LASTFM_API_KEY"];
  if (!key) throw new Error("Last.fm não configurado.");
  const url = new URL("https://ws.audioscrobbler.com/2.0/");
  url.search = new URLSearchParams({
    method: "artist.search",
    artist: term,
    api_key: key,
    format: "json",
    limit: "10",
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    console.error(`Last.fm request failed [${response.status}]: ${await response.text()}`);
    throw new Error("Last.fm temporariamente indisponível.");
  }
  const result = z
    .object({
      results: z.object({
        artistmatches: z.object({
          artist: z.array(z.object({ name: z.string(), mbid: z.string().optional() })),
        }),
      }),
    })
    .parse(await response.json());
  return result.results.artistmatches.artist.flatMap((artist) =>
    artist.mbid && z.string().uuid().safeParse(artist.mbid).success
      ? [
          {
            name: artist.name,
            albums: [],
            providers: [{ source: "musicbrainz" as const, id: artist.mbid }],
          },
        ]
      : [],
  );
}

export async function readDeezerTracks(id: string) {
  const url = new URL(`https://api.deezer.com/album/${id}/tracks`);
  url.searchParams.set("limit", "100");
  const pages = await pagedRows(url, "data", 100);
  if (pages.limited) throw new Error("Este álbum tem mais faixas do que a consulta permite. Abra a fonte para ver todas.");
  const result = z
    .object({
      data: z.array(z.object({ id: z.number(), title: z.string(), duration: z.number() })),
    })
    .parse({ data: pages.rows });
  return result.data.map((track) => ({ title: track.title, duration: track.duration }));
}

/** Bounded continuation with an explicit limit instead of silently dropping later releases. */
async function pagedRows(url: URL, field: string, size: number) {
  const rows: unknown[] = [];
  let limited = false;
  for (let page = 0; page < 5; page++) {
    const current = new URL(url);
    current.searchParams.set(field === "data" ? "index" : "offset", String(page * size));
    const raw = await read(current) as Record<string, unknown>;
    const batch = raw[field];
    if (!Array.isArray(batch)) throw new Error("Resposta indisponível.");
    rows.push(...batch);
    const total = raw["release-group-count"];
    const more = field === "data" ? typeof raw["next"] === "string" : typeof total === "number" ? rows.length < total : batch.length === size;
    if (!more || batch.length === 0) return { rows, limited: false };
    limited = true;
  }
  return { rows, limited };
}

export async function readDiscoveryAlbums(
  source: "apple" | "musicbrainz" | "deezer" | "discogs",
  id: string,
): Promise<{ albums: CatalogAlbum[]; limited: boolean }> {
  if (source === "discogs") {
    const result = z
      .object({
        releases: z.array(
          z.object({
            id: z.number(),
            title: z.string(),
            artist: z.string().nullish(),
            year: z.number().nullish(),
            type: z.string(),
            role: z.string().nullish(),
            thumb: z.string().nullish(),
          }),
        ),
      })
      .parse(
        await discogs(`/artists/${id}/releases`, {
          sort: "year",
          sort_order: "desc",
          per_page: "50",
        }),
      );
    return { limited: result.releases.length >= 50, albums: result.releases.flatMap((album) =>
      album.type === "master" && album.role === "Main" && album.year
        ? [
            {
              id: `discogs:${album.id}`,
              title: album.title,
              artist: (album.artist ?? "").replace(/\s\(\d+\)$/, ""),
              date: `${album.year}-01-01`,
              license: "",
              source: "discogs" as const,
              url: `https://www.discogs.com/master/${album.id}`,
              cover: album.thumb?.startsWith("https://") ? album.thumb : undefined,
            },
          ]
        : [],
    ) };
  }
  if (source === "deezer") {
    const url = new URL(`https://api.deezer.com/artist/${id}/albums`);
    url.searchParams.set("limit", "100");
    const page = await pagedRows(url, "data", 100);
    const rows = page.rows;
    // Parse each release separately: one incomplete entry (e.g. a new album without a cover yet) must not hide the rest.
    const albums = items(rows, deezerAlbum);
    return { limited: page.limited, albums: albums.flatMap((album) =>
      album.record_type === "album"
        ? [
            {
              id: `deezer:${album.id}`,
              title: album.title,
              artist: "",
              date: album.release_date,
              license: "",
              source: "deezer" as const,
              url: album.link,
              cover: album.cover_medium ?? undefined,
            },
          ]
        : [],
    ) };
  }
  if (source === "apple") {
    const url = new URL("https://itunes.apple.com/lookup");
    url.search = new URLSearchParams({
      id,
      entity: "album",
      country: "BR",
      limit: "200",
    }).toString();
    const result = z.object({ results: z.array(z.unknown()) }).parse(await read(url));
    return { limited: result.results.length >= 200, albums: result.results.flatMap((row) => {
      const parsed = appleAlbum.safeParse(row);
      if (!parsed.success || String(parsed.data.artistId) !== id) return [];
      const album = parsed.data;
      if (!isAlbumRelease(album.collectionName, album.trackCount)) return [];
      return [
        {
          id: `apple:${album.collectionId}`,
          title: album.collectionName,
          artist: album.artistName,
          date: album.releaseDate,
          license: "",
          source: "apple",
          url: album.collectionViewUrl,
        },
      ];
    }) };
  }
  const url = new URL("https://musicbrainz.org/ws/2/release-group");
  url.search = new URLSearchParams({
    artist: id,
    type: "album",
    fmt: "json",
    limit: "100",
  }).toString();
  const page = await pagedRows(url, "release-groups", 100);
  const result = z
    .object({
      "release-groups": z.array(
        z.object({
          id: z.string().uuid(),
          title: z.string(),
          "first-release-date": z.string().nullish(),
          "artist-credit": z.array(z.object({ name: z.string() })).nullish(),
        }),
      ),
    })
    .parse({ "release-groups": page.rows });
  return { limited: page.limited, albums: result["release-groups"].flatMap((album) => {
    const date = album["first-release-date"];
    if (!date) return [];
    return [
      {
        id: `musicbrainz:${album.id}`,
        title: album.title,
        artist: album["artist-credit"]?.map((artist) => artist.name).join(", ") || "",
        date: date.length === 4 ? `${date}-01-01` : date.length === 7 ? `${date}-01` : date,
        license: "",
        source: "musicbrainz",
        url: `https://musicbrainz.org/release-group/${album.id}`,
      },
    ];
  }) };
}
