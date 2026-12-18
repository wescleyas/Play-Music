import type { MusicCollection, MusicTrack } from "./music";

export type CloudStoredFile = { path: string; bytes: number | null };

/** Storage metadata is not a per-account quota: never infer free space or unlimited capacity. */
export function cloudStorageUsage(
  ownerId: string,
  files: readonly CloudStoredFile[],
  collections: readonly MusicCollection[],
  tracks: readonly MusicTrack[],
) {
  const owned = new Map(
    files.filter((f) => f.path.startsWith(`${ownerId}/`)).map((f) => [f.path, f]),
  );
  const groups = new Map<
    string,
    { id: string; name: string; bytes: number; files: number; songs: number; unknown: number }
  >();
  const albums = new Map(
    collections.filter((c) => !c.local && c.kind === "album").map((c) => [c.id, c]),
  );
  const musicPaths = new Set(
    tracks.flatMap((t) => (!t.local && t.storage_path ? [t.storage_path] : [])),
  );
  for (const file of owned.values()) {
    const albumId = file.path.split("/")[1] || "";
    const album = albums.get(albumId);
    const id = album ? album.id : "other";
    const group = groups.get(id) || {
      id,
      name: album?.name || "Outros arquivos",
      bytes: 0,
      files: 0,
      songs: 0,
      unknown: 0,
    };
    if (file.bytes != null && Number.isFinite(file.bytes) && file.bytes >= 0)
      group.bytes += file.bytes;
    else group.unknown++;
    group.files++;
    if (musicPaths.has(file.path)) group.songs++;
    groups.set(id, group);
  }
  const rows = [...groups.values()].sort(
    (a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name),
  );
  return {
    albums: rows,
    bytes: rows.reduce((sum, row) => sum + row.bytes, 0),
    files: owned.size,
    unknown: rows.reduce((sum, row) => sum + row.unknown, 0),
    capacity: null,
  };
}
