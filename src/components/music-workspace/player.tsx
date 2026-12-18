import {
  ListMusic,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Repeat2,
  Shuffle,
  Disc3,
  LoaderCircle,
  X,
  RefreshCw,
  MonitorPlay,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import { ytStore } from "@/lib/youtube-control";
import { Button } from "@/components/ui/button";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { MusicProgress } from "./progress";
import { ArtProgress } from "./art-progress";
import { SleepTimer } from "./sleep-timer";
import { MarqueeText } from "./marquee-text";
import { useCoverTint } from "@/hooks/use-cover-tint";

export function MusicPlayerBar({ workspace }: { workspace: MusicWorkspace }) {
  const { player, yt, showModal, closePlayer, library } = workspace;
  const album = player.current
    ? library.index.collectionById.get(player.current.album_id)?.name
    : undefined;
  const ytState = useSyncExternalStore(ytStore.subscribe, ytStore.get, ytStore.get);
  const playing = player.playing;
  const toggle = player.toggle;
  const tint = useCoverTint(player.current?.cover, player.current?.album_id || "music");
  return (
    <section
      className={`player-bar player-tinted${yt ? " player-bar-link" : ""}`}
      style={{ "--album-tint": tint } as React.CSSProperties}
      aria-label="Reprodutor de música"
      aria-busy={player.loading}
    >
      <Button
        variant="ghost"
        size="icon"
        className="player-close"
        aria-label="Fechar player"
        title="Fechar player"
        onClick={closePlayer}
      >
        <X />
      </Button>
      <div className="player-track">
        <Button
          variant="ghost"
          type="button"
          className="player-open h-auto p-0 whitespace-normal"
          aria-label="Abrir tela Tocando agora"
          disabled={!player.current}
          onClick={() => workspace.setNowPlaying(true)}
        >
          <div className="player-art">
            {player.current?.cover ? (
              <img src={player.current.cover} alt="" />
            ) : (
              <Disc3 size={27} />
            )}
            {player.current && <ArtProgress player={player} />}
          </div>
          <div className="min-w-0 text-left">
            <p className="text-sm font-medium">
              <MarqueeText text={(yt && ytState.title) || player.current?.title || "Qual vai ser o próximo play?"} />
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              <MarqueeText text={player.error ? "Falha na reprodução" : player.loading ? "Carregando música…" : (yt && ytState.title ? player.current?.title : album || player.current?.artist) || "Sua trilha sonora começa aqui"} />
            </p>
          </div>
        </Button>
        {player.current && (
          <Button
            variant="ghost"
            size="icon"
            className="player-track-queue hidden lg:inline-flex"
            aria-label="Abrir fila de reprodução"
            title="Fila de reprodução"
            onClick={() => showModal("queue")}
          >
            <ListMusic size={17} />
          </Button>
        )}
      </div>
      <div className="player-center">
        {player.error && (
          <div className="playback-error" role="alert">
            <span>{player.error}</span>
            <Button variant="ghost" size="icon" aria-label="Tentar reproduzir novamente" title="Tentar novamente" onClick={player.retry}>
              <RefreshCw />
            </Button>
          </div>
        )}
        <div className={`player-controls${yt ? " player-controls-link" : ""}`}>
          <Button
            variant="ghost"
            size="icon"
            className={`secondary-control ${player.shuffle ? "text-primary" : "text-muted-foreground"}`}
            aria-label="Reprodução aleatória"
            title="Aleatório"
            aria-pressed={player.shuffle}
            onClick={() => player.setShuffle(!player.shuffle)}
          >
            <Shuffle size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Música anterior"
            title="Anterior"
            disabled={!player.current}
            onClick={() => player.step(-1)}
          >
            <SkipBack size={19} fill="currentColor" />
          </Button>
          <Button
            size="icon"
            className="play-button"
            aria-label={playing ? "Pausar" : "Reproduzir"}
            title={playing ? "Pausar" : "Reproduzir"}
            disabled={!player.current || (!yt && player.loading)}
            onClick={toggle}
          >
            {!yt && player.loading ? (
              <LoaderCircle className="animate-spin" />
            ) : playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Próxima música"
            className="player-next-control"
            title="Próxima"
            disabled={!player.current}
            onClick={() => player.step(1)}
          >
            <SkipForward size={19} fill="currentColor" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={`secondary-control ${player.repeat ? "text-primary" : "text-muted-foreground"}`}
            aria-label="Repetir música"
            title="Repetir"
            aria-pressed={player.repeat}
            onClick={() => player.setRepeat(!player.repeat)}
          >
            <Repeat2 size={17} />
          </Button>
          {yt && (
            <Button
              variant="ghost"
              size="icon"
              className={`player-video-control${ytState.video ? " text-primary" : ""}`}
              aria-label={ytState.video ? "Ocultar vídeo" : "Mostrar vídeo"}
              aria-pressed={ytState.video}
              title="Vídeo"
              onClick={() => ytStore.set({ video: !ytState.video })}
            >
              <MonitorPlay size={18} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="mobile-queue-control"
            aria-label="Abrir fila de reprodução"
            title="Fila de reprodução"
            onClick={() => showModal("queue")}
          >
            <ListMusic />
          </Button>
        </div>
        <MusicProgress player={player} disabled={!player.current} />
      </div>
      <div className="player-extras">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Fila de reprodução"
          title="Fila de reprodução"
          onClick={() => showModal("queue")}
        >
          <ListMusic size={19} />
        </Button>
        <SleepTimer player={player} />
        <span className="player-divider" />
        <Button
          variant="ghost"
          size="icon"
          aria-label={player.volume ? "Silenciar" : "Ativar som"}
          title="Volume"
          onClick={() => player.changeVolume(player.volume ? 0 : 0.8)}
        >
          {player.volume ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </Button>
        <input
          type="range"
          aria-label="Volume"
          aria-valuetext={`${Math.round(player.volume * 100)}%`}
          min="0"
          max="1"
          step=".01"
          value={player.volume}
          onChange={(e) => player.changeVolume(Number(e.target.value))}
        />
      </div>
    </section>
  );
}
