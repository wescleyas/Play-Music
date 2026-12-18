import { ChevronDown, ChevronUp, Cloud, Disc3, History, Link2, ListMusic, LoaderCircle, MoreVertical, Music2, Pause, Play, Repeat2, Shuffle, SkipBack, SkipForward, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import type { MusicTrack } from "@/lib/music";
import { formatTime, songCount } from "@/lib/music";
import { MusicProgress } from "./progress";

export function PlaybackQueue({ workspace }: { workspace: MusicWorkspace }) {
  const { player, library, yt } = workspace;
  const currentIndex = player.queue.findIndex((track) => track.id === player.current?.id);
  const previous = player.queue.slice(0, Math.max(0, currentIndex));
  const upcoming = player.queue.slice(currentIndex + 1);
  const knownDuration = upcoming.length > 0 && upcoming.every((track) => track.duration > 0);
  const subtitle = (track: MusicTrack) => library.index.collectionById.get(track.album_id)?.name || track.artist;

  function row(track: MusicTrack, index: number, editable: boolean) {
    const SourceIcon = track.external_url ? Link2 : track.local ? Music2 : Cloud;
    const source = track.external_url ? "Link" : track.local ? "Local" : "Nuvem";
    return (
      <li key={track.id} className="queue-row">
        <Button variant="ghost" className="queue-item h-auto justify-start whitespace-normal" onClick={() => void player.play(track)} aria-label={`Reproduzir ${track.title}`}>
          <span className="queue-index">{String(index + 1).padStart(2, "0")}</span>
          <span className="queue-thumb">{track.cover ? <img src={track.cover} alt="" loading="lazy" /> : <SourceIcon size={18} />}</span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-sm font-medium">{track.title}</span>
            <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><SourceIcon className="shrink-0" size={12} aria-label={source} /><span className="truncate">{subtitle(track) || source}</span></span>
          </span>
          <span className="queue-time">{track.duration ? formatTime(track.duration) : <Link2 size={14} aria-label="Duração indisponível" />}</span>
        </Button>
        {editable && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label={`Opções de ${track.title}`} title={`Opções de ${track.title}`}><MoreVertical /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled={index - 1 <= currentIndex} onSelect={() => player.moveUpcoming(track.id, -1)}><ChevronUp />Subir na fila</DropdownMenuItem>
              <DropdownMenuItem disabled={index === player.queue.length - 1} onSelect={() => player.moveUpcoming(track.id, 1)}><ChevronDown />Descer na fila</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => player.removeUpcoming(track.id)}><X />Remover da fila</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </li>
    );
  }

  return (
    <div className="queue-panel">
      {player.current && (
        <div className="queue-current">
          <div className="queue-now">
            <div className="queue-now-art">{player.current.cover ? <img src={player.current.cover} alt="" /> : player.current.external_url ? <Link2 size={28} /> : <Disc3 size={28} />}</div>
            <div className="min-w-0 flex-1">
              <p className="queue-eyebrow">{yt ? "Vídeo externo" : player.loading ? "Carregando…" : player.playing ? "Tocando agora" : "Em pausa"}</p>
              <p className="truncate font-semibold">{player.current.title}</p>
              <p className="truncate text-sm text-muted-foreground">{subtitle(player.current)}</p>
            </div>
            {player.playing && !yt && <span className="equalizer" aria-hidden="true"><i /><i /><i /></span>}
          </div>
          <MusicProgress player={player} disabled={player.loading || !player.duration} />
          <div className="queue-transport">
            <Button variant="ghost" size="icon" title="Aleatório" aria-label="Reprodução aleatória" aria-pressed={player.shuffle} className={player.shuffle ? "text-primary" : "text-muted-foreground"} onClick={() => player.setShuffle(!player.shuffle)}><Shuffle /></Button>
            <Button variant="ghost" size="icon" title="Anterior" aria-label="Música anterior" onClick={() => player.step(-1)}><SkipBack fill="currentColor" /></Button>
            <Button size="icon" className="rounded-full" title={player.playing ? "Pausar" : "Reproduzir"} aria-label={player.playing ? "Pausar" : "Reproduzir"} disabled={player.loading} onClick={player.toggle}>{player.loading ? <LoaderCircle className="animate-spin" /> : player.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</Button>
            <Button variant="ghost" size="icon" title="Próxima" aria-label="Próxima música" onClick={() => player.step(1)}><SkipForward fill="currentColor" /></Button>
            <Button variant="ghost" size="icon" title="Repetir música" aria-label="Repetir música" aria-pressed={player.repeat} className={player.repeat ? "text-primary" : "text-muted-foreground"} onClick={() => player.setRepeat(!player.repeat)}><Repeat2 /></Button>
          </div>
          {player.error && <div className="flex items-center justify-between gap-2 text-sm text-destructive" role="alert"><span>{player.error}</span><Button variant="outline" size="sm" onClick={player.retry}>Tentar novamente</Button></div>}
        </div>
      )}
      <div className="queue-scroll">
        <div className="queue-section-heading"><h3>A seguir <span className="text-muted-foreground">· {upcoming.length}</span></h3>{knownDuration && <span className="text-xs text-muted-foreground">{formatTime(upcoming.reduce((total, track) => total + track.duration, 0))}</span>}</div>
        <ol className="queue-list" start={currentIndex + 2}>{upcoming.map((track, index) => row(track, currentIndex + index + 1, true))}</ol>
        {!upcoming.length && <div className="queue-empty text-muted-foreground"><ListMusic size={24} /><p>{player.current ? "Você chegou ao fim da fila" : "Nenhuma música na fila"}</p></div>}
        {previous.length > 0 && <details className="queue-history"><summary><History size={15} />Anteriores <span className="text-muted-foreground">· {songCount(previous.length)}</span></summary><ol className="queue-list">{previous.map((track, index) => row(track, index, false))}</ol></details>}
      </div>
    </div>
  );
}