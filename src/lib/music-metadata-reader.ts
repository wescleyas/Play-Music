import type { IAudioMetadata } from "music-metadata";

type Pending = {
  resolve: (metadata: IAudioMetadata | null) => void;
  reject: (error: Error) => void;
};

/** How many tag-reading workers to run: one per spare CPU core, between 1 and 4. */
function poolSize() {
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2;
  return Math.max(1, Math.min(4, cores - 1));
}

/**
 * Read tags off the UI thread with a small pool of workers, so several songs are
 * parsed in parallel instead of queueing behind one worker. Browser-only factory.
 */
export function createMusicMetadataReader() {
  let id = 0;
  const pending = new Map<number, Pending>();
  const workers: { worker: Worker; load: Set<number> }[] = [];

  if (typeof Worker !== "undefined") {
    for (let i = 0; i < poolSize(); i++) {
      try {
        const worker = new Worker(new URL("./music-metadata-worker.ts", import.meta.url), {
          type: "module",
        });
        const slot = { worker, load: new Set<number>() };
        worker.onmessage = (
          event: MessageEvent<{ id: number; metadata: IAudioMetadata | null }>,
        ) => {
          slot.load.delete(event.data.id);
          pending.get(event.data.id)?.resolve(event.data.metadata);
          pending.delete(event.data.id);
        };
        worker.onerror = () => {
          slot.load.forEach((req) => {
            pending.get(req)?.reject(new Error("Não foi possível ler os dados da música."));
            pending.delete(req);
          });
          worker.terminate();
          const at = workers.indexOf(slot);
          if (at >= 0) workers.splice(at, 1);
        };
        workers.push(slot);
      } catch {
        // Older browsers may expose Worker but reject module workers.
        break;
      }
    }
  }

  return {
    async read(file: File, covers: boolean): Promise<IAudioMetadata | null> {
      if (!workers.length) {
        const [{ parseBlob }, { bufferMusicMetadata }] = await Promise.all([
          import("music-metadata"), import("./music-metadata-buffer"),
        ]);
        return parseBlob(await bufferMusicMetadata(file), { skipCovers: !covers, duration: false });
      }
      // Send to the least busy worker.
      const slot = workers.reduce((a, b) => (b.load.size < a.load.size ? b : a));
      const request = ++id;
      return new Promise((resolve, reject) => {
        pending.set(request, { resolve, reject });
        slot.load.add(request);
        slot.worker.postMessage({ id: request, file, covers });
      });
    },
    dispose() {
      workers.forEach(({ worker }) => worker.terminate());
      workers.length = 0;
      pending.forEach(({ reject }) => reject(new Error("Importação interrompida.")));
      pending.clear();
    },
  };
}
