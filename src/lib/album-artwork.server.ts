import { z } from "zod";
import { matchingArtwork, type ArtworkCandidate } from "./album-artwork";
import { artistCoverOptions } from "./album-cover-review";

/** Explicit review returns choices, not an automatic replacement. */
export async function searchAlbumCovers(album: string) {
  const apple = z.object({ artistName: z.string(), collectionName: z.string(), artworkUrl100: z.string().url() });
  const deezer = z.object({ title: z.string(), cover_big: z.string().url(), artist: z.object({ name: z.string() }) });
  const rows = <T, R>(items: unknown[], schema: z.ZodType<T>, map: (row: T) => R) =>
    items.flatMap((item) => { const r = schema.safeParse(item); return r.success ? [map(r.data)] : []; });
  const sources = await Promise.allSettled([
    (async (): Promise<ArtworkCandidate[]> => {
      const result = z.object({ results: z.array(z.unknown()) }).parse(
        await json(`https://itunes.apple.com/search?term=${encodeURIComponent(album)}&entity=album&limit=50&country=BR`),
      );
      return rows(result.results, apple, (r) => ({ artist: r.artistName, album: r.collectionName, url: r.artworkUrl100.replace("100x100bb", "600x600bb") }));
    })(),
    ...[`album:"${album.replace(/["\\]/g, "")}"`, album].map((q) => (async (): Promise<ArtworkCandidate[]> => {
      const result = z.object({ data: z.array(z.unknown()) }).parse(
        await json(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=50`),
      );
      return rows(result.data, deezer, (r) => ({ artist: r.artist.name, album: r.title, url: r.cover_big }));
    })()),
  ]);
  if (sources.every((source) => source.status === "rejected")) throw new Error("Não foi possível pesquisar as capas. Tente novamente.");
  const key = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
  const wanted = key(album);
  const seen = new Set<string>();
  const list = sources.flatMap((s) => s.status === "fulfilled" ? s.value : [])
    .filter((c) => c.url.startsWith("https://") && !seen.has(c.url) && seen.add(c.url));
  const score = (c: ArtworkCandidate) => key(c.album ?? "") === wanted ? 0 : key(c.album ?? "").includes(wanted) ? 1 : 2;
  return list.sort((a, b) => score(a) - score(b)).slice(0, 24);
}

export async function searchArtistCovers(artist: string, album: string) {
  const apple = z.object({ artistName: z.string(), collectionName: z.string(), artworkUrl100: z.string().url() });
  const deezer = z.object({ title: z.string(), cover_big: z.string().url(), artist: z.object({ name: z.string() }) });
  // Parse each row on its own: one incomplete result must not discard the whole source.
  const rows = <T, R>(items: unknown[], schema: z.ZodType<T>, map: (row: T) => R) =>
    items.flatMap((item) => { const r = schema.safeParse(item); return r.success ? [map(r.data)] : []; });
  const term = encodeURIComponent(artist);
  const sources = await Promise.allSettled([
    (async (): Promise<ArtworkCandidate[]> => {
      const result = z.object({ results: z.array(z.unknown()) }).parse(
        await json(`https://itunes.apple.com/search?term=${term}&entity=album&attribute=artistTerm&limit=100&country=BR`),
      );
      return rows(result.results, apple, (r) => ({ artist: r.artistName, album: r.collectionName, url: r.artworkUrl100.replace("100x100bb", "600x600bb") }));
    })(),
    ...[`artist:"${artist.replace(/["\\]/g, "")}"`, artist].map((q) => (async (): Promise<ArtworkCandidate[]> => {
      const result = z.object({ data: z.array(z.unknown()) }).parse(
        await json(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=100`),
      );
      return rows(result.data, deezer, (r) => ({ artist: r.artist.name, album: r.title, url: r.cover_big }));
    })()),
  ]);
  if (sources.every((source) => source.status === "rejected")) throw new Error("Não foi possível pesquisar as capas. Tente novamente.");
  return artistCoverOptions(artist, album, sources.flatMap((source) => source.status === "fulfilled" ? source.value : []));
}

async function json(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Artwork service failed [${response.status}]`);
  return response.json();
}
export async function findAlbumArtwork(artist: string, album: string) {
  const rows: ArtworkCandidate[] = [];
  const apple = z.object({
    artistName: z.string(),
    collectionName: z.string(),
    artworkUrl100: z.string().url(),
  });
  const deezer = z.object({
    title: z.string(),
    cover_big: z.string().url(),
    artist: z.object({ name: z.string() }),
  });
  await Promise.allSettled([
    (async () => {
      const result = z
        .object({ results: z.array(z.unknown()) })
        .parse(
          await json(
            `https://itunes.apple.com/search?term=${encodeURIComponent(`${artist} ${album}`)}&entity=album&limit=25&country=BR`,
          ),
        );
      for (const item of result.results) {
        const r = apple.safeParse(item);
        if (r.success)
          rows.push({
            artist: r.data.artistName,
            album: r.data.collectionName,
            url: r.data.artworkUrl100.replace("100x100bb", "600x600bb"),
          });
      }
    })(),
    (async () => {
      const result = z
        .object({ data: z.array(z.unknown()) })
        .parse(
          await json(
            `https://api.deezer.com/search/album?q=${encodeURIComponent(`${artist} ${album}`)}&limit=25`,
          ),
        );
      for (const item of result.data) {
        const r = deezer.safeParse(item);
        if (r.success)
          rows.push({ artist: r.data.artist.name, album: r.data.title, url: r.data.cover_big });
      }
    })(),
  ]);
  const exact = matchingArtwork(artist, album, rows);
  if (exact) return exact;
  // Only an exact artist portrait is an acceptable fallback, never another album cover.
  const result = z
    .object({ data: z.array(z.unknown()) })
    .parse(
      await json(`https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=10`),
    );
  const portrait = z.object({ name: z.string(), picture_big: z.string().url() });
  for (const item of result.data) {
    const r = portrait.safeParse(item);
    if (r.success) rows.push({ artist: r.data.name, url: r.data.picture_big });
  }
  return matchingArtwork(artist, album, rows);
}
