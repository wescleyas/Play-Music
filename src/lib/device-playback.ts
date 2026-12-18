import { deviceLibrary } from "./device-library";
import type { MusicTrack } from "./music";

/** Resolve bytes only for an explicit playback or transfer, never for library hydration. */
export async function deviceTrackFile(track: MusicTrack): Promise<File | undefined> {
  if (track.file) return track.file;
  if ((!track.local && !track.device_id) || track.transient || track.external_url || track.folder_ref) return undefined;
  const stored = await deviceLibrary.loadFile(track.device_id ?? track.id);
  return stored ? new File([stored.file], stored.name, { type: stored.file.type || "audio/mpeg" }) : undefined;
}

/** Player-owned, three-source LRU; invalidated work cannot recreate URLs after teardown. */
export function createDevicePlaybackCache() {
  const sources = new Map<string, string>();
  let generation = 0;
  return {
    async source(track: MusicTrack) {
      const existing = sources.get(track.id);
      if (existing) {
        sources.delete(track.id);
        sources.set(track.id, existing);
        return existing;
      }
      const version = generation;
      const file = await deviceTrackFile(track);
      if (!file || version !== generation) return undefined;
      const raced = sources.get(track.id);
      if (raced) return raced;
      const url = URL.createObjectURL(file);
      sources.set(track.id, url);
      while (sources.size > 3) {
        const first = sources.entries().next().value;
        if (!first) break;
        sources.delete(first[0]);
        URL.revokeObjectURL(first[1]);
      }
      return url;
    },
    clear() {
      generation++;
      sources.forEach((url) => URL.revokeObjectURL(url));
      sources.clear();
    },
  };
}