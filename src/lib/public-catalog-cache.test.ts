import { afterEach, expect, it, vi } from "vitest";
import { createPublicCatalogCache } from "./public-catalog-cache";
afterEach(() => vi.useRealTimers());
it("deduplicates concurrent reads and expires results after five minutes", async () => {
  vi.useFakeTimers();
  const cache = createPublicCatalogCache();
  const read = vi.fn().mockResolvedValue(["artist"]);
  await Promise.all([cache.read("artist", read), cache.read("artist", read)]);
  expect(read).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(300_001);
  await cache.read("artist", read);
  expect(read).toHaveBeenCalledTimes(2);
});
it("evicts old keys and never caches a failed request", async () => {
  const cache = createPublicCatalogCache(300_000, 2);
  const read = vi.fn().mockResolvedValue("ok");
  for (const id of ["1", "2", "3", "1"]) await cache.read(id, read);
  expect(read).toHaveBeenCalledTimes(4);
  const failure = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValue("ok");
  await expect(cache.read("failure", failure)).rejects.toThrow("Offline");
  expect(await cache.read("failure", failure)).toBe("ok");
  expect(failure).toHaveBeenCalledTimes(2);
});