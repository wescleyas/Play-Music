import { lazy, Suspense, useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { useMusicWorkspace } from "@/hooks/use-music-workspace";
import { onMobileData } from "@/lib/data-saver";
import { MusicSidebar } from "./music-workspace/sidebar";
import { MusicTopbar } from "./music-workspace/topbar";
import { MusicContent } from "./music-workspace/content";
import { MusicPlayerBar } from "./music-workspace/player";
import { MusicMobileNavigation } from "./music-workspace/navigation";
import { MusicWorkspaceDialogs } from "./music-workspace/dialogs";
import { DeviceListenPrompt } from "./music-workspace/device-prompt";
// All emitted chunks remain in the offline shell; importing need not evaluate them initially.
const loadDeviceStorage = () => import("./music-workspace/device-storage");
const loadCoverReview = () => import("./music-workspace/cover-review");
const DeviceStorage = lazy(() => loadDeviceStorage().then((m) => ({ default: m.DeviceStorage })));
const AlbumCoverReview = lazy(() => loadCoverReview().then((m) => ({ default: m.AlbumCoverReview })));

// Rarely opened screens load on first use, keeping the first page load light.
const AccountDialog = lazy(() =>
  import("./music-dialogs").then((m) => ({ default: m.AccountDialog })),
);
const MusicYouTubePlayer = lazy(() =>
  import("./music-workspace/youtube").then((m) => ({ default: m.MusicYouTubePlayer })),
);
const loadNowPlaying = () => import("./music-workspace/now-playing");
const MusicNowPlaying = lazy(() => loadNowPlaying().then((m) => ({ default: m.MusicNowPlaying })));
const MusicCatalog = lazy(() =>
  import("./music-workspace/catalog").then((m) => ({ default: m.MusicCatalog })),
);
const CloudStorage = lazy(() =>
  import("./music-workspace/cloud-storage").then((m) => ({ default: m.CloudStorage })),
);

/** Keep only the close animation mounted; cached modules remain available offline. */
function useOpened(open: boolean) {
  const [opened, setOpened] = useState(open);
  useEffect(() => {
    if (open) { setOpened(true); return; }
    const timer = setTimeout(() => setOpened(false), 240);
    return () => clearTimeout(timer);
  }, [open]);
  return opened || open;
}

/** Prepares the full-screen player while the phone is idle, so its first open is instant. */
function usePrefetchNowPlaying() {
  useEffect(() => {
    if (onMobileData()) return;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 2000));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => {
      void loadNowPlaying().catch(() => {});
      void loadDeviceStorage().catch(() => {});
      void loadCoverReview().catch(() => {});
    });
    return () => cancel(id);
  }, []);
}

export default function MusicLibrary() {
  usePrefetchNowPlaying();
  const workspace = useMusicWorkspace();
  const {
    library,
    activeCollection,
    setDragging,
    filesInput,
    folderInput,
    importTarget,
    importDestination,
    dragging,
    account,
    setAccount,
    yt,
    playerHidden,
    stageFolders,
  } = workspace;
  const accountMounted = useOpened(account);
  const nowPlayingMounted = useOpened(workspace.nowPlaying);
  const catalogMounted = useOpened(workspace.catalogOpen);
  const storageMounted = useOpened(workspace.storageOpen);
  const cloudStorageMounted = useOpened(workspace.cloudStorageOpen);
  const coversMounted = useOpened(workspace.coversOpen);
  return (
    <div
      className={`music-app ${playerHidden || !workspace.player.current ? "player-hidden" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        void library.importFiles(
          Array.from(e.dataTransfer.files),
          activeCollection?.kind === "album" ? activeCollection.id : undefined,
          activeCollection?.local === false ? "cloud" : "local",
        );
      }}
    >
      <input
        ref={filesInput}
        type="file"
        multiple
        accept=".mp3,.wav,.m4a,.ogg,.oga,.opus,.aac,.flac,audio/*"
        className="hidden"
        aria-label="Selecionar arquivos MP3"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          void library.importFiles(files, importTarget.current, importDestination.current);
          e.target.value = "";
        }}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        // No `accept` here: on Android Chrome it turns the folder picker into a file picker.
        {...{ webkitdirectory: "", directory: "" }}
        className="hidden"
        aria-label="Selecionar pasta de músicas"
        onChange={(e) => {
          stageFolders(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      <MusicSidebar workspace={workspace} />
      <div className="music-main">
        <MusicTopbar workspace={workspace} />
        <MusicContent workspace={workspace} />
      </div>
      {!playerHidden && workspace.player.current && <MusicPlayerBar workspace={workspace} />}
      <MusicMobileNavigation workspace={workspace} />
      {yt && (
        <Suspense fallback={null}>
          <MusicYouTubePlayer workspace={workspace} />
        </Suspense>
      )}
      {dragging && (
        <div className="drop-overlay">
          <Upload size={52} />
          <h2>Solte seus MP3 aqui</h2>
        </div>
      )}
      <MusicWorkspaceDialogs workspace={workspace} />
      <DeviceListenPrompt workspace={workspace} />
      <Suspense fallback={null}>
        {accountMounted && <AccountDialog open={account} onClose={() => setAccount(false)} />}
        {nowPlayingMounted && <MusicNowPlaying workspace={workspace} />}
        {catalogMounted && <MusicCatalog workspace={workspace} />}
        {storageMounted && <DeviceStorage workspace={workspace} />}
        {cloudStorageMounted && <CloudStorage workspace={workspace} />}
        {coversMounted && <AlbumCoverReview workspace={workspace} />}
      </Suspense>
    </div>
  );
}
