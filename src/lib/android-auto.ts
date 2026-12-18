/**
 * Android Auto (Android app only): sends the album list to the car screen and receives
 * the song picked there plus car buttons. In browsers every call is a no-op.
 */
import type { MusicCollection, MusicTrack } from "@/lib/music";

export type AutoAlbum = {
  id: string;
  title: string;
  subtitle: string;
  cover?: string;
  tracks: { id: string; title: string; artist: string }[];
};
export type AutoCommand = "play" | "pause" | "next" | "previous" | "seek";

/** Albums with audio files only (YouTube links cannot play in the car); covers must be public https. */
export function autoCatalog(
  albums: readonly MusicCollection[],
  tracksByCollection: ReadonlyMap<string, readonly MusicTrack[]>,
): AutoAlbum[] {
  const result: AutoAlbum[] = [];
  for (const album of albums) {
    const tracks = (tracksByCollection.get(album.id) || []).filter((t) => !t.external_url);
    if (!tracks.length) continue;
    const artists = [...new Set(tracks.map((t) => t.artist).filter(Boolean))];
    const cover = album.cover_url?.startsWith("https://") ? album.cover_url : undefined;
    result.push({
      id: album.id,
      title: album.name,
      subtitle: artists.length === 1 ? artists[0]! : `${tracks.length} músicas`,
      ...(cover ? { cover } : {}),
      tracks: tracks.map((t) => ({ id: t.id, title: t.title, artist: t.artist })),
    });
  }
  return result;
}

type Plugin = {
  setCatalog(o: { albums: AutoAlbum[] }): Promise<void>;
  setNowPlaying(o: Record<string, unknown>): Promise<void>;
  addListener(event: string, cb: (data: Record<string, unknown>) => void): Promise<{ remove(): Promise<void> }>;
};
let cached: Promise<Plugin | null> | undefined;
function plugin() {
  cached ??= (async () => {
    const { Capacitor, registerPlugin } = await import("@capacitor/core");
    if (Capacitor.getPlatform() !== "android") return null;
    return registerPlugin<Plugin>("AndroidAuto");
  })().catch(() => null);
  return cached;
}

export async function autoSetCatalog(albums: AutoAlbum[]) {
  try {
    await (await plugin())?.setCatalog({ albums });
  } catch {
    // Older app installs without Android Auto support keep working.
  }
}

export async function autoNowPlaying(info: {
  title: string; artist: string; album: string; cover?: string | undefined;
  state: "playing" | "paused" | "none"; duration: number; position: number;
}) {
  try {
    await (await plugin())?.setNowPlaying({ ...info, cover: info.cover?.startsWith("https://") ? info.cover : undefined });
  } catch {
    // ignore
  }
}

/** Subscribes to songs picked and buttons pressed in the car; returns an unsubscribe. */
export function autoListen(handlers: {
  play: (albumId: string, trackId: string) => void;
  command: (command: AutoCommand, position?: number) => void;
}) {
  const subs: Promise<{ remove(): Promise<void> } | undefined>[] = [];
  void plugin().then((p) => {
    if (!p) return;
    subs.push(p.addListener("play", (d) => handlers.play(String(d["albumId"]), String(d["trackId"]))).catch(() => undefined));
    subs.push(p.addListener("command", (d) =>
      handlers.command(d["command"] as AutoCommand, typeof d["position"] === "number" ? d["position"] : undefined),
    ).catch(() => undefined));
  });
  return () => subs.forEach((s) => void s.then((h) => h?.remove()));
}
