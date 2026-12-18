import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMusicPlayer } from "./use-music-player";
import { ytStore } from "@/lib/youtube-control";

const first = { id: "video-one", album_id: "links", title: "Primeiro", artist: "", duration: 0, external_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" };
const second = { ...first, id: "video-two", title: "Segundo", external_url: "https://www.youtube.com/watch?v=9bZkp7q19f0" };
function setup() {
  const audioPlay = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("Audio", class {
    volume = 0; src = ""; paused = true;
    pause = vi.fn(); play = audioPlay; load = vi.fn(); removeAttribute = vi.fn();
    getAttribute = () => this.src;
  });
  const command = vi.fn();
  ytStore.register(command);
  return { ...renderHook(useMusicPlayer), command, audioPlay };
}
afterEach(() => {
  ytStore.register(null);
  act(() => ytStore.set({ playing: false, elapsed: 0, duration: 0 }));
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("routes standard pause/play, seek and volume to the official video rather than stale audio", async () => {
  const { result, command, audioPlay } = setup();
  await act(async () => result.current.play(first, [first, second]));
  act(() => ytStore.set({ playing: true, elapsed: 12, duration: 180 }));
  expect(result.current.playing).toBe(true);
  expect(result.current.duration).toBe(180);
  expect(result.current.progress.getSnapshot()).toBe(12);
  act(() => result.current.toggle());
  expect(command).toHaveBeenLastCalledWith("pauseVideo", []);
  act(() => ytStore.set({ playing: false }));
  act(() => result.current.toggle());
  expect(command).toHaveBeenLastCalledWith("playVideo", []);
  act(() => result.current.seek(35));
  expect(command).toHaveBeenLastCalledWith("seekTo", [35, 1]);
  act(() => result.current.changeVolume(0.4));
  expect(command).toHaveBeenLastCalledWith("setVolume", [40]);
  expect(audioPlay).not.toHaveBeenCalled();
});

it("next and previous select different links rather than seeking ten seconds", async () => {
  const { result, command } = setup();
  await act(async () => result.current.play(first, [first, second]));
  await act(async () => result.current.step(1));
  expect(result.current.current?.id).toBe(second.id);
  await act(async () => result.current.step(-1));
  expect(result.current.current?.id).toBe(first.id);
  expect(command.mock.calls.some(([func]) => func === "seekTo")).toBe(false);
});

it("continues a mixed audio/video queue without reusing the previous audio's preloaded choice", async () => {
  const { result } = setup();
  const local = { ...first, id: "audio", external_url: "https://example.com/audio.mp3" };
  await act(async () => result.current.play(local, [local, first, second]));
  await act(async () => result.current.step(1));
  expect(result.current.current?.id).toBe(first.id);
  await act(async () => result.current.step(1));
  expect(result.current.current?.id).toBe(second.id);
});

it.each([
  "https://music.youtube.com/playlist?list=PL1234567890ab",
  "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890ab",
])("skips inside the playlist, keeping the external link selected: %s", async (external_url) => {
  const { result, command } = setup();
  const playlist = { ...first, external_url };
  await act(async () => result.current.play(playlist, [playlist, second]));
  act(() => result.current.step(1));
  expect(command).toHaveBeenLastCalledWith("nextVideo", []);
  expect(result.current.current?.external_url).toBe(external_url);
  act(() => result.current.step(-1));
  expect(command).toHaveBeenLastCalledWith("previousVideo", []);
  expect(result.current.current?.external_url).toBe(external_url);
  await act(async () => ytStore.ended());
  expect(result.current.current?.external_url).toBe(external_url);
});

it("media session skips navigate the YouTube playlist rather than external links", async () => {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();
  vi.stubGlobal("navigator", { mediaSession: {
    setActionHandler: (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => handlers.set(action, handler),
  } });
  const { result, command } = setup();
  const playlist = { ...first, external_url: "https://music.youtube.com/playlist?list=PL1234567890ab" };
  await act(async () => result.current.play(playlist, [playlist, second]));
  act(() => handlers.get("nexttrack")?.({ action: "nexttrack" }));
  expect(command).toHaveBeenLastCalledWith("nextVideo", []);
  act(() => handlers.get("previoustrack")?.({ action: "previoustrack" }));
  expect(command).toHaveBeenLastCalledWith("previousVideo", []);
  expect(result.current.current?.external_url).toBe(playlist.external_url);
});

it("video time updates redraw progress but not the workspace hook", async () => {
  vi.stubGlobal("Audio", class { volume = 0; getAttribute = () => null; pause = vi.fn(); load = vi.fn(); removeAttribute = vi.fn(); });
  let renders = 0;
  const { result } = renderHook(() => { renders++; return useMusicPlayer(); });
  await act(async () => result.current.play(first, [first]));
  act(() => ytStore.set({ playing: true, duration: 180, elapsed: 1 }));
  const before = renders;
  act(() => ytStore.set({ elapsed: 2 }));
  expect(result.current.progress.getSnapshot()).toBe(2);
  expect(renders).toBe(before);
});

it("repeat restarts the same embedded link without requiring an iframe remount", async () => {
  const { result, command } = setup();
  await act(async () => result.current.play(first, [first, second]));
  act(() => result.current.setRepeat(true));
  await act(async () => ytStore.ended());
  expect(result.current.current?.id).toBe(first.id);
  expect(command).toHaveBeenCalledWith("seekTo", [0, 1]);
  expect(command).toHaveBeenLastCalledWith("playVideo", []);
});

it("sleep at the end pauses a link without advancing the queue", async () => {
  const { result, command } = setup();
  await act(async () => result.current.play(first, [first, second]));
  act(() => result.current.setSleepEnd(true));
  await act(async () => ytStore.ended());
  expect(result.current.current?.id).toBe(first.id);
  expect(result.current.sleepEnd).toBe(false);
  expect(command).toHaveBeenLastCalledWith("pauseVideo", []);
});

it("the timed sleep control pauses the embedded video", async () => {
  const { result, command } = setup();
  await act(async () => result.current.play(first, [first, second]));
  vi.useFakeTimers();
  act(() => result.current.setSleepAt(Date.now() + 1000));
  act(() => vi.advanceTimersByTime(1000));
  expect(command).toHaveBeenLastCalledWith("pauseVideo", []);
  expect(result.current.sleepAt).toBeNull();
});

it("Bluetooth/browser media exposes track skips and forwards play/pause to the video", async () => {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();
  vi.stubGlobal("navigator", { mediaSession: {
    setActionHandler: (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => handlers.set(action, handler),
  } });
  const { result, command } = setup();
  await act(async () => result.current.play(first, [first, second]));
  expect(handlers.get("seekbackward")).toBeNull();
  expect(handlers.get("seekforward")).toBeNull();
  await act(async () => handlers.get("nexttrack")?.({ action: "nexttrack" }));
  expect(result.current.current?.id).toBe(second.id);
  await act(async () => handlers.get("previoustrack")?.({ action: "previoustrack" }));
  expect(result.current.current?.id).toBe(first.id);
  act(() => handlers.get("pause")?.({ action: "pause" }));
  expect(command).toHaveBeenLastCalledWith("pauseVideo", []);
  act(() => handlers.get("play")?.({ action: "play" }));
  expect(command).toHaveBeenLastCalledWith("playVideo", []);
});