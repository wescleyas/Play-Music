import type { MusicCollection, MusicTrack } from "@/lib/music";
import { albumNameKey, independentDeviceAlbumIds } from "./album-transfer";

export type DeviceAlbumUsage = {
  id: string;
  name: string;
  songs: number;
  bytes: number;
  inCloud: boolean;
  /** Played straight from a connected folder, so it takes no extra space. */
  inFolder: boolean;
};

/** Space each device album takes, largest first, and whether a cloud album has the same name. */
export function deviceAlbumUsage(collections: MusicCollection[], tracks: MusicTrack[]) {
  const cloudNames = new Set(
    collections
      .filter((c) => !c.local && c.kind === "album")
      .map((c) => c.name.trim().toLowerCase()),
  );
  const byAlbum = new Map<string, MusicTrack[]>();
  for (const track of tracks) {
    if (!track.local) continue;
    const rows = byAlbum.get(track.album_id);
    if (rows) rows.push(track);
    else byAlbum.set(track.album_id, [track]);
  }
  return collections
    .filter((c) => c.local && c.kind === "album")
    .map((album): DeviceAlbumUsage => {
      const rows = byAlbum.get(album.id) ?? [];
      return {
        id: album.id,
        name: album.name,
        songs: rows.length,
        bytes: rows.reduce(
          (sum, t) => sum + (t.folder_ref ? 0 : (t.device_bytes ?? ((t.file?.size ?? 0) + (t.cover_file?.size ?? 0)))),
          0,
        ),
        inFolder: !!album.folder_root,
        inCloud: cloudNames.has(album.name.trim().toLowerCase()),
      };
    })
    .sort((a, b) => b.bytes - a.bytes);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1).replace(".", ",")} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2).replace(".", ",")} GB`;
}

export type OfflineStatus = { total: number; saved: number; complete: boolean };

/** How many of a cloud album's songs already have a device copy for offline listening. */
export function offlineStatus(cloudTracks: MusicTrack[], allTracks: MusicTrack[]): OfflineStatus {
  const stored = cloudTracks.filter((t) => t.storage_path);
  const copies = new Set(allTracks.flatMap((t) => (t.local && t.source_id ? [t.source_id] : [])));
  const saved = stored.filter((t) => copies.has(t.id)).length;
  return { total: stored.length, saved, complete: stored.length > 0 && saved === stored.length };
}

/** One indexed, deduplicated transfer plan; only explicitly selected cloud albums qualify. */
export function offlineDownloadPlan(
  albumIds: readonly string[],
  collections: MusicCollection[],
  tracks: MusicTrack[],
) {
  const selected = new Set(albumIds);
  const independent = independentDeviceAlbumIds(collections, tracks);
  const albums = collections.filter(
    (c) => selected.has(c.id) && c.kind === "album" && !c.local && !independent.has(c.id),
  );
  const eligible = new Set(albums.map((c) => c.id));
  const copied = new Set(tracks.flatMap((t) => (t.local && t.source_id ? [t.source_id] : [])));
  const seen = new Set<string>();
  const missing = tracks.filter((t) => {
    if (
      t.local ||
      !t.storage_path ||
      !eligible.has(t.album_id) ||
      copied.has(t.id) ||
      seen.has(t.id)
    )
      return false;
    seen.add(t.id);
    return true;
  });
  const pending = new Set(missing.map((t) => t.album_id));
  return { albums: albums.filter((c) => pending.has(c.id)), tracks: missing };
}

export type AlbumStatus = {
  offline: OfflineStatus;
  /** A device album whose name already exists as a separate cloud album. */
  alreadyInCloud: boolean;
  /** A cloud album whose name already exists as an independent device import. */
  alreadyOnDevice: boolean;
};

/** Offline and duplicate-transfer status for every collection, computed once per library change. */
export function albumStatusIndex(
  collections: MusicCollection[],
  tracks: MusicTrack[],
  tracksByCollection: ReadonlyMap<string, readonly MusicTrack[]>,
) {
  const copies = new Set(tracks.flatMap((t) => (t.local && t.source_id ? [t.source_id] : [])));
  const firstCloudByKey = new Map<string, string>();
  for (const c of collections) {
    if (c.kind !== "album" || c.local) continue;
    const key = albumNameKey(c.name);
    if (!firstCloudByKey.has(key)) firstCloudByKey.set(key, c.id);
  }
  const independent = independentDeviceAlbumIds(collections, tracks);
  const status = new Map<string, AlbumStatus>();
  for (const c of collections) {
    const stored = (tracksByCollection.get(c.id) || []).filter((t) => t.storage_path);
    const saved = stored.filter((t) => copies.has(t.id)).length;
    const cloudMatch = firstCloudByKey.get(albumNameKey(c.name));
    status.set(c.id, {
      offline: {
        total: stored.length,
        saved,
        complete: stored.length > 0 && saved === stored.length,
      },
      alreadyInCloud: !!c.local && !!cloudMatch && cloudMatch !== c.cloud_album_id,
      alreadyOnDevice: !c.local && independent.has(c.id),
    });
  }
  return status;
}
