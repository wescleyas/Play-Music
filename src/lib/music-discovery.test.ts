import { afterEach, expect, it, vi } from "vitest";
import { readDeezerTracks, readDiscoveryAlbums } from "./music-discovery.server";
afterEach(() => vi.unstubAllGlobals());
it("reads later Deezer track pages instead of silently stopping at 100", async () => {
  const request = vi.fn(async (url: URL) => {
    const offset = Number(url.searchParams.get("index"));
    return new Response(JSON.stringify({ data: offset ? [{ id: 101, title: "Last", duration: 3 }] : Array.from({ length: 100 }, (_, i) => ({ id: i, title: String(i), duration: 3 })), ...(offset ? {} : { next: "https://api.deezer.com/album/912345/tracks?index=100" }) }), { status: 200 });
  });
  vi.stubGlobal("fetch", request);
  const rows = await readDeezerTracks("912345");
  expect(rows).toHaveLength(101);
  expect(rows[100]?.title).toBe("Last");
  expect(request).toHaveBeenCalledTimes(2);
});
it("marks a bounded MusicBrainz read as limited instead of claiming complete coverage", async () => {
  const request = vi.fn(async () => new Response(JSON.stringify({ "release-group-count": 600, "release-groups": Array.from({ length: 100 }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, title: String(i), "first-release-date": "2026-01-01" })) }), { status: 200 }));
  vi.stubGlobal("fetch", request);
  const result = await readDiscoveryAlbums("musicbrainz", "11111111-1111-4111-8111-111111111111");
  expect(result.limited).toBe(true);
  expect(request).toHaveBeenCalledTimes(5);
});