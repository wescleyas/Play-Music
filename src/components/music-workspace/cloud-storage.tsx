import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cloud, Disc3, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { fetchCloudStorageFiles } from "@/lib/music-cloud";
import { cloudStorageUsage } from "@/lib/cloud-storage-usage";
import { formatBytes } from "@/lib/device-usage";
import { songCount } from "@/lib/music";

export function CloudStorage({ workspace }: { workspace: MusicWorkspace }) {
  const { user, library, cloudStorageOpen, setCloudStorageOpen } = workspace;
  const ownerId = user?.id;
  const query = useQuery({
    queryKey: ["music", ownerId, "storage"],
    queryFn: ({ signal }) => {
      if (!ownerId) throw new Error("Entre na sua conta para ver o armazenamento.");
      return fetchCloudStorageFiles(ownerId, signal);
    },
    enabled: cloudStorageOpen && !!ownerId,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const usage = useMemo(
    () => cloudStorageUsage(ownerId || "", query.data || [], library.collections, library.tracks),
    [ownerId, query.data, library.collections, library.tracks],
  );
  return (
    <Dialog open={cloudStorageOpen} onOpenChange={setCloudStorageOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Armazenamento na nuvem</DialogTitle>
          <DialogDescription>Arquivos guardados na sua conta Music Online.</DialogDescription>
        </DialogHeader>
        {!user ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Entre na sua conta para consultar seus arquivos na nuvem.
            </p>
            <Button
              onClick={() => {
                setCloudStorageOpen(false);
                workspace.setAccount(true);
              }}
            >
              Entrar
            </Button>
          </div>
        ) : query.isPending ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground" role="status">
            <LoaderCircle className="animate-spin" size={18} /> Consultando armazenamento…
          </div>
        ) : query.isError ? (
          <div className="space-y-4" role="alert">
            <p className="text-sm text-muted-foreground">{query.error.message}</p>
            <Button
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw size={16} /> Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {usage.unknown ? "Espaço conhecido · leitura parcial" : "Espaço utilizado"}
                </p>
                <p className="text-3xl font-semibold text-primary">{formatBytes(usage.bytes)}</p>
                <p className="text-xs text-muted-foreground">
                  {usage.files} arquivo{usage.files === 1 ? "" : "s"} · músicas e capas
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Atualizar armazenamento na nuvem"
                title="Atualizar"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                <RefreshCw size={18} className={query.isFetching ? "animate-spin" : ""} />
              </Button>
            </div>
            <dl className="flex flex-wrap justify-between gap-2 text-sm">
              <dt className="text-muted-foreground">Capacidade total / espaço livre</dt>
              <dd>Não informados</dd>
            </dl>
            <p className="text-xs text-muted-foreground">
              Não há uma capacidade por conta informada. O espaço utilizado não indica armazenamento
              ilimitado.
            </p>
            {usage.unknown > 0 && (
              <p className="text-xs text-muted-foreground">
                {usage.unknown} arquivo{usage.unknown === 1 ? " está" : "s estão"} sem tamanho
                informado.
              </p>
            )}
            {usage.albums.length ? (
              <ul className="divide-y divide-border">
                {usage.albums.map((album) => (
                  <li key={album.id} className="flex items-center gap-3 py-3">
                    <Disc3 className="shrink-0 text-primary" size={20} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{album.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {songCount(album.songs)} · {album.files} arquivo
                        {album.files === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm">
                      {album.unknown ? "≥ " : ""}
                      {formatBytes(album.bytes)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-tracks">
                <Cloud size={32} />
                <h3>Nenhum arquivo guardado na nuvem</h3>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
