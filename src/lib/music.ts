export type MusicTrack = {
  id: string;
  album_id: string;
  title: string;
  artist: string;
  duration: number;
  storage_path?: string | null;
  external_url?: string | null;
  /** Versioned account cover for a cloud link; a new path tells other devices to refresh. */
  cover_path?: string | null;
  local_url?: string;
  /** True while the track exists only in this browser session. */
  local?: boolean;
  cover?: string;
  file?: File;
  /** Stored byte accounting without opening every saved audio file. */
  device_bytes?: number;
  /** Available offline copy for a cloud track, without eagerly opening its file. */
  device_id?: string;
  /** Embedded cover art, kept so device albums show it again after a restart. */
  cover_file?: Blob;
  /** For a device copy downloaded from the cloud: the cloud song it came from. */
  source_id?: string;
  album_title?: string;
  /** Device song played straight from a connected folder; its bytes are never copied. */
  folder_ref?: FolderRef;
  /** Played straight from the chosen file for this session only; never saved anywhere. */
  transient?: boolean;
};
/** Where a folder-backed song lives: root folder ID, path inside it, and the file's identity. */
export type FolderRef = { root: string; path: string; size: number; modified: number; uri?: string };
export type MusicCollection = {
  id: string;
  name: string;
  kind: "album" | "playlist";
  local?: boolean;
  cover_url?: string | null;
  cover_path?: string | null;
  /** Device-only marker: a manually chosen cover overrides embedded track artwork. */
  cover_custom?: boolean;
  /** Destination of an incomplete device-to-cloud transfer; persisted for retry after restart. */
  cloud_album_id?: string;
  /** Album shown from a connected device folder (reference only, nothing copied). */
  folder_root?: string;
  /** The folder's own name, so renaming the album never splits it on the next rescan. */
  folder_album?: string;
  /** Album opened only to listen now; never saved on the device or in the cloud. */
  transient?: boolean;
};
/** Device cache key for album artwork: cloud covers are keyed by their versioned path. */
export const albumArtworkKey = (album: Pick<MusicCollection, "id" | "local" | "cover_path">) =>
  !album.local && album.cover_path ? `cover:${album.cover_path}` : album.id;
/** Each saved cover gets a new path so other devices notice the change and refetch it. */
export const versionedCoverPath = (base: string, now = Date.now()) => `${base}/cover-${now.toString(36)}`;
export type PlaylistEntry = { playlist_id: string; track_id: string };

/** Build once per library change; playlist results retain library track order. */
export function indexMusic(
  collections: MusicCollection[],
  tracks: MusicTrack[],
  entries: PlaylistEntry[],
) {
  const collectionById = new Map(collections.map((collection) => [collection.id, collection]));
  const tracksByCollection = new Map<string, MusicTrack[]>();
  const playlistsByTrack = new Map<string, Set<string>>();
  for (const entry of entries) {
    const ids = playlistsByTrack.get(entry.track_id) || new Set<string>();
    ids.add(entry.playlist_id);
    playlistsByTrack.set(entry.track_id, ids);
  }
  for (const track of tracks) {
    const album = tracksByCollection.get(track.album_id) || [];
    album.push(track);
    tracksByCollection.set(track.album_id, album);
    for (const id of playlistsByTrack.get(track.id) || []) {
      if (collectionById.get(id)?.kind !== "playlist") continue;
      const playlist = tracksByCollection.get(id) || [];
      playlist.push(track);
      tracksByCollection.set(id, playlist);
    }
  }
  return { collectionById, tracksByCollection };
}

export function renamedItem<T extends { id: string }>(
  rows: T[],
  id: string,
  patch: Partial<T>,
): T[] {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
}

export function mergeFolderFiles(existing: File[], incoming: File[]) {
  const files = new Map<string, File>();
  for (const file of [...existing, ...incoming].filter(isMp3)) {
    files.set(`${file.webkitRelativePath || file.name}:${file.size}:${file.lastModified}`, file);
  }
  return [...files.values()];
}

export function folderName(file: { name: string; webkitRelativePath?: string }) {
  const path = file.webkitRelativePath?.split("/");
  // The song's own folder is the album, so picking a parent folder (e.g. "Music") imports
  // every album inside it at once, each under its own name.
  return path && path.length > 1 ? (path.at(-2) as string) : "Meus arquivos";
}

export function isMp3(file: { name: string }) {
  return /\.(mp3|wav|m4a|ogg|oga|opus|aac|flac)$/i.test(file.name);
}

/** Video ID, or `list:<id>[:<video>]` retaining playlist context and its starting video. */
export function youtubeId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.replace(/^www\./, "");
    if (!["youtu.be", "youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) return null;
    const id =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : ["youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)
          ? url.searchParams.get("v") ||
            url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
          : null;
    const video = id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    const list = url.searchParams.get("list");
    return list && /^[a-zA-Z0-9_-]{10,64}$/.test(list)
      ? `list:${list}${video ? `:${video}` : ""}` : video;
  } catch {
    return null;
  }
}

export function safeAudioUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /\.(mp3|wav|ogg|m4a)$/i.test(url.pathname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function formatTime(value: number) {
  const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function collectionTracks(
  id: string,
  collections: MusicCollection[],
  tracks: MusicTrack[],
  entries: PlaylistEntry[],
) {
  const collection = collections.find((c) => c.id === id);
  return collection?.kind === "playlist"
    ? tracks.filter((t) => entries.some((e) => e.playlist_id === id && e.track_id === t.id))
    : tracks.filter((t) => t.album_id === id);
}

/** Index of the next queue item; shuffle never repeats the current track when another exists. */
export function nextQueueIndex(
  index: number,
  length: number,
  direction: number,
  shuffle: boolean,
  random: () => number = Math.random,
) {
  if (length <= 0) return -1;
  if (!shuffle || length === 1) return (Math.max(index, 0) + direction + length) % length;
  const pick = Math.floor(random() * (length - 1));
  return index >= 0 && pick >= index ? pick + 1 : pick;
}

export function songCount(count: number) {
  return `${count} música${count === 1 ? "" : "s"}`;
}

/** Finds an album with the same name in the same storage (device or cloud) for reuse on import. */
export function findAlbum(collections: MusicCollection[], name: string, local: boolean) {
  return collections.find((c) => c.kind === "album" && c.name === name && !!c.local === local);
}

/** Moves an upcoming queue item by `offset`, keeping it after the current track. */
export function moveUpcoming<T extends { id: string }>(
  queue: T[],
  currentId: string | undefined,
  id: string,
  offset: number,
): T[] {
  const from = queue.findIndex((t) => t.id === id);
  const currentIndex = queue.findIndex((t) => t.id === currentId);
  const to = from + offset;
  if (from < 0 || from <= currentIndex || to <= currentIndex || to >= queue.length) return queue;
  const next = [...queue];
  const [item] = next.splice(from, 1);
  if (item) next.splice(to, 0, item);
  return next;
}

/** Removes an upcoming queue item; the current track and earlier ones are kept. */
export function removeUpcoming<T extends { id: string }>(
  queue: T[],
  currentId: string | undefined,
  id: string,
): T[] {
  const index = queue.findIndex((t) => t.id === id);
  const currentIndex = queue.findIndex((t) => t.id === currentId);
  if (index < 0 || index <= currentIndex) return queue;
  return queue.filter((t) => t.id !== id);
}

/** Official embed URL for a youtubeId() key (single video or playlist). */
export function youtubeEmbedUrl(key: string, origin: string) {
  const base = "https://www.youtube-nocookie.com/embed/";
  const params = `autoplay=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(origin)}`;
  if (key.startsWith("list:")) {
    const [, list, video] = key.split(":");
    return `${base}${video || "videoseries"}?list=${encodeURIComponent(list || "")}&${params}`;
  }
  return `${base}${key}?${params}`;
}

/** Inserts tracks right after the current one, moving any that were already queued. */
export function queueNext<T extends { id: string }>(queue: T[], currentId: string | undefined, add: T[]): T[] {
  const ids = new Set(add.map((t) => t.id));
  const rest = queue.filter((t) => !ids.has(t.id) || t.id === currentId);
  const adding = add.filter((t) => t.id !== currentId);
  const at = rest.findIndex((t) => t.id === currentId);
  return [...rest.slice(0, at + 1), ...adding, ...rest.slice(at + 1)];
}

/** Appends tracks to the end of the queue, skipping ones already queued. */
export function queueLast<T extends { id: string }>(queue: T[], add: T[]): T[] {
  const ids = new Set(queue.map((t) => t.id));
  return [...queue, ...add.filter((t) => !ids.has(t.id))];
}
