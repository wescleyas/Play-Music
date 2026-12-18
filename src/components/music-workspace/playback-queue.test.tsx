import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { PlaybackQueue } from "./playback-queue";

afterEach(cleanup);
function setup(yt: string | null = null) {
  const tracks = ["Anterior", "Atual", "Próxima", "Última"].map((title, index) => ({ id: String(index), album_id: "album", title, artist: "Artista", duration: 120, local: true }));
  const player = {
    queue: tracks, current: tracks[1], playing: true, loading: false, duration: 120,
    shuffle: false, repeat: false, error: null, toggle: vi.fn(), step: vi.fn(), play: vi.fn(),
    moveUpcoming: vi.fn(), removeUpcoming: vi.fn(), setShuffle: vi.fn(), setRepeat: vi.fn(),
    progress: { subscribe: () => () => {}, getSnapshot: () => 0, getServerSnapshot: () => 0 },
  };
  render(<PlaybackQueue workspace={{ player, yt, library: { index: { collectionById: new Map() } } } as unknown as MusicWorkspace} />);
  return { player, tracks };
}
it("reuses playback actions without replacing the queue", () => {
  const { player, tracks } = setup();
  fireEvent.click(screen.getByRole("button", { name: /^Pausar$/ }));
  expect(player.toggle).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Próxima música" }));
  expect(player.step).toHaveBeenCalledWith(1);
  fireEvent.click(screen.getByRole("button", { name: "Reproduzir Próxima" }));
  expect(player.play).toHaveBeenCalledWith(tracks[2]);
});
it("routes video pause and queue navigation through the same player actions", () => {
  const { player } = setup("video-id");
  fireEvent.click(screen.getByRole("button", { name: /^Pausar$/ }));
  expect(player.toggle).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Próxima música" }));
  expect(player.step).toHaveBeenCalledWith(1);
});