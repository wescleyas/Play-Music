export type CatalogAlbum = {
  id: string;
  title: string;
  artist: string;
  date: string;
  license: string;
  source?: CatalogSource;
  url?: string;
  cover?: string | undefined;
  archiveCollection?: "blocsonic" | "enough_records";
};
export type CatalogSource = "archive" | "apple" | "musicbrainz" | "deezer" | "spotify" | "discogs";

export function authorizedFreeAlbum(album: CatalogAlbum) {
  return (!album.source || album.source === "archive") && permittedLicense(album.license);
}

/** Partition before deduplication: streaming metadata must never crowd out a licensed release. */
export function catalogSections(rows: CatalogAlbum[]) {
  return {
    downloads: latestDiscoveryAlbums(rows.filter(authorizedFreeAlbum)),
    listening: latestDiscoveryAlbums(rows.filter((album) => !authorizedFreeAlbum(album))),
  };
}

/** Sua Música search link used by the "Baixar CD" button; the app never downloads these files itself. */
export function suaMusicaSearchUrl(artist: string) {
  return `https://suamusica.com.br/busca/${encodeURIComponent(artist.trim())}`;
}

export type CatalogArtist = {
  name: string;
  albums: CatalogAlbum[];
  providers: { source: CatalogSource; id: string }[];
};

export function mergeCatalogArtists(rows: CatalogArtist[]) {
  const groups = new Map<string, CatalogArtist>();
  for (const row of rows) {
    const key = normalizeArtist(row.name);
    const existing = groups.get(key);
    if (existing) {
      existing.providers.push(...row.providers);
      existing.albums.push(...row.albums);
    } else groups.set(key, { ...row, providers: [...row.providers], albums: [...row.albums] });
  }
  return [...groups.values()];
}

export function latestDiscoveryAlbums(rows: CatalogAlbum[], limit = 7) {
  const unique = new Map<string, CatalogAlbum>();
  for (const row of rows) {
    if (!Number.isFinite(Date.parse(row.date))) continue;
    const key = `${normalizeArtist(row.artist)}:${normalizeArtist(row.title)}`;
    const existing = unique.get(key);
    if (!existing || Date.parse(row.date) < Date.parse(existing.date)) unique.set(key, row);
  }
  return [...unique.values()]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, limit);
}
export function isAlbumRelease(title: string, trackCount: number) {
  return trackCount >= 4 && !/\s-\sSingle$/i.test(title);
}
export type CatalogTrack = {
  name: string;
  size: number;
  title?: string | undefined;
  track?: string | undefined;
  source?: string | undefined;
};

export function normalizeArtist(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function artistSearchQuery(value: string, collection: "blocsonic" | "enough_records" = "blocsonic") {
  const words = normalizeArtist(value).split(" ").filter(Boolean);
  if (!words.length) return "";
  return `mediatype:audio AND collection:${collection} AND creator:(${words.map((word) => `${word}*`).join(" AND ")})`;
}

export function groupCatalogArtists(rows: CatalogAlbum[], query: string) {
  const term = normalizeArtist(query);
  const words = term.split(" ").filter(Boolean);
  if (!words.length) return [];
  const groups = new Map<string, { name: string; albums: CatalogAlbum[]; score: number }>();
  for (const album of rows) {
    if (!permittedLicense(album.license) || !Number.isFinite(Date.parse(album.date))) continue;
    const key = normalizeArtist(album.artist);
    const artistWords = key.split(" ");
    if (!words.every((word) => artistWords.some((part) => part.startsWith(word)))) continue;
    const score = (key === term ? 0 : key.startsWith(term) ? 1 : 2) * 100 + artistWords.length;
    const existing = groups.get(key);
    if (existing) existing.albums.push(album);
    else groups.set(key, { name: album.artist, albums: [album], score });
  }
  return [...groups.values()]
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, "pt-BR"))
    .map(({ name, albums }) => ({ name, albums: latestCatalogAlbums(albums) }));
}

export function permittedLicense(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^https?:\/\/creativecommons\.org\/(licenses\/(by|by-sa|by-nd|by-nc|by-nc-sa|by-nc-nd)\/[1-4]\.0|publicdomain\/zero\/1\.0)\/?$/.test(
      value,
    )
  );
}
export function latestCatalogAlbums(rows: CatalogAlbum[]) {
  return rows
    .filter((row) => permittedLicense(row.license) && Number.isFinite(Date.parse(row.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 7);
}
export function catalogFiles(rows: CatalogTrack[]) {
  const mp3 = rows.filter((file) => /\.mp3$/i.test(file.name) && file.size > 0);
  const originals = mp3.filter((file) => file.source === "original");
  const chosen = originals.length ? originals : mp3;
  const unique = new Map<string, CatalogTrack>();
  for (const file of chosen) {
    const key = file.track || file.title || file.name;
    const existing = unique.get(key);
    if (!existing || file.size > existing.size) unique.set(key, file);
  }
  return [...unique.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}
export function safeCatalogName(value: string) {
  return (
    value
      .replace(/[\\/:*?"<>|]/g, "_")
      .split("")
      .map((char) => (char.charCodeAt(0) < 32 ? "_" : char))
      .join("")
      .replace(/^\.+/, "_")
      .trim() || "Álbum"
  );
}
export function catalogFileUrl(id: string, name: string) {
  return `https://archive.org/download/${encodeURIComponent(id)}/${name.split("/").map(encodeURIComponent).join("/")}`;
}
