/** Incremental ZIP construction: consumes one file at a time, never an album-wide byte map. */
export async function musicZip(entries: AsyncIterable<{ name: string; blob: Blob }>): Promise<Blob> {
  const { Zip, ZipPassThrough } = await import("fflate");
  const parts: Blob[] = [];
  let failure: Error | null = null;
  let finish: (() => void) | undefined;
  const done = new Promise<void>((resolve) => { finish = resolve; });
  const zip = new Zip((error, bytes, final) => {
    if (error) failure = error;
    else if (bytes.length) parts.push(new Blob([new Uint8Array(bytes)]));
    if (final || error) finish?.();
  });
  try {
    for await (const entry of entries) {
      if (failure) throw failure;
      const file = new ZipPassThrough(entry.name);
      zip.add(file);
      const stream = entry.blob.stream?.();
      if (stream) {
        const reader = stream.getReader();
        try {
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            file.push(chunk.value, false);
          }
        } finally { reader.releaseLock(); }
        file.push(new Uint8Array(), true);
      } else file.push(new Uint8Array(await entry.blob.arrayBuffer()), true);
    }
    zip.end();
    await done;
    if (failure) throw failure;
    return new Blob(parts, { type: "application/zip" });
  } catch (error) { zip.terminate(); throw error; }
}