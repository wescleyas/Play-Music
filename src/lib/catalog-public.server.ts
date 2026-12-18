import { createPublicCatalogCache } from "./public-catalog-cache";
const cache = createPublicCatalogCache();
/** Only search metadata is reusable; album license checks always fetch fresh metadata. */
export function cachedArchiveSearch(url: URL, read: () => Promise<unknown>) {
  return cache.read(url.href, read);
}