import { afterEach, expect, it, vi } from "vitest";
import { nativeMediaUpdate } from "./native-media";

const session = vi.hoisted(() => ({
  setMetadata: vi.fn(), setPlaybackState: vi.fn(), setActionHandler: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@jofr/capacitor-media-session", () => ({ MediaSession: session }));
afterEach(() => vi.clearAllMocks());

it("advertises previous/next tracks and disables ten-second seeking in native media controls", async () => {
  const step = vi.fn();
  await nativeMediaUpdate({ title: "Música", artist: "Artista", album: "Álbum" }, {
    toggle: vi.fn(), play: vi.fn(), pause: vi.fn(), step, seek: vi.fn(),
  });
  expect(session.setActionHandler).toHaveBeenCalledWith({ action: "seekbackward" }, null);
  expect(session.setActionHandler).toHaveBeenCalledWith({ action: "seekforward" }, null);
  const previous = session.setActionHandler.mock.calls.find(([option]) => option.action === "previoustrack")?.[1];
  const next = session.setActionHandler.mock.calls.find(([option]) => option.action === "nexttrack")?.[1];
  if (typeof previous !== "function" || typeof next !== "function") throw new Error("Missing track controls");
  previous(); next();
  expect(step.mock.calls).toEqual([[-1], [1]]);
});