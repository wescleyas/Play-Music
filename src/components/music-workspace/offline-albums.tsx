import { CircleCheck, CircleAlert, Clock, Download, LoaderCircle, RotateCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { songCount } from "@/lib/music";

export function OfflineAlbumResults({ workspace }: { workspace: MusicWorkspace }) {
  const { library } = workspace;
  if (!library.offlineAlbums.length) return null;
  const active = !!library.importProgress?.offline;
  const labels = {
    queued: "Na fila",
    downloading: "Baixando",
    saving: "Salvando no aparelho",
    success: "Disponível off-line",
    error: "Download não concluído",
  };
  return (
    <section
      className="border-y border-border py-4 my-4"
      aria-label="Downloads para ouvir off-line"
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-base font-semibold">Downloads off-line</h2>
        {!active && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar resultados dos downloads"
            title="Fechar resultados"
            onClick={library.dismissOfflineProgress}
          >
            <X />
          </Button>
        )}
      </div>
      <ul className="divide-y divide-border">
        {library.offlineAlbums.map((album) => (
          <li key={album.id} className="py-3" aria-label={`Download de ${album.name}`}>
            <div className="flex items-start gap-3">
              {album.status === "success" ? (
                <CircleCheck className="text-primary shrink-0 mt-1" size={18} />
              ) : album.status === "error" ? (
                <CircleAlert className="text-destructive shrink-0 mt-1" size={18} />
              ) : album.status === "queued" ? (
                <Clock className="text-muted-foreground shrink-0 mt-1" size={18} />
              ) : (
                <LoaderCircle className="text-primary shrink-0 mt-1 animate-spin" size={18} />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-sm break-words">{album.name}</strong>
                  <span className="text-sm tabular-nums">
                    {Math.round((album.saved / album.total) * 100)}%
                  </span>
                </div>
                <p
                  className={
                    album.status === "error"
                      ? "text-sm text-destructive"
                      : "text-sm text-muted-foreground"
                  }
                  role="status"
                >
                  {labels[album.status]} · {album.saved}/{album.total} músicas salvas
                </p>
                <progress
                  className="h-2 w-full accent-primary mt-2"
                  max={album.total}
                  value={album.saved}
                  aria-label={`Progresso de ${album.name}`}
                />
                {(album.status === "downloading" || album.status === "saving") && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {album.downloaded}/{album.total} músicas recebidas
                  </p>
                )}
                {album.error && (
                  <p className="text-xs text-destructive mt-1 break-words">{album.error}</p>
                )}
                {album.status === "error" && (
                  <Button
                    variant="outline"
                    className="mt-2"
                    disabled={!!library.busy}
                    onClick={() => void library.saveOffline(album.id)}
                  >
                    <RotateCw />
                    Tentar novamente
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Icon-only entry into offline album selection, shown beside the view toggles. */
export function OfflineAlbumTrigger({ workspace }: { workspace: MusicWorkspace }) {
  const { library, user, selectingAlbums, setSelectingAlbums, downloadableAlbums } = workspace;
  if (!user || selectingAlbums || !downloadableAlbums.length) return null;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground"
      aria-label="Baixar álbuns off-line"
      title="Baixar álbuns off-line"
      disabled={!!library.busy}
      onClick={() => setSelectingAlbums(true)}
    >
      <Download size={15} />
    </Button>
  );
}

/** Selection controls affect only eligible albums in the current filtered view. */
export function OfflineAlbumActions({ workspace }: { workspace: MusicWorkspace }) {
  const {
    library,
    user,
    selectingAlbums,
    setSelectingAlbums,
    setOfflineAlbumIds,
    downloadableAlbums,
    selectedOfflinePlan,
  } = workspace;
  if (!user || (!selectingAlbums && !downloadableAlbums.length)) return null;
  if (!selectingAlbums) return null;
  const all =
    downloadableAlbums.length > 0 &&
    selectedOfflinePlan.albums.length === downloadableAlbums.length;
  return (
    <div className="flex flex-wrap items-center gap-3 border-y border-border py-3 mb-4">
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <Checkbox
          className="min-h-4!"
          aria-label="Selecionar todos os álbuns para off-line"
          checked={all ? true : selectedOfflinePlan.albums.length ? "indeterminate" : false}
          disabled={!!library.busy || !downloadableAlbums.length}
          onCheckedChange={() =>
            setOfflineAlbumIds(all ? new Set() : new Set(downloadableAlbums.map((c) => c.id)))
          }
        />
        Selecionar todos
      </label>
      <span className="text-sm text-muted-foreground">
        {selectedOfflinePlan.albums.length} álbuns · {songCount(selectedOfflinePlan.tracks.length)}
      </span>
      <Button
        className="sm:ml-auto"
        disabled={!!library.busy || !selectedOfflinePlan.tracks.length}
        onClick={() => void library.saveOffline(selectedOfflinePlan.albums.map((c) => c.id))}
      >
        {library.importProgress?.offline ? <LoaderCircle className="animate-spin" /> : <Download />}
        Baixar selecionados
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Cancelar seleção de álbuns"
        title="Cancelar seleção"
        onClick={() => {
          setSelectingAlbums(false);
          setOfflineAlbumIds(new Set());
        }}
      >
        <X />
      </Button>
    </div>
  );
}

export function OfflineAlbumCheckbox({
  workspace,
  albumId,
  name,
}: {
  workspace: MusicWorkspace;
  albumId: string;
  name: string;
}) {
  if (!workspace.selectingAlbums) return null;
  const eligible = workspace.downloadableAlbums.some((c) => c.id === albumId);
  return (
    <label className="flex items-center gap-2 text-sm mb-2 min-h-8 cursor-pointer">
      <Checkbox
        className="min-h-4!"
        aria-label={`Selecionar ${name} para off-line`}
        checked={eligible && workspace.offlineAlbumIds.has(albumId)}
        disabled={!eligible || !!workspace.library.busy}
        onCheckedChange={() => workspace.toggleOfflineAlbum(albumId)}
      />
      {eligible ? (
        "Baixar off-line"
      ) : (
        <span className="text-muted-foreground">Já salvo ou sem arquivos</span>
      )}
    </label>
  );
}
