/** Bound parallel work to avoid overwhelming mobile memory and cloud requests. */
export const IMPORT_BATCH_SIZE = 4;

export async function importInBatches<T, R>(
  items: T[],
  process: (item: T) => Promise<R>,
  onBatch: (results: R[]) => void | Promise<void>,
  options: { concurrency?: number; batchSize?: number; preserveOrder?: boolean } = {},
) {
  const concurrency = Math.max(1, Math.floor(options.concurrency || IMPORT_BATCH_SIZE));
  const batchSize = Math.max(1, Math.floor(options.batchSize || IMPORT_BATCH_SIZE));
  // One committing batch, one ready batch and active slots; never retain a whole album.
  const budget = batchSize * 2 + concurrency;
  let committed = 0;
  const waiting = new Set<() => void>();
  const wake = () => {
    waiting.forEach((resolve) => resolve());
    waiting.clear();
  };
  const completed = new Map<number, R>();
  let next = 0;
  let reported = 0;
  let failed = false;
  let failure: unknown;
  let reporting = Promise.resolve();
  const fail = (error: unknown) => {
    if (!failed) failure = error;
    failed = true;
    wake();
  };
  function report(results: R[]) {
    if (!results.length) return;
    reporting = reporting.then(() => onBatch(results)).catch(fail).finally(() => {
      committed += results.length;
      wake();
    });
  }
  async function run() {
    while (!failed && next < items.length) {
      while (!failed && next - committed >= budget)
        await new Promise<void>((resolve) => waiting.add(resolve));
      if (failed || next >= items.length) return;
      const index = next++;
      try {
        completed.set(index, await process(items[index] as T));
        // Offline copies can commit in completion order; a slow first song must not
        // hold faster songs in memory or prevent free download slots from advancing.
        if (options.preserveOrder === false) {
          if (completed.size >= batchSize) {
            report([...completed.values()]);
            completed.clear();
          }
          continue;
        }
        // Keep selection order without making free slots wait for a slow upload.
        while (
          reported + batchSize <= items.length &&
          Array.from({ length: batchSize }, (_, i) => reported + i).every((i) => completed.has(i))
        ) {
          const results: R[] = [];
          for (let i = 0; i < batchSize; i++) {
            const value = completed.get(reported);
            if (completed.has(reported)) results.push(value as R);
            completed.delete(reported++);
          }
          report(results);
        }
      } catch (error) {
        fail(error);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  report([...completed.entries()].sort(([a], [b]) => a - b).map(([, value]) => value));
  // Drain uploads and confirmed writes before permitting another operation.
  await reporting;
  if (failed) throw failure;
}
