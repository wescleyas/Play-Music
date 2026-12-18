import type { MusicTrack } from "@/lib/music";
import { toast } from "sonner";
import { onMobileData } from "@/lib/data-saver";
import {
  Plus,
  Play,
  EllipsisVertical,
  Disc3,
  Trash2,
  ArrowUpRight,
  Pencil,
  CloudUpload,
  Download,
  WifiOff,
  CircleCheck,
  Check,
  ImagePlus,
  ListPlus,
  ListStart,
} from "lucide-react";
import type { AlbumStatus } from "@/lib/device-usage";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { songCount, type MusicCollection } from "@/lib/music";
import { downloadCloudAlbum } from "@/lib/music-cloud";
import { useState } from "react";
import { useLongPress } from "@/hooks/use-long-press";
const EMPTY_STATUS: AlbumStatus = {
  offline: { total: 0, saved: 0, complete: false },
  alreadyInCloud: false,
  alreadyOnDevice: false,
};
async function saveAlbumFiles(name: string, rows: MusicTrack[]) {
  if (
    onMobileData() &&
    !window.confirm("Você está usando dados móveis. Baixar este álbum mesmo assim?")
  )
    return;
  const id = toast.loading(`Baixando “${name}”…`);
  try {
    const folder = await downloadCloudAlbum(name, rows, (done, total) =>
      toast.loading(`Baixando “${name}” · ${done}/${total} músicas`, { id }),
    );
    toast.success(folder ? `Álbum salvo em ${folder}` : "Álbum baixado para o aparelho", { id });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Não foi possível baixar o álbum.", {
      id,
      action: { label: "Tentar novamente", onClick: () => void saveAlbumFiles(name, rows) },
    });
  }
}

export function AlbumCard({
  collection,
  workspace,
  highlighted,
  onHighlight,
}: {
  collection: MusicCollection;
  index: number;
  workspace: MusicWorkspace;
  highlighted: boolean;
  onHighlight: () => void;
}) {
  const { user, library, player, setSelected, openImport, setConfirm, openRename } =
    workspace;
  const rows = library.index.tracksByCollection.get(collection.id) || [];
  const art = library.albumCovers[collection.id] || rows.find((track) => !track.external_url && track.cover)?.cover;
  const { offline, alreadyInCloud, alreadyOnDevice } =
    workspace.albumStatus?.get(collection.id) ?? EMPTY_STATUS;
  const [menuOpen, setMenuOpen] = useState(false);
  const eligible = (workspace.downloadableAlbums ?? []).some((c) => c.id === collection.id);
  const selecting = workspace.selectingAlbums;
  const press = useLongPress(() => {
    if (!user || !eligible) {
      toast.info(user ? "Este álbum já está salvo ou não tem arquivos." : "Entre na conta para selecionar álbuns.");
      return;
    }
    if (!selecting) workspace.setSelectingAlbums(true);
    if (!workspace.offlineAlbumIds?.has(collection.id)) workspace.toggleOfflineAlbum(collection.id);
  });
  const picking = !!workspace.pickingAlbums;
  const picked = picking && !!workspace.pickedAlbumIds?.has(collection.id);
  const activate = () => {
    if (press.consumeFired()) return;
    if (picking) {
      workspace.togglePickedAlbum(collection.id);
      return;
    }
    if (selecting) {
      if (eligible) workspace.toggleOfflineAlbum(collection.id);
      return;
    }
    if (highlighted) setSelected(collection.id);
    else onHighlight();
  };
  return (
    <article
      className="album-card group relative rounded-md"
      data-highlighted={highlighted}
      {...press.handlers}
      style={{ WebkitTouchCallout: "none", userSelect: "none" }}
      onClick={(event) => {
        if (!(event.target instanceof Element) || event.target.closest("button, [role='menuitem']"))
          return;
        activate();
      }}
    >
      <Button
        variant="ghost"
        className={`album-art p-0 h-auto w-full relative overflow-hidden ${highlighted || picked ? "ring-2 ring-primary" : ""}`}
        onClick={activate}
        aria-label={
          picking
            ? `${picked ? "Desmarcar" : "Marcar"} ${collection.name}`
            : `${highlighted ? "Abrir" : "Selecionar"} ${collection.name}`
        }
        aria-pressed={picking ? picked : highlighted}
      >
        {picking && (
          <span
            aria-hidden="true"
            className={`absolute left-2 top-2 z-10 grid size-6 place-items-center rounded-full border-2 ${
              picked
                ? "border-primary bg-primary text-primary-foreground"
                : "border-foreground/70 bg-background/70"
            }`}
          >
            {picked && <Check size={14} strokeWidth={3} />}
          </span>
        )}
        <div className="record-art album-cover">
          {art ? (
            <img
              src={art}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <div className="record-disc">
                <Disc3 />
              </div>
              <span className="record-label">
                {collection.kind === "playlist" ? "PLAYLIST" : "MUSIC ONLINE"}
              </span>
            </>
          )}
        </div>
        <span className="album-play" aria-hidden="true">
          <ArrowUpRight />
        </span>
      </Button>
      <div className="flex items-start justify-between gap-2 mt-3">
        <div className="min-w-0 flex-1">
          <Button
            variant="link"
            className="h-auto w-full min-w-0 p-0 text-foreground max-w-full justify-start text-left whitespace-normal"
            onClick={activate}
            aria-pressed={highlighted}
            title={collection.name}
          >
            <span className="album-name block min-w-0">{collection.name}</span>
          </Button>
        </div>
        <DropdownMenu
          open={highlighted && menuOpen}
          onOpenChange={(open) => {
            if (open && !highlighted) {
              onHighlight();
              setMenuOpen(false);
              return;
            }
            setMenuOpen(open);
          }}
        >
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="album-options shrink-0"
              aria-label={`Opções de ${collection.name}`}
              title="Opções da coleção"
            >
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => openRename(collection)}>
              <Pencil />
              Renomear
            </DropdownMenuItem>
            {collection.kind === "album" && (
              <DropdownMenuItem onSelect={() => workspace.openCoverFor?.(collection.id)}>
                <ImagePlus />
                Mudar capa
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              disabled={!rows.length}
              onSelect={() => {
                const first = rows[0];
                if (first) void player.play(first, rows);
              }}
            >
              <Play />
              Reproduzir
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!rows.length}
              onSelect={() => {
                player.playNext(rows);
                toast.success("O álbum vai tocar a seguir");
              }}
            >
              <ListStart />
              Tocar a seguir
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!rows.length}
              onSelect={() => {
                player.enqueue(rows);
                toast.success("Álbum adicionado à fila");
              }}
            >
              <ListPlus />
              Adicionar à fila
            </DropdownMenuItem>
            {user && collection.local && collection.kind === "album" && (
              <DropdownMenuItem
                disabled={alreadyInCloud || !rows.length || !!library.busy}
                onSelect={() => void library.syncLocal({ albumId: collection.id })}
              >
                <CloudUpload />
                {alreadyInCloud ? "Álbum já existe na nuvem" : "Salvar na Nuvem"}
              </DropdownMenuItem>
            )}
            {!collection.local && offline.total > 0 && (
              <DropdownMenuItem
                disabled={alreadyOnDevice || offline.complete || !!library.busy}
                onSelect={() => void library.saveOffline(collection.id)}
              >
                {offline.complete ? <CircleCheck /> : <WifiOff />}
                {alreadyOnDevice
                  ? "Álbum já existe no aparelho"
                  : offline.complete
                    ? "Disponível off-line"
                    : offline.saved
                      ? `Baixar o restante off-line (${offline.saved}/${offline.total})`
                      : "Baixar para ouvir off-line"}
              </DropdownMenuItem>
            )}
            {rows.some((track) => track.storage_path) && (
              <DropdownMenuItem
                disabled={!!library.busy}
                onSelect={() => void saveAlbumFiles(collection.name, rows)}
              >
                <Download />
                Baixar para o aparelho
              </DropdownMenuItem>
            )}
            {collection.kind === "album" && (
              <DropdownMenuItem onSelect={() => openImport(false, collection.id)}>
                <Plus />
                Adicionar músicas
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onSelect={() =>
                setConfirm({
                  title: `Excluir “${collection.name}”?`,
                  action: async () => {
                    if (collection.kind === "album") player.forget(rows.map((t) => t.id));
                    await library.deleteCollection(collection.id);
                    setSelected(null);
                  },
                })
              }
            >
              <Trash2 />
              Excluir {collection.kind === "playlist" ? "playlist" : "álbum"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="album-meta mt-1 text-xs text-muted-foreground">
        <span>{songCount(rows.length)}</span>
        <span>{collection.local ? "Local" : "Nuvem"}</span>
        {offline.complete && <span className="album-offline text-primary">Off-line</span>}
      </p>
    </article>
  );
}
