import { ytStore } from "@/lib/youtube-control";
import { onMobileData, shouldPreload } from "@/lib/data-saver";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  nextQueueIndex,
  moveUpcoming,
  removeUpcoming,
  youtubeId,
  renamedItem,
  queueNext,
  queueLast,
  type MusicTrack,
} from "@/lib/music";
import { createMusicProgress } from "@/lib/music-progress";
import { createMusicLinkCache } from "@/lib/music-links";
import { recordRecent, resumeStore, recordPlay, playStore } from "@/lib/music-resume";
import { nativeMediaState, nativeMediaUpdate } from "@/lib/native-media";
import { autoListen, autoNowPlaying } from "@/lib/android-auto";
import { createDevicePlaybackCache } from "@/lib/device-playback";

/** Smooth transition: fade in over the first 2s and out over the last 3s of each song. */
export function fadeLevel(at: number, duration: number) {
  const fadeIn = Math.min(1, at / 2);
  const fadeOut = Number.isFinite(duration) && duration > 8 ? Math.min(1, (duration - at) / 3) : 1;
  return Math.max(0.05, Math.min(fadeIn, fadeOut));
}

/** Turns raw network errors like "Failed to fetch" into a clear message in Portuguese. */
export function friendlyError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/failed to fetch|networkerror|load failed|network request failed|fetch/i.test(message))
    return "Sem conexão com a internet. Verifique sua rede e tente novamente.";
  return message || "Não foi possível reproduzir a música.";
}

export function useMusicPlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const request = useRef(0);
  const retried = useRef(false);
  const [current, setCurrent] = useState<MusicTrack | null>(null);
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [audioPlaying, setPlaying] = useState(false);
  const ytPlaying = useSyncExternalStore(ytStore.subscribe, ytStore.getPlaying, () => false);
  const isYoutube = !!current?.external_url && !!youtubeId(current.external_url);
  const playing = isYoutube ? ytPlaying : audioPlaying;
  const [progress] = useState(createMusicProgress);
  const [links] = useState(createMusicLinkCache);
  const linkGeneration = useRef(0);
  const [deviceSources] = useState(createDevicePlaybackCache);
  const savedQueue = useRef<{ rows: MusicTrack[]; trackId: string } | null>(null);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [repeat, setRepeat] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextRef = useRef<() => void>(() => {});
  const errorRef = useRef<() => void>(() => {});
  const currentRef = useRef<MusicTrack | null>(null);
  currentRef.current = current;
  const queueRef = useRef<MusicTrack[]>([]);
  queueRef.current = queue;
  const repeatRef = useRef(false);
  const shuffleRef = useRef(false);
  shuffleRef.current = shuffle;
  repeatRef.current = repeat;
  const [recent, setRecent] = useState<string[]>([]);
  /** Position to resume at the next time this track starts. */
  const pendingAt = useRef<{ id: string; at: number } | null>(null);
  const lastSaved = useRef(0);
  /** Next track chosen ahead of time so its file link is ready when the current one ends. */
  const upcoming = useRef<MusicTrack | null>(null);
  const volumeRef = useRef(0.8);
  /** Timestamp (ms) when the sleep timer pauses playback; checked on audio ticks so it works with the screen off. */
  const [sleepAt, setSleepAtState] = useState<number | null>(null);
  const sleepRef = useRef<number | null>(null);
  const setSleepAt = (at: number | null) => {
    sleepRef.current = at;
    setSleepAtState(at);
    if (at !== null) setSleepEnd(false);
  };
  /** Pause when the current song ends instead of a clock deadline. */
  const [sleepEnd, setSleepEndState] = useState(false);
  const sleepEndRef = useRef(false);
  function setSleepEnd(on: boolean) {
    sleepEndRef.current = on;
    setSleepEndState(on);
    if (on) {
      sleepRef.current = null;
      setSleepAtState(null);
    }
  }
  const [plays, setPlays] = useState<Record<string, number>>({});
  /** Even loudness between songs through a compressor; off by default. */
  const [balanced, setBalancedState] = useState(false);
  const graph = useRef<{ ctx: AudioContext; source: MediaElementAudioSourceNode; comp: DynamicsCompressorNode; gain: GainNode } | null>(null);
  function setBalanced(on: boolean) {
    const element = audio.current;
    setBalancedState(on);
    try {
      window.localStorage.setItem("music-online:balanced", on ? "1" : "0");
    } catch {
      // Preference stays for this session only.
    }
    if (!element || typeof AudioContext === "undefined") return;
    if (!graph.current) {
      if (!on) return;
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(element);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.knee.value = 24;
      comp.ratio.value = 4;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;
      const gain = ctx.createGain();
      gain.gain.value = 1.4;
      graph.current = { ctx, source, comp, gain };
    }
    const g = graph.current;
    g.source.disconnect();
    g.comp.disconnect();
    g.gain.disconnect();
    if (on) {
      g.source.connect(g.comp);
      g.comp.connect(g.gain);
      g.gain.connect(g.ctx.destination);
    } else g.source.connect(g.ctx.destination);
    void g.ctx.resume().catch(() => {});
  }
  async function signedSource(path: string) {
    const version = linkGeneration.current;
    const cached = links.get(path);
    if (cached) return cached;
    // Phones drop connections briefly (screen off, Wi-Fi/4G switch); retry before giving up.
    for (let attempt = 0; ; attempt++) {
      try {
        const { data, error } = await supabase.storage.from("music").createSignedUrl(path, 3600);
        if (error) throw error;
        if (version === linkGeneration.current) links.set(path, data.signedUrl);
        return data.signedUrl;
      } catch (error) {
        if (attempt >= 2) throw new Error(friendlyError(error));
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  /** Starts downloading the next song early so it begins instantly, even with the screen off. */
  const warmer = useRef<HTMLAudioElement | null>(null);
  const preloadVersion = useRef(0);
  function clearPreload() {
    preloadVersion.current++;
    const element = warmer.current;
    warmer.current = null;
    if (element) {
      element.removeAttribute("src");
      element.load();
    }
  }
  const failures = useRef(0);
  function warm(url: string) {
    if (typeof Audio === "undefined") return;
    const element = (warmer.current ||= new Audio());
    element.preload = "auto";
    element.muted = true;
    if (element.src !== url) element.src = url;
  }
  function prepareNext(track: MusicTrack, rows: MusicTrack[], mix: boolean) {
    const version = ++preloadVersion.current;
    const index = rows.findIndex((t) => t.id === track.id);
    const next = rows[nextQueueIndex(index, rows.length, 1, mix)] ?? null;
    upcoming.current = next;
    if (next && next.id !== track.id && (next.local || next.device_id) && !next.external_url) {
      if (next.local_url) warm(next.local_url);
      else void deviceSources.source(next)
        .then((url) => { if (url && version === preloadVersion.current && audio.current) warm(url); })
        .catch(() => {});
    }
    if (next?.storage_path && !next.local_url && !next.device_id && shouldPreload(!!(track.local_url || track.local || track.device_id), onMobileData()))
      void signedSource(next.storage_path)
        .then((url) => { if (version === preloadVersion.current && audio.current) warm(url); })
        .catch(() => {});
  }
  const saveResume = (at: number) => {
    const track = currentRef.current;
    // Device songs saved in this browser can resume too; links and files need a stable ID only.
    if (!track || track.transient) return;
    if (savedQueue.current?.rows === queueRef.current && savedQueue.current.trackId === track.id)
      resumeStore.savePosition(track.id, at);
    else {
      resumeStore.save({ trackId: track.id, queueIds: queueRef.current.map((t) => t.id), at });
      savedQueue.current = { rows: queueRef.current, trackId: track.id };
    }
  };
  const saveResumeRef = useRef(saveResume);
  saveResumeRef.current = saveResume;
  useEffect(() => {
    setRecent(resumeStore.loadRecent());
    setPlays(playStore.load());
  }, []);
  useEffect(() => {
    const element = new Audio();
    audio.current = element;
    element.volume = 0.8;
    // Cloud links send CORS headers; required so balanced volume can process the sound.
    element.crossOrigin = "anonymous";
    element.ontimeupdate = () => {
      progress.set(element.currentTime);
      element.volume = volumeRef.current * fadeLevel(element.currentTime, element.duration);
      if (sleepRef.current && Date.now() >= sleepRef.current) {
        sleepRef.current = null;
        setSleepAtState(null);
        element.pause();
      }
      if (Math.abs(element.currentTime - lastSaved.current) >= 5) {
        lastSaved.current = element.currentTime;
        saveResumeRef.current(element.currentTime);
      }
    };
    element.onloadedmetadata = () =>
      setDuration(Number.isFinite(element.duration) ? element.duration : 0);
    element.onplay = () => setPlaying(true);
    element.onwaiting = () => setLoading(true);
    element.onplaying = () => {
      setLoading(false);
      setError(null);
    };
    element.onpause = () => {
      // A song ending fires "pause" first; staying "playing" keeps the phone's media service
      // (and the screen-off session) alive until the next song starts.
      if (element.ended && !repeatRef.current && queueRef.current.length > 1) return;
      setPlaying(false);
      setLoading(false);
      saveResumeRef.current(element.currentTime);
    };
    element.onended = () => {
      if (sleepEndRef.current) {
        sleepEndRef.current = false;
        setSleepEndState(false);
        setPlaying(false);
        return;
      }
      nextRef.current();
    };
    element.onerror = () => {
      if (!element.getAttribute("src")) return;
      setPlaying(false);
      setLoading(false);
      errorRef.current();
    };
    return () => {
      request.current++;
      linkGeneration.current++;
      links.clear();
      deviceSources.clear();
      element.ontimeupdate = null;
      element.onloadedmetadata = null;
      element.onplay = null;
      element.onwaiting = null;
      element.onplaying = null;
      element.onpause = null;
      element.onended = null;
      element.onerror = null;
      element.pause();
      element.removeAttribute("src");
      element.load();
      audio.current = null;
      // Stop any next-song preload so it does not keep downloading after leaving the page.
      clearPreload();
      const nodes = graph.current;
      graph.current = null;
      if (nodes) {
        nodes.source.disconnect();
        nodes.comp.disconnect();
        nodes.gain.disconnect();
        void nodes.ctx.close().catch(() => {});
      }
    };
  }, [progress, links, deviceSources]);
  async function play(track: MusicTrack, tracks?: MusicTrack[]) {
    const version = ++request.current;
    const sameVideo = track.id === currentRef.current?.id && track.external_url === currentRef.current?.external_url;
    if (currentRef.current?.external_url && youtubeId(currentRef.current.external_url)) ytStore.pause();
    setError(null);
    if (track.id !== currentRef.current?.id) retried.current = false;
    if (tracks) setQueue(tracks);
    if (tracks) queueRef.current = tracks;
    // Keep the element "playing" across an ended→next change so phones with the screen off do not suspend it.
    if (audio.current && !audio.current.ended) audio.current.pause();
    setCurrent(track);
    currentRef.current = track;
    const resumeAt = pendingAt.current?.id === track.id ? pendingAt.current.at : 0;
    pendingAt.current = null;
    lastSaved.current = resumeAt;
    progress.set(resumeAt);
    saveResume(resumeAt);
    setRecent((ids) => {
      const next = recordRecent(ids, track.id);
      resumeStore.saveRecent(next);
      return next;
    });
    setPlays((counts) => {
      const next = recordPlay(counts, track.id);
      playStore.save(next);
      return next;
    });
    graph.current?.ctx.resume().catch(() => {});
    setDuration(track.duration);
    if (track.external_url && youtubeId(track.external_url)) {
      if (audio.current?.getAttribute("src")) {
        audio.current.removeAttribute("src");
        audio.current.load();
      }
      prepareNext(track, queueRef.current, shuffleRef.current);
      if (sameVideo) {
        ytStore.seek(resumeAt);
        ytStore.play();
      } else ytStore.set({ playing: false, elapsed: resumeAt, duration: track.duration });
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      let source = track.local_url || track.external_url;
      if ((track.local || track.device_id) && !source) source = await deviceSources.source(track);
      if (track.storage_path && !source) source = links.get(track.storage_path);
      if (track.storage_path && !source) {
        source = await signedSource(track.storage_path);
        if (version !== request.current) return;
      }
      if (version !== request.current) return;
      if (!source || !audio.current) throw new Error("Arquivo indisponível.");
      audio.current.src = source;
      if (resumeAt) audio.current.currentTime = resumeAt;
      const started = audio.current.play();
      prepareNext(track, queueRef.current, shuffleRef.current);
      await started;
      retried.current = false;
      failures.current = 0;
    } catch (error) {
      // Media errors are reported once by the element's error handler.
      const mediaError =
        error instanceof DOMException &&
        (error.name === "AbortError" || error.name === "NotSupportedError");
      if (version === request.current && !mediaError) {
        setPlaying(false);
        setError(friendlyError(error));
      }
    } finally {
      if (version === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    if (currentRef.current) prepareNext(currentRef.current, queue, shuffle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, shuffle]);
  function step(direction: number) {
    // Read refs: the ended event can fire before React commits the latest queue/current.
    const queue = queueRef.current;
    const current = currentRef.current;
    if (current?.external_url && youtubeId(current.external_url)?.startsWith("list:")) {
      ytStore.step(direction);
      return;
    }
    if (!queue.length || !current) return;
    const index = queue.findIndex((t) => t.id === current.id);
    const ready = upcoming.current;
    const track =
      direction === 1 && ready && queue.some((t) => t.id === ready.id)
        ? ready
        : queue[nextQueueIndex(index, queue.length, direction, shuffle)];
    if (track) void play(track);
  }
  nextRef.current = () => {
    if (sleepEndRef.current) {
      sleepEndRef.current = false;
      setSleepEndState(false);
      ytStore.pause();
      setPlaying(false);
      return;
    }
    const isLink = !!currentRef.current?.external_url && !!youtubeId(currentRef.current.external_url);
    if (repeat && isLink && currentRef.current) {
      void play(currentRef.current);
    } else if (repeat && audio.current) {
      audio.current.currentTime = 0;
      void audio.current.play();
    } else if (!currentRef.current?.external_url || !youtubeId(currentRef.current.external_url)?.startsWith("list:")) step(1);
  };
  // Cloud links expire after an hour; renew the link and resume where playback stopped.
  errorRef.current = () => {
    const track = currentRef.current;
    const element = audio.current;
    if (track?.storage_path && element && !retried.current) {
      links.delete(track.storage_path);
      retried.current = true;
      const at = element.currentTime;
      pendingAt.current = { id: track.id, at };
      void play(track);
      return;
    }
    // Skip a broken song so the rest of the queue keeps playing (stop after a full failed loop).
    failures.current++;
    if (queueRef.current.length > 1 && failures.current < queueRef.current.length) {
      step(1);
      return;
    }
    failures.current = 0;
    setError("Não foi possível reproduzir esta música. Tente novamente.");
  };
  useEffect(() => {
    ytStore.onEnded(() => nextRef.current());
    return () => ytStore.onEnded(null);
  }, []);
  useEffect(() => {
    if (!isYoutube) return;
    let lastDuration = 0;
    const update = () => {
      const state = ytStore.get();
      progress.set(state.elapsed);
      if (state.duration > 0 && state.duration !== lastDuration) {
        lastDuration = state.duration;
        setDuration(state.duration);
      }
      if (sleepRef.current && Date.now() >= sleepRef.current) {
        setSleepAt(null);
        ytStore.pause();
      }
      if (Math.abs(state.elapsed - lastSaved.current) >= 5) {
        lastSaved.current = state.elapsed;
        saveResumeRef.current(state.elapsed);
      }
    };
    update();
    return ytStore.subscribe(update);
  }, [isYoutube, current?.id, progress]);
  function retry() {
    const track = currentRef.current;
    if (!track) return;
    if (track.storage_path) links.delete(track.storage_path);
    pendingAt.current = { id: track.id, at: progress.getSnapshot() };
    retried.current = false;
    void play(track);
  }
  function toggle() {
    if (currentRef.current?.external_url && youtubeId(currentRef.current.external_url)) {
      ytStore.toggle();
      return;
    }
    const element = audio.current;
    if (!element || !current) return;
    if (error) {
      retry();
      return;
    }
    if (!element.getAttribute("src")) {
      void play(current);
      return;
    }
    if (element.paused)
      void element.play().catch((failure: unknown) => setError(friendlyError(failure)));
    else element.pause();
  }
  function seek(value: number) {
    const track = currentRef.current;
    if (track?.external_url && youtubeId(track.external_url)) {
      ytStore.seek(value);
      progress.set(value);
      return;
    }
    if (track && audio.current && !audio.current.getAttribute("src")) {
      pendingAt.current = { id: track.id, at: value };
      progress.set(value);
      return;
    }
    if (audio.current) {
      audio.current.currentTime = value;
      progress.set(value);
    }
  }
  function changeVolume(value: number) {
    setVolume(value);
    volumeRef.current = value;
    if (currentRef.current?.external_url && youtubeId(currentRef.current.external_url)) ytStore.volume(value);
    if (audio.current) audio.current.volume = value;
  }
  // Backup for the sleep timer while the page is visible and paused ticks stop.
  useEffect(() => {
    if (!sleepAt) return;
    const id = setTimeout(
      () => {
        if (currentRef.current?.external_url && youtubeId(currentRef.current.external_url)) ytStore.pause();
        else audio.current?.pause();
        setSleepAt(null);
      },
      Math.max(0, sleepAt - Date.now()),
    );
    return () => clearTimeout(id);
  }, [sleepAt]);
  function stop() {
    request.current++;
    clearPreload();
    upcoming.current = null;
    if (currentRef.current?.external_url && youtubeId(currentRef.current.external_url)) ytStore.pause();
    audio.current?.pause();
    if (audio.current) {
      audio.current.removeAttribute("src");
      audio.current.load();
    }
    setCurrent(null);
    setLoading(false);
    setError(null);
    setQueue([]);
    progress.set(0);
    setPlaying(false);
    pendingAt.current = null;
    savedQueue.current = null;
    deviceSources.clear();
    resumeStore.clear();
  }
  /** Shows the last song paused at its saved position; audio loads on the next play. */
  function restore(track: MusicTrack, tracks: MusicTrack[], at: number) {
    setQueue(tracks.length ? tracks : [track]);
    setCurrent(track);
    setDuration(track.duration);
    const position = track.duration ? Math.min(at, track.duration) : at;
    pendingAt.current = { id: track.id, at: position };
    progress.set(position);
  }
  function setPlayback(active: boolean) {
    if (currentRef.current?.external_url && youtubeId(currentRef.current.external_url)) {
      if (active) ytStore.play();
      else ytStore.pause();
    } else if (currentRef.current && (active ? audio.current?.paused !== false : audio.current?.paused === false)) toggle();
  }
  const controls = useRef({ toggle: () => {}, play: () => {}, pause: () => {}, step: (_: number) => {}, seek: (_: number) => {} });
  controls.current = { toggle, play: () => setPlayback(true), pause: () => setPlayback(false), step, seek };
  // Lock-screen and headset controls through the browser's media session.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata =
      current && typeof MediaMetadata !== "undefined"
        ? new MediaMetadata({
            title: current.title,
            artist: current.artist,
            album: current.album_title || "Music Online",
            artwork: current.cover
              ? ["96x96", "256x256", "512x512"].map((sizes) => ({ src: current.cover as string, sizes }))
              : [],
          })
        : null;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => controls.current.play()],
      ["pause", () => controls.current.pause()],
      ["previoustrack", () => controls.current.step(-1)],
      ["nexttrack", () => controls.current.step(1)],
      ["seekto", (d) => d.seekTime != null && controls.current.seek(d.seekTime)],
    ];
    for (const action of ["seekbackward", "seekforward"] as const) {
      try { session.setActionHandler(action, null); } catch { /* Unsupported on some browsers. */ }
    }
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, current ? handler : null);
      } catch {
        // Some browsers do not support every action.
      }
    }
  }, [current]);
  useEffect(() => {
    void nativeMediaUpdate(
      current
        ? {
            title: current.title,
            artist: current.artist,
            album: "Music Online",
            cover: current.cover,
          }
        : null,
      {
        toggle: () => controls.current.toggle(),
        play: () => controls.current.play(),
        pause: () => controls.current.pause(),
        step: (d) => controls.current.step(d),
        seek: (t) => controls.current.seek(t),
      },
    );
  }, [current]);
  useEffect(() => {
    void nativeMediaState(current ? (playing ? "playing" : "paused") : "none");
  }, [current, playing]);
  // Android Auto: mirror the song on the car screen and obey the car buttons.
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => {
    void autoNowPlaying({
      title: current?.title || "",
      artist: current?.artist || "",
      album: current?.album_title || "Music Online",
      cover: current?.cover,
      state: current ? (playing ? "playing" : "paused") : "none",
      duration: duration || current?.duration || 0,
      position: progress.getSnapshot(),
    });
  }, [current, playing, duration, progress]);
  useEffect(
    () =>
      autoListen({
        play: () => {},
        command: (command, position) => {
          if (command === "play" && !playingRef.current) controls.current.toggle();
          else if (command === "pause" && playingRef.current) controls.current.toggle();
          else if (command === "next") controls.current.step(1);
          else if (command === "previous") controls.current.step(-1);
          else if (command === "seek" && position != null) controls.current.seek(position);
        },
      }),
    [],
  );
  useEffect(() => {
    if (typeof navigator !== "undefined" && "mediaSession" in navigator)
      navigator.mediaSession.playbackState = current ? (playing ? "playing" : "paused") : "none";
  }, [current, playing]);
  /** Drops deleted tracks from the queue and stops playback if one of them is playing. */
  function forget(ids: string[]) {
    const removed = new Set(ids);
    if (currentRef.current && removed.has(currentRef.current.id)) stop();
    else setQueue((q) => q.filter((t) => !removed.has(t.id)));
  }
  return {
    clearLinks: () => { linkGeneration.current++; clearPreload(); links.clear(); },
    editLink: (id: string, patch: { title: string; external_url: string; duration?: number }) => {
      const track = currentRef.current;
      // A new address must never keep playing bytes from the previous link.
      if (track?.id === id && track.external_url !== patch.external_url) {
        stop();
        return;
      }
      setQueue((rows) => renamedItem(rows, id, patch));
      setCurrent((track) => (track?.id === id ? { ...track, ...patch } : track));
    },
    rename: (id: string, title: string) => {
      setQueue((rows) => renamedItem(rows, id, { title }));
      setCurrent((track) => (track?.id === id ? { ...track, title } : track));
    },
    forget,
    restore,
    sleepAt,
    setSleepAt,
    sleepEnd,
    setSleepEnd,
    balanced,
    setBalanced,
    plays,
    recent,
    /** Plays the songs right after the current one; starts them when nothing plays. */
    playNext: (tracks: MusicTrack[]) => {
      if (!tracks.length) return;
      const now = currentRef.current;
      if (!now) return void play(tracks[0] as MusicTrack, tracks);
      setQueue((q) => queueNext(q.length ? q : [now], now.id, tracks));
    },
    enqueue: (tracks: MusicTrack[]) => {
      if (!tracks.length) return;
      const now = currentRef.current;
      if (!now) return void play(tracks[0] as MusicTrack, tracks);
      setQueue((q) => queueLast(q.length ? q : [now], tracks));
    },
    moveUpcoming: (id: string, offset: number) =>
      setQueue((q) => moveUpcoming(q, currentRef.current?.id, id, offset)),
    removeUpcoming: (id: string) => setQueue((q) => removeUpcoming(q, currentRef.current?.id, id)),
    current,
    queue,
    playing,
    progress,
    duration,
    volume,
    repeat,
    shuffle,
    loading,
    error,
    retry,
    play,
    step,
    toggle,
    seek,
    changeVolume,
    setRepeat,
    setShuffle,
    stop,
  };
}
