import { useSyncExternalStore } from "react";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { formatTime } from "@/lib/music";

export function MusicProgress({
  player,
  disabled,
}: {
  player: MusicWorkspace["player"];
  disabled: boolean;
}) {
  const elapsed = useSyncExternalStore(
    player.progress.subscribe,
    player.progress.getSnapshot,
    player.progress.getServerSnapshot,
  );
  return (
    <div className="progress-row">
      <span>{formatTime(elapsed)}</span>
      <input
        type="range"
        aria-label="Progresso da música"
        aria-valuetext={`${formatTime(elapsed)} de ${formatTime(player.duration)}`}
        min="0"
        max={player.duration || 1}
        step=".1"
        value={Math.min(elapsed, player.duration || 1)}
        disabled={disabled}
        onChange={(event) => player.seek(Number(event.target.value))}
      />
      <span>{formatTime(player.duration)}</span>
    </div>
  );
}
