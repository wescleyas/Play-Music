import {
  ChevronLeft,
  CheckSquare,
  Cloud,
  HardDrive,
  Plus,
  ListMusic,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import type { StorageFilter } from "@/lib/music-browse";

export function TrackActions({ workspace }: { workspace: MusicWorkspace }) {
  const {
    filteredTracks,
    player,
    showModal,
    selecting,
    setSelecting,
    setSelectedTrackIds,
    selectionBusy,
  } = workspace;
  return (
    <div className="track-actions" role="group" aria-label="Ações das músicas">
      <Button
        disabled={!filteredTracks.length}
        onClick={() => {
          const first = filteredTracks[0];
          if (first) void player.play(first, filteredTracks);
        }}
      >
        <Play fill="currentColor" />
        Reproduzir
      </Button>
      <Button variant="outline" onClick={() => showModal("queue")}>
        <ListMusic />
        Fila
      </Button>
      <Button
        variant={selecting ? "secondary" : "outline"}
        disabled={!filteredTracks.length || selectionBusy}
        aria-pressed={selecting}
        onClick={() => {
          setSelecting(!selecting);
          setSelectedTrackIds(new Set());
        }}
      >
        {selecting ? <X /> : <CheckSquare />}
        {selecting ? "Cancelar" : "Selecionar"}
      </Button>
    </div>
  );
}

export function BrowseControls({
  workspace,
  mode = "storage",
}: {
  workspace: MusicWorkspace;
  mode?: "storage" | "table" | "collections";
}) {
  const {
    storage,
    setStorage,
    selecting,
    setSelectedTrackIds,
    selectedTracks,
    filteredTracks,
    selectionBusy,
    runSelected,
    player,
    library,
    setConfirm,
    activeCollection,
  } = workspace;
  return (
    <div className={mode === "storage" ? "mt-3 flex flex-col gap-2" : "flex flex-col gap-2 py-2"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {mode === "storage" && !workspace.selected && workspace.view !== "links" && (
          <div
            className={
              workspace.selected
                ? "flex w-full items-center justify-between gap-1"
                : "storage-segment"
            }
            role="group"
            aria-label="Local de armazenamento"
          >
            {workspace.selected && (
              <Button
                size="icon"
                variant="outline"
                className="shrink-0"
                aria-label="Voltar"
                onClick={() => workspace.setSelected(null)}
              >
                <ChevronLeft />
              </Button>
            )}
            {(
              [
                ["all", "Todos"],
                ["local", "Local"],
                ["cloud", "Nuvem"],
              ] as [StorageFilter, string][]
            )
              .filter(([id]) => workspace.view !== "links" || workspace.selected || id === "cloud")
              .map(([id, label]) => (
              <Button
                key={id}
                size="sm"
                variant={storage === id || workspace.view === "links" ? "secondary" : "ghost"}
                className={workspace.selected ? "px-2 sm:px-3" : undefined}
                aria-pressed={storage === id}
                disabled={selectionBusy}
                onClick={() => setStorage(id)}
              >
                {id === "cloud" && <Cloud size={16} />}
                {id === "local" && <HardDrive size={16} />}
                {label}
              </Button>
            ))}
            {activeCollection?.kind === "album" && (
              <Button
                size="sm"
                variant="ghost"
                disabled={selectionBusy}
                className="px-2 sm:px-3"
                aria-label="Adicionar músicas"
                onClick={() => workspace.openImport(false, activeCollection.id)}
              >
                <Plus size={16} />
                <span className="max-[400px]:sr-only">Adicionar</span>
              </Button>
            )}
          </div>
        )}
      </div>
      {mode === "table" && selecting && (
        <div
          className="flex flex-wrap items-center gap-2 border-y border-border py-3"
          aria-busy={selectionBusy}
        >
          <span className="text-sm text-muted-foreground" role="status">
            {selectedTracks.length} selecionada{selectedTracks.length === 1 ? "" : "s"}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={selectionBusy}
            onClick={() =>
              setSelectedTrackIds(
                selectedTracks.length === filteredTracks.length
                  ? new Set()
                  : new Set(filteredTracks.map((t) => t.id)),
              )
            }
          >
            {selectedTracks.length === filteredTracks.length
              ? "Desmarcar todas"
              : "Selecionar todas"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!selectedTracks.length || selectionBusy}
            onClick={() => {
              const first = selectedTracks[0];
              if (first) void player.play(first, selectedTracks);
            }}
          >
            <Play />
            Reproduzir seleção
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={!selectedTracks.length || selectionBusy}
            onClick={() =>
              setConfirm({
                title: `Excluir ${selectedTracks.length} músicas da biblioteca?`,
                action: () =>
                  runSelected(async (t) => {
                    await library.deleteTrack(t);
                    player.forget([t.id]);
                  }),
              })
            }
          >
            <Trash2 />
            Excluir
          </Button>
        </div>
      )}
    </div>
  );
}
