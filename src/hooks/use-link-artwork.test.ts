import "fake-indexeddb/auto";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useLinkArtwork } from "./use-link-artwork";
import type { MusicTrack } from "@/lib/music";
const lookup = vi.hoisted(() => vi.fn().mockResolvedValue(null));
vi.mock("@/lib/link-artwork.functions", () => ({ getLinkArtwork: lookup }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
const cloud = vi.hoisted(() => new Map<string, Blob>());
vi.mock("@/lib/music-cloud", () => ({ MUSIC_BUCKET: "music" }));
const rows = vi.hoisted(() => new Map<string, string>());
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  storage: { from: () => ({
    upload: async (path: string, file: Blob) => { cloud.set(path, file); return { error: null }; },
    download: async (path: string) => ({ data: cloud.get(path) ?? null }),
    remove: async () => ({ error: null }),
  }) },
  from: () => ({ update: (patch: { cover_path: string }) => ({ eq: (_c: string, id: string) => ({
    eq: async () => { rows.set(id, patch.cover_path); return { error: null }; },
  }) }) }),
} }));

afterEach(() => vi.unstubAllGlobals());
const track: MusicTrack = { id: "link-one", album_id: "links", title: "First", artist: "Link externo", duration: 0, external_url: "https://youtu.be/dQw4w9WgXcQ", local: true };
function mockUrls() {
  let n = 0;
  vi.stubGlobal("URL", { createObjectURL: () => `blob:cover-${++n}`, revokeObjectURL: vi.fn() });
}
it("saves one link cover independently and restores its bytes after reopening", async () => {
  mockUrls();
  const second = { ...track, id: "link-two" };
  const tracks = [track, second];
  const first = renderHook(() => useLinkArtwork(tracks, undefined));
  await act(async () => { await first.result.current.save(track, new File(["cover"], "cover.png", { type: "image/png" })); });
  expect(first.result.current.cover(track)).toMatch(/^blob:cover-/);
  expect(first.result.current.cover(second)).toBeUndefined();
  first.unmount();
  const reopened = renderHook(() => useLinkArtwork(tracks, undefined));
  await waitFor(() => expect(reopened.result.current.cover(track)).toMatch(/^blob:cover-/));
  expect(reopened.result.current.cover(second)).toBeUndefined();
  reopened.unmount();
});
it("never displays a cloud link's saved cover under another owner", async () => {
  mockUrls();
  const cloud = { ...track, id: "private-link", local: false };
  const tracks = [cloud];
  const hook = renderHook(({ owner }) => useLinkArtwork(tracks, owner), { initialProps: { owner: "owner-a" } });
  await act(async () => { await hook.result.current.save(cloud, new File(["private"], "cover.png", { type: "image/png" })); });
  expect(hook.result.current.cover(cloud)).toBeDefined();
  hook.rerender({ owner: "owner-b" });
  await waitFor(() => expect(hook.result.current.cover(cloud)).toBeUndefined());
  hook.unmount();
});
it("automatically saves the linked image and restores it after reopening", async () => {
  mockUrls();
  const auto = { ...track, id: "automatic-link" };
  lookup.mockResolvedValueOnce({ base64: btoa("official-image"), type: "image/jpeg" });
  const hook = renderHook(() => useLinkArtwork([auto], undefined));
  await act(async () => { await hook.result.current.automatic(auto); });
  expect(lookup).toHaveBeenCalledWith({ data: { url: auto.external_url, title: "First" } });
  expect(hook.result.current.cover(auto)).toBeDefined();
  hook.unmount();
  const reopened = renderHook(() => useLinkArtwork([auto], undefined));
  await waitFor(() => expect(reopened.result.current.cover(auto)).toBeDefined());
  reopened.unmount();
});
it("does not overwrite a manual choice made while automatic lookup is pending", async () => {
  mockUrls();
  const auto = { ...track, id: "manual-during-lookup" };
  let finish: ((image: { base64: string; type: string }) => void) | undefined;
  lookup.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const hook = renderHook(() => useLinkArtwork([auto], undefined));
  const pending = hook.result.current.automatic(auto);
  await waitFor(() => expect(finish).toBeDefined());
  await act(async () => { await hook.result.current.save(auto, new File(["manual"], "manual.png", { type: "image/png" })); });
  const chosen = hook.result.current.cover(auto);
  await act(async () => { finish?.({ base64: btoa("automatic"), type: "image/jpeg" }); await pending; });
  expect(hook.result.current.cover(auto)).toBe(chosen);
  hook.unmount();
});
it("replaces one link's cover without changing another link in the same album", async () => {
  mockUrls();
  const first = { ...track, id: "independent-first" };
  const second = { ...track, id: "independent-second" };
  const tracks = [first, second];
  const hook = renderHook(() => useLinkArtwork(tracks, undefined));
  await act(async () => {
    await hook.result.current.save(first, new File(["first"], "a.png", { type: "image/png" }));
    await hook.result.current.save(second, new File(["second"], "b.png", { type: "image/png" }));
  });
  const unchanged = hook.result.current.cover(second);
  const previous = hook.result.current.cover(first);
  await act(async () => { await hook.result.current.save(first, new File(["new"], "c.png", { type: "image/png" })); });
  expect(hook.result.current.cover(first)).not.toBe(previous);
  expect(hook.result.current.cover(second)).toBe(unchanged);
  hook.unmount();
  const reopened = renderHook(() => useLinkArtwork(tracks, undefined));
  await waitFor(() => expect(reopened.result.current.cover(first)).toBeDefined());
  expect(reopened.result.current.cover(second)).toBeDefined();
  expect(reopened.result.current.cover(first)).not.toBe(reopened.result.current.cover(second));
  reopened.unmount();
});
it("shows a cloud link cover saved on another device for the same account", async () => {
  mockUrls();
  const cloudTrack = { ...track, id: "cloud-link", local: false };
  const phone = renderHook(() => useLinkArtwork([cloudTrack], "owner-1"));
  await act(async () => { await phone.result.current.save(cloudTrack, new File(["cover"], "c.png", { type: "image/png" })); });
  const saved = { ...cloudTrack, cover_path: rows.get("cloud-link")! };
  expect(cloud.has(saved.cover_path)).toBe(true);
  phone.unmount();
  indexedDB.deleteDatabase("songbird-device-library");
  const computer = renderHook(() => useLinkArtwork([saved], "owner-1"));
  await waitFor(() => expect(computer.result.current.cover(saved)).toMatch(/^blob:cover-/));
});

it("shows a cover changed on one device on another device that already cached the old one", async () => {
  mockUrls();
  const link = { ...track, id: "changed-link", local: false };
  const phone = renderHook(() => useLinkArtwork([link], "owner"));
  await act(async () => { await phone.result.current.save(link, new File(["old"], "a.png", { type: "image/png" })); });
  const oldPath = rows.get(link.id)!;
  phone.unmount();
  const computer = renderHook(({ t }) => useLinkArtwork([t], "owner"), { initialProps: { t: { ...link, cover_path: oldPath } } });
  await waitFor(() => expect(computer.result.current.cover({ ...link, cover_path: oldPath })).toBeDefined());
  const again = renderHook(() => useLinkArtwork([{ ...link, cover_path: oldPath }], "owner"));
  await new Promise((r) => setTimeout(r, 2));
  await act(async () => { await again.result.current.save({ ...link, cover_path: oldPath }, new File(["new"], "b.png", { type: "image/png" })); });
  const newPath = rows.get(link.id)!;
  expect(newPath).not.toBe(oldPath);
  computer.rerender({ t: { ...link, cover_path: newPath } });
  const changed = { ...link, cover_path: newPath };
  await waitFor(() => expect(computer.result.current.cover(changed)).toBeDefined());
  expect((cloud.get(newPath) as File | undefined)?.name).toBe("b.png");
  computer.unmount(); again.unmount();
});
