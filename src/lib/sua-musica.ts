import { normalizeArtist } from "./music-catalog";

export type SuaMusicaRelease = {
  title: string;
  nome: string;
  username: string;
  slug: string;
  liberado: number;
  isverified: number;
};

function releaseTitle(value: string, artist: string) {
  let title = normalizeArtist(value);
  const name = normalizeArtist(artist);
  if (title.startsWith(`${name} `)) title = title.slice(name.length + 1);
  return title.replace(/\s+ao vivo(?:\s+em\s+.*)?$/, "").trim();
}

/** Only an artist-owned, released, matching CD can supply an external destination. */
export function matchingSuaMusicaUrl(artist: string, title: string, rows: SuaMusicaRelease[]) {
  const target = releaseTitle(title, artist);
  if (!target) return null;
  const matches = rows
    .filter(
      (row) =>
        row.liberado === 1 &&
        normalizeArtist(row.nome) === normalizeArtist(artist) &&
        releaseTitle(row.title, artist) === target &&
        /^[A-Za-z0-9_-]{1,150}$/.test(row.username) &&
        /^[A-Za-z0-9_-]{1,300}$/.test(row.slug),
    )
    .sort((a, b) => b.isverified - a.isverified);
  const match = matches[0];
  return match ? `https://suamusica.com.br/${match.username}/${match.slug}` : null;
}

export function suaMusicaAlbumQuery(artist: string, title: string) {
  return `${artist.trim()} ${releaseTitle(title, artist)}`;
}
