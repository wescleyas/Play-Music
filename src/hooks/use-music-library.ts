import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { importInBatches } from "@/lib/music-import";
import { skipDuplicateUploads } from "@/lib/upload-tuning";
import { newDeviceAlbumFiles } from "@/lib/folder-selection";
import { deviceDownloadConcurrency } from "@/lib/offline-download";
import { keepScreenAwake } from "@/lib/screen-awake";
import { retryCloudImport } from "@/lib/cloud-import-retry";
import { createMusicMetadataReader } from "@/lib/music-metadata-reader";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchCloudLibrary,
  removeStoredFiles,
  readStoredFile,
  runPool,
  trackStoragePath,
  uploadTrackFile,
  cloudUploadConcurrency,
  type LibraryData,
} from "@/lib/music-cloud";
import { useMusicSession } from "@/components/music-session";
import { deviceTrackFile } from "@/lib/device-playback";
import {
  findAlbum,
  indexMusic,
  folderName,
  isMp3,
  songCount,
  renamedItem,
  albumArtworkKey,
  type MusicTrack,
  type MusicCollection,
  type PlaylistEntry,
} from "@/lib/music";
import { deviceLibrary, deviceMeta } from "@/lib/device-library";
import { useAlbumArtwork } from "./use-album-artwork";
import { useLinkArtwork } from "./use-link-artwork";
import { saveCloudArtwork } from "@/lib/music-cloud";
import { preferredAlbumCover, preferredTrackCover, validateCoverImage } from "@/lib/album-cover-review";
import { offlineDownloadPlan } from "@/lib/device-usage";
import { matchingTransferAlbum } from "@/lib/album-transfer";
import { externalLinkPatch } from "@/lib/external-link-edit";
const LINKS_ALBUM = "Links";

export type OfflineAlbumProgress = {
  id: string;
  name: string;
  total: number;
  saved: number;
  downloaded: number;
  status: "queued" | "downloading" | "saving" | "success" | "error";
  error?: string;
};

async function removeFilesOrWarn(paths: string[]) {
  if (!(await removeStoredFiles(paths)))
    toast.error("Item removido da biblioteca, mas houve falha ao apagar arquivos.");
}

export function useMusicLibrary() {
  const { user, ready } = useMusicSession();
  const queryClient = useQueryClient();
  const [localCollections, setCollections] = useState<MusicCollection[]>([]);
  const [localTracks, setTracks] = useState<MusicTrack[]>([]);
  const [localEntries, setEntries] = useState<PlaylistEntry[]>([]);
  const [chosenCovers, setChosenCovers] = useState<Record<string, string>>({});
  const [artworkRevision, setArtworkRevision] = useState(0);
  useEffect(() => {
    setChosenCovers({});
  }, [user?.id]);
  const [busy, setBusyLabel] = useState("");
  const [importProgress, setImportProgress] = useState<{
    total: number;
    processed: number;
    saved: number;
    local: boolean;
    phase: "preparing" | "importing";
    offline?: boolean;
    syncing?: boolean;
    waiting?: boolean;
    cancelling?: boolean;
  } | null>(null);
  const cloudImport = useRef<{ owner: string; controller: AbortController } | null>(null);
  const busyRef = useRef(false);
  const offlineSaving = useRef(false);
  const [offlineAlbums, setOfflineAlbums] = useState<OfflineAlbumProgress[]>([]);
  useEffect(() => {
    setOfflineAlbums([]);
  }, [user?.id]);
  const ownedUrls = useRef(new Set<string>());
  const mounted = useRef(true);
  const owner = useRef(user?.id);
  owner.current = user?.id;
  const metadataReader = useRef<ReturnType<typeof createMusicMetadataReader> | null>(null);
  const enrichmentReaders = useRef(new Set<ReturnType<typeof createMusicMetadataReader>>());
  const enrichmentTail = useRef(Promise.resolve());
  useEffect(() => {
    mounted.current = true;
    const urls = ownedUrls.current;
    return () => {
      mounted.current = false;
      cloudImport.current?.controller.abort(new Error("Envio interrompido porque o aplicativo foi fechado."));
      metadataReader.current?.dispose();
      enrichmentReaders.current.forEach((reader) => reader.dispose());
      enrichmentReaders.current.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  function createUrl(blob: Blob) {
    if (!mounted.current) throw new Error("Importação interrompida.");
    const url = URL.createObjectURL(blob);
    ownedUrls.current.add(url);
    return url;
  }
  function releaseUrls(track: MusicTrack) {
    for (const url of [track.local_url, track.cover]) {
      if (url && ownedUrls.current.delete(url)) URL.revokeObjectURL(url);
    }
  }
  // Device albums are saved in this browser, so they come back after a restart and play offline.
  const [deviceReady, setDeviceReady] = useState(false);
  const storedFiles = useRef(new Set<string>());
  const persistenceTail = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [loaded, ids] = await Promise.all([deviceLibrary.loadMeta(), deviceLibrary.fileIds()]);
        let meta = loaded;
        ids.forEach((id) => storedFiles.current.add(id));
        if (!meta || !active) return;
        // Connected folders were replaced by songs saved inside the app: drop their references
        // once (device files are never touched) so the app never asks for folder permission.
        const legacy = new Set(meta.tracks.filter((t) => t.folder_ref).map((t) => t.id));
        if (legacy.size) {
          meta = {
            ...meta,
            tracks: meta.tracks.filter((t) => !legacy.has(t.id)),
            collections: meta.collections.filter((c) => !c.folder_root).map((c) => c.name === "Links externos" ? { ...c, name: "Links" } : c),
            entries: meta.entries.filter((e) => !legacy.has(e.track_id)),
          };
          await deviceLibrary.saveMeta(meta).catch(() => undefined);
        }
        void deviceLibrary
          .loadFolders()
          .then((roots) => Promise.all(roots.map((r) => deviceLibrary.removeFolder(r.id))))
          .catch(() => undefined);
        const restored: MusicTrack[] = [];
        const fileIds = new Set(ids);
        for (const track of meta.tracks) {
          if (track.external_url || track.folder_ref) {
            restored.push({ ...track, local: true });
            continue;
          }
          if (!fileIds.has(track.id)) continue;
          restored.push({
            ...track,
            local: true,
          });
        }
        if (!active) return;
        const kept = new Set(restored.map((t) => t.id));
        setCollections((c) => [...meta.collections, ...c]);
        setTracks((t) => [...restored, ...t]);
        setEntries((e) => [...meta.entries.filter((x) => kept.has(x.track_id)), ...e]);
      } catch {
        // Private mode or storage blocked: device albums last for this session only.
      } finally {
        if (active) setDeviceReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!deviceReady) return;
    const timer = setTimeout(() => {
      if (offlineSaving.current) return;
      persistenceTail.current = persistenceTail.current.then(async () => {
        if (!mounted.current || offlineSaving.current) return;
        try {
          await deviceLibrary.saveMeta(deviceMeta(localCollections, localTracks, localEntries));
          const wanted = new Set<string>();
          let added = false;
          for (const track of localTracks) {
            // Folder songs stay in their folder; only their reference is saved.
            if (track.folder_ref || track.transient || track.external_url) continue;
            wanted.add(track.id);
            if (storedFiles.current.has(track.id)) continue;
            if (!track.file) continue;
            await deviceLibrary.saveFile(track.id, track.file, track.file.name, track.cover_file);
            if (track.cover_file && !localCollections.find((c) => c.id === track.album_id)?.cover_custom)
              await deviceLibrary.saveArtwork(track.album_id, track.cover_file);
            storedFiles.current.add(track.id);
            added = true;
          }
          for (const id of [...storedFiles.current]) {
            if (wanted.has(id)) continue;
            await deviceLibrary.removeFile(id);
            storedFiles.current.delete(id);
          }
          if (added) void navigator.storage?.persist?.().catch(() => false);
        } catch {
          // Full or blocked storage: playback keeps working for this session.
        }
      }).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [deviceReady, localCollections, localTracks, localEntries]);
  // Local → cloud ids already created, so a retried sync never duplicates albums.
  const syncedIds = useRef(new Map<string, string>());
  useEffect(() => {
    syncedIds.current.clear();
  }, [user?.id]);

  const query = useQuery({
    queryKey: ["music", user?.id],
    enabled: !!user,
    // Edits patch this cache directly, so background re-reads only catch changes from other devices.
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => fetchCloudLibrary(signal),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["music", user?.id] });
  async function patchCloud(update: (data: LibraryData) => LibraryData) {
    // Cancel a read that could otherwise overwrite this confirmed mutation.
    const key = ["music", user?.id];
    await queryClient.cancelQueries({ queryKey: key, exact: true });
    const existing = queryClient.getQueryData<LibraryData>(key);
    if (existing) queryClient.setQueryData<LibraryData>(key, update(existing));
    else await refresh();
  }
  const collections = useMemo(
    () => [
      ...(user ? query.data?.collections || [] : []),
      ...localCollections,
    ],
    [user?.id, query.data?.collections, localCollections],
  );
  const baseTracks = useMemo(() => {
    // Cloud songs with a device copy play from the device, so they work without internet.
    const copies = new Map(
      localTracks.flatMap((t): [string, MusicTrack][] => t.source_id ? [[t.source_id, t]] : []),
    );
    const cloud = (user ? query.data?.tracks || [] : []).map((t) => {
      const copy = copies.get(t.id);
      return copy ? { ...t, device_id: copy.id, ...(copy.local_url ? { local_url: copy.local_url } : {}) } : t;
    });
    return [...cloud, ...localTracks.filter((t) => !t.folder_ref || t.local_url)];
  }, [user?.id, query.data?.tracks, localTracks]);
  const covers = useAlbumArtwork(
    collections,
    baseTracks,
    user?.id,
    async (collection, url) => {
      const current = latest.current.collections.find((c) => c.id === collection.id);
      if (!current || current.cover_custom || current.cover_path) return;
      const startOwner = owner.current;
      if (collection.local) {
        setCollections((rows) => renamedItem(rows, collection.id, { cover_url: url }));
      } else if (startOwner) {
        await saveCloudArtwork(startOwner, collection.id, { url });
        if (mounted.current && owner.current === startOwner) {
          await patchCloud((data) => ({
            ...data,
            collections: renamedItem(data.collections, collection.id, { cover_url: url }),
          }));
        }
      }
    },
    artworkRevision,
  );
  const coveredTrackCache = useRef(new WeakMap<MusicTrack, { cover: string; track: MusicTrack }>());
  const linkArtwork = useLinkArtwork(baseTracks, user?.id, (trackId, path) =>
    patchCloud((data) => ({ ...data, tracks: renamedItem(data.tracks, trackId, { cover_path: path }) })),
  );
  // Cover changes saved on another device of this account arrive live and refresh the library once.
  useEffect(() => {
    const id = user?.id;
    if (!id) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let joined = false;
    const ring = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["music", id] }), 800);
    };
    const channel = supabase
      .channel(`music-covers-${id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "collections", filter: `user_id=eq.${id}` }, ring)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tracks", filter: `user_id=eq.${id}` }, ring)
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (joined) ring();
        joined = true;
      });
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);
  const tracks = useMemo(() => {
    // One lookup map instead of scanning every album for each song.
    const byId = new Map(collections.map((c) => [c.id, c]));
    return baseTracks.map((track) => {
      const collection = byId.get(track.album_id);
      const cover = preferredTrackCover(track, linkArtwork.cover(track), preferredAlbumCover(
        !!(collection?.cover_custom || collection?.cover_path),
        chosenCovers[track.album_id] || covers[track.album_id],
        track.cover,
      ));
      if (!cover || cover === track.cover) return track;
      const cached = coveredTrackCache.current.get(track);
      if (cached?.cover === cover) return cached.track;
      const result = { ...track, cover };
      coveredTrackCache.current.set(track, { cover, track: result });
      return result;
    });
  }, [baseTracks, covers, chosenCovers, collections, linkArtwork]);
  const entries = useMemo(
    () => [...(user ? query.data?.entries || [] : []), ...localEntries],
    [user?.id, query.data?.entries, localEntries],
  );
  const index = useMemo(
    () => indexMusic(collections, tracks, entries),
    [collections, tracks, entries],
  );
  // Async flows read the newest lists instead of the render they started in.
  const latest = useRef({ collections, tracks, entries });
  latest.current = { collections, tracks, entries };

  async function replaceAlbumCover(albumId: string, file: File) {
    validateCoverImage(file);
    const album = latest.current.collections.find((c) => c.id === albumId && c.kind === "album");
    if (!album) throw new Error("Álbum indisponível.");
    if (busyRef.current) throw new Error("Aguarde a operação atual terminar.");
    const startOwner = owner.current;
    if (!album.local && !startOwner)
      throw new Error("Entre na sua conta para mudar a capa na nuvem.");
    setBusy("Salvando capa…");
    try {
      let path: string | null = null;
      if (!album.local && startOwner)
        path = await saveCloudArtwork(startOwner, album.id, { blob: file });
      if (!mounted.current || owner.current !== startOwner)
        throw new Error("A conta mudou. Abra o álbum novamente.");
      await deviceLibrary.saveArtwork(album.id, file);
      if (path) await deviceLibrary.saveArtwork(albumArtworkKey({ id: album.id, cover_path: path }), file);
      if (!mounted.current || owner.current !== startOwner)
        throw new Error("A conta mudou. Abra o álbum novamente.");
      const url = createUrl(file);
      setChosenCovers((rows) => ({ ...rows, [album.id]: url }));
      if (album.local) {
        const updated = renamedItem(localCollections, album.id, {
          cover_custom: true,
          cover_url: null,
        });
        await deviceLibrary.saveMeta(deviceMeta(updated, localTracks, localEntries));
        setCollections((rows) =>
          renamedItem(rows, album.id, { cover_custom: true, cover_url: null }),
        );
      } else {
        await patchCloud((data) => ({
          ...data,
          collections: renamedItem(data.collections, album.id, {
            cover_path: path,
            cover_url: null,
          }),
        }));
      }
      setArtworkRevision((n) => n + 1);
    } finally {
      if (mounted.current) setBusy("");
    }
  }

  function setBusy(label: string) {
    busyRef.current = !!label;
    setBusyLabel(label);
  }

  function beginCloudImport(ownerId: string) {
    const controller = new AbortController();
    const operation = { owner: ownerId, controller };
    cloudImport.current = operation;
    let waiting = 0;
    const assertActive = () => {
      controller.signal.throwIfAborted();
      if (!mounted.current || owner.current !== ownerId)
        throw new Error("Envio interrompido porque a conta mudou.");
    };
    const retry = <T,>(action: () => PromiseLike<T>) =>
      retryCloudImport(action, {
        signal: controller.signal,
        assertActive,
        onWaiting: (paused) => {
          waiting += paused ? 1 : -1;
          if (mounted.current && owner.current === ownerId)
            setImportProgress((p) => p ? { ...p, waiting: waiting > 0 } : p);
        },
      });
    const write = <T extends { error: unknown },>(action: () => PromiseLike<T>) => retry(async () => {
      const result = await action();
      if (result.error) throw result.error;
      return result;
    });
    return {
      signal: controller.signal, assertActive, retry, write,
      finish: () => { if (cloudImport.current === operation) cloudImport.current = null; },
    };
  }

  function cancelCloudImport() {
    cloudImport.current?.controller.abort(new Error("Envio cancelado manualmente. As músicas já salvas foram mantidas."));
    setImportProgress((p) => p ? { ...p, cancelling: true } : p);
  }

  async function insertCollection(name: string, kind: "album" | "playlist", local: boolean, operation?: ReturnType<typeof beginCloudImport>, transient = false) {
    const id = crypto.randomUUID();
    if (local || !user) {
      setCollections((c) => [...c, { id, name, kind, local: true, ...(transient ? { transient: true } : {}) }]);
    } else {
      const record = { id, name, kind, user_id: user.id };
      const { error } = operation
        ? await operation.write(() => supabase.from("collections").upsert(record).abortSignal(operation.signal))
        : await supabase.from("collections").insert(record);
      if (error) throw error;
    }
    return id;
  }

  async function createCollection(name: string, kind: "album" | "playlist") {
    const id = await insertCollection(name, kind, !user);
    if (user) await refresh();
    return id;
  }

  async function importFiles(files: File[], target?: string, destination?: "local" | "cloud" | "session") {
    const transient = destination === "session";
    if (!ready) {
      toast.error("Aguarde a identificação da sua conta.");
      return;
    }
    if (busyRef.current) {
      toast.error("Aguarde a operação atual terminar.");
      return;
    }
    const picked = files.filter(isMp3);
    if (!picked.length) {
      toast.error("Selecione arquivos MP3.");
      return;
    }
    const requestedTarget = target
      ? latest.current.collections.find((c) => c.id === target)
      : undefined;
    // Songs already in the chosen album (or picked twice) are not sent again.
    // Device listening: folders already opened on this device are not loaded again.
    const localAlbumImport = !requestedTarget && (transient || destination === "local" || (!user && destination !== "cloud"));
    const { files: accepted, skipped } = localAlbumImport
      ? (() => {
          const { files: fresh } = newDeviceAlbumFiles(picked, latest.current.collections);
          return { files: fresh, skipped: picked.length - fresh.length };
        })()
      : skipDuplicateUploads(
          picked,
          requestedTarget
            ? latest.current.tracks.filter((t) => t.album_id === requestedTarget.id).map((t) => t.title)
            : [],
        );
    if (!accepted.length) {
      toast.success(localAlbumImport ? "Essas pastas já estão no app." : "Essas músicas já estão no álbum.");
      return;
    }
    if (skipped) toast(`${songCount(skipped)} repetida${skipped === 1 ? "" : "s"} ignorada${skipped === 1 ? "" : "s"}.`);
    const storeLocally = transient || destination === "local" || !user || !!requestedTarget?.local;
    const targetCollection =
      requestedTarget && !!requestedTarget.local === storeLocally ? requestedTarget : undefined;
    const groups = new Map<string, string>();
    const importOwner = user?.id;
    const operation = !storeLocally && importOwner ? beginCloudImport(importOwner) : undefined;
    const assertActive = () => {
      operation?.assertActive();
      if (!mounted.current || owner.current !== importOwner)
        throw new Error("Importação interrompida porque a conta mudou.");
    };
    setBusy("Preparando importação…");
    setImportProgress({
      total: accepted.length,
      processed: 0,
      saved: 0,
      local: storeLocally,
      phase: "preparing",
    });
    let count = 0;
    const coveredAlbums = new Set<string>();
    const coverRequested = new Set<string>();
    let reader: ReturnType<typeof createMusicMetadataReader> | undefined;
    const sessionTracks: MusicTrack[] = [];
    // Covers go up after the songs, so music reaches the cloud first.
    const pendingCovers = new Map<string, Blob>();
    const wake = operation ? await keepScreenAwake() : undefined;
    try {
      // A fresh owner-scoped read is required before a new whole-album cloud import.
      if (!storeLocally && !targetCollection) {
        const fresh = operation
          ? await operation.retry(() => fetchCloudLibrary(operation.signal))
          : await fetchCloudLibrary(new AbortController().signal);
        assertActive();
        await patchCloud(() => fresh);
        for (const folder of new Set(accepted.map(folderName))) {
          if (matchingTransferAlbum(fresh.collections, folder, false))
            throw new Error(`“${folder}” já existe na nuvem. Abra o álbum para adicionar músicas.`);
        }
      }
      if (storeLocally && !targetCollection && !transient) {
        for (const folder of new Set(accepted.map(folderName))) {
          if (matchingTransferAlbum(latest.current.collections, folder, true))
            throw new Error(
              `“${folder}” já existe no aparelho. Abra o álbum para adicionar músicas.`,
            );
        }
      }
      reader = createMusicMetadataReader();
      metadataReader.current = reader;
      const readMetadata = reader.read;
      // Resolve all folders at once (in parallel) before starting uploads.
      await Promise.all(
        [...new Set(accepted.map(folderName))].map(async (folder) => {
          assertActive();
          const existing =
            targetCollection ||
            findAlbum(latest.current.collections, folder, storeLocally);
          const albumId =
            existing?.id || (await insertCollection(folder, "album", storeLocally, operation));
          groups.set(folder, albumId);
          if (!storeLocally && !existing) {
            assertActive();
            await patchCloud((data) => ({
              ...data,
              collections: [...data.collections, { id: albumId, name: folder, kind: "album" }],
            }));
          }
        }),
      );
      setBusy(`Importando 0 de ${accepted.length}`);
      setImportProgress((p) => (p ? { ...p, phase: "importing" } : p));
      await importInBatches(
        accepted,
        async (file): Promise<MusicTrack> => {
          assertActive();
          const albumId = groups.get(folderName(file));
          if (!albumId) throw new Error("Pasta indisponível para importação.");
          const id = crypto.randomUUID();
          const path =
            !storeLocally && importOwner ? trackStoragePath(importOwner, albumId, id) : undefined;
          // Upload bytes and read tags concurrently, rather than one after the other.
          const wantCover = !coverRequested.has(albumId);
          if (wantCover) coverRequested.add(albumId);
          const [metadata, upload] = await Promise.all([
            // Listening from the device: show songs instantly, read tags afterwards.
            transient ? Promise.resolve(null) : readMetadata(file, wantCover).catch(() => null),
            path && operation
              ? operation.write(() => uploadTrackFile(path, file, true))
              : Promise.resolve({ error: null }),
          ]);
          if (upload.error) throw upload.error;
          try {
            assertActive();
          } catch (error) {
            if (path) await removeStoredFiles([path]);
            throw error;
          }
          const title = metadata?.common.title || file.name.replace(/\.[a-z0-9]{2,5}$/i, "");
          const artist = metadata?.common.artist || "Artista desconhecido";
          const duration = metadata?.format.duration || 0;
          const track: MusicTrack = {
            id,
            album_id: albumId,
            title,
            artist,
            duration,
            ...(metadata?.common.album ? { album_title: metadata.common.album } : {}),
          };
          if (mounted.current && owner.current === importOwner)
            setImportProgress((p) => (p ? { ...p, processed: p.processed + 1 } : p));
          const pic = metadata?.common.picture?.[0];
          if (wantCover && !pic && !transient) coverRequested.delete(albumId);
          const coverFile = pic
            ? new Blob([new Uint8Array(pic.data)], { type: pic.format })
            : undefined;
          if (path)
            return {
              ...track,
              storage_path: path,
              ...(coverFile ? { cover_file: coverFile } : {}),
            };
          return {
            ...track,
            ...(coverFile ? { cover: createUrl(coverFile), cover_file: coverFile } : {}),
            file,
            local: true,
            local_url: createUrl(file),
          };
        },
        async (results) => {
          const paths = results.flatMap((track) =>
            track.storage_path ? [track.storage_path] : [],
          );
          let writeStarted = false;
          try {
            assertActive();
            if (storeLocally) {
              setTracks((tracks) => [...tracks, ...results]);
              if (transient) sessionTracks.push(...results);
            } else {
              if (!importOwner) throw new Error("Conta indisponível para importação.");
              // One confirmed database write for the entire completed group.
              const records = results.map((track) => ({
                  id: track.id,
                  album_id: track.album_id,
                  title: track.title,
                  artist: track.artist,
                  duration: track.duration,
                  storage_path: track.storage_path || null,
                  user_id: importOwner,
                }));
              writeStarted = true;
              const { error } = operation
                ? await operation.write(() => supabase.from("tracks").upsert(records).abortSignal(operation.signal))
                : await supabase.from("tracks").insert(records);
              if (error) throw error;
              for (const track of results) {
                if (!track.cover_file || coveredAlbums.has(track.album_id)) continue;
                coveredAlbums.add(track.album_id);
                pendingCovers.set(track.album_id, track.cover_file);
              }
              // A changed owner must never receive this owner's cache data.
              if (mounted.current && owner.current === importOwner) {
                await patchCloud((data) => ({
                  ...data,
                  tracks: [...data.tracks, ...results],
                })).catch(() => {
                  // The records are already saved; cache failure must not delete their files.
                  void queryClient.invalidateQueries({
                    queryKey: ["music", importOwner],
                    exact: true,
                  });
                });
              }
            }
            count += results.length;
            if (mounted.current && owner.current === importOwner)
              setImportProgress((p) => (p ? { ...p, saved: count } : p));
            if (mounted.current) setBusy(`Importando ${count} de ${accepted.length}`);
          } catch (error) {
            // A lost/aborted response may still have committed the records. Keep those bytes.
            if (paths.length && !writeStarted) await removeStoredFiles(paths);
            if (storeLocally) results.forEach(releaseUrls);
            throw error;
          }
        },
        // Device-only copies need no network, so read more songs at once.
        transient
          ? { concurrency: 64, batchSize: 256 }
          : storeLocally
            ? { concurrency: 8, batchSize: 16 }
            : { concurrency: cloudUploadConcurrency(), batchSize: 4 },
      );
      if (operation && importOwner) {
        for (const [albumId, artwork] of pendingCovers) {
          // Artwork failure must not roll back successfully imported music.
          await operation
            .retry(() => saveCloudArtwork(importOwner, albumId, { blob: artwork }))
            .then(async (path) => {
              await deviceLibrary.saveArtwork(albumId, artwork).catch(() => undefined);
              if (mounted.current && owner.current === importOwner)
                await patchCloud((data) => ({
                  ...data,
                  collections: renamedItem(data.collections, albumId, { cover_path: path }),
                }));
            })
            .catch(() => undefined);
        }
      }
      if (transient) void enrichSessionTracks(sessionTracks);
      toast.success(`${songCount(count)} importada${count === 1 ? "" : "s"}`);
    } catch (error) {
      toast.error(
        `${songCount(count)} importada${count === 1 ? "" : "s"}. ${error instanceof Error ? error.message : "Falha na importação."}`,
      );
    } finally {
      void wake?.release().catch(() => undefined);
      operation?.finish();
      reader?.dispose();
      metadataReader.current = null;
      if (mounted.current) {
        setBusy("");
        setImportProgress(null);
      }
    }
  }

  // Device listening adds songs with file names first; tags and covers fill in in the background.
  function enrichSessionTracks(list: MusicTrack[]) {
    enrichmentTail.current = enrichmentTail.current.then(() => readSessionTracks(list)).catch(() => {});
    return enrichmentTail.current;
  }
  async function readSessionTracks(list: MusicTrack[]) {
    if (!list.length || !mounted.current) return;
    const reader = createMusicMetadataReader();
    enrichmentReaders.current.add(reader);
    const covered = new Set<string>();
    const patches = new Map<string, Partial<MusicTrack>>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (!patches.size || !mounted.current) return;
      const batch = new Map(patches);
      patches.clear();
      setTracks((tracks) => tracks.map((track) => {
        const patch = batch.get(track.id);
        return patch ? { ...track, ...patch } : track;
      }));
    };
    let next = 0;
    const worker = async () => {
      while (next < list.length && mounted.current) {
        const track = list[next++];
        if (!track?.file) continue;
        const wantCover = !covered.has(track.album_id);
        if (wantCover) covered.add(track.album_id);
        const metadata = await reader.read(track.file, wantCover).catch(() => null);
        if (!metadata || !mounted.current) {
          if (wantCover) covered.delete(track.album_id);
          continue;
        }
        const pic = metadata.common.picture?.[0];
        if (wantCover && !pic) covered.delete(track.album_id);
        const coverFile = pic ? new Blob([new Uint8Array(pic.data)], { type: pic.format }) : undefined;
        const cover = coverFile ? createUrl(coverFile) : undefined;
        patches.set(track.id, {
                  ...(metadata.common.title ? { title: metadata.common.title } : {}),
                  ...(metadata.common.artist ? { artist: metadata.common.artist } : {}),
                  ...(metadata.format.duration ? { duration: metadata.format.duration } : {}),
                  ...(metadata.common.album ? { album_title: metadata.common.album } : {}),
                  ...(coverFile && cover ? { cover, cover_file: coverFile } : {}),
                });
        if (patches.size >= 48) flush();
        else timer ??= setTimeout(flush, 80);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(8, Math.max(4, (navigator.hardwareConcurrency || 4))) }, worker));
    } finally {
      flush();
      if (timer) clearTimeout(timer);
      reader.dispose();
      enrichmentReaders.current.delete(reader);
    }
  }

  async function addLink(title: string, url: string) {
    const local = !user;
    const albumId =
      findAlbum(latest.current.collections, LINKS_ALBUM, local)?.id ||
      (await insertCollection(LINKS_ALBUM, "album", local));
    const track = {
      id: crypto.randomUUID(),
      album_id: albumId,
      title,
      artist: "Link externo",
      duration: 0,
      external_url: url,
    };
    if (local || !user) setTracks((t) => [...t, { ...track, local: true }]);
    else {
      const { error } = await supabase.from("tracks").insert({ ...track, user_id: user.id });
      await refresh();
      if (error) throw error;
    }
    void linkArtwork.automatic(local ? { ...track, local: true } : track);
  }

  async function deleteTrack(track: MusicTrack) {
    if (track.local) {
      setTracks((t) => t.filter((x) => x.id !== track.id));
      setEntries((e) => e.filter((x) => x.track_id !== track.id));
      releaseUrls(track);
      return;
    }
    if (!user) throw new Error("Entre na sua conta para excluir músicas da nuvem.");
    const { error } = await supabase.from("tracks").delete().eq("id", track.id);
    if (error) throw error;
    // Cloud tracks may also sit in this session's device playlists.
    setEntries((e) => e.filter((x) => x.track_id !== track.id));
    if (track.storage_path) await removeFilesOrWarn([track.storage_path]);
    await patchCloud((data) => ({
      ...data,
      tracks: data.tracks.filter((row) => row.id !== track.id),
      entries: data.entries.filter((row) => row.track_id !== track.id),
    }));
  }

  async function renameCollection(collection: MusicCollection, value: string) {
    const name = value.trim();
    if (!name) throw new Error("Informe um nome.");
    if (collection.local) setCollections((rows) => renamedItem(rows, collection.id, { name }));
    else {
      if (!user) throw new Error("Entre na sua conta para renomear pastas da nuvem.");
      const { data, error } = await supabase
        .from("collections")
        .update({ name })
        .eq("id", collection.id)
        .eq("user_id", user.id)
        .select("id")
        .single();
      if (error || !data) throw error || new Error("Pasta indisponível.");
      await patchCloud((data) => ({
        ...data,
        collections: renamedItem(data.collections, collection.id, { name }),
      }));
    }
  }

  async function renameLink(track: MusicTrack, value: string, address = track.external_url || "") {
    const patch = externalLinkPatch(track, value, address);
    if (track.local) {
      const updated = renamedItem(localTracks, track.id, patch);
      try {
        await deviceLibrary.saveMeta(deviceMeta(localCollections, updated, localEntries));
      } catch {
        throw new Error(
          "Não foi possível salvar o link no aparelho. Verifique o armazenamento e tente novamente.",
        );
      }
      setTracks(updated);
    } else {
      if (!user) throw new Error("Entre na sua conta para renomear links da nuvem.");
      const { data, error } = await supabase
        .from("tracks")
        .update(patch)
        .eq("id", track.id)
        .eq("user_id", user.id)
        .select("id")
        .single();
      if (error || !data) throw error || new Error("Link indisponível.");
      await patchCloud((data) => ({
        ...data,
        tracks: renamedItem(data.tracks, track.id, patch),
      }));
    }
    return patch;
  }

  async function addToPlaylist(track: MusicTrack, playlist: MusicCollection) {
    if (playlist.local) {
      setEntries((e) => [
        ...e.filter((x) => !(x.playlist_id === playlist.id && x.track_id === track.id)),
        { playlist_id: playlist.id, track_id: track.id },
      ]);
      return;
    }
    if (!user) throw new Error("Entre na sua conta para usar esta playlist.");
    if (track.local) throw new Error("Salve esta música na nuvem antes de usá-la nesta playlist.");
    const { error } = await supabase
      .from("playlist_tracks")
      .upsert({ playlist_id: playlist.id, track_id: track.id, user_id: user.id });
    if (error) throw error;
    await patchCloud((data) => ({
      ...data,
      entries: [
        ...data.entries.filter(
          (entry) => !(entry.playlist_id === playlist.id && entry.track_id === track.id),
        ),
        { playlist_id: playlist.id, track_id: track.id },
      ],
    }));
  }

  async function removeEntry(playlistId: string, trackId: string) {
    if (latest.current.collections.find((c) => c.id === playlistId)?.local) {
      setEntries((e) => e.filter((x) => !(x.playlist_id === playlistId && x.track_id === trackId)));
      return;
    }
    const { error } = await supabase
      .from("playlist_tracks")
      .delete()
      .eq("playlist_id", playlistId)
      .eq("track_id", trackId);
    if (error) throw error;
    await patchCloud((data) => ({
      ...data,
      entries: data.entries.filter(
        (entry) => !(entry.playlist_id === playlistId && entry.track_id === trackId),
      ),
    }));
  }

  async function deleteCollection(id: string) {
    const collection = latest.current.collections.find((c) => c.id === id);
    if (!collection) return;
    const albumTracks =
      collection.kind === "album" ? latest.current.tracks.filter((t) => t.album_id === id) : [];
    if (collection.local) {
      void deviceLibrary.removeArtwork(id).catch(() => undefined);
      const removed = new Set(albumTracks.map((t) => t.id));
      albumTracks.forEach(releaseUrls);
      setTracks((t) => t.filter((x) => !removed.has(x.id)));
      setEntries((e) => e.filter((x) => x.playlist_id !== id && !removed.has(x.track_id)));
      setCollections((c) => c.filter((x) => x.id !== id));
      return;
    }
    // Tracks and playlist entries are removed by the database cascade.
    const { error } = await supabase.from("collections").delete().eq("id", id);
    if (error) throw error;
    const removed = new Set(albumTracks.map((t) => t.id));
    setEntries((e) => e.filter((x) => !removed.has(x.track_id)));
    const paths = albumTracks.flatMap((t) => (t.storage_path ? [t.storage_path] : []));
    if (collection.cover_path) paths.push(collection.cover_path);
    if (paths.length) await removeFilesOrWarn(paths);
    await patchCloud((data) => ({
      collections: data.collections.filter((row) => row.id !== id),
      tracks: data.tracks.filter((row) => !removed.has(row.id)),
      entries: data.entries.filter((row) => row.playlist_id !== id && !removed.has(row.track_id)),
    }));
  }

  /**
   * Saves device-only music to the cloud. Without a scope everything is saved;
   * `albumId` saves one local album and `trackIds` saves individual songs.
   * Rolling uploads overlap batched writes; confirmed groups survive a retry.
   */
  async function syncLocal(scope: { albumId?: string; trackIds?: string[] } = {}) {
    if (!user || busyRef.current) return;
    const syncOwner = user.id;
    let operation: ReturnType<typeof beginCloudImport> | undefined;
    const assertActive = () => {
      operation?.assertActive();
      if (!mounted.current || owner.current !== syncOwner)
        throw new Error("Envio interrompido porque a conta mudou.");
    };
    const patchConfirmed = async (update: (data: LibraryData) => LibraryData) => {
      if (!mounted.current || owner.current !== syncOwner) return;
      await patchCloud(update).catch(() => {
        void queryClient.invalidateQueries({ queryKey: ["music", syncOwner], exact: true });
      });
    };
    const full = !scope.albumId && !scope.trackIds;
    const wanted = scope.trackIds ? new Set(scope.trackIds) : null;
    const selectedTracks = localTracks.filter(
      (t) => (!scope.albumId || t.album_id === scope.albumId) && (!wanted || wanted.has(t.id)),
    );
    if (!selectedTracks.length && !full) return;
    operation = beginCloudImport(syncOwner);
    const transfer = operation;
    const syncWake = await keepScreenAwake();
    setBusy(
      selectedTracks.length === 1
        ? "Salvando música na nuvem…"
        : `Salvando ${selectedTracks.length} músicas na nuvem…`,
    );
    const pending = new Set(localTracks.map((t) => t.id));
    let processed = 0;
    let savedCount = 0;
    if (selectedTracks.length)
      setImportProgress({
        total: selectedTracks.length,
        processed: 0,
        saved: 0,
        local: false,
        phase: "importing",
        syncing: true,
      });
    try {
      const fresh = await transfer.retry(() => fetchCloudLibrary(transfer.signal));
      assertActive();
      await patchConfirmed(() => fresh);
      const albumIds = [...new Set(selectedTracks.map((t) => t.album_id))];
      for (const albumId of albumIds) {
        assertActive();
        const album = localCollections.find((c) => c.id === albumId);
        if (!album) continue;
        let cloudId = album.cloud_album_id || syncedIds.current.get(album.id);
        if (cloudId && !fresh.collections.some((c) => c.id === cloudId)) cloudId = undefined;
        const existing = matchingTransferAlbum(fresh.collections, album.name, false);
        if (existing && existing.id !== cloudId) {
          toast.error(
            `“${album.name}” já existe na nuvem. Nenhum arquivo desse álbum foi enviado.`,
          );
          continue;
        }
        if (!cloudId) {
          cloudId = await insertCollection(album.name, "album", false, transfer);
          syncedIds.current.set(album.id, cloudId);
        }
        const target = cloudId;
        if (!fresh.collections.some((c) => c.id === target))
          fresh.collections = [
            ...fresh.collections,
            { id: target, name: album.name, kind: "album" },
          ];
        setCollections((rows) => renamedItem(rows, album.id, { cloud_album_id: target }));
        await deviceLibrary.saveMeta(
          deviceMeta(
            renamedItem(localCollections, album.id, { cloud_album_id: target }),
            localTracks,
            localEntries,
          ),
        );
        assertActive();
        await patchConfirmed((data) => ({
          ...data,
          collections: data.collections.some((c) => c.id === target)
            ? data.collections
            : [...data.collections, { id: target, name: album.name, kind: "album" }],
        }));
        const rows = selectedTracks.filter((t) => t.album_id === album.id);
        await importInBatches(
          rows,
          async (t) => {
            assertActive();
            // Android folder songs have no file handle; read them from the phone when sending.
            const file =
              await deviceTrackFile(t) ||
              (t.folder_ref?.uri && t.local_url
                ? new File([await (await fetch(t.local_url)).blob()], t.folder_ref.path, {
                    type: "audio/mpeg",
                  })
                : undefined);
            const path = file ? trackStoragePath(syncOwner, target, t.id) : null;
            if (file && path) {
              const { error } = await transfer.write(() => uploadTrackFile(path, file, true));
              if (error) throw error;
            }
            processed++;
            if (mounted.current && owner.current === syncOwner)
              setImportProgress((p) => (p ? { ...p, processed } : p));
            return {
              localTrack: t,
              record: {
                id: t.id,
                user_id: syncOwner,
                album_id: target,
                title: t.title,
                artist: t.artist,
                duration: t.duration,
                storage_path: path,
                external_url: path ? null : t.external_url || null,
              },
            };
          },
          async (batch) => {
            // Stable local IDs can already have committed during an earlier lost response.
            // Never remove their bytes on cancellation; a later sync safely upserts them.
            assertActive();
            const { error } = await transfer.write(() => supabase
              .from("tracks")
              .upsert(batch.map((item) => item.record)).abortSignal(transfer.signal));
            if (error) throw error;
            const saved = new Set(batch.map((item) => item.record.id));
            saved.forEach((id) => pending.delete(id));
            savedCount += batch.length;
            await patchConfirmed((data) => ({
              ...data,
              tracks: [
                ...data.tracks.filter((t) => !saved.has(t.id)),
                ...batch.map((item) => item.record),
              ],
            }));
            if (!mounted.current || owner.current !== syncOwner) return;
            batch.forEach((item) => releaseUrls(item.localTrack));
            setTracks((list) => list.filter((row) => !saved.has(row.id)));
            setImportProgress((p) => (p ? { ...p, saved: savedCount } : p));
          },
          { concurrency: cloudUploadConcurrency(), batchSize: 4 },
        );
        assertActive();
        // Cover work is performed once, after audio confirmation, not on every upload.
        const embedded = album.cover_custom
          ? await deviceLibrary.loadArtwork(album.id)
          : rows.find((t) => t.cover_file)?.cover_file;
        if (embedded || album.cover_url) {
          const coverPath = await transfer.retry(() => saveCloudArtwork(
            syncOwner,
            target,
            embedded ? { blob: embedded } : { url: album.cover_url as string },
          )).catch(() => undefined);
          if (coverPath !== undefined)
            await patchConfirmed((data) => ({
              ...data,
              collections: renamedItem(data.collections, target, {
                cover_path: coverPath,
                ...(album.cover_url ? { cover_url: album.cover_url } : {}),
              }),
            }));
        }
        const saved = new Set(rows.map((t) => t.id));
        const remaining = localTracks.some((t) => t.album_id === album.id && !saved.has(t.id));
        if (!remaining) setCollections((list) => list.filter((row) => row.id !== album.id));
      }
      if (full) {
        for (const playlist of localCollections.filter((c) => c.kind === "playlist")) {
          assertActive();
          let cloudId = syncedIds.current.get(playlist.id);
          if (!cloudId) {
            cloudId = await insertCollection(playlist.name, "playlist", false, transfer);
            syncedIds.current.set(playlist.id, cloudId);
          }
          const rows = localEntries
            .filter((e) => e.playlist_id === playlist.id && !pending.has(e.track_id))
            .map((e) => ({ playlist_id: cloudId, track_id: e.track_id, user_id: syncOwner }));
          if (rows.length) {
            const { error } = await transfer.write(() => supabase.from("playlist_tracks").upsert(rows).abortSignal(transfer.signal));
            if (error) throw error;
          }
          await patchConfirmed((data) => ({
            ...data,
            collections: data.collections.some((c) => c.id === cloudId)
              ? data.collections
              : [
                  ...data.collections,
                  { id: cloudId as string, name: playlist.name, kind: "playlist" },
                ],
            entries: [
              ...data.entries,
              ...rows.filter(
                (row) =>
                  !data.entries.some(
                    (e) => e.playlist_id === row.playlist_id && e.track_id === row.track_id,
                  ),
              ),
            ],
          }));
          assertActive();
          setEntries((e) => e.filter((x) => x.playlist_id !== playlist.id));
          setCollections((c) => c.filter((x) => x.id !== playlist.id));
        }
      }
      if (savedCount > 0)
        toast.success(
          full
            ? "Biblioteca salva na nuvem"
            : selectedTracks.length === 1
              ? "Música salva na nuvem"
              : scope.albumId
                ? "Álbum salvo na nuvem"
                : "Músicas salvas na nuvem",
        );
    } catch (error) {
      toast.error(
        `${error instanceof Error ? error.message : "Não foi possível salvar."} Tente novamente para continuar de onde parou.`,
      );
    } finally {
      void syncWake?.release().catch(() => undefined);
      transfer.finish();
      if (mounted.current) {
        setImportProgress(null);
        setBusy("");
      }
    }
  }

  /**
   * Keeps a device copy of a cloud album so it plays without internet. Songs already copied
   * are skipped, so running it again only fetches what is missing. The cloud album is untouched.
   */
  async function saveOffline(albumIds: string | readonly string[]) {
    if (!user || busyRef.current || !deviceReady) return;
    const plan = offlineDownloadPlan(
      typeof albumIds === "string" ? [albumIds] : albumIds,
      latest.current.collections,
      latest.current.tracks,
    );
    const missing = plan.tracks;
    if (!missing.length) {
      toast.success("Os álbuns selecionados já existem no aparelho ou não têm músicas para baixar");
      return;
    }
    const startOwner = owner.current;
    const copiedIds = new Set(
      latest.current.tracks.flatMap((t) => (t.local && t.source_id ? [t.source_id] : [])),
    );
    const progress = new Map<string, OfflineAlbumProgress>(
      plan.albums.map((album) => {
        const songs = index.tracksByCollection.get(album.id)?.filter(
          (t) => !t.local && t.album_id === album.id && t.storage_path,
        ) ?? [];
        const saved = songs.filter((t) => copiedIds.has(t.id)).length;
        return [
          album.id,
          {
            id: album.id,
            name: album.name,
            total: songs.length,
            saved,
            downloaded: saved,
            status: "queued",
          },
        ];
      }),
    );
    let progressTimer: ReturnType<typeof setTimeout> | undefined;
    const publishProgress = (immediate = false) => {
      if (!immediate) {
        progressTimer ??= setTimeout(() => publishProgress(true), 120);
        return;
      }
      clearTimeout(progressTimer);
      progressTimer = undefined;
      if (mounted.current && owner.current === startOwner)
        setOfflineAlbums((previous) => [
          ...previous.filter((p) => !progress.has(p.id)),
          ...[...progress.values()].map((p) => ({ ...p })),
        ]);
    };
    publishProgress(true);
    const assertActive = () => {
      if (!mounted.current || owner.current !== startOwner)
        throw new Error("Download interrompido.");
    };
    let done = 0;
    let processed = 0;
    const sourceAlbums = new Map(missing.map((t) => [t.id, t.album_id]));
    const localIds = new Map<string, string>();
    // Batch metadata writes have a stable device snapshot; autosave cannot overwrite it mid-download.
    let deviceCollections = latest.current.collections.filter((c) => c.local);
    const deviceEntries = localEntries;
    offlineSaving.current = true;
    setBusy(`Baixando 0 de ${missing.length} para ouvir off-line`);
    setImportProgress({
      total: missing.length,
      processed: 0,
      saved: 0,
      local: true,
      phase: "importing",
      offline: true,
    });
    try {
      await persistenceTail.current;
      for (const album of plan.albums) {
        assertActive();
        const localId = findAlbum(deviceCollections, album.name, true)?.id || crypto.randomUUID();
        localIds.set(album.id, localId);
        if (!deviceCollections.some((c) => c.id === localId))
          deviceCollections = [
            ...deviceCollections,
            { id: localId, name: album.name, kind: "album", local: true },
          ];
        if (album.cover_url && !album.cover_path)
          deviceCollections = renamedItem(deviceCollections, localId, {
            cover_url: album.cover_url,
          });
      }
      // Copy cached covers concurrently with audio, never delay the first song for artwork.
      const artworkCopies = runPool(plan.albums, 4, async (album) => {
        const localId = localIds.get(album.id);
        if (!localId) return;
        const artwork = await deviceLibrary.loadArtwork(album.id).catch(() => undefined);
        assertActive();
        if (artwork) await deviceLibrary.saveArtwork(localId, artwork).catch(() => undefined);
      }).catch(() => undefined);
      const concurrency = deviceDownloadConcurrency();
      await importInBatches(
        missing,
        async (track): Promise<MusicTrack> => {
          assertActive();
          const localId = localIds.get(track.album_id);
          if (!localId || !track.storage_path) throw new Error("Álbum indisponível para download.");
          const albumProgress = progress.get(track.album_id);
          if (albumProgress) albumProgress.status = "downloading";
          publishProgress();
          const blob = await readStoredFile(track.storage_path);
          assertActive();
          if (albumProgress) {
            albumProgress.downloaded++;
            albumProgress.status =
              albumProgress.downloaded === albumProgress.total ? "saving" : "downloading";
          }
          publishProgress();
          const file = new File([blob], `${track.title}.mp3`, { type: "audio/mpeg" });
          processed++;
          return {
            id: crypto.randomUUID(),
            album_id: localId,
            title: track.title,
            artist: track.artist,
            duration: track.duration,
            local: true,
            source_id: track.id,
            file,
          };
        },
        async (batch) => {
          assertActive();
          await deviceLibrary.saveDownloadBatch(
            deviceMeta(deviceCollections, batch, deviceEntries),
            batch,
            true,
          );
          // Count only durable copies, never downloaded bytes still waiting for device storage.
          batch.forEach((t) => storedFiles.current.add(t.id));
          assertActive();
          for (const copy of batch) {
            const albumId = copy.source_id ? sourceAlbums.get(copy.source_id) : undefined;
            const albumProgress = albumId ? progress.get(albumId) : undefined;
            if (!albumProgress) continue;
            albumProgress.saved++;
            if (albumProgress.saved === albumProgress.total) albumProgress.status = "success";
          }
          publishProgress(true);
          const copies = batch.map(({ file, ...track }) => ({ ...track, device_bytes: file?.size ?? 0 }));
          setCollections(deviceCollections);
          setTracks((rows) => [...rows, ...copies]);
          done += batch.length;
          setImportProgress((p) => (p ? { ...p, processed, saved: done } : p));
        },
        { concurrency, batchSize: 2, preserveOrder: false },
      );
      await artworkCopies;
      void navigator.storage?.persist?.().catch(() => false);
      toast.success(
        plan.albums.length === 1
          ? `“${plan.albums[0]?.name}” disponível off-line`
          : `${plan.albums.length} álbuns disponíveis off-line`,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Falha no download.";
      progress.forEach((p) => {
        if (p.saved < p.total) {
          p.status = "error";
          p.error = reason;
        }
      });
      publishProgress(true);
      toast.error(
        `${songCount(done)} baixada${done === 1 ? "" : "s"}. ${error instanceof Error ? error.message : "Falha no download."} Tente de novo para continuar de onde parou.`,
      );
    } finally {
      clearTimeout(progressTimer);
      offlineSaving.current = false;
      if (mounted.current) {
        setBusy("");
        setImportProgress(null);
      }
    }
  }


  return {
    offlineAlbums,
    dismissOfflineProgress: () => {
      if (!offlineSaving.current) setOfflineAlbums([]);
    },
    replaceAlbumCover,
    albumCovers: { ...covers, ...chosenCovers },
    replaceLinkCover: linkArtwork.save,
    saveOffline,
    index,
    collections,
    tracks,
    entries,
    busy,
    importProgress,
    cancelCloudImport,
    error: query.error,
    loading: (!!user && query.isPending) || !deviceReady,
    createCollection,
    importFiles,
    addLink,
    renameCollection,
    renameLink,
    deleteTrack,
    addToPlaylist,
    removeEntry,
    deleteCollection,
    syncLocal,
    localCount: localTracks.length,
    hasLocal: localTracks.length > 0 || localCollections.length > 0,
  };
}
