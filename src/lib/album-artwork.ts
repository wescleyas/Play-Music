/** Strict identity matching: missing tags never justify showing an unrelated artist. */
export type ArtworkCandidate = { artist: string; album?: string; url: string };
export function artworkName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export function matchingArtwork(artist: string, album: string, rows: ArtworkCandidate[]) {
  const name = artworkName(artist);
  if (!name || name === "artista desconhecido" || name === "link externo") return null;
  const safe = rows.filter((r) => artworkName(r.artist) === name && /^https:\/\//.test(r.url));
  const exact = safe.find((r) => r.album && artworkName(r.album) === artworkName(album));
  return exact?.url || safe.find((r) => !r.album)?.url || null;
}
export function canFetchArtwork(online: boolean, _mobileData: boolean) {
  // Covers are allowed on both Wi-Fi and mobile data; audio preloading has its own policy.
  return online;
}
