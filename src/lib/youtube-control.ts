/** Shared bridge between the embedded YouTube frame and the app's main player bar. */
type State = { playing: boolean; video: boolean; elapsed: number; duration: number; title: string; playlist: string[]; playlistIndex: number; playlistTitles: Record<string, string> };
export type YouTubeCommand = "playVideo" | "pauseVideo" | "seekTo" | "setVolume" | "nextVideo" | "previousVideo" | "playVideoAt";
let state: State = { playing: false, video: false, elapsed: 0, duration: 0, title: "", playlist: [], playlistIndex: -1, playlistTitles: {} };
let sender: ((func: YouTubeCommand, args: number[]) => void) | null = null;
let endedHandler: (() => void) | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
export const ytStore = {
  get: () => state,
  getPlaying: () => state.playing,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },
  set(patch: Partial<State>) {
    if (Object.entries(patch).every(([key, value]) => state[key as keyof State] === value)) return;
    state = { ...state, ...patch };
    emit();
  },
  register(fn: ((func: YouTubeCommand, args: number[]) => void) | null) {
    sender = fn;
  },
  /** Lets the main player continue with the next song when a link video finishes. */
  onEnded(fn: (() => void) | null) {
    endedHandler = fn;
  },
  ended() {
    endedHandler?.();
  },
  toggle() {
    sender?.(state.playing ? "pauseVideo" : "playVideo", []);
  },
  pause() { sender?.("pauseVideo", []); },
  play() { sender?.("playVideo", []); },
  step(direction: number) { sender?.(direction > 0 ? "nextVideo" : "previousVideo", []); },
  selectVideo(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= state.playlist.length) return;
    sender?.("playVideoAt", [index]);
  },
  seek(at: number) { sender?.("seekTo", [Math.max(0, at), 1]); },
  volume(value: number) { sender?.("setVolume", [Math.round(Math.max(0, Math.min(1, value)) * 100)]); },
};

/** Only accept the current video title supplied by the official embedded player. */
export function youtubeVideoTitle(info: unknown): string | undefined {
  if (!info || typeof info !== "object" || !("videoData" in info)) return undefined;
  const video = info.videoData;
  if (!video || typeof video !== "object" || !("title" in video) || typeof video.title !== "string") return undefined;
  return video.title.trim().slice(0, 300) || undefined;
}

/** Keep the official order intact: playVideoAt uses zero-based playlist positions. */
export function youtubePlaylist(info: unknown): { playlist?: string[]; playlistIndex?: number } {
  if (!info || typeof info !== "object") return {};
  const result: { playlist?: string[]; playlistIndex?: number } = {};
  if ("playlist" in info && Array.isArray(info.playlist) && info.playlist.length <= 5000 &&
    info.playlist.every((id: unknown) => typeof id === "string" && /^[\w-]{11}$/.test(id))) {
    result.playlist = info.playlist;
  }
  if ("playlistIndex" in info && typeof info.playlistIndex === "number" &&
    Number.isInteger(info.playlistIndex) && info.playlistIndex >= 0) result.playlistIndex = info.playlistIndex;
  return result;
}
