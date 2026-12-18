import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMusicPlayer } from "./use-music-player";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://audio.example/${path}` }, error: null }) }) } } }));
vi.mock("@/lib/device-library", () => ({ deviceLibrary: { loadFile: async () => ({ file: new Blob(["audio"], { type: "audio/mpeg" }), name: "song.mp3" }) } }));

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it.each(["cloud", "stored-offline"])("advances %s songs while the document is hidden", async (source) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  vi.stubGlobal("URL", { createObjectURL: () => "blob:stored", revokeObjectURL: vi.fn() });
  let audio: { onended?: () => void; src: string } | undefined;
  vi.stubGlobal("Audio", class {
    volume = 0; currentTime = 0; src = "";
    play = vi.fn().mockResolvedValue(undefined); pause = vi.fn(); load = vi.fn(); removeAttribute = vi.fn();
    constructor() { if (!audio) audio = this; }
  });
  const { result } = renderHook(useMusicPlayer);
  const first = { id: "first", album_id: "a", title: "First", artist: "", duration: 1, ...(source === "cloud" ? { storage_path: "first.mp3" } : { local: true, device_id: "stored-first" }) };
  const second = { ...first, id: "second", ...(source === "cloud" ? { storage_path: "second.mp3" } : { device_id: "stored-second" }) };
  await act(async () => { await result.current.play(first, [first, second]); });
  await act(async () => audio?.onended?.());
  expect(result.current.current?.id).toBe("second");
  expect(audio?.src).toBe(source === "cloud" ? "https://audio.example/second.mp3" : "blob:stored");
});