import { afterEach, expect, it, vi } from "vitest";
import { deviceLibrary } from "./device-library";
import { createDevicePlaybackCache } from "./device-playback";

afterEach(() => vi.restoreAllMocks());
it("opens only requested device files, retains at most three URLs and releases them on exit", async () => {
  const read = vi.spyOn(deviceLibrary, "loadFile").mockResolvedValue({ file: new Blob(["song"]), name: "song.mp3" });
  let n = 0;
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => `blob:${++n}`) });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const cache = createDevicePlaybackCache();
  expect(read).not.toHaveBeenCalled();
  const track = (id: string) => ({ id, album_id: "a", title: id, artist: "", duration: 3, local: true });
  for (const id of ["1", "2", "3", "4"]) await cache.source(track(id));
  expect(read).toHaveBeenCalledTimes(4);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
  expect(await cache.source(track("4"))).toBe("blob:4");
  expect(read).toHaveBeenCalledTimes(4);
  cache.clear();
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(4);
});

it("does not create a URL if the file resolves after cleanup", async () => {
  let resolve: ((value: { file: Blob; name: string }) => void) | undefined;
  vi.spyOn(deviceLibrary, "loadFile").mockImplementation(() => new Promise((done) => { resolve = done; }));
  const create = vi.fn();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
  const cache = createDevicePlaybackCache();
  const pending = cache.source({ id: "t", album_id: "a", title: "t", artist: "", duration: 1, local: true });
  cache.clear();
  resolve?.({ file: new Blob(["song"]), name: "t.mp3" });
  expect(await pending).toBeUndefined();
  expect(create).not.toHaveBeenCalled();
});