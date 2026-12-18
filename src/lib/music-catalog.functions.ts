import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  catalogFiles,
  artistSearchQuery,
  groupCatalogArtists,
  permittedLicense,
  type CatalogAlbum,
  mergeCatalogArtists,
  latestDiscoveryAlbums,
} from "./music-catalog";

async function archiveJson(url: URL) {
  const response = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error("O catálogo está indisponível. Tente novamente.");
  return response.json();
}
const documentSchema = z.object({
  identifier: z.string(),
  title: z.string(),
  creator: z.union([z.string(), z.array(z.string())]),
  date: z.string(),
  licenseurl: z.string(),
});
export const searchCatalog = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ artist: z.string().trim().min(2).max(100), source: z.enum(["deezer", "apple", "musicbrainz", "blocsonic", "discogs", "lastfm", "enough_records"]).optional() }).parse(data))
  .handler(async ({ data }) => {
    const query = artistSearchQuery(data.artist);
    if (!query) throw new Error("Informe o nome de um artista ou banda.");
    const url = new URL("https://archive.org/advancedsearch.php");
    url.searchParams.set("q", query);
    url.searchParams.set("output", "json");
    url.searchParams.set("rows", "200");
    url.searchParams.set("sort[]", "date desc");
    for (const field of ["identifier", "title", "creator", "date", "licenseurl"])
      url.searchParams.append("fl[]", field);
    const limited: string[] = [];
    const archiveSearch = async (collection: "blocsonic" | "enough_records") => {
      const { cachedArchiveSearch } = await import("./catalog-public.server");
      const sourceUrl = new URL(url);
      sourceUrl.searchParams.set("q", artistSearchQuery(data.artist, collection));
      const response = z
        .object({ response: z.object({ docs: z.array(z.unknown()), numFound: z.number().optional() }) })
        .parse(await cachedArchiveSearch(sourceUrl, () => archiveJson(sourceUrl)));
      if ((response.response.numFound ?? 0) > response.response.docs.length)
        limited.push(collection === "blocsonic" ? "blocSonic" : "Enough Records");
      const albums: CatalogAlbum[] = response.response.docs.flatMap((doc) => {
        const result = documentSchema.safeParse(doc);
        if (!result.success) return [];
        const row = result.data;
        return [
          {
            id: row.identifier,
            title: row.title,
            artist: Array.isArray(row.creator) ? row.creator.join(", ") : row.creator,
            date: row.date,
            license: row.licenseurl,
            source: "archive",
            archiveCollection: collection,
          },
        ];
      });
      return groupCatalogArtists(albums, data.artist).map((artist) => ({
        ...artist,
        providers: [{ source: "archive" as const, id: artist.name }],
      }));
    };
    const {
      searchAppleArtists,
      searchMusicBrainzArtists,
      searchDeezerArtists,
      searchDiscogsArtists,
      searchLastfmArtists,
    } = await import("./music-discovery.server");
    // Provider helpers cache public metadata; archive searches have their own bounded cache.
    const jobs = [
      { source: "deezer", name: "Deezer", run: () => searchDeezerArtists(data.artist) },
      { source: "apple", name: "Apple Music", run: () => searchAppleArtists(data.artist) },
      { source: "musicbrainz", name: "MusicBrainz", run: () => searchMusicBrainzArtists(data.artist) },
      { source: "blocsonic", name: "blocSonic", run: () => archiveSearch("blocsonic") },
      { source: "discogs", name: "Discogs", run: () => searchDiscogsArtists(data.artist) },
      { source: "lastfm", name: "Last.fm", run: () => searchLastfmArtists(data.artist) },
      { source: "enough_records", name: "Enough Records", run: () => archiveSearch("enough_records") },
    ].filter((job) => !data.source || job.source === data.source);
    const results = await Promise.allSettled(jobs.map((job) => job.run()));
    const artists = mergeCatalogArtists(
      results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
    );
    if (results.every((result) => result.status === "rejected"))
      throw new Error("As fontes de pesquisa estão indisponíveis. Tente novamente.");
    return {
      artists,
      limited,
      unavailable: results.flatMap((result, index) =>
        result.status === "rejected"
          ? [
              jobs[index]?.name ?? "Fonte",
            ]
          : [],
      ),
    };
  });

export const getDiscoveryAlbums = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        providers: z
          .array(
            z.discriminatedUnion("source", [
              z.object({ source: z.literal("apple"), id: z.string().regex(/^\d{1,15}$/) }),
              z.object({ source: z.literal("musicbrainz"), id: z.string().uuid() }),
              z.object({ source: z.literal("deezer"), id: z.string().regex(/^\d{1,15}$/) }),
              z.object({ source: z.literal("discogs"), id: z.string().regex(/^\d{1,15}$/) }),
            ]),
          )
          .max(8),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { readDiscoveryAlbums } = await import("./music-discovery.server");
    const results = await Promise.allSettled(
      data.providers.map((provider) => readDiscoveryAlbums(provider.source, provider.id)),
    );
    if (results.length && results.every((result) => result.status === "rejected"))
      throw new Error("Não foi possível carregar os álbuns. Tente novamente.");
    // Return a wide candidate list: the browser fills missing artist names and picks the final three,
    // so trimming here would let cross-source duplicates crowd out real releases.
    return { albums: latestDiscoveryAlbums(
      results.flatMap((result) => (result.status === "fulfilled" ? result.value.albums : [])),
      40,
    ), unavailable: results.flatMap((result, i) => result.status === "rejected" ? [data.providers[i]?.source ?? "Fonte"] : []), limited: results.flatMap((result, i) => result.status === "fulfilled" && result.value.limited ? [data.providers[i]?.source ?? "Fonte"] : []) };
  });

export const getCatalogAlbum = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) }).parse(data),
  )
  .handler(async ({ data }) => {
    const result = z
      .object({
        metadata: z.object({
          collection: z.union([z.string(), z.array(z.string())]),
          licenseurl: z.string(),
          title: z.string(),
          creator: z.union([z.string(), z.array(z.string())]),
        }),
        files: z.array(
          z.object({
            name: z.string(),
            size: z.coerce.number().optional(),
            source: z.string().optional(),
            title: z.string().optional(),
            track: z.string().optional(),
          }),
        ),
      })
      .parse(await archiveJson(new URL(`https://archive.org/metadata/${data.id}`)));
    const collections = [result.metadata.collection].flat();
    if (!collections.includes("blocsonic") || !permittedLicense(result.metadata.licenseurl))
      throw new Error("Este álbum não possui uma licença de download reconhecida.");
    const files = catalogFiles(result.files.map((file) => ({ ...file, size: file.size || 0 })));
    if (!files.length) throw new Error("Este lançamento não tem arquivos MP3 disponíveis.");
    return {
      files,
      license: result.metadata.licenseurl,
      title: result.metadata.title,
      artist: [result.metadata.creator].flat().join(", "),
    };
  });

export const getCatalogTracks = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ id: z.string().regex(/^deezer:\d{1,15}$/) }).parse(data))
  .handler(async ({ data }) => {
    const { readDeezerTracks } = await import("./music-discovery.server");
    return readDeezerTracks(data.id.slice("deezer:".length));
  });

export const getSuaMusicaAlbumUrl = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        artist: z.string().trim().min(1).max(100),
        title: z.string().trim().min(1).max(300),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { resolveSuaMusicaAlbum } = await import("./sua-musica.server");
    return resolveSuaMusicaAlbum(data.artist, data.title);
  });
