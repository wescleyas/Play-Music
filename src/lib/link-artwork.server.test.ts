import { afterEach, expect, it, vi } from "vitest";
import { resolveLinkArtwork } from "./link-artwork.server";
const catalog = vi.hoisted(() => ({ search: vi.fn(), find: vi.fn() }));
vi.mock("./album-artwork.server", () => ({ searchAlbumCovers: catalog.search, findAlbumArtwork: catalog.find }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it("uses the official thumbnail belonging to the saved YouTube video", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ thumbnail_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" }))
    .mockResolvedValueOnce(new Response("official", { headers: { "content-type": "image/jpeg" } }));
  vi.stubGlobal("fetch", fetcher);
  expect(await resolveLinkArtwork("https://music.youtube.com/watch?v=dQw4w9WgXcQ", "My title"))
    .toEqual({ base64: btoa("official"), type: "image/jpeg" });
  expect(fetcher.mock.calls[0]?.[0]).toContain(encodeURIComponent("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
  expect(catalog.search).not.toHaveBeenCalled();
});
it("matches a direct-audio title without requesting its audio URL", async () => {
  catalog.search.mockResolvedValueOnce([{ album: "Samyra Show", artist: "Samyra Show", url: "https://e-cdns-images.dzcdn.net/images/cover/test.jpg" }]);
  const fetcher = vi.fn().mockResolvedValueOnce(new Response("cover", { headers: { "content-type": "image/jpeg" } }));
  vi.stubGlobal("fetch", fetcher);
  expect(await resolveLinkArtwork("https://example.com/audio.mp3", "Samyra Show")).toEqual({ base64: btoa("cover"), type: "image/jpeg" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://e-cdns-images.dzcdn.net/images/cover/test.jpg");
});
it("rejects unrelated URLs and untrusted metadata image hosts", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ thumbnail_url: "http://127.0.0.1/private" }));
  vi.stubGlobal("fetch", fetcher);
  expect(await resolveLinkArtwork("https://evil.test/?v=dQw4w9WgXcQ", "Title")).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  expect(await resolveLinkArtwork("https://youtu.be/dQw4w9WgXcQ", "Title")).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
});