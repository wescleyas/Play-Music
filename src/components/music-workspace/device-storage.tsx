import { useEffect, useMemo, useState } from "react";
import { Cloud, Disc3, HardDrive, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { deviceAlbumUsage, formatBytes } from "@/lib/device-usage";
import { songCount } from "@/lib/music";

/** Shows how much space device albums use and removes them from this device only. */
export function DeviceStorage({ workspace }: { workspace: MusicWorkspace }) {
  const { library, player, storageOpen, setStorageOpen } = workspace;
  const usage = useMemo(
    () => deviceAlbumUsage(library.collections, library.tracks),
    [library.collections, library.tracks],
  );
  const total = useMemo(() => usage.reduce((sum, a) => sum + a.bytes, 0), [usage]);
  const [free, setFree] = useState<number | null>(null);
  useEffect(() => {
    if (!storageOpen) return;
    void navigator.storage
      ?.estimate?.()
      .then((e) => setFree(e.quota != null && e.usage != null ? e.quota - e.usage : null))
      .catch(() => setFree(null));
  }, [storageOpen, total]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [picked, setPicked] = useState(new Set<string>());
  const [confirmMany, setConfirmMany] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Only albums still listed count, so a removed album never stays selected.
  const chosen = useMemo(() => usage.filter((a) => picked.has(a.id)), [usage, picked]);
  const chosenBytes = useMemo(() => chosen.reduce((sum, a) => sum + a.bytes, 0), [chosen]);
  useEffect(() => {
    if (!storageOpen) {
      setPicked(new Set());
      setConfirmMany(false);
    }
  }, [storageOpen]);
  function toggle(id: string) {
    setConfirmMany(false);
    setPicked((ids) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Removes device albums only; cloud albums are separate records and stay untouched. */
  async function removeAlbums(ids: string[]) {
    const removed = new Set(ids);
    player.forget(
      library.tracks.filter((t) => t.local && removed.has(t.album_id)).map((t) => t.id),
    );
    for (const id of ids) await library.deleteCollection(id);
  }
  async function remove(id: string, name: string) {
    await removeAlbums([id]);
    setConfirmId(null);
    toast.success(`"${name}" removido do aparelho`);
  }
  async function removeChosen() {
    const count = chosen.length;
    setRemoving(true);
    try {
      await removeAlbums(chosen.map((a) => a.id));
      setPicked(new Set());
      setConfirmMany(false);
      toast.success(`${count} álbu${count === 1 ? "m removido" : "ns removidos"} do aparelho`);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Dialog open={storageOpen} onOpenChange={setStorageOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Armazenamento no aparelho</DialogTitle>
          <DialogDescription>
            Álbuns locais usam {formatBytes(total)}
            {free != null ? ` · ${formatBytes(free)} livres para o app` : ""}. Remover daqui não
            apaga nada da nuvem.
          </DialogDescription>
        </DialogHeader>
        {usage.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setPicked(
                  chosen.length === usage.length ? new Set() : new Set(usage.map((a) => a.id)),
                )
              }
            >
              {chosen.length === usage.length ? "Limpar seleção" : "Selecionar todos"}
            </Button>
            {chosen.length > 0 &&
              (confirmMany ? (
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setConfirmMany(false)}>
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={removing}
                    onClick={() => void removeChosen()}
                  >
                    Confirmar remoção
                  </Button>
                </span>
              ) : (
                <Button size="sm" variant="destructive" onClick={() => setConfirmMany(true)}>
                  <Trash2 size={14} />
                  Remover {chosen.length} ({formatBytes(chosenBytes)})
                </Button>
              ))}
          </div>
        )}
        {usage.length ? (
          <ul className="divide-y divide-border">
            {usage.map((album) => (
              <li key={album.id} className="flex items-center gap-3 py-3">
                <Checkbox
                  className="!h-5 !min-h-0 !w-5 !min-w-0 shrink-0 self-center"
                  checked={picked.has(album.id)}
                  onCheckedChange={() => toggle(album.id)}
                  aria-label={`Selecionar ${album.name}`}
                />
                <Disc3 className="shrink-0 text-primary" size={20} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{album.name}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    {songCount(album.songs)} ·{" "}
                    {album.inFolder ? "Na pasta do aparelho" : formatBytes(album.bytes)}
                    {album.inCloud && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        · <Cloud size={12} /> também na nuvem
                      </span>
                    )}
                  </p>
                </div>
                {confirmId === album.id ? (
                  <span className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                      Cancelar
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void remove(album.id, album.name)}
                    >
                      Remover
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remover ${album.name} do aparelho`}
                    onClick={() => setConfirmId(album.id)}
                  >
                    <Trash2 size={16} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-tracks">
            <HardDrive size={32} />
            <h3>Nenhum álbum guardado no aparelho</h3>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
