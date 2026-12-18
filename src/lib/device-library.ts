/** Device-only metadata and bytes. Audio is opened only for playback or transfers. */
import type { MusicCollection, MusicTrack, PlaylistEntry } from "@/lib/music";
import type { FolderRoot } from "@/lib/folder-library";

const DB = "music-online-device";
const META = "meta";
const FILES = "files";
const FOLDERS = "folders";
const TRACKS = "track-meta";
export type StoredTrack = Omit<MusicTrack, "file" | "local_url" | "cover" | "cover_file">;
export type DeviceMeta = { collections: MusicCollection[]; tracks: StoredTrack[]; entries: PlaylistEntry[] };
type StoredFile = { file: Blob; name: string; cover?: Blob };
type TrackRecord = { track: StoredTrack; position: number };
type Header = { collections: MusicCollection[]; entries: PlaylistEntry[]; count: number; tracks?: StoredTrack[] };
let opening: Promise<IDBDatabase> | null = null;
function open() {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Sem armazenamento."));
  return (opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of [META, FILES, FOLDERS, "artwork", TRACKS])
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
      // Upgrade the old whole-library record in the same version transaction.
      const tx = request.transaction;
      if (!tx) return;
      const read = tx.objectStore(META).get("library");
      read.onsuccess = () => {
        const old = read.result as DeviceMeta | undefined;
        if (!old) return;
        const custom = new Set(old.collections.filter((album) => album.cover_custom).map((album) => album.id));
        old.tracks.forEach((row, position) => {
          const { cover_file, ...track } = row as StoredTrack & { cover_file?: Blob };
          if (cover_file && !custom.has(track.album_id)) tx.objectStore("artwork").put(cover_file, track.album_id);
          const fileRead = tx.objectStore(FILES).get(track.id);
          fileRead.onsuccess = () => {
            const stored = fileRead.result as StoredFile | undefined;
            if (stored?.cover && !custom.has(track.album_id)) tx.objectStore("artwork").put(stored.cover, track.album_id);
            tx.objectStore(TRACKS).put({ track: { ...track, ...(stored ? { device_bytes: stored.file.size + (stored.cover?.size ?? 0) } : {}) }, position }, track.id);
          };
        });
        tx.objectStore(META).put({ collections: old.collections, entries: old.entries, count: old.tracks.length }, "library");
      };
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    request.onerror = () => { opening = null; reject(request.error); };
  }));
}
function run<T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = work(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}
export function deviceMeta(collections: MusicCollection[], tracks: MusicTrack[], entries: PlaylistEntry[]): DeviceMeta {
  const skip = new Set(tracks.filter((t) => t.transient).map((t) => t.id));
  return {
    collections: collections.filter((c) => !c.transient).map((c) => ({ ...c, local: true })),
    tracks: tracks.filter((t) => !t.transient).map(({ file, local_url: _u, cover: _c, cover_file, ...rest }) => ({
      ...rest, local: true,
      ...(file ? { device_bytes: file.size + (cover_file?.size ?? 0) } : {}),
    })),
    entries: entries.filter((e) => !skip.has(e.track_id)),
  };
}
async function save(meta: DeviceMeta, files: MusicTrack[] = [], append = false) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META, TRACKS, FILES, "artwork"], "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Não foi possível salvar no aparelho."));
    for (const track of files) {
      if (!track.file) { tx.abort(); return; }
      tx.objectStore(FILES).put({ file: track.file, name: track.file.name, ...(track.cover_file ? { cover: track.cover_file } : {}) }, track.id);
      if (track.cover_file) tx.objectStore("artwork").put(track.cover_file, track.album_id);
    }
    const headerRead = tx.objectStore(META).get("library");
    headerRead.onsuccess = () => {
      const previous = headerRead.result as Header | undefined;
      const offset = append ? previous?.count ?? 0 : 0;
      const store = tx.objectStore(TRACKS);
      if (!append) store.clear();
      meta.tracks.forEach((track, i) => store.put({ track, position: offset + i }, track.id));
      tx.objectStore(META).put({ collections: meta.collections, entries: meta.entries, count: offset + meta.tracks.length }, "library");
    };
  });
}
export const deviceLibrary = {
  loadFolders: () => run<FolderRoot[]>(FOLDERS, "readonly", (s) => s.getAll()),
  saveFolder: (root: FolderRoot) => run(FOLDERS, "readwrite", (s) => s.put(root, root.id)),
  removeFolder: (id: string) => run(FOLDERS, "readwrite", (s) => s.delete(id)),
  loadArtwork: (id: string) => run<Blob | undefined>("artwork", "readonly", (s) => s.get(id)),
  saveArtwork: (id: string, blob: Blob) => run("artwork", "readwrite", (s) => s.put(blob, id)),
  removeArtwork: (id: string) => run("artwork", "readwrite", (s) => s.delete(id)),
  async loadMeta(): Promise<DeviceMeta | null> {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([META, TRACKS], "readonly");
      const header = tx.objectStore(META).get("library");
      const tracks = tx.objectStore(TRACKS).getAll();
      tx.oncomplete = () => {
        const value = header.result as Header | undefined;
        resolve(value ? { collections: value.collections, entries: value.entries, tracks: (tracks.result as TrackRecord[]).sort((a, b) => a.position - b.position).map((row) => row.track) } : null);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },
  saveMeta: (meta: DeviceMeta) => save(meta),
  /** Atomic files + metadata; append writes only the new rows, not the growing library. */
  saveDownloadBatch: (meta: DeviceMeta, tracks: MusicTrack[], append = false) => save(meta, tracks, append),
  loadFile: (id: string) => run<StoredFile | undefined>(FILES, "readonly", (s) => s.get(id)),
  async loadFiles(ids: string[]) {
    const db = await open();
    return new Promise<Map<string, StoredFile>>((resolve, reject) => {
      const found = new Map<string, StoredFile>();
      const tx = db.transaction(FILES, "readonly");
      for (const id of ids) {
        const request = tx.objectStore(FILES).get(id);
        request.onsuccess = () => { if (request.result) found.set(id, request.result as StoredFile); };
      }
      tx.oncomplete = () => resolve(found);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },
  saveFile: (id: string, file: Blob, name: string, cover?: Blob) => run(FILES, "readwrite", (s) => s.put({ file, name, ...(cover ? { cover } : {}) }, id)),
  fileIds: () => run<IDBValidKey[]>(FILES, "readonly", (s) => s.getAllKeys()).then((keys) => keys.map(String)),
  removeFile: (id: string) => run(FILES, "readwrite", (s) => s.delete(id)),
};
