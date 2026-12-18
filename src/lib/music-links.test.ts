import { expect, it } from "vitest";
import { createMusicLinkCache } from "./music-links";

it("reuses temporary links only before expiry and clears them on identity transitions", () => {
  let now = 0;
  const cache = createMusicLinkCache(() => now);
  cache.set("owner/a", "temporary-a");
  expect(cache.get("owner/a")).toBe("temporary-a");
  now = 60 * 60 * 1000;
  expect(cache.get("owner/a")).toBeUndefined();
  cache.set("owner/b", "temporary-b");
  cache.clear();
  expect(cache.get("owner/b")).toBeUndefined();
});
