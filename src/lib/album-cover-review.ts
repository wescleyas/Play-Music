import type { MusicCollection, MusicTrack } from "./music";
import { artworkName, type ArtworkCandidate } from "./album-artwork";

export function artistCoverOptions(artist: string, album: string, candidates: ArtworkCandidate[]) {
  const key = artworkName(artist);
  if (!key || key === "artista desconhecido") return [];
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    // Accept collaborations such as "Xand Avião & Wesley Safadão", never "Outra Banda".
    const names = candidate.artist.split(/\s*(?:&|,|\/|\+|\bfeat\.?|\bft\.?|\bpart\.?|\bpart\. esp\.?|\bx\b|\be\b|\bcom\b)\s*/i).map(artworkName);
    if (artworkName(candidate.artist) !== key && !names.includes(key) || !/^https:\/\//.test(candidate.url) || seen.has(candidate.url)) return false;
    seen.add(candidate.url);
    return true;
  }).sort((a, b) => Number(artworkName(b.album || "") === artworkName(album)) - Number(artworkName(a.album || "") === artworkName(album))).slice(0, 24);
}

export function reviewAlbumCovers(collections: MusicCollection[], tracks: MusicTrack[], covers: Record<string, string> = {}) {
  const tracksByAlbum = new Map<string, MusicTrack[]>();
  for (const track of tracks) {
    const rows = tracksByAlbum.get(track.album_id);
    if (rows) rows.push(track);
    else tracksByAlbum.set(track.album_id, [track]);
  }
  return collections
    .filter((c) => c.kind === "album")
    .map((album) => {
      const rows = tracksByAlbum.get(album.id) || [];
      return {
        album,
        cover: covers[album.id] || rows.find((t) => !t.external_url && t.cover)?.cover || undefined,
        artist:
          rows.find((t) => t.artist && t.artist !== "Artista desconhecido")?.artist ||
          "Artista desconhecido",
        songs: rows.length,
      };
    });
}

/** A chosen album cover takes precedence over embedded art only after a confirmed save. */
export function preferredAlbumCover(
  custom: boolean,
  chosen: string | undefined,
  embedded: string | undefined,
) {
  return custom ? chosen || embedded : embedded || chosen;
}

/** Links never inherit the artwork of the shared Links collection. */
export function preferredTrackCover(track: MusicTrack, individual: string | undefined, album: string | undefined) {
  return track.external_url ? individual || track.cover : album;
}

export function validateCoverImage(file: { type: string; size: number }) {
  if (!file.size || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolha uma imagem JPG, PNG ou WebP válida.");
  }
}
