import { useSyncExternalStore } from "react";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";

/** Animated ring around the bottom-bar cover showing song progress. */
export function ArtProgress({ player }: { player: MusicWorkspace["player"] }) {
  const elapsed = useSyncExternalStore(
    player.progress.subscribe,
    player.progress.getSnapshot,
    player.progress.getServerSnapshot,
  );
  const ratio = player.duration ? Math.min(1, elapsed / player.duration) : 0;
  return (
    <span
      className={`art-progress ${player.playing ? "art-progress-live" : ""}`}
      style={{ "--art-progress": `${ratio * 360}deg` } as React.CSSProperties}
      aria-hidden="true"
    />
  );
}
