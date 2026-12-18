/**
 * Android app only: mirrors lock-screen media controls into a native foreground
 * service so the system keeps the app playing while minimized or with the screen off.
 * In the browser every call is a no-op.
 */
type Meta = { title: string; artist: string; album: string; cover?: string | undefined };
type Handlers = { toggle: () => void; play: () => void; pause: () => void; step: (d: number) => void; seek: (t: number) => void };

async function plugin() {
  const { Capacitor } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) return null;
  return (await import("@jofr/capacitor-media-session")).MediaSession;
}

export async function nativeMediaUpdate(meta: Meta | null, handlers: Handlers) {
  try {
    const session = await plugin();
    if (!session) return;
    if (!meta) {
      await session.setPlaybackState({ playbackState: "none" });
      return;
    }
    await session.setMetadata({
      title: meta.title,
      artist: meta.artist,
      album: meta.album,
      artwork: meta.cover ? [{ src: meta.cover, sizes: "512x512" }] : [],
    });
    await session.setActionHandler({ action: "play" }, () => handlers.play());
    await session.setActionHandler({ action: "pause" }, () => handlers.pause());
    await session.setActionHandler({ action: "previoustrack" }, () => handlers.step(-1));
    await session.setActionHandler({ action: "nexttrack" }, () => handlers.step(1));
    // Disable podcast-style +/-10s actions; Bluetooth and car UIs should expose track skips.
    await session.setActionHandler({ action: "seekbackward" }, null);
    await session.setActionHandler({ action: "seekforward" }, null);
    await session.setActionHandler({ action: "seekto" }, (d) => {
      if (d.seekTime != null) handlers.seek(d.seekTime);
    });
  } catch {
    // Native controls are optional; web playback continues.
  }
}

export async function nativeMediaState(state: "playing" | "paused" | "none") {
  try {
    await (await plugin())?.setPlaybackState({ playbackState: state });
  } catch {
    // ignore
  }
}
