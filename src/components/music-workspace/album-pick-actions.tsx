import { Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import type { MusicCollection } from "@/lib/music";

/** Bar shown while marking albums on the main screen; deletes only visible marked albums. */
export function AlbumPickActions({
  workspace,
  albums,
}: {
  workspace: MusicWorkspace;
  albums: MusicCollection[];
}) {
  const { pickingAlbums, pickedAlbumIds, setPickedAlbumIds, setPickingAlbums, library, player, setConfirm } =
    workspace;
  if (!pickingAlbums) return null;
  const chosen = albums.filter((c) => pickedAlbumIds.has(c.id));
  const all = albums.length > 0 && chosen.length === albums.length;
  const close = () => {
    setPickingAlbums(false);
    setPickedAlbumIds(new Set());
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 border-y border-border py-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox
          className="min-h-4!"
          aria-label="Marcar todos os álbuns"
          checked={all ? true : chosen.length ? "indeterminate" : false}
          onCheckedChange={() => setPickedAlbumIds(all ? new Set() : new Set(albums.map((c) => c.id)))}
        />
        Todos
      </label>
      <span className="text-sm text-muted-foreground">
        {chosen.length} {chosen.length === 1 ? "álbum marcado" : "álbuns marcados"}
      </span>
      <Button
        variant="destructive"
        className="sm:ml-auto"
        disabled={!chosen.length || !!library.busy}
        onClick={() =>
          setConfirm({
            title:
              chosen.length === 1
                ? `Excluir “${chosen[0]?.name}”?`
                : `Excluir ${chosen.length} álbuns?`,
            action: async () => {
              let done = 0;
              for (const album of chosen) {
                const rows = library.index.tracksByCollection.get(album.id) || [];
                if (album.kind === "album") player.forget(rows.map((t) => t.id));
                try {
                  await library.deleteCollection(album.id);
                  done++;
                } catch {
                  // Keep going; the failed album stays marked below.
                }
              }
              if (done === chosen.length)
                toast.success(done === 1 ? "Álbum excluído" : `${done} álbuns excluídos`);
              else toast.error(`${chosen.length - done} álbuns não puderam ser excluídos.`);
              close();
            },
          })
        }
      >
        <Trash2 />
        Excluir
      </Button>
      <Button variant="ghost" size="icon" aria-label="Cancelar seleção" title="Cancelar" onClick={close}>
        <X />
      </Button>
    </div>
  );
}
