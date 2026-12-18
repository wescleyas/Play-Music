import { describe, expect, it, vi } from "vitest";
const { list } = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ list }) } },
}));
import {
  cloudUploadConcurrency,
  fetchCloudStorageFiles,
  runPool,
  trackStoragePath,
} from "./music-cloud";

describe("music cloud helpers", () => {
  it("uses six upload slots on Wi-Fi and three on mobile data", () => {
    expect(cloudUploadConcurrency(false, undefined)).toBe(6);
    expect(cloudUploadConcurrency(true, undefined)).toBe(3);
  });
  it("drains active uploads and stops new ones before rejecting for cleanup", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started: number[] = [];
    const finished: number[] = [];
    let rejected = false;
    const job = runPool([0, 1, 2, 3, 4], 3, async (item) => {
      started.push(item);
      if (item === 0) throw new Error("Upload failed");
      await gate;
      finished.push(item);
    }).catch((error: unknown) => {
      rejected = true;
      throw error;
    });
    await vi.waitFor(() => expect(started).toEqual([0, 1, 2]));
    expect(rejected).toBe(false);
    release?.();
    await expect(job).rejects.toThrow("Upload failed");
    expect(started).toEqual([0, 1, 2]);
    expect(finished).toEqual([1, 2]);
  });
  it("stores files under the owner folder", () => {
    expect(trackStoragePath("u1", "a1", "t1")).toBe("u1/a1/t1.mp3");
  });
  it("lists only the owner's folders, paginates, and reads file sizes without downloading music", async () => {
    list.mockReset();
    list.mockImplementation(async (path: string, options: { offset: number }) => {
      if (path === "owner")
        return { data: [{ id: null, name: "album", metadata: null }], error: null };
      if (path === "owner/album" && options.offset === 0)
        return {
          data: Array.from({ length: 1000 }, (_, i) => ({
            id: String(i),
            name: `${i}.mp3`,
            metadata: { size: 10 },
          })),
          error: null,
        };
      return { data: [{ id: "cover", name: "cover", metadata: { size: "512" } }], error: null };
    });
    const files = await fetchCloudStorageFiles("owner", new AbortController().signal);
    expect(files).toHaveLength(1001);
    expect(files.reduce((sum, f) => sum + (f.bytes || 0), 0)).toBe(10512);
    expect(list.mock.calls.map((args) => args[0])).toEqual(["owner", "owner/album", "owner/album"]);
    expect(list.mock.calls[2]?.[1].offset).toBe(1000);
  });
  it("rejects failed or cancelled reads instead of presenting partial totals as complete", async () => {
    list.mockReset();
    list.mockResolvedValue({ data: null, error: { message: "Offline" } });
    await expect(fetchCloudStorageFiles("owner", new AbortController().signal)).rejects.toThrow(
      "Não foi possível consultar",
    );
    const controller = new AbortController();
    controller.abort();
    list.mockClear();
    await expect(fetchCloudStorageFiles("owner", controller.signal)).rejects.toThrow();
    expect(list).not.toHaveBeenCalled();
  });
  it("never runs more than the limit at once", async () => {
    let active = 0;
    let peak = 0;
    const done: number[] = [];
    await runPool([1, 2, 3, 4, 5, 6], 4, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      done.push(n);
      active--;
    });
    expect(peak).toBe(4);
    expect(done).toHaveLength(6);
  });
});
