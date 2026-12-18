import { CircleCheck, LoaderCircle, WifiOff } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { offlineStatus } from "@/lib/device-usage";
import { hasIndependentDeviceAlbum } from "@/lib/album-transfer";

/** Album-screen action that keeps a device copy of a cloud album for listening without internet. */
export function OfflineButton({
  workspace,
  albumId,
}: {
  workspace: MusicWorkspace;
  albumId: string;
}) {
  const { library } = workspace;
  const status = useMemo(
    () => offlineStatus(library.index.tracksByCollection.get(albumId) || [], library.tracks),
    [library.index, library.tracks, albumId],
  );
  if (!status.total) return null;
  const album = library.index.collectionById.get(albumId);
  const alreadyOnDevice = !!album && hasIndependentDeviceAlbum(album, library.collections, library.tracks);
  const download = library.offlineAlbums.find((album) => album.id === albumId);
  const downloading = download && ["queued", "downloading", "saving"].includes(download.status);
  return (
    <Button
      variant={status.complete ? "secondary" : "outline"}
      disabled={alreadyOnDevice || status.complete || !!library.busy}
      aria-label={
        alreadyOnDevice ? "Álbum já existe no aparelho" : status.complete ? "Álbum disponível off-line" : "Baixar álbum para ouvir off-line"
      }
      onClick={() => void library.saveOffline(albumId)}
    >
      {downloading ? (
        <LoaderCircle className="animate-spin" />
      ) : status.complete ? (
        <CircleCheck />
      ) : (
        <WifiOff />
      )}
      {alreadyOnDevice ? "Já existe no aparelho" : status.complete
        ? "Disponível off-line"
        : status.saved
          ? `Baixar restante (${status.saved}/${status.total})`
          : "Baixar off-line"}
    </Button>
  );
}
