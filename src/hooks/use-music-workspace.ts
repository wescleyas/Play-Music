import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMusicSession } from "@/components/music-session";
import { useMusicLibrary } from "@/hooks/use-music-library";
import { useMusicPlayer } from "@/hooks/use-music-player";
import { useMusicHistory } from "@/hooks/use-music-history";
import { useYoutubeHandoff } from "@/hooks/use-youtube-handoff";
import {
  browseTracks,
  browseCollections,
  visibleSelection,
  type MusicSort,
  type StorageFilter,
} from "@/lib/music-browse";
import {
  youtubeId,
  safeAudioUrl,
  mergeFolderFiles,
  folderName,
  isMp3,
  type MusicCollection,
  type MusicTrack,
} from "@/lib/music";
import { resumeStore } from "@/lib/music-resume";
import { groupByAlbumTag, newDeviceAlbumFiles } from "@/lib/folder-selection";
import { albumStatusIndex, offlineDownloadPlan } from "@/lib/device-usage";
import { nativeFolderPicker, readNativeFolder } from "@/lib/native-folder-import";
import { autoCatalog, autoListen, autoSetCatalog } from "@/lib/android-auto";
type View = "library" | "albums" | "links" | "about";
export function useMusicWorkspace() {
  const { user, ready } = useMusicSession();
  const library = useMusicLibrary();
  const player = useMusicPlayer();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("library");
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [storage, setStorage] = useState<StorageFilter>("all");
  const [sort, setSort] = useState<MusicSort>("title");
  const [selecting, setSelecting] = useState(false);
  const [selectedTrackIds, setSelectedTrackIds] = useState(new Set<string>());
  const [selectionBusy, setSelectionBusy] = useState(false);
  const [selectingAlbums, setSelectingAlbums] = useState(false);
  const [offlineAlbumIds, setOfflineAlbumIds] = useState(new Set<string>());
  const [pickingAlbums, setPickingAlbums] = useState(false);
  const [pickedAlbumIds, setPickedAlbumIds] = useState(new Set<string>());
  useEffect(() => {
    setPickingAlbums(false);
    setPickedAlbumIds(new Set());
  }, [view, selected, search, storage, user?.id]);
  function togglePickedAlbum(id: string) {
    setPickedAlbumIds((ids) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  useEffect(() => {
    setSelectedTrackIds(new Set());
    setSelecting(false);
    setSelectingAlbums(false);
    setOfflineAlbumIds(new Set());
  }, [view, selected, search, storage, user?.id]);
  const [account, setAccount] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [cloudStorageOpen, setCloudStorageOpen] = useState(false);
  const [coversOpen, setCoversOpen] = useState(false);
  const [coverAlbumId, setCoverAlbumId] = useState<string | null>(null);
  const [coverLinkId, setCoverLinkId] = useState<string | null>(null);
  function openLinkCover(trackId: string) {
    setCoverAlbumId(null);
    setCoverLinkId(trackId);
    setCoversOpen(true);
  }
  function openCoverFor(albumId: string | null) {
    setCoverLinkId(null);
    setCoverAlbumId(albumId);
    setCoversOpen(true);
  }
  const [modal, setModal] = useState<"link" | "playlist" | "queue" | "folders" | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [rename, setRename] = useState<MusicCollection | MusicTrack | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameUrl, setRenameUrl] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [playerHidden, setPlayerHidden] = useState(false);
  const previousCurrent = useRef(player.current);
  useEffect(() => {
    if (player.current && player.current !== previousCurrent.current) setPlayerHidden(false);
    previousCurrent.current = player.current;
  }, [player.current]);
  const [nowPlaying, setNowPlaying] = useState(false);
  // Continue the last song where it stopped once the library has loaded.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || library.loading || player.current) return;
    const saved = resumeStore.load();
    if (!saved) {
      if (library.tracks.length) resumed.current = true;
      return;
    }
    const byId = new Map(library.tracks.map((t) => [t.id, t]));
    const track = byId.get(saved.trackId);
    if (!track) return;
    resumed.current = true;
    const queue = saved.queueIds.flatMap((id) => byId.get(id) || []);
    player.restore(track, queue, saved.at);
  }, [library.loading, library.tracks, player.current]);
  const recentTracks = useMemo(() => {
    const byId = new Map(library.tracks.map((t) => [t.id, t]));
    return player.recent.flatMap((id) => byId.get(id) || []);
  }, [player.recent, library.tracks]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const addLinkFromYoutube = useYoutubeHandoff((draft) => {
    setCatalogOpen(false);
    setAccount(false);
    setNowPlaying(false);
    setName(draft.title);
    setUrl(draft.url);
    setModal("link");
  });
  useEffect(() => {
    if (modal !== "link" || name !== "YouTube Music" || !youtubeId(url)) return;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 5000);
    const videoId = youtubeId(url);
    // Video metadata is optional; playlist shares keep their shared/context title.
    if (!videoId || videoId.startsWith("list:")) { clearTimeout(timer); return; }
    void fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`, { signal: abort.signal })
      .then(async (response) => response.ok ? await response.json() as { title?: unknown } : null)
      .then((metadata) => {
        if (!abort.signal.aborted && typeof metadata?.title === "string") setName(metadata.title.slice(0, 200));
      }).catch(() => {}).finally(() => clearTimeout(timer));
    return () => { abort.abort(); clearTimeout(timer); };
  }, [modal, name, url]);
  const [grid, setGrid] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [confirm, setConfirm] = useState<{ title: string; action: () => Promise<void> } | null>(
    null,
  );
  const overlayOpen =
    nowPlaying ||
    !!modal ||
    !!rename ||
    !!confirm ||
    account ||
    catalogOpen ||
    storageOpen ||
    cloudStorageOpen ||
    coversOpen;
  useMusicHistory({
    view,
    selected,
    fallbackView: "library",
    onScreen: (nextView, nextSelected) => {
      setView(nextView);
      setSelected(nextSelected);
    },
    overlayOpen,
    closeOverlays: () => {
      setNowPlaying(false);
      setModal(null);
      setRename(null);
      setConfirm(null);
      setAccount(false);
      setCatalogOpen(false);
      setStorageOpen(false);
      setCloudStorageOpen(false);
      setCoversOpen(false);
    },
  });
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const importTarget = useRef<string | undefined>(undefined);
  const importDestination = useRef<"local" | "cloud" | "session">("local");
  const [folderDestination, setFolderDestination] = useState<"local" | "cloud" | "session">("local");
  const activeCollection = selected ? library.index.collectionById.get(selected) : undefined;
  const playlists = useMemo(
    () => library.collections.filter((c) => c.kind === "playlist"),
    [library.collections],
  );
  const albums = useMemo(
    () => library.collections.filter((c) => c.kind === "album"),
    [library.collections],
  );
  // Offline and duplicate status per album, computed once instead of inside every album card.
  const albumStatus = useMemo(
    () => albumStatusIndex(library.collections, library.tracks, library.index.tracksByCollection),
    [library.collections, library.tracks, library.index.tracksByCollection],
  );
  // Android Auto: the car lists these albums and plays the song picked there with its album as the queue.
  const autoAlbums = useMemo(
    () => autoCatalog(albums, library.index.tracksByCollection),
    [albums, library.index.tracksByCollection],
  );
  const tracksByCollectionRef = useRef(library.index.tracksByCollection);
  tracksByCollectionRef.current = library.index.tracksByCollection;
  useEffect(() => {
    void autoSetCatalog(autoAlbums);
  }, [autoAlbums]);
  const playerRef = useRef(player);
  playerRef.current = player;
  useEffect(
    () =>
      autoListen({
        play: (albumId, trackId) => {
          const tracks = (tracksByCollectionRef.current.get(albumId) || []).filter(
            (t) => !t.external_url,
          );
          const track = tracks.find((t) => t.id === trackId);
          if (track) void playerRef.current.play(track, tracks);
        },
        command: () => {},
      }),
    [],
  );
  const [accountName, setAccountName] = useState("");
  const previousOwner = useRef(user?.id);
  useEffect(() => {
    player.clearLinks();
    if (previousOwner.current !== user?.id && player.current && !player.current.local)
      player.stop();
    previousOwner.current = user?.id;
  }, [user?.id]);
  useEffect(() => {
    if (!user) {
      setAccountName("");
      // Cloud files are no longer reachable after sign-out; device files keep playing.
      if (player.current && !player.current.local) player.stop();
      setSelected(null);
      return;
    }
    let active = true;
    void supabaseProfile();
    async function supabaseProfile() {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user?.id || "")
        .maybeSingle();
      if (active)
        setAccountName(
          data?.display_name || user?.user_metadata?.["display_name"] || "Minha conta",
        );
    }
    return () => {
      active = false;
    };
  }, [user?.id, user?.user_metadata?.["display_name"]]);
  const filteredTracks = useMemo(() => {
    const rows = selected
      ? library.index.tracksByCollection.get(selected) || []
      : view === "links"
        ? library.tracks.filter((t) => t.external_url)
        : library.tracks;
    return browseTracks(rows, search, view === "links" && !selected ? "all" : storage, sort);
  }, [selected, view, library.index, library.tracks, search, storage, sort]);
  const filteredCollections = useMemo(() => {
    return browseCollections(albums, search, storage, sort);
  }, [albums, search, storage, sort]);
  const downloadableAlbums = useMemo(
    () =>
      offlineDownloadPlan(
        filteredCollections.map((c) => c.id),
        filteredCollections,
        library.tracks,
      ).albums,
    [filteredCollections, library.tracks],
  );
  const selectedOfflinePlan = useMemo(
    () => offlineDownloadPlan([...offlineAlbumIds], filteredCollections, library.tracks),
    [offlineAlbumIds, filteredCollections, library.tracks],
  );
  function toggleOfflineAlbum(id: string) {
    setOfflineAlbumIds((ids) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const selectedTracks = useMemo(
    () => visibleSelection(filteredTracks, selectedTrackIds),
    [filteredTracks, selectedTrackIds],
  );
  function toggleTrack(id: string) {
    setSelectedTrackIds((ids) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function runSelected(action: (track: MusicTrack) => Promise<void>) {
    if (selectionBusy) return;
    setSelectionBusy(true);
    let done = 0;
    try {
      for (const track of selectedTracks) {
        await action(track);
        done++;
        setSelectedTrackIds((ids) => {
          const next = new Set(ids);
          next.delete(track.id);
          return next;
        });
      }
      toast.success(`${done} música${done === 1 ? "" : "s"} atualizada${done === 1 ? "" : "s"}`);
    } catch (error) {
      toast.error(
        `${done} concluída${done === 1 ? "" : "s"}. ${error instanceof Error ? error.message : "Não foi possível concluir."}`,
      );
    } finally {
      setSelectionBusy(false);
    }
  }
  const yt = player.current?.external_url ? youtubeId(player.current.external_url) : null;
  function navigate(next: View) {
    setView(next);
    setSelected(null);
    setSearch("");
  }
  const importDialogGeneration = useRef(0);
  useEffect(() => { importDialogGeneration.current++; }, [user?.id]);
  useEffect(() => { if (modal !== "folders") importDialogGeneration.current++; }, [modal]);
  function openImport(folder = false, target?: string, destination?: "local" | "cloud" | "session") {
    importTarget.current = target;
    const collection = target ? library.index.collectionById.get(target) : undefined;
    importDestination.current = collection?.local
      ? "local"
      : destination || (collection ? "cloud" : "local");
    if (folder) {
      importDialogGeneration.current++;
      setFolderDestination(importDestination.current);
      setPendingFiles([]);
      setModal("folders");
    } else filesInput.current?.click();
  }
  const [choosingFolder, setChoosingFolder] = useState(false);
  const folderChoiceBusy = useRef(false);
  const folderChoiceContext = useRef({ owner: user?.id, modal });
  folderChoiceContext.current = { owner: user?.id, modal };
  async function chooseImportFolder() {
    if (folderChoiceBusy.current) return;
    folderChoiceBusy.current = true;
    const owner = user?.id;
    const generation = importDialogGeneration.current;
    const destination = importDestination.current;
    setChoosingFolder(true);
    try {
      const picker = await nativeFolderPicker();
      if (!picker) { folderInput.current?.click(); return; }
      let added = 0;
      const result = await readNativeFolder(picker, (files) => {
        if (importDialogGeneration.current !== generation || folderChoiceContext.current.owner !== owner || folderChoiceContext.current.modal !== "folders"
          || importDestination.current !== destination)
          throw new Error("Leitura interrompida: a janela ou a conta mudou. Escolha a pasta novamente.");
        added += stageFolders(files, false) || 0;
      });
      if (result.cancelled) toast.message("Escolha de pasta cancelada.");
      if (!result.cancelled && result.count && !added && importDialogGeneration.current === generation) {
        setPendingFiles((existing) => {
          if (!existing.length) setModal((current) => current === "folders" ? null : current);
          return existing;
        });
      }
      if (!result.cancelled && !result.count)
        toast.error("Nenhuma música encontrada nesta pasta. Escolha Music ou uma pasta com arquivos de áudio.");
    } catch (error) {
      toast.error(error instanceof Error && !error.message.includes("not implemented")
        ? error.message : "Atualize o aplicativo Android para escolher pastas. Você também pode usar Selecionar músicas.");
    } finally {
      folderChoiceBusy.current = false;
      setChoosingFolder(false);
    }
  }
  function stageFolders(files: File[], closeDuplicates = true) {
    // Android often hands over folder songs without their folder path; name those albums from
    // the album written in each song's tags instead of the generic "Meus arquivos".
    const withPath = files.filter((f) => f.webkitRelativePath.includes("/"));
    const withoutPath = files.filter((f) => !f.webkitRelativePath.includes("/") && isMp3(f));
    const stage = (incoming: File[]) => {
      const result = importDestination.current === "cloud" || importTarget.current
        ? { files: incoming, skippedAlbums: 0 }
        : newDeviceAlbumFiles(incoming, library.collections);
      if (result.skippedAlbums) toast.success(`${result.skippedAlbums} ${result.skippedAlbums === 1 ? "álbum já está" : "álbuns já estão"} no aparelho.`);
      if (result.files.length) setPendingFiles((existing) => mergeFolderFiles(existing, result.files));
      else if (result.skippedAlbums && closeDuplicates) {
        // Everything picked is already on the device: close the local import window.
        setPendingFiles((existing) => {
          if (!existing.length) setModal((m) => (m === "folders" ? null : m));
          return existing;
        });
      }
      return result.files.length;
    };
    const added = withPath.length ? stage(withPath) : 0;
    if (!withoutPath.length) return added;
    void (async () => {
      const { readAlbumTags } = await import("@/lib/album-tag");
      {
        const albums = await readAlbumTags(withoutPath);
        const { grouped, untagged } = groupByAlbumTag(withoutPath, albums);
        stage([...grouped, ...untagged]);
      }
    })();
    // Songs still being sorted by their tags count as pending, so the window stays open for them.
    return added + withoutPath.length;
  }
  function unstageFolder(folder: string) {
    setPendingFiles((files) => files.filter((file) => folderName(file) !== folder));
  }
  async function importFolders(files: File[] = pendingFiles) {
    if (!files.length || library.busy) return;
    setModal(null);
    setPendingFiles([]);
    await library.importFiles(files, undefined, importDestination.current);
  }
  function openRename(item: MusicCollection | MusicTrack) {
    setRename(item);
    setRenameValue("name" in item ? item.name : item.title);
    setRenameUrl("name" in item ? "" : item.external_url || "");
  }
  async function submitRename(e: FormEvent) {
    e.preventDefault();
    if (!rename) return;
    setRenameBusy(true);
    try {
      if ("name" in rename) await library.renameCollection(rename, renameValue);
      else {
        const patch = await library.renameLink(rename, renameValue, renameUrl);
        player.editLink(rename.id, patch);
      }
      toast.success("name" in rename ? "Nome atualizado" : "Link atualizado");
      setRename(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível renomear.");
    } finally {
      setRenameBusy(false);
    }
  }
  function closePlayer() {
    player.stop();
    setPlayerHidden(true);
  }
  async function safely(action: () => Promise<unknown>, success?: string) {
    try {
      await action();
      if (success) toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
    }
  }
  async function submitModal(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (modal === "link") {
        if (!youtubeId(url) && !safeAudioUrl(url))
          throw new Error("Use um link do YouTube ou um endereço HTTPS direto de áudio.");
        await library.addLink(name.trim(), url.trim());
        toast.success("Link adicionado à biblioteca");
      }
      setModal(null);
      setName("");
      setUrl("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setSubmitting(false);
    }
  }
  function showModal(type: "link" | "playlist" | "queue") {
    setName("");
    setUrl("");
    setModal(type);
  }
  async function logout() {
    const { supabase } = await import("@/integrations/supabase/client");
    await queryClient.cancelQueries();
    queryClient.clear();
    player.stop();
    const { error } = await supabase.auth.signOut();
    if (error) toast.error(error.message);
  }

  return {
    pickingAlbums,
    setPickingAlbums,
    pickedAlbumIds,
    setPickedAlbumIds,
    togglePickedAlbum,
    selectingAlbums,
    setSelectingAlbums,
    offlineAlbumIds,
    setOfflineAlbumIds,
    downloadableAlbums,
    selectedOfflinePlan,
    toggleOfflineAlbum,
    coversOpen,
    setCoversOpen,
    coverAlbumId,
    coverLinkId,
    openLinkCover,
    openCoverFor,
    catalogOpen,
    setCatalogOpen,
    storageOpen,
    setStorageOpen,
    cloudStorageOpen,
    setCloudStorageOpen,
    importDestination,
    folderDestination,
    setFolderDestination,
    storage,
    setStorage,
    sort,
    setSort,
    selecting,
    setSelecting,
    selectedTrackIds,
    setSelectedTrackIds,
    selectedTracks,
    toggleTrack,
    selectionBusy,
    runSelected,
    pendingFiles,
    stageFolders,
    unstageFolder,
    importFolders,
    rename,
    setRename,
    renameValue,
    setRenameValue,
    renameUrl,
    setRenameUrl,
    renameBusy,
    openRename,
    submitRename,
    playerHidden,
    closePlayer,
    nowPlaying,
    setNowPlaying,
    recentTracks,
    user,
    ready,
    library,
    player,
    queryClient,
    view,
    setView,
    selected,
    setSelected,
    search,
    setSearch,
    account,
    setAccount,
    modal,
    setModal,
    name,
    setName,
    url,
    setUrl,
    submitting,
    grid,
    setGrid,
    dragging,
    setDragging,
    confirm,
    setConfirm,
    filesInput,
    folderInput,
    chooseImportFolder,
    choosingFolder,
    importTarget,
    activeCollection,
    playlists,
    albums,
    albumStatus,
    accountName,
    filteredTracks,
    filteredCollections,
    yt,
    navigate,
    openImport,
    safely,
    submitModal,
    showModal,
    addLinkFromYoutube,
    logout,
  };
}
export type MusicWorkspace = ReturnType<typeof useMusicWorkspace>;
