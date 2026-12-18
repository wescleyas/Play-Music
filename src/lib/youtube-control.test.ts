import { expect, it } from "vitest";
import { youtubePlaylist, youtubeVideoTitle, ytStore } from "./youtube-control";

it("reads the actual playlist track title without using the saved link name", () => {
  expect(youtubeVideoTitle({ videoData: { title: "  Faixa atual da playlist  " } })).toBe("Faixa atual da playlist");
  expect(youtubeVideoTitle({ videoData: { title: 42 } })).toBeUndefined();
  expect(youtubeVideoTitle({ videoData: { title: " " } })).toBeUndefined();
  expect(youtubeVideoTitle(null)).toBeUndefined();
});
it("selects the requested video within the current link playlist, not its first video", () => {
  const commands: unknown[] = [];
  ytStore.set({ playlist: ["dQw4w9WgXcQ", "M7lc1UVf-VE", "aqz-KE-bpKQ"] });
  ytStore.register((func, args) => commands.push([func, args]));
  ytStore.selectVideo(2);
  expect(commands).toEqual([["playVideoAt", [2]]]);
  ytStore.selectVideo(-1);
  ytStore.selectVideo(3);
  ytStore.selectVideo(1.5);
  expect(commands).toHaveLength(1);
  ytStore.register(null);
  ytStore.set({ playlist: [] });
});
it("preserves official playlist positions and rejects malformed lists", () => {
  expect(youtubePlaylist({ playlist: ["dQw4w9WgXcQ", "M7lc1UVf-VE"], playlistIndex: 1 })).toEqual({
    playlist: ["dQw4w9WgXcQ", "M7lc1UVf-VE"], playlistIndex: 1,
  });
  expect(youtubePlaylist({ playlist: ["bad", "M7lc1UVf-VE"], playlistIndex: -1 })).toEqual({});
  expect(youtubePlaylist(null)).toEqual({});
});
it("updates the current track title independently of playback position", () => {
  ytStore.set({ title: "Primeira música", elapsed: 12 });
  ytStore.set({ title: "Segunda música" });
  expect(ytStore.get().title).toBe("Segunda música");
  expect(ytStore.get().elapsed).toBe(12);
  ytStore.set({ title: "", elapsed: 0 });
});
