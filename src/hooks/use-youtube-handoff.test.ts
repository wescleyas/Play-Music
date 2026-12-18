import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useYoutubeHandoff } from "./use-youtube-handoff";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
});
afterEach(() => vi.restoreAllMocks());

it("receives a share into a draft and removes only the sharing query parameters", () => {
  const params = new URLSearchParams({ share_title: "Álbum", share_url: "https://youtu.be/dQw4w9WgXcQ", keep: "yes" });
  window.history.replaceState({}, "", `/?${params}`);
  const receive = vi.fn();
  renderHook(() => useYoutubeHandoff(receive));
  expect(receive).toHaveBeenCalledWith({ title: "Álbum", url: "https://youtu.be/dQw4w9WgXcQ" });
  expect(window.location.search).toBe("?keep=yes");
});

it("reads the copied link only after leaving an explicitly opened YouTube result", async () => {
  const readText = vi.fn().mockResolvedValue("https://music.youtube.com/watch?v=dQw4w9WgXcQ");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText } });
  const receive = vi.fn();
  const { result, unmount } = renderHook(() => useYoutubeHandoff(receive));
  act(() => window.dispatchEvent(new Event("focus")));
  expect(readText).not.toHaveBeenCalled();
  act(() => {
    result.current("Artista - Álbum");
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
  });
  await waitFor(() => expect(receive).toHaveBeenLastCalledWith({ title: "Artista - Álbum", url: "https://music.youtube.com/watch?v=dQw4w9WgXcQ" }));
  act(() => window.dispatchEvent(new Event("focus")));
  expect(readText).toHaveBeenCalledTimes(1);
  unmount();
});

it("keeps manual paste available when the browser refuses clipboard permission", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText: vi.fn().mockRejectedValue(new Error("denied")) } });
  const receive = vi.fn();
  const { result } = renderHook(() => useYoutubeHandoff(receive));
  act(() => {
    result.current("Artista - Álbum");
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
  });
  await waitFor(() => expect(receive).toHaveBeenCalledWith({ title: "Artista - Álbum", url: "" }));
});

it("does not receive unrelated shared addresses", () => {
  window.history.replaceState({}, "", "/?share_text=https://evil.test/?list=PLabcdefghijk");
  const receive = vi.fn();
  renderHook(() => useYoutubeHandoff(receive));
  expect(receive).not.toHaveBeenCalled();
});