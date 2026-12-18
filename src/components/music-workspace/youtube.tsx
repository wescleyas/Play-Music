import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { X, ListVideo, Play, AudioLines } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ytStore, youtubePlaylist, youtubeVideoTitle, type YouTubeCommand } from "@/lib/youtube-control";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { youtubeEmbedUrl } from "@/lib/music";

const YT_ORIGIN = "https://www.youtube-nocookie.com";

/**
 * Keeps an external video playing when the page is hidden or minimized:
 * browsers may pause embedded players in the background, so a pause that
 * happens while hidden is undone; only a pause made by the listener sticks.
 */
export function MusicYouTubePlayer({ workspace }: { workspace: MusicWorkspace }) {
  const { player, yt } = workspace;
  const frame = useRef<HTMLIFrameElement>(null);
  const wantsPlay = useRef(true);
  const state = useSyncExternalStore(ytStore.subscribe, ytStore.get, ytStore.get);
  const minimized = !state.video;
  const [showPlaylist, setShowPlaylist] = useState(false);
  const isPlaylist = yt?.startsWith("list:") ?? false;
  // Stable URL: re-renders from screen changes never reload the video.
  const src = useMemo(
    () => youtubeEmbedUrl(yt ?? "", typeof window === "undefined" ? "" : window.location.origin),
    [yt],
  );

  useEffect(() => {
    wantsPlay.current = true;
    setShowPlaylist(false);
    ytStore.set({ title: "", playlist: [], playlistIndex: -1, playlistTitles: {} });
    let ready = false;
    let completed = false;
    const pending = new Map<YouTubeCommand, number[]>([
      ["setVolume", [Math.round(player.volume * 100)]],
      ["playVideo", []],
    ]);
    const startAt = player.progress.getSnapshot();
    if (startAt > 0) pending.set("seekTo", [startAt, 1]);
    const send = (data: object) =>
      frame.current?.contentWindow?.postMessage(JSON.stringify(data), YT_ORIGIN);
    const resume = () => send({ event: "command", func: "playVideo", args: [] });
    ytStore.register((func, args) => {
      if (func === "pauseVideo") wantsPlay.current = false;
      if (func === "playVideo") wantsPlay.current = true;
      if (func === "nextVideo" || func === "previousVideo" || func === "playVideoAt") {
        completed = false;
        wantsPlay.current = true;
        ytStore.set({ title: "" });
      }
      if (ready) send({ event: "command", func, args });
      else {
        if (func === "pauseVideo") pending.delete("playVideo");
        if (func === "playVideo") pending.delete("pauseVideo");
        pending.set(func, args);
      }
    });
    const flush = () => {
      if (ready) return;
      ready = true;
      for (const [func, args] of pending) send({ event: "command", func, args });
      pending.clear();
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN || e.source !== frame.current?.contentWindow) return;
      let data: { event?: string; info?: number | { playerState?: number; currentTime?: number; duration?: number; videoData?: unknown; playlist?: unknown; playlistIndex?: unknown } };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const info = data?.info;
      const state = typeof info === "number" && data.event === "onStateChange"
        ? info : typeof info === "object" && info ? info.playerState : undefined;
      if (data?.event === "onReady" || data?.event === "initialDelivery" || typeof state === "number") flush();
      if (typeof info === "object" && info) {
        const elapsed = info.currentTime;
        const duration = info.duration;
        const title = youtubeVideoTitle(info);
        const playlist = youtubePlaylist(info);
        const video = info.videoData;
        const videoId = video && typeof video === "object" && "video_id" in video && typeof video.video_id === "string" ? video.video_id : undefined;
        ytStore.set({
          ...playlist,
          ...(title && videoId ? { playlistTitles: { ...ytStore.get().playlistTitles, [videoId]: title } } : {}),
          ...(title ? { title } : {}),
          ...(typeof elapsed === "number" && Number.isFinite(elapsed) ? { elapsed: Math.max(0, elapsed) } : {}),
          ...(typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? { duration } : {}),
        });
      }
      if (typeof state !== "number") return;
      if (state === 1) {
        completed = false;
        wantsPlay.current = true;
        ytStore.set({ playing: true });
      } else if (state === 2) {
        if (document.hidden && wantsPlay.current) resume();
        else {
          wantsPlay.current = false;
          ytStore.set({ playing: false });
        }
      } else if (state === 0 && !completed) {
        completed = true;
        wantsPlay.current = false;
        ytStore.set({ playing: false });
        ytStore.ended();
      }
    };
    const onVisibility = () => {
      if (wantsPlay.current) setTimeout(resume, document.hidden ? 300 : 0);
    };
    const listen = () => send({ event: "listening", id: yt, channel: "widget" });
    // The iframe may finish loading before this effect mounts; retry the official handshake until ready.
    const handshake = window.setInterval(() => { if (!ready) listen(); }, 500);
    listen();
    const node = frame.current;
    node?.addEventListener("load", listen);
    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onVisibility);
    return () => {
      ytStore.register(null);
      ytStore.set({ playing: false, title: "", playlist: [], playlistIndex: -1, playlistTitles: {} });
      window.clearInterval(handshake);
      node?.removeEventListener("load", listen);
      window.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onVisibility);
    };
    // Each video owns one bridge; changing volume or elapsed time must not reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yt]);

  return (
    <div className={`youtube-player ${minimized ? "youtube-minimized" : ""}`}>
      {!minimized && (
        <div className="yt-header grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0">
            <span className="yt-eyebrow">Tocando link</span>
            <span className="yt-title block truncate">{player.current?.title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
          {isPlaylist && <Button size="icon" variant="ghost" aria-label="Vídeos da playlist" title="Vídeos da playlist" aria-expanded={showPlaylist} aria-controls="youtube-playlist" className={showPlaylist ? "text-primary" : "text-muted-foreground"} onClick={() => setShowPlaylist(!showPlaylist)}><ListVideo size={18} /></Button>}
          <Button
            size="icon"
            variant="ghost"
            className="yt-dismiss"
            aria-label="Ocultar vídeo"
            title="Ocultar vídeo"
            onClick={() => ytStore.set({ video: false })}
          >
            <X size={14} />
          </Button>
          </div>
        </div>
      )}
      <iframe
        tabIndex={minimized ? -1 : undefined}
        aria-hidden={minimized || undefined}
        ref={frame}
        key={yt}
        src={src}
        title={player.current?.title || "Reprodutor YouTube"}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
      {!minimized && showPlaylist && isPlaylist && (
        <section id="youtube-playlist" className="yt-playlist" aria-label="Vídeos da playlist">
          <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-muted-foreground">
            <span>Playlist</span><span>{state.playlist.length ? `${state.playlist.length} vídeos` : "YouTube"}</span>
          </div>
          {state.playlist.length ? <ol className="yt-playlist-list">
            {state.playlist.map((id, index) => <li key={`${id}-${index}`}>
              <Button variant="ghost" className="yt-playlist-item" aria-label={`Reproduzir vídeo ${index + 1}`} aria-current={index === state.playlistIndex ? "true" : undefined} onClick={() => ytStore.selectVideo(index)}>
                <span className="text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                <span className="min-w-0 whitespace-normal text-left">{state.playlistTitles[id] || (index === state.playlistIndex && state.title) || `Vídeo ${index + 1}`}</span>
                {index === state.playlistIndex ? <AudioLines size={16} /> : <Play size={14} />}
              </Button>
            </li>)}
          </ol> : <p role="status" className="px-3 pb-3 text-sm text-muted-foreground">Aguardando a lista do YouTube. Playlists privadas ou indisponíveis não podem ser exibidas.</p>}
        </section>
      )}
    </div>
  );
}
