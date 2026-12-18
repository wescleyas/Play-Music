import { albumEntryNames, albumFolderPath, safeFileName } from "@/lib/album-export";
import { isNativeApp, writeNativeFile } from "@/lib/native-files";
import { musicZip } from "./music-zip";
/** Cloud data access for the music library: reads, storage paths and file transfers. */
import { supabase } from "@/integrations/supabase/client";
import { versionedCoverPath, type MusicCollection, type MusicTrack, type PlaylistEntry } from "@/lib/music";
import { canFetchArtwork } from "./album-artwork";
import { onMobileData } from "./data-saver";
import { uploadConcurrencyFor, useResumableUpload, type ConnectionInfo } from "./upload-tuning";
import type { CloudStoredFile } from "./cloud-storage-usage";

export const MUSIC_BUCKET = "music";
const PAGE_SIZE = 1000;
const REMOVE_CHUNK = 100;

/** Read file metadata only, under the authenticated owner's folder and existing storage RLS. */
export async function fetchCloudStorageFiles(
  ownerId: string,
  signal: AbortSignal,
): Promise<CloudStoredFile[]> {
  if (!ownerId || ownerId.includes("/") || ownerId === "." || ownerId === "..")
    throw new Error("Conta indisponível.");
  const files: CloudStoredFile[] = [];
  let folders = [ownerId];
  while (folders.length) {
    const next: string[] = [];
    await runPool(folders, 3, async (folder) => {
      for (let offset = 0; ; offset += PAGE_SIZE) {
        signal.throwIfAborted();
        const { data, error } = await supabase.storage.from(MUSIC_BUCKET).list(folder, {
          limit: PAGE_SIZE,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
        signal.throwIfAborted();
        if (error)
          throw new Error("Não foi possível consultar o armazenamento na nuvem. Tente novamente.");
        if (!data) throw new Error("Armazenamento na nuvem indisponível.");
        for (const item of data) {
          if (!item.name || item.name.includes("/") || item.name === "." || item.name === "..")
            continue;
          const path = `${folder}/${item.name}`;
          if (item.id == null && item.metadata == null) next.push(path);
          else {
            const size: unknown = item.metadata?.["size"];
            const bytes =
              typeof size === "number"
                ? size
                : typeof size === "string" && size.trim()
                  ? Number(size)
                  : NaN;
            files.push({ path, bytes: Number.isFinite(bytes) && bytes >= 0 ? bytes : null });
          }
        }
        if (data.length < PAGE_SIZE) break;
      }
    });
    folders = next;
  }
  return files;
}

export type LibraryData = {
  collections: MusicCollection[];
  tracks: MusicTrack[];
  entries: PlaylistEntry[];
};

/** Owner-scoped storage path; the first segment is checked by storage policies. */
export function trackStoragePath(userId: string, albumId: string, trackId: string) {
  return `${userId}/${albumId}/${trackId}.mp3`;
}

async function allRows<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await read(start, start + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

/** Reads albums and tracks concurrently; retained playlist data is read only when it exists. */
export async function fetchCloudLibrary(signal: AbortSignal): Promise<LibraryData> {
  const [collectionRows, tracks] = await Promise.all([
    allRows<{
      id: string;
      name: string;
      kind: string;
      cover_url?: string | null;
      cover_path?: string | null;
    }>((a, b) =>
      supabase
        .from("collections")
        .select("id,name,kind,cover_url,cover_path")
        .order("created_at")
        .order("id")
        .range(a, b)
        .abortSignal(signal),
    ),
    allRows<MusicTrack>((a, b) =>
      supabase
        .from("tracks")
        .select("id,album_id,title,artist,duration,storage_path,external_url,cover_path")
        .order("created_at")
        .order("id")
        .range(a, b)
        .abortSignal(signal),
    ),
  ]);
  const entries = collectionRows.some((row) => row.kind === "playlist") ? await allRows<PlaylistEntry>((a, b) =>
      supabase
        .from("playlist_tracks")
        .select("playlist_id,track_id")
        .order("added_at")
        .order("playlist_id")
        .order("track_id")
        .range(a, b)
        .abortSignal(signal),
    ) : [];
  const collections: MusicCollection[] = collectionRows.map((c) => ({
    ...c,
    name: c.name === "Links externos" ? "Links" : c.name,
    kind: c.kind === "playlist" ? "playlist" : "album",
  }));
  // Embedded artwork stays in private storage; only the signed-in owner gets a link.
  // One batched request signs every cover instead of one request per album.
  const covered = collections.filter(
    (c) =>
      c.cover_path &&
      canFetchArtwork(typeof navigator !== "undefined" && navigator.onLine, onMobileData()),
  );
  if (covered.length) {
    const { data } = await supabase.storage.from(MUSIC_BUCKET).createSignedUrls(
      covered.map((c) => c.cover_path as string),
      3600,
    );
    const signed = new Map(
      (data || []).flatMap((d): [string, string][] =>
        d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [],
      ),
    );
    for (const collection of covered) {
      const url = signed.get(collection.cover_path as string);
      if (url) collection.cover_url = url;
    }
  }
  return { collections, tracks, entries };
}

export async function saveCloudArtwork(
  userId: string,
  albumId: string,
  artwork: { url?: string; blob?: Blob },
) {
  let path: string | null = null;
  if (artwork.blob) {
    path = versionedCoverPath(`${userId}/${albumId}`);
    const { error } = await supabase.storage
      .from(MUSIC_BUCKET)
      .upload(path, artwork.blob, { contentType: artwork.blob.type, upsert: true });
    if (error) throw error;
  }
  const { data: before } = await supabase
    .from("collections").select("cover_path").eq("id", albumId).eq("user_id", userId).maybeSingle();
  const { error } = await supabase
    .from("collections")
    .update({ cover_url: artwork.url || null, cover_path: path })
    .eq("id", albumId)
    .eq("user_id", userId);
  if (error) throw error;
  // Best effort: the replaced image is no longer referenced by any device.
  const old = before?.cover_path;
  if (old && old !== path && old.startsWith(`${userId}/`))
    void supabase.storage.from(MUSIC_BUCKET).remove([old]).then(() => {}, () => {});
  return path;
}

function audioType(file: File) {
  return file.type && file.type.startsWith("audio/") ? file.type : "audio/mpeg";
}

/** Large songs go up in 6 MB pieces; a dropped connection resumes from the last piece. */
async function uploadResumable(path: string, file: File, upsert: boolean): Promise<{ error: Error | null }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { error: new Error("Sessão expirada. Entre novamente.") };
  const { Upload } = await import("tus-js-client");
  const base = import.meta.env["VITE_SUPABASE_URL"] as string;
  return new Promise((resolve) => {
    const upload = new Upload(file, {
      endpoint: `${base}/storage/v1/upload/resumable`,
      retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${token}`,
        apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string,
        "x-upsert": upsert ? "true" : "false",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: MUSIC_BUCKET, objectName: path, contentType: audioType(file), cacheControl: "3600" },
      chunkSize: 6 * 1024 * 1024,
      onError: (error) => resolve({ error }),
      onSuccess: () => resolve({ error: null }),
    });
    void upload.findPreviousUploads().then((previous) => {
      if (previous[0]) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    });
  });
}

export function uploadTrackFile(path: string, file: File, upsert = false): Promise<{ error: Error | null }> {
  if (useResumableUpload(file.size)) return uploadResumable(path, file, upsert);
  return Promise.resolve(
    supabase.storage.from(MUSIC_BUCKET).upload(path, file, { contentType: audioType(file), upsert }),
  ).then(({ error }) => ({ error }));
}

/** Explicit cloud saves adapt parallel uploads to the connection speed. */
export function cloudUploadConcurrency(
  mobileData = onMobileData(),
  connection: ConnectionInfo | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator as never as { connection?: ConnectionInfo }).connection,
) {
  if (!connection) return mobileData ? 3 : 6;
  return uploadConcurrencyFor({ ...connection, ...(mobileData && !connection.type ? { type: "cellular" } : {}) });
}

/** Removes stored files in chunks; resolves false when any chunk fails. */
export async function removeStoredFiles(paths: string[]) {
  let ok = true;
  for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
    const { error } = await supabase.storage
      .from(MUSIC_BUCKET)
      .remove(paths.slice(i, i + REMOVE_CHUNK));
    if (error) ok = false;
  }
  return ok;
}

/** Stop scheduling on failure and drain active tasks before callers clean up their files. */
export async function runPool<T>(items: T[], limit: number, task: (item: T) => Promise<void>) {
  let next = 0;
  let failed = false;
  let failure: unknown;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++];
      if (item === undefined) continue;
      try {
        await task(item);
      } catch (error) {
        if (!failed) failure = error;
        failed = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
  if (failed) throw failure;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
function fileName(value: string) {
  return value.replace(/[\\/:*?"<>|]/g, "_").trim() || "Música";
}
/** Reads one stored song's bytes (used to keep a device copy for offline listening). */
export async function readStoredFile(path: string) {
  const { data, error } = await supabase.storage.from(MUSIC_BUCKET).download(path);
  if (error || !data) throw new Error("Não foi possível baixar o arquivo.");
  return data;
}
/** Saves one cloud song to the device. */
export async function downloadCloudTrack(track: MusicTrack) {
  if (!track.storage_path) throw new Error("Esta música não está na nuvem.");
  saveBlob(await readStoredFile(track.storage_path), `${fileName(track.title)}.mp3`);
}
/**
 * Saves a cloud album as real files on the device: a ZIP in browsers (share sheet on
 * touch screens), or MP3s in Download/Music Online/<album> in the Android app.
 */
export async function downloadCloudAlbum(
  name: string,
  tracks: MusicTrack[],
  onProgress?: (done: number, total: number) => void,
) {
  const stored = tracks.filter((track) => track.storage_path);
  if (!stored.length) throw new Error("Este álbum não tem músicas na nuvem.");
  const names = albumEntryNames(stored.map((track) => track.title));
  let done = 0;
  onProgress?.(0, stored.length);
  const read = async (path: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await readStoredFile(path);
      } catch (error) {
        if (attempt >= 2) throw error;
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  };
  const native = await isNativeApp();
  if (native) await runPool(
    stored.map((_, i) => i),
    onMobileData() ? 2 : 4,
    async (i) => {
      const track = stored[i];
      const filename = names[i];
      if (!track?.storage_path || !filename) throw new Error("Arquivo indisponível.");
      const blob = await read(track.storage_path);
      await writeNativeFile(`${albumFolderPath(name)}/${filename}`, blob);
      onProgress?.(++done, stored.length);
    },
  );
  if (native) return `Download/${albumFolderPath(name)}`;
  async function* entries() {
    for (const [i, track] of stored.entries()) {
      const filename = names[i];
      if (!track.storage_path || !filename) throw new Error("Arquivo indisponível.");
      yield { name: filename, blob: await read(track.storage_path) };
      onProgress?.(++done, stored.length);
    }
  }
  await deliverFile(await musicZip(entries()), `${safeFileName(name, "Álbum")}.zip`);
  return null;
}

async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  saveBlob(blob, filename);
}
