/** In-memory, player-scoped links only; never persist private signed URLs. */
export function createMusicLinkCache(now: () => number = Date.now) {
  const links = new Map<string, { url: string; expires: number }>();
  return {
    get(path: string) {
      const link = links.get(path);
      if (!link || now() >= link.expires) {
        links.delete(path);
        return undefined;
      }
      return link.url;
    },
    set(path: string, url: string) {
      // Renew before the one-hour storage expiry, not after it.
      links.set(path, { url, expires: now() + 55 * 60 * 1000 });
    },
    delete: (path: string) => links.delete(path),
    clear: () => links.clear(),
  };
}
