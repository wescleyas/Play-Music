import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMusicPlayer } from "./use-music-player";
import { ytStore } from "@/lib/youtube-control";

it("retries a failed song from its last position without losing the queue", async () => {
  const play = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(undefined);
  let element: { currentTime: number } | undefined;
  vi.stubGlobal("Audio", class {
    volume = 0;
    currentTime = 0;
    src = "";
    play = play;
    getAttribute = () => this.src;
    pause = vi.fn();
    load = vi.fn();
    removeAttribute = vi.fn();
    constructor() { element = this; }
  });
  const { result } = renderHook(useMusicPlayer);
  const track = { id: "retry", album_id: "album", title: "Retry", artist: "", duration: 90, local: true, local_url: "blob:retry" };
  await act(async () => { await result.current.play(track, [track]); });
  expect(result.current.error).toBeTruthy();
  act(() => result.current.seek(24));
  await act(async () => { result.current.retry(); });
  expect(play).toHaveBeenCalledTimes(2);
  expect(element?.currentTime).toBe(24);
  expect(result.current.error).toBeNull();
  expect(result.current.queue.map((row) => row.id)).toEqual(["retry"]);
});

it("reflects audio buffering until playback resumes", () => {
  let element: { onwaiting: (() => void) | null; onplaying: (() => void) | null } | undefined;
  vi.stubGlobal("Audio", class {
    volume = 0;
    onwaiting: (() => void) | null = null;
    onplaying: (() => void) | null = null;
    pause = vi.fn();
    load = vi.fn();
    removeAttribute = vi.fn();
    constructor() { element = this; }
  });
  const { result } = renderHook(useMusicPlayer);
  act(() => element?.onwaiting?.());
  expect(result.current.loading).toBe(true);
  act(() => element?.onplaying?.());
  expect(result.current.loading).toBe(false);
});

afterEach(() => {
  ytStore.register(null);
  act(() => ytStore.set({ playing: false, elapsed: 0, duration: 0 }));
  vi.unstubAllGlobals();
});

it.each([false, true])("advances real audio queues when ended fires (document hidden: %s)", async (hidden) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  let element: { src: string; ended: boolean; onended?: () => void; onpause?: () => void } | undefined;
  vi.stubGlobal("Audio", class {
    volume = 0;
    src = "";
    ended = false;
    currentTime = 0;
    play = vi.fn().mockResolvedValue(undefined);
    pause = vi.fn();
    load = vi.fn();
    removeAttribute = vi.fn();
    constructor() { if (!element) element = this; }
  });
  const { result, unmount } = renderHook(useMusicPlayer);
  const tracks = [
    { id: "one", album_id: "album", title: "One", artist: "", duration: 1, local: true, local_url: "blob:one" },
    { id: "two", album_id: "album", title: "Two", artist: "", duration: 1, local: true, local_url: "blob:two" },
  ];
  const first = tracks[0];
  if (!first) throw new Error("Missing first track");
  await act(async () => { await result.current.play(first, tracks); });
  await act(async () => {
    if (!element) throw new Error("Missing audio");
    element.ended = true;
    element.onpause?.();
    element.onended?.();
  });
  expect(result.current.current?.id).toBe("two");
  expect(element?.src).toBe("blob:two");
  unmount();
  vi.restoreAllMocks();
});

it("advances a direct HTTPS audio link after it ends", async () => {
  let ended: (() => void) | undefined;
  vi.stubGlobal("Audio", class {
    volume = 0; src = ""; currentTime = 0;
    set onended(handler: (() => void) | null) { ended = handler ?? undefined; }
    play = vi.fn().mockResolvedValue(undefined); pause = vi.fn(); load = vi.fn(); removeAttribute = vi.fn();
  });
  const { result } = renderHook(useMusicPlayer);
  const first = { id: "first", album_id: "links", title: "First", artist: "", duration: 1, external_url: "https://example.com/first.mp3" };
  const next = { ...first, id: "next", external_url: "https://example.com/next.mp3" };
  await act(async () => { await result.current.play(first, [first, next]); });
  await act(async () => ended?.());
  expect(result.current.current?.id).toBe("next");
});

it("repeats the current audio instead of advancing when repeat is enabled", async () => {
  let audio: { currentTime: number; onended?: () => void } | undefined;
  vi.stubGlobal("Audio", class {
    volume = 0; currentTime = 0; src = "";
    play = vi.fn().mockResolvedValue(undefined); pause = vi.fn(); load = vi.fn(); removeAttribute = vi.fn();
    constructor() { if (!audio) audio = this; }
  });
  const { result } = renderHook(useMusicPlayer);
  const first = { id: "first", album_id: "album", title: "First", artist: "", duration: 1, local: true, local_url: "blob:first" };
  await act(async () => { await result.current.play(first, [first, { ...first, id: "second" }]); });
  act(() => result.current.setRepeat(true));
  await act(async () => {
    if (!audio) throw new Error("Missing audio");
    audio.currentTime = 1;
    audio.onended?.();
  });
  expect(result.current.current?.id).toBe("first");
  expect(audio?.currentTime).toBe(0);
});

it("advances the official YouTube queue when the player reports completion", async () => {
  vi.stubGlobal("Audio", class { volume = 0; getAttribute = () => null; pause = vi.fn(); load = vi.fn(); removeAttribute = vi.fn(); });
  const { ytStore } = await import("@/lib/youtube-control");
  const { result } = renderHook(useMusicPlayer);
  const first = { id: "first", album_id: "links", title: "First", artist: "", duration: 1, external_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" };
  const next = { ...first, id: "next", external_url: "https://www.youtube.com/watch?v=9bZkp7q19f0" };
  await act(async () => { await result.current.play(first, [first, next]); });
  await act(async () => ytStore.ended());
  expect(result.current.current?.id).toBe("next");
});

it("disconnects and closes the balanced audio graph when leaving the player", () => {
  vi.stubGlobal("Audio", class { volume = 0; pause = vi.fn(); load = vi.fn(); removeAttribute = vi.fn(); });
  const disconnect = vi.fn();
  const close = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("AudioContext", class {
    destination = {};
    createMediaElementSource = () => ({ connect: vi.fn(), disconnect });
    createDynamicsCompressor = () => ({ connect: vi.fn(), disconnect, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} });
    createGain = () => ({ connect: vi.fn(), disconnect, gain: {} });
    resume = vi.fn().mockResolvedValue(undefined);
    close = close;
  });
  const hook = renderHook(useMusicPlayer);
  act(() => hook.result.current.setBalanced(true));
  disconnect.mockClear();
  hook.unmount();
  expect(disconnect).toHaveBeenCalledTimes(3);
  expect(close).toHaveBeenCalledTimes(1);
});

it("updates a playing link's title without restarting and stops when its URL changes", async () => {
  const pause = vi.fn();
  vi.stubGlobal(
    "Audio",
    class {
      volume = 0;
      src = "";
      pause = pause;
      play = vi.fn().mockResolvedValue(undefined);
      load = vi.fn();
      removeAttribute = vi.fn();
    },
  );
  const { result } = renderHook(useMusicPlayer);
  const track = {
    id: "external",
    album_id: "links",
    title: "Antigo",
    artist: "",
    duration: 0,
    external_url: "https://example.com/old.mp3",
  };
  await act(async () => {
    await result.current.play(track, [track]);
  });
  const before = pause.mock.calls.length;
  act(() => result.current.editLink(track.id, { title: "Novo", external_url: track.external_url }));
  expect(result.current.current?.title).toBe("Novo");
  expect(pause.mock.calls.length).toBe(before);
  act(() =>
    result.current.editLink(track.id, {
      title: "Novo",
      external_url: "https://example.com/new.mp3",
      duration: 0,
    }),
  );
  expect(result.current.current).toBeNull();
  expect(pause.mock.calls.length).toBe(before + 1);
});

it("closing playback stops audio and clears the current track and queue", async () => {
  const pause = vi.fn();
  vi.stubGlobal(
    "Audio",
    class {
      volume = 0;
      src = "";
      pause = pause;
      play = vi.fn().mockResolvedValue(undefined);
      load = vi.fn();
      removeAttribute = vi.fn();
    },
  );
  const { result } = renderHook(useMusicPlayer);
  const track = {
    id: "local",
    album_id: "album",
    title: "Rock",
    artist: "",
    duration: 4,
    local: true,
    local_url: "blob:local",
  };
  await act(async () => {
    await result.current.play(track, [track]);
  });
  expect(result.current.current?.id).toBe("local");
  expect(result.current.queue).toHaveLength(1);
  const callsBefore = pause.mock.calls.length;
  act(() => result.current.stop());
  expect(pause.mock.calls.length).toBe(callsBefore + 1);
  expect(result.current.current).toBeNull();
  expect(result.current.queue).toEqual([]);
  expect(result.current.playing).toBe(false);
});

it("audio progress changes do not rerender the workspace player hook", () => {
  let element: { currentTime: number; ontimeupdate?: () => void } | undefined;
  vi.stubGlobal(
    "Audio",
    class {
      volume = 0;
      currentTime = 0;
      ontimeupdate?: () => void;
      pause = vi.fn();
      load = vi.fn();
      removeAttribute = vi.fn();
      constructor() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias -- the test captures the created audio element
        element = this;
      }
    },
  );
  let renders = 0;
  const { result } = renderHook(() => {
    renders++;
    return useMusicPlayer();
  });
  const before = renders;
  act(() => {
    if (!element) throw new Error("Audio missing");
    element.currentTime = 1.5;
    element.ontimeupdate?.();
  });
  expect(renders).toBe(before);
  expect(result.current.progress.getSnapshot()).toBe(1.5);
  act(() => result.current.seek(2.3));
  expect(result.current.progress.getSnapshot()).toBe(2.3);
});

import { fadeLevel } from "./use-music-player";
import { describe as d2, it as i2, expect as e2 } from "vitest";
d2("fadeLevel", () => {
  i2("fades in over 2s and out over the last 3s", () => {
    e2(fadeLevel(1, 200)).toBe(0.5);
    e2(fadeLevel(100, 200)).toBe(1);
    e2(fadeLevel(198.5, 200)).toBe(0.5);
  });
});

import { friendlyError } from "./use-music-player";
describe("friendlyError", () => {
  it("translates Failed to fetch", () => {
    expect(friendlyError(new TypeError("Failed to fetch"))).toBe(
      "Sem conexão com a internet. Verifique sua rede e tente novamente.",
    );
  });
  it("keeps other messages", () => {
    expect(friendlyError(new Error("Arquivo indisponível."))).toBe("Arquivo indisponível.");
  });
});
