import type { MusicCollection, MusicTrack } from "./music";

export function albumNameKey(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export function matchingTransferAlbum(
  collections: MusicCollection[],
  name: string,
  local: boolean,
) {
  const key = albumNameKey(name);
  return collections.find(
    (c) => c.kind === "album" && !!c.local === local && albumNameKey(c.name) === key,
  );
}

/** Independent device imports block a second copy; linked incomplete downloads may resume. */
export function hasIndependentDeviceAlbum(
  album: MusicCollection,
  collections: MusicCollection[],
  tracks: MusicTrack[],
) {
  const cloudIds = new Set(
    tracks.filter((t) => !t.local && t.album_id === album.id).map((t) => t.id),
  );
  return collections.some(
    (c) =>
      c.local &&
      c.kind === "album" &&
      albumNameKey(c.name) === albumNameKey(album.name) &&
      !tracks.some(
        (t) => t.local && t.album_id === c.id && t.source_id && cloudIds.has(t.source_id),
      ),
  );
}

/** Same rule as `hasIndependentDeviceAlbum`, for every album at once in a single pass. */
export function independentDeviceAlbumIds(collections: MusicCollection[], tracks: MusicTrack[]) {
  const localByKey = new Map<string, string[]>();
  for (const c of collections) {
    if (!c.local || c.kind !== "album") continue;
    const key = albumNameKey(c.name);
    localByKey.set(key, [...(localByKey.get(key) || []), c.id]);
  }
  const cloudAlbumOfTrack = new Map<string, string>();
  for (const t of tracks) if (!t.local) cloudAlbumOfTrack.set(t.id, t.album_id);
  // Device album → cloud albums it holds downloaded copies of.
  const linked = new Map<string, Set<string>>();
  for (const t of tracks) {
    const source = t.local && t.source_id ? cloudAlbumOfTrack.get(t.source_id) : undefined;
    if (!source) continue;
    const set = linked.get(t.album_id) || new Set<string>();
    set.add(source);
    linked.set(t.album_id, set);
  }
  const blocked = new Set<string>();
  for (const album of collections) {
    const locals = localByKey.get(albumNameKey(album.name));
    if (locals?.some((id) => !linked.get(id)?.has(album.id))) blocked.add(album.id);
  }
  return blocked;
}
