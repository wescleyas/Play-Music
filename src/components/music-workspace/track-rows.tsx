import {
  ListMusic,
  Plus,
  Link2,
  Music2,
  Play,
  Clock3,
  X,
  EllipsisVertical,
  Trash2,
  Pencil,
  CloudUpload,
  Download,
  ListPlus,
  ListStart,
  ImagePlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { BrowseControls } from "./browse-controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { formatTime, type MusicTrack } from "@/lib/music";
import { downloadCloudTrack } from "@/lib/music-cloud";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useProgressiveList } from "@/hooks/use-progressive-list";
export function TrackMenu({
  track,
  workspace,
  highlighted = true,
  onHighlight,
  card = false,
}: {
  track: MusicTrack;
  /** A getter lets memoized rows read the newest workspace when the menu opens. */
  workspace: MusicWorkspace | (() => MusicWorkspace);
  highlighted?: boolean;
  onHighlight?: () => void;
  card?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { safely, library, setConfirm, player, openRename, openLinkCover, user } =
    typeof workspace === "function" ? workspace() : workspace;
  return (
    <DropdownMenu
      open={highlighted && menuOpen}
      onOpenChange={(open) => {
        if (open && !highlighted) {
          onHighlight?.();
          setMenuOpen(false);
          return;
        }
        setMenuOpen(open);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`Opções de ${track.title}`}
          title="Opções da música"
          className={card ? "album-options" : undefined}
          variant="ghost"
          size="icon"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() => {
            player.playNext([track]);
            toast.success("Vai tocar a seguir");
          }}
        >
          <ListStart />
          Tocar a seguir
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            player.enqueue([track]);
            toast.success("Adicionada à fila");
          }}
        >
          <ListPlus />
          Adicionar à fila
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {track.external_url && (
          <DropdownMenuItem onSelect={() => openLinkCover(track.id)}>
            <ImagePlus />
            {track.cover ? "Mudar capa" : "Adicionar capa"}
          </DropdownMenuItem>
        )}
        {track.external_url && (
          <DropdownMenuItem onSelect={() => openRename(track)}>
            <Pencil />
            Editar link
          </DropdownMenuItem>
        )}
        {user && track.local && (
          <DropdownMenuItem
            disabled={!!library.busy}
            onSelect={() => void library.syncLocal({ trackIds: [track.id] })}
          >
            <CloudUpload />
            Salvar na nuvem
          </DropdownMenuItem>
        )}
        {track.storage_path && (
          <DropdownMenuItem
            onSelect={() =>
              void safely(() => downloadCloudTrack(track), "Música salva no dispositivo")
            }
          >
            <Download />
            Baixar no dispositivo
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive"
          onSelect={() =>
            setConfirm({
              title: `Excluir “${track.title}”?`,
              action: async () => {
                player.forget([track.id]);
                await library.deleteTrack(track);
              },
            })
          }
        >
          <Trash2 />
          Excluir música
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
type TrackRowProps = {
  track: MusicTrack;
  index: number;
  active: boolean;
  playing: boolean;
  highlighted: boolean;
  selecting: boolean;
  checked: boolean;
  selectionBusy: boolean;
  albumName: string | undefined;
  onActivate: (track: MusicTrack) => void;
  onHighlight: (id: string) => void;
  onToggle: (id: string) => void;
  getWorkspace: () => MusicWorkspace;
};

/** Memoized: playback and selection changes redraw only the rows whose state changed. */
const TrackRow = memo(function TrackRow({
  track,
  index,
  active,
  playing,
  highlighted,
  selecting,
  checked,
  selectionBusy,
  albumName,
  onActivate,
  onHighlight,
  onToggle,
  getWorkspace,
}: TrackRowProps) {
  return (
    <div
      className={`track-row ${active ? "track-active" : ""}`}
      onClick={(event) => {
        if (selecting || (event.target as HTMLElement).closest("button, input, a, label")) return;
        onActivate(track);
      }}
    >
      {selecting ? (
        <div className="flex h-11 w-11 items-center justify-center">
          <Checkbox
            className="h-6! w-6! min-h-6! min-w-6!"
            aria-label={`Selecionar ${track.title}`}
            checked={checked}
            disabled={selectionBusy}
            onCheckedChange={() => onToggle(track.id)}
          />
        </div>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${highlighted ? "Reproduzir" : "Selecionar"} ${track.title}`}
          aria-pressed={highlighted}
          onClick={() => onActivate(track)}
          className="track-number"
        >
          {playing ? (
            <span className="equalizer">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <>
              <span className="number-label">{String(index + 1).padStart(2, "0")}</span>
              <Play className="number-play" size={15} fill="currentColor" />
            </>
          )}
        </Button>
      )}
      <div className="flex items-center gap-3 min-w-0">
        <div className={`track-thumbnail ${highlighted ? "ring-2 ring-primary" : ""}`}>
          {track.cover ? (
            <img src={track.cover} alt="" loading="lazy" decoding="async" />
          ) : track.external_url ? (
            <Link2 size={17} />
          ) : (
            <Music2 size={17} />
          )}
        </div>
        <Button
          variant="link"
          className="p-0 h-auto text-left min-w-0 items-start flex-col gap-1 text-foreground"
          aria-pressed={highlighted}
          onClick={() => onActivate(track)}
        >
          <span className="truncate max-w-full">{track.title}</span>
          <span className="text-xs font-normal text-muted-foreground truncate max-w-full">
            {albumName || track.artist}
          </span>
        </Button>
      </div>
      <span className="hidden md:block text-sm text-muted-foreground truncate">{albumName}</span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {track.duration ? formatTime(track.duration) : "—"}
      </span>
      <TrackMenu
        track={track}
        workspace={getWorkspace}
        highlighted={highlighted}
        onHighlight={() => onHighlight(track.id)}
      />
    </div>
  );
});

const LinkCard = memo(function LinkCard({
  track, active, playing, highlighted, selecting, checked, selectionBusy,
  onActivate, onHighlight, onToggle, getWorkspace,
}: TrackRowProps) {
  return (
    <article className="album-card link-card group relative rounded-md" data-highlighted={highlighted}>
      <Button
        variant="ghost"
        className={`album-art p-0 h-auto w-full relative overflow-hidden ${highlighted || checked ? "ring-2 ring-primary" : ""}`}
        aria-label={`${selecting ? (checked ? "Desmarcar" : "Marcar") : highlighted ? "Reproduzir" : "Selecionar"} ${track.title}`}
        aria-pressed={selecting ? checked : highlighted}
        disabled={selecting && selectionBusy}
        onClick={() => selecting ? onToggle(track.id) : onActivate(track)}
      >
        <div className="record-art album-cover">
          {track.cover ? (
            <img src={track.cover} alt={`Capa de ${track.title}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <div className="record-disc"><Link2 /></div>
          )}
        </div>
        <span className="album-play" aria-hidden="true">
          {playing ? <span className="equalizer"><i /><i /><i /></span> : <Play size={18} fill="currentColor" />}
        </span>
      </Button>
      {selecting && (
        <div className="absolute left-2 top-2">
          <Checkbox aria-label={`Selecionar ${track.title}`} checked={checked} disabled={selectionBusy} onCheckedChange={() => onToggle(track.id)} />
        </div>
      )}
      <div className="flex items-start justify-between gap-2 mt-3">
        <div className="min-w-0 flex-1">
          <Button variant="link" className="h-auto w-full min-w-0 p-0 text-foreground justify-start text-left whitespace-normal" title={track.title} aria-pressed={highlighted} onClick={() => selecting ? onToggle(track.id) : onActivate(track)}>
            <span className="album-name block min-w-0">{track.title}</span>
          </Button>
        </div>
        <TrackMenu track={track} workspace={getWorkspace} highlighted={highlighted} onHighlight={() => onHighlight(track.id)} card />
      </div>
      <p className={`mt-1 truncate text-xs ${active ? "text-primary" : "text-muted-foreground"}`}>
        {active ? "Tocando agora" : track.artist || "Link"}
      </p>
    </article>
  );
});

export function TrackRows({ rows, workspace }: { rows: MusicTrack[]; workspace: MusicWorkspace }) {
  const { player, library, selecting, selectedTrackIds, selectionBusy } = workspace;
  const [highlightedLink, setHighlightedLink] = useState<string | null>(null);
  const resetKey = `${workspace.view}:${workspace.selected}:${workspace.search}:${workspace.storage}:${workspace.user?.id}`;
  useEffect(() => {
    setHighlightedLink(null);
  }, [resetKey]);
  // Stable handlers read the newest values, so memoized rows are not redrawn by every change.
  const latest = useRef({ workspace, rows, highlightedLink });
  latest.current = { workspace, rows, highlightedLink };
  const activate = useCallback((track: MusicTrack) => {
    if (latest.current.highlightedLink !== track.id) {
      setHighlightedLink(track.id);
      return;
    }
    void latest.current.workspace.player.play(track, latest.current.rows);
  }, []);
  const toggle = useCallback((id: string) => latest.current.workspace.toggleTrack(id), []);
  const getWorkspace = useCallback(() => latest.current.workspace, []);
  const { count, sentinel, hasMore } = useProgressiveList(rows.length, resetKey);
  const currentId = player.current?.id;
  const cards = workspace.view === "links" && !workspace.selected;
  const Item = cards ? LinkCard : TrackRow;
  return (
    <div className={cards ? "link-gallery" : "track-table"}>
      <BrowseControls workspace={workspace} mode="table" />
      {!cards && <div className="track-heading">
        <span>#</span>
        <span>TÍTULO</span>
        <span className="hidden md:block">ÁLBUM</span>
        <Clock3 size={15} />
        <span />
      </div>}
      <div className={cards ? "album-grid" : undefined}>
      {rows.slice(0, count).map((track, index) => (
        <Item
          key={track.id}
          track={track}
          index={index}
          active={currentId === track.id}
          playing={currentId === track.id && player.playing}
          highlighted={highlightedLink === track.id}
          selecting={selecting}
          checked={!!selectedTrackIds?.has(track.id)}
          selectionBusy={selectionBusy}
          albumName={library.index.collectionById.get(track.album_id)?.name}
          onActivate={activate}
          onHighlight={setHighlightedLink}
          onToggle={toggle}
          getWorkspace={getWorkspace}
        />
      ))}
      </div>
      {hasMore && <div ref={sentinel} className="h-px" aria-hidden="true" />}
    </div>
  );
}
