/** Bounded, short-lived public metadata only. Never cache audio rights or private responses. */
export function createPublicCatalogCache(ttl = 300_000, limit = 64) {
  const values = new Map<string, { expires: number; pending: Promise<unknown> }>();
  return {
    read<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
      const now = Date.now();
      for (const [id, value] of values) if (value.expires <= now) values.delete(id);
      const existing = values.get(key);
      if (existing) return existing.pending as Promise<T>;
      const pending = fetcher().catch((error: unknown) => { values.delete(key); throw error; });
      values.set(key, { expires: now + ttl, pending });
      while (values.size > limit) {
        const first = values.keys().next().value;
        if (first === undefined) break;
        values.delete(first);
      }
      return pending;
    },
  };
}