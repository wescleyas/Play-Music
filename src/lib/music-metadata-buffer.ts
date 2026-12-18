/** Cache frequent tiny MP3 reads in memory without loading the audio file in full. */
export async function bufferMusicMetadata(file: Blob): Promise<Blob> {
  const block = 64 * 1024;
  const read = (blob: Blob): Promise<ArrayBuffer> => {
    if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => reader.result instanceof ArrayBuffer
        ? resolve(reader.result) : reject(new Error("Lecture impossible."));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
  };
  const endStart = Math.max(block, file.size - block);
  const [start, end] = await Promise.all([
    read(file.slice(0, block)),
    file.size > block ? read(file.slice(endStart)) : Promise.resolve(new ArrayBuffer(0)),
  ]);
  const prefix = new Blob([start]);
  const suffix = new Blob([end]);
  // Blob composition keeps the original backing bytes; only the two small blocks are read.
  class BufferedBlob extends Blob {
    override slice(start = 0, end = this.size, type = "") {
      const from = start < 0 ? Math.max(0, this.size + start) : Math.min(start, this.size);
      const to = end < 0 ? Math.max(0, this.size + end) : Math.min(end, this.size);
      if (to <= prefix.size) return prefix.slice(from, to, type);
      if (from >= endStart) return suffix.slice(from - endStart, to - endStart, type);
      return file.slice(from, to, type);
    }
  }
  return new BufferedBlob([file], { type: file.type });
}