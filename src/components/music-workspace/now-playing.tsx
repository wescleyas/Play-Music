import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat2,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { useCoverTint } from "@/hooks/use-cover-tint";
import { MusicProgress } from "./progress";
import { useState } from "react";
import { FileText, AudioLines, ChevronDown } from "lucide-react";
import { SleepTimer } from "./sleep-timer";
import { Lyrics } from "./lyrics";

export function MusicNowPlaying({ workspace }: { workspace: MusicWorkspace }) {
  const { player, nowPlaying, setNowPlaying, library } = workspace;
  const track = player.current;
  const tint = useCoverTint(track?.cover, track?.album_id || "music");
  const [lyrics, setLyrics] = useState(false);
  // Swipe down to close, like native music apps.
  const [drag, setDrag] = useState<{ start: number; dy: number } | null>(null);
  const album = track ? library.index.collectionById.get(track.album_id)?.name : undefined;
  return (
    <Dialog open={nowPlaying && !!track} onOpenChange={setNowPlaying}>
      <DialogContent
        className="now-playing-screen"
        style={
          {
            "--album-tint": tint,
            marginTop: drag && drag.dy > 0 ? `${drag.dy}px` : undefined,
            transition: drag ? "none" : undefined,
          } as React.CSSProperties
        }
        onTouchStart={(e) => {
          const t = e.touches[0];
          // Only from the top half, so the progress slider still works.
          if (t && t.clientY < window.innerHeight * 0.5) setDrag({ start: t.clientY, dy: 0 });
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          if (drag && t) setDrag({ ...drag, dy: Math.max(0, t.clientY - drag.start) });
        }}
        onTouchEnd={() => {
          if (drag && drag.dy > 110) setNowPlaying(false);
          setDrag(null);
        }}
      >
        <button
          type="button"
          className="now-playing-grabber"
          aria-label="Fechar tela Tocando agora"
          onClick={() => setNowPlaying(false)}
        >
          <ChevronDown size={22} />
        </button>
        <p className="queue-eyebrow">Tocando agora{album ? ` · ${album}` : ""}</p>
        {lyrics && track && !track.external_url ? (
          <Lyrics track={track} />
        ) : (
          <div className="now-playing-art">
            {track?.cover ? <img src={track.cover} alt="" /> : <Disc3 size={96} />}
          </div>
        )}
        <div className="now-playing-copy">
          <DialogTitle className="truncate">{track?.title}</DialogTitle>
          <DialogDescription className="truncate">{album || track?.artist}</DialogDescription>
        </div>
        <MusicProgress player={player} disabled={!track} />
        <div className="now-playing-controls">
          <Button
            variant="ghost"
            size="icon"
            className={player.shuffle ? "text-primary" : "text-muted-foreground"}
            aria-label="Reprodução aleatória"
            aria-pressed={player.shuffle}
            onClick={() => player.setShuffle(!player.shuffle)}
          >
            <Shuffle />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Música anterior"
            onClick={() => player.step(-1)}
          >
            <SkipBack fill="currentColor" />
          </Button>
          <Button
            size="icon"
            className="play-button now-playing-play"
            aria-label={player.playing ? "Pausar" : "Reproduzir"}
            disabled={player.loading}
            onClick={player.toggle}
          >
            {player.loading ? (
              <LoaderCircle className="animate-spin" />
            ) : player.playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Próxima música"
            onClick={() => player.step(1)}
          >
            <SkipForward fill="currentColor" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={player.repeat ? "text-primary" : "text-muted-foreground"}
            aria-label="Repetir música"
            aria-pressed={player.repeat}
            onClick={() => player.setRepeat(!player.repeat)}
          >
            <Repeat2 />
          </Button>
        </div>
        <div className="now-playing-tools">
          <Button
            variant={lyrics ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={lyrics}
            disabled={!!track?.external_url}
            onClick={() => setLyrics(!lyrics)}
          >
            <FileText size={16} />
            Letra
          </Button>
          <Button
            variant={player.balanced ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={player.balanced}
            title="Deixa o volume parecido entre as músicas"
            disabled={!!track?.external_url}
            onClick={() => player.setBalanced(!player.balanced)}
          >
            <AudioLines size={16} />
            Volume equilibrado
          </Button>
          <SleepTimer player={player} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
