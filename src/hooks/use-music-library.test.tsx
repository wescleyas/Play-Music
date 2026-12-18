import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useMusicLibrary } from "./use-music-library";
import { deviceLibrary } from "@/lib/device-library";

const mocks = vi.hoisted(() => ({
  updates: [] as { table: string; rows: unknown; filters: [string, unknown][] }[],
  user: { id: "owner" } as { id: string } | null,
  reads: [] as string[],
  inserts: [] as { table: string; rows: unknown }[],
  uploads: vi.fn().mockResolvedValue({ error: null }),
  saveArtwork: vi.fn().mockResolvedValue(undefined),
  saveMeta: vi.fn().mockResolvedValue(undefined),
  downloads: vi.fn().mockResolvedValue({ data: new Blob(["mp3"]), error: null }),
  saveDownloadBatch: vi.fn().mockResolvedValue(undefined),
  rows: {
    collections: [{ id: "a", name: "Album", kind: "album" }],
    tracks: [],
    playlist_tracks: [],
  } as Record<string, unknown[]>,
}));
vi.mock("@/components/music-session", () => ({
  useMusicSession: () => ({ user: mocks.user, ready: true }),
}));
vi.mock("music-metadata", () => ({
  parseBlob: vi.fn().mockResolvedValue({ common: {}, format: {} }),
}));
vi.mock("@/lib/device-library", async (original) => {
  const actual = await original<typeof import("@/lib/device-library")>();
  return {
    ...actual,
    deviceLibrary: {
      ...actual.deviceLibrary,
      loadMeta: vi.fn().mockResolvedValue(null),
      fileIds: vi.fn().mockResolvedValue([]),
      loadArtwork: vi.fn().mockResolvedValue(undefined),
      saveArtwork: mocks.saveArtwork,
      saveMeta: mocks.saveMeta,
      saveDownloadBatch: mocks.saveDownloadBatch,
    },
  };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
    removeChannel: async () => undefined,
    from: (table: string) => {
      let mutation = false;
      const filters: [string, unknown][] = [];
      const builder = {
        select: () => builder,
        order: () => builder,
        range: () => builder,
        abortSignal: () => builder,
        eq: (key: string, value: unknown) => {
          filters.push([key, value]);
          return builder;
        },
        update: (rows: unknown) => {
          mutation = true;
          mocks.updates.push({ table, rows, filters });
          return builder;
        },
        insert: (rows: unknown) => {
          mutation = true;
          mocks.inserts.push({ table, rows });
          return builder;
        },
        upsert: (rows: unknown) => {
          mutation = true;
          mocks.inserts.push({ table, rows });
          return builder;
        },
        delete: () => {
          mutation = true;
          return builder;
        },
        single: () => Promise.resolve({ data: { id: "a" }, error: null }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        then: (resolve: (value: unknown) => unknown) => {
          if (!mutation) mocks.reads.push(table);
          return new Promise((done) =>
            setTimeout(() => done({ data: mocks.rows[table], error: null }), 10),
          ).then(resolve);
        },
      };
      return builder;
    },
    storage: {
      from: () => ({
        upload: mocks.uploads,
        download: mocks.downloads,
        remove: vi.fn().mockResolvedValue({ error: null }),
      }),
    },
  },
}));
afterEach(() => {
  mocks.updates.length = 0;
  mocks.user = { id: "owner" };
  mocks.reads.length = 0;
  mocks.inserts.length = 0;
  mocks.uploads.mockReset().mockResolvedValue({ error: null });
  mocks.saveArtwork.mockClear();
  mocks.saveMeta.mockReset().mockResolvedValue(undefined);
  mocks.downloads.mockReset().mockResolvedValue({ data: new Blob(["mp3"]), error: null });
  mocks.saveDownloadBatch.mockReset().mockResolvedValue(undefined);
  mocks.rows["collections"] = [{ id: "a", name: "Album", kind: "album" }];
  mocks.rows["tracks"] = [];
  vi.restoreAllMocks();
});
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

it("saves a cloud link title and URL in one owner-scoped update", async () => {
  const { wrapper } = setup();
  const track = {
    id: "external-cloud",
    album_id: "a",
    title: "Antigo",
    artist: "",
    duration: 10,
    external_url: "https://example.com/old.mp3",
  };
  mocks.rows["tracks"] = [track];
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.renameLink(track, "Novo", "https://example.com/new.mp3");
  });
  expect(mocks.updates).toEqual([
    {
      table: "tracks",
      rows: { title: "Novo", external_url: "https://example.com/new.mp3", duration: 0 },
      filters: [
        ["id", "external-cloud"],
        ["user_id", "owner"],
      ],
    },
  ]);
  await waitFor(() =>
    expect(hook.result.current.tracks.find((row) => row.id === track.id)?.external_url).toBe(
      "https://example.com/new.mp3",
    ),
  );
});
it("rejects an invalid link URL without writing to the cloud", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await expect(
    hook.result.current.renameLink(
      {
        id: "link",
        album_id: "a",
        title: "Old",
        artist: "",
        duration: 0,
        external_url: "https://example.com/old.mp3",
      },
      "New",
      "javascript:alert(1)",
    ),
  ).rejects.toThrow();
  expect(mocks.updates).toEqual([]);
});

it("persists local link edits before confirming them without cloud writes", async () => {
  mocks.user = null;
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.addLink("Old", "https://example.com/old.mp3");
  });
  const track = hook.result.current.tracks[0];
  if (!track) throw new Error("Expected local link");
  await act(async () => {
    await hook.result.current.renameLink(track, "New", "https://example.com/new.mp3");
  });
  expect(mocks.saveMeta).toHaveBeenCalledWith(
    expect.objectContaining({
      tracks: [
        expect.objectContaining({
          id: track.id,
          title: "New",
          external_url: "https://example.com/new.mp3",
        }),
      ],
    }),
  );
  expect(hook.result.current.tracks[0]?.external_url).toBe("https://example.com/new.mp3");
  expect(mocks.updates).toEqual([]);
});

it("starts independent reads together and keeps merged arrays stable across renders", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(mocks.reads).toHaveLength(2));
  expect(mocks.reads).toEqual(["collections", "tracks"]);
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  const tracks = hook.result.current.tracks;
  const collections = hook.result.current.collections;
  hook.rerender();
  expect(hook.result.current.tracks).toBe(tracks);
  expect(hook.result.current.collections).toBe(collections);
});

it("preserves membership reads when a saved playlist still exists", async () => {
  mocks.rows["collections"] = [{ id: "p", name: "Saved", kind: "playlist" }];
  mocks.rows["playlist_tracks"] = [{ playlist_id: "p", track_id: "t" }];
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(mocks.reads).toEqual(["collections", "tracks", "playlist_tracks"]);
  expect(hook.result.current.entries).toEqual([{ playlist_id: "p", track_id: "t" }]);
  mocks.rows["playlist_tracks"] = [];
});

it("hydrates saved device metadata without opening audio files or constructing audio URLs", async () => {
  mocks.user = null;
  vi.mocked(deviceLibrary.loadMeta).mockResolvedValueOnce({ collections: [{ id: "l", name: "Saved", kind: "album", local: true }], tracks: [{ id: "stored", album_id: "l", title: "Stored", artist: "", duration: 1, local: true, device_bytes: 100 }], entries: [] });
  vi.mocked(deviceLibrary.fileIds).mockResolvedValueOnce(["stored"]);
  const reads = vi.spyOn(deviceLibrary, "loadFiles");
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.tracks[0]?.id).toBe("stored");
  expect(hook.result.current.tracks[0]?.file).toBeUndefined();
  expect(hook.result.current.tracks[0]?.local_url).toBeUndefined();
  expect(reads).not.toHaveBeenCalled();
});

it("saves a chosen local cover without uploading it or changing music files", async () => {
  mocks.user = null;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(() => "blob:chosen"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "local.mp3")], undefined, "local");
  });
  const album = hook.result.current.collections[0];
  if (!album) throw new Error("Expected imported album");
  const file = new File(["image"], "cover.png", { type: "image/png" });
  await act(async () => {
    await hook.result.current.replaceAlbumCover(album.id, file);
  });
  expect(mocks.saveArtwork).toHaveBeenCalledWith(album.id, file);
  expect(mocks.uploads).not.toHaveBeenCalled();
  expect(hook.result.current.collections[0]?.cover_custom).toBe(true);
  expect(hook.result.current.tracks[0]?.cover).toBe("blob:chosen");
  expect(hook.result.current.tracks[0]?.file?.name).toBe("local.mp3");
});

it("saves cloud cover bytes under the signed-in owner and album", async () => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(() => "blob:cloud-cover"),
  });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  const file = new File(["image"], "cover.png", { type: "image/png" });
  await act(async () => {
    await hook.result.current.replaceAlbumCover("a", file);
  });
  const path = hook.result.current.collections[0]?.cover_path;
  expect(path).toMatch(/^owner\/a\/cover/);
  expect(mocks.uploads).toHaveBeenCalledWith(path, file, {
    contentType: "image/png",
    upsert: true,
  });
  expect(mocks.saveArtwork).toHaveBeenCalledWith("a", file);
});

it("updates a confirmed cloud rename without reading the entire library again", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.collections).toHaveLength(1));
  const reads = mocks.reads.length;
  await act(async () => {
    await hook.result.current.renameCollection(
      { id: "a", name: "Album", kind: "album" },
      "Renamed",
    );
  });
  await waitFor(() => expect(hook.result.current.collections[0]?.name).toBe("Renamed"));
  expect(mocks.reads).toHaveLength(reads);
});

it("patches confirmed song and album deletions without refetching the library", async () => {
  mocks.rows["tracks"] = ["one", "two"].map((id) => ({ id, album_id: "a", title: id, artist: "", duration: 1 }));
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.tracks).toHaveLength(2));
  const reads = mocks.reads.length;
  const track = hook.result.current.tracks[0];
  if (!track) throw new Error("Missing test track");
  await act(async () => { await hook.result.current.deleteTrack(track); });
  expect(hook.result.current.tracks.map((row) => row.id)).toEqual(["two"]);
  await act(async () => { await hook.result.current.deleteCollection("a"); });
  expect(hook.result.current.collections).toEqual([]);
  expect(hook.result.current.tracks).toEqual([]);
  expect(mocks.reads).toHaveLength(reads);
});

it("releases remaining device audio URLs when the workspace unmounts", async () => {
  mocks.user = null;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(() => "blob:owned"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "song.mp3")]);
  });
  expect(hook.result.current.tracks[0]?.local_url).toBe("blob:owned");
  hook.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:owned");
});

it("imports eight cloud files with two group writes and keeps working across rerenders", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  const reads = mocks.reads.length;
  let release: (() => void) | undefined;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.uploads.mockImplementationOnce(async () => {
    await blocked;
    return { error: null };
  });
  let importing: Promise<void> | undefined;
  act(() => {
    importing = hook.result.current.importFiles(
      Array.from({ length: 8 }, (_, i) => new File(["mp3"], `song-${i}.mp3`)),
      "a",
    );
  });
  await waitFor(() => expect(hook.result.current.busy).toContain("Importando"));
  expect(hook.result.current.importProgress?.total).toBe(8);
  expect(hook.result.current.importProgress?.saved).toBe(0);
  expect(hook.result.current.importProgress?.local).toBe(false);
  await waitFor(() => expect(hook.result.current.importProgress?.processed).toBeGreaterThan(0));
  hook.rerender();
  expect(hook.result.current.busy).toContain("Importando");
  await act(async () => {
    release?.();
    await importing;
  });
  expect(hook.result.current.tracks).toHaveLength(8);
  expect(mocks.uploads).toHaveBeenCalledTimes(8);
  expect(
    mocks.inserts
      .filter((entry) => entry.table === "tracks")
      .map((entry) => (entry.rows as unknown[]).length),
  ).toEqual([4, 4]);
  expect(mocks.reads).toHaveLength(reads);
  expect(hook.result.current.busy).toBe("");
  expect(hook.result.current.importProgress).toBeNull();
});

it("does not save uploaded tracks into a changed account", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  let release: (() => void) | undefined;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.uploads.mockImplementationOnce(async () => {
    await blocked;
    return { error: null };
  });
  let importing: Promise<void> | undefined;
  act(() => {
    importing = hook.result.current.importFiles([new File(["mp3"], "song.mp3")], "a");
  });
  await waitFor(() => expect(mocks.uploads).toHaveBeenCalledTimes(1));
  mocks.user = { id: "different-owner" };
  hook.rerender();
  await act(async () => {
    release?.();
    await importing;
  });
  expect(mocks.inserts.filter((entry) => entry.table === "tracks")).toEqual([]);
  expect(hook.result.current.tracks).toHaveLength(0);
  expect(hook.result.current.busy).toBe("");
});

it("reads local files while signed in without uploading or creating cloud records", async () => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(() => "blob:local"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "local.mp3")], "a", "local");
  });
  expect(mocks.uploads).not.toHaveBeenCalled();
  expect(mocks.inserts).toEqual([]);
  expect(hook.result.current.tracks[0]?.local).toBe(true);
  expect(hook.result.current.tracks[0]?.local_url).toBe("blob:local");
  expect(hook.result.current.tracks[0]?.album_id).not.toBe("a");
  expect(
    hook.result.current.collections.find((c) => c.id === hook.result.current.tracks[0]?.album_id)
      ?.local,
  ).toBe(true);
});

it("checks the cloud before saving 25 local songs in small confirmed groups", async () => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:local"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles(
      Array.from({ length: 25 }, (_, i) => new File(["mp3"], `local-${i}.mp3`)),
      undefined,
      "local",
    );
  });
  const album = hook.result.current.collections.find((c) => c.local);
  if (!album) throw new Error("Expected local album");
  const reads = mocks.reads.length;
  await act(async () => {
    await hook.result.current.syncLocal({ albumId: album.id });
  });
  expect(mocks.uploads).toHaveBeenCalledTimes(25);
  expect(
    mocks.inserts
      .filter((entry) => entry.table === "tracks")
      .map((entry) => (entry.rows as unknown[]).length),
  ).toEqual([4, 4, 4, 4, 4, 4, 1]);
  expect(hook.result.current.tracks).toHaveLength(25);
  expect(
    hook.result.current.tracks.every(
      (track) => !track.local && track.storage_path?.startsWith("owner/"),
    ),
  ).toBe(true);
  expect(mocks.reads).toHaveLength(reads + 2);
  expect(hook.result.current.importProgress).toBeNull();
});

it("automatically retries the missing cloud song without duplicating confirmed songs", async () => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:local"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles(
      Array.from({ length: 25 }, (_, i) => new File(["mp3"], `local-${i}.mp3`)),
      undefined,
      "local",
    );
  });
  const album = hook.result.current.collections.find((c) => c.local);
  if (!album) throw new Error("Expected local album");
  let failed = false;
  mocks.uploads.mockImplementation(async (_path: string, file: File) => {
    if (file.name === "local-24.mp3" && !failed) {
      failed = true;
      return { error: new Error("Connection lost") };
    }
    return { error: null };
  });
  await act(async () => {
    await hook.result.current.syncLocal({ albumId: album.id });
  });
  expect(mocks.uploads).toHaveBeenCalledTimes(26);
  expect(hook.result.current.tracks).toHaveLength(25);
  expect(new Set(hook.result.current.tracks.map((track) => track.id)).size).toBe(25);
  expect(hook.result.current.tracks.some((track) => track.local)).toBe(false);
});

it("retries a folder upload at the same path after a connection drop", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  mocks.uploads.mockResolvedValueOnce({ error: new TypeError("Failed to fetch") });
  let job: Promise<void> | undefined;
  act(() => { job = hook.result.current.importFiles([new File(["mp3"], "song.mp3")], "a", "cloud"); });
  await waitFor(() => expect(hook.result.current.importProgress?.waiting).toBe(true));
  hook.rerender();
  await act(async () => {
    window.dispatchEvent(new Event("online"));
    await job;
  });
  expect(mocks.uploads).toHaveBeenCalledTimes(2);
  expect(mocks.uploads.mock.calls[0]?.[0]).toBe(mocks.uploads.mock.calls[1]?.[0]);
  expect(mocks.uploads.mock.calls[1]?.[2]).toEqual({ contentType: "audio/mpeg", upsert: true });
  expect(hook.result.current.tracks).toHaveLength(1);
  expect(hook.result.current.busy).toBe("");
});

it("stops retries only on manual cancellation and retains confirmed cloud songs", async () => {
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "saved.mp3")], "a", "cloud");
  });
  const savedId = hook.result.current.tracks[0]?.id;
  mocks.uploads.mockResolvedValue({ error: new TypeError("Offline") });
  let job: Promise<void> | undefined;
  act(() => { job = hook.result.current.importFiles([new File(["mp3"], "pending.mp3")], "a", "cloud"); });
  await waitFor(() => expect(hook.result.current.importProgress?.waiting).toBe(true));
  const calls = mocks.uploads.mock.calls.length;
  await act(async () => {
    hook.result.current.cancelCloudImport();
    await job;
    window.dispatchEvent(new Event("online"));
  });
  expect(mocks.uploads).toHaveBeenCalledTimes(calls);
  expect(hook.result.current.tracks.map((t) => t.id)).toEqual([savedId]);
  expect(hook.result.current.importProgress).toBeNull();
});

it("does not upload a local album when the cloud already contains its normalized name", async () => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:local"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "song.mp3")], undefined, "local");
  });
  const album = hook.result.current.collections.find((c) => c.local);
  if (!album) throw new Error("Expected local album");
  // Simulate an album created on another device after the initial library read.
  mocks.rows["collections"] = [{ id: "remote", name: "  MEUS   ARQUIVOS ", kind: "album" }];
  await act(async () => {
    await hook.result.current.syncLocal({ albumId: album.id });
  });
  expect(mocks.uploads).not.toHaveBeenCalled();
  expect(mocks.inserts).toEqual([]);
  expect(hook.result.current.tracks.filter((t) => t.local)).toHaveLength(1);
});

it("blocks whole-folder cloud import when that album already exists", async () => {
  mocks.rows["collections"] = [{ id: "remote", name: "Meus arquivos", kind: "album" }];
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "song.mp3")], undefined, "cloud");
  });
  expect(mocks.uploads).not.toHaveBeenCalled();
  expect(mocks.inserts).toEqual([]);
});

it("does not download a cloud album already imported independently on the device", async () => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:local"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  mocks.rows["collections"] = [{ id: "remote", name: "Meus arquivos", kind: "album" }];
  mocks.rows["tracks"] = [
    {
      id: "remote-song",
      album_id: "remote",
      title: "Song",
      artist: "",
      duration: 1,
      storage_path: "owner/remote/song.mp3",
    },
  ];
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.importFiles([new File(["mp3"], "song.mp3")], undefined, "local");
  });
  await act(async () => {
    await hook.result.current.saveOffline("remote");
  });
  expect(mocks.downloads).not.toHaveBeenCalled();
  expect(mocks.saveDownloadBatch).not.toHaveBeenCalled();
  expect(hook.result.current.tracks.filter((t) => t.local)).toHaveLength(1);
});

function offlineFixture() {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:offline"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  mocks.rows["collections"] = [
    { id: "a", name: "A", kind: "album" },
    { id: "b", name: "B", kind: "album" },
  ];
  mocks.rows["tracks"] = Array.from({ length: 13 }, (_, i) => ({
    id: `song-${i}`,
    album_id: i < 7 ? "a" : "b",
    title: `Song ${i}`,
    artist: "Artist",
    duration: 1,
    storage_path: `owner/${i}.mp3`,
  }));
}

it("downloads two albums in twelve concurrent slots and persists small batches before exposing copies", async () => {
  offlineFixture();
  let active = 0;
  let peak = 0;
  mocks.downloads.mockImplementation(async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return { data: new Blob(["mp3"]), error: null };
  });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.saveOffline(["a", "b"]);
  });
  expect(peak).toBe(12);
  expect(mocks.saveDownloadBatch.mock.calls.map((call) => (call[1] as unknown[]).length)).toEqual([
    2, 2, 2, 2, 2, 2, 1,
  ]);
  expect(hook.result.current.tracks.filter((t) => t.local)).toHaveLength(13);
  expect(hook.result.current.collections.filter((c) => c.local).map((c) => c.name)).toEqual([
    "A",
    "B",
  ]);
  expect(hook.result.current.offlineAlbums.map((a) => [a.id, a.saved, a.total, a.status])).toEqual([
    ["a", 7, 7, "success"],
    ["b", 6, 6, "success"],
  ]);
  const count = mocks.downloads.mock.calls.length;
  await act(async () => {
    await hook.result.current.saveOffline(["a", "b"]);
  });
  expect(mocks.downloads).toHaveBeenCalledTimes(count);
  expect(mocks.uploads).not.toHaveBeenCalled();
  expect(mocks.inserts).toEqual([]);
});

it("retains successful offline batches after failure and retries only the missing track", async () => {
  offlineFixture();
  mocks.downloads.mockImplementation(async (path: string) => ({
    data: path === "owner/12.mp3" ? null : new Blob(["mp3"]),
    error: path === "owner/12.mp3" ? new Error("Offline") : null,
  }));
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.saveOffline(["a", "b"]);
  });
  expect(hook.result.current.tracks.filter((t) => t.local)).toHaveLength(12);
  expect(hook.result.current.offlineAlbums.map((a) => [a.id, a.saved, a.status])).toEqual([
    ["a", 7, "success"],
    ["b", 5, "error"],
  ]);
  const count = mocks.downloads.mock.calls.length;
  mocks.downloads.mockResolvedValue({ data: new Blob(["mp3"]), error: null });
  await act(async () => {
    await hook.result.current.saveOffline(["a", "b"]);
  });
  expect(mocks.downloads.mock.calls.length - count).toBe(1);
  expect(
    new Set(hook.result.current.tracks.filter((t) => t.local).map((t) => t.source_id)).size,
  ).toBe(13);
  expect(hook.result.current.offlineAlbums.map((a) => [a.id, a.saved, a.status])).toEqual([
    ["a", 7, "success"],
    ["b", 6, "success"],
  ]);
});

it("does not mark downloaded songs offline if device persistence fails", async () => {
  offlineFixture();
  mocks.saveDownloadBatch.mockRejectedValue(new Error("Device full"));
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  await act(async () => {
    await hook.result.current.saveOffline(["a", "b"]);
  });
  expect(hook.result.current.tracks.filter((t) => t.local)).toEqual([]);
  expect(hook.result.current.offlineAlbums.map((a) => [a.saved, a.status, a.error])).toEqual([
    [0, "error", "Device full"],
    [0, "error", "Device full"],
  ]);
  expect(hook.result.current.busy).toBe("");
});

it("reports received versus durably saved counts while an album waits for device storage", async () => {
  offlineFixture();
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.saveDownloadBatch.mockImplementation(async () => {
    await gate;
  });
  const { wrapper } = setup();
  const hook = renderHook(useMusicLibrary, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  let job: Promise<void> | undefined;
  act(() => {
    job = hook.result.current.saveOffline(["a", "b"]);
  });
  await waitFor(() =>
    expect(hook.result.current.offlineAlbums.find((a) => a.id === "a")?.downloaded).toBe(7),
  );
  expect(hook.result.current.offlineAlbums.find((a) => a.id === "a")?.status).toBe("saving");
  expect(hook.result.current.offlineAlbums.find((a) => a.id === "a")?.saved).toBe(0);
  expect(hook.result.current.tracks.filter((t) => t.local)).toEqual([]);
  await act(async () => {
    release?.();
    await job;
  });
  expect(hook.result.current.offlineAlbums.every((a) => a.status === "success")).toBe(true);
});
