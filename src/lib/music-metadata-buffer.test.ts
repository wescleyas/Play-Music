import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
import { Blob as NodeBlob } from "node:buffer";
import { bufferMusicMetadata } from "./music-metadata-buffer";
import { parseBlob } from "music-metadata";

describe("buffered device metadata", () => {
  beforeAll(() => vi.stubGlobal("Blob", NodeBlob));
  afterAll(() => vi.unstubAllGlobals());
  it("serves repeated header and trailer reads from two small device reads", async () => {
    const file = new Blob([new Uint8Array(4 * 1024 * 1024)]);
    const slice = vi.spyOn(file, "slice");
    const buffered = await bufferMusicMetadata(file);
    for (let i = 0; i < 100; i++) {
      await buffered.slice(i, i + 10).arrayBuffer();
      await buffered.slice(-128).arrayBuffer();
    }
    expect(slice).toHaveBeenCalledTimes(2);
    expect(buffered.size).toBe(file.size);
    expect(slice.mock.calls).toEqual([[0, 65536], [file.size - 65536]]);
  });

  it("preserves bytes including uncached regions, negative offsets and small files", async () => {
    const data = Uint8Array.from({ length: 200000 }, (_, i) => i % 251);
    const file = new Blob([data], { type: "audio/mpeg" });
    const buffered = await bufferMusicMetadata(file);
    for (const [start, end] of [[0, 10], [60000, 70000], [70000, 80000], [-128, -1], [199999, 200005], [200000, 200000]]) {
      expect(await buffered.slice(start, end).arrayBuffer()).toEqual(await file.slice(start, end).arrayBuffer());
    }
    const small = new Blob([data.slice(0, 17)]);
    expect(await (await bufferMusicMetadata(small)).slice().arrayBuffer()).toEqual(await small.arrayBuffer());
    expect(buffered.type).toBe("audio/mpeg");
  });

  it("keeps ID3 titles, artists and album names unchanged through the proven parser", async () => {
    const frame = (id: string, text: string) => {
      const value = new TextEncoder().encode(text);
      const result = new Uint8Array(11 + value.length);
      result.set(new TextEncoder().encode(id));
      new DataView(result.buffer).setUint32(4, value.length + 1);
      result[10] = 3;
      result.set(value, 11);
      return result;
    };
    const frames = [frame("TIT2", "Canção"), frame("TPE1", "Artista"), frame("TALB", "Minha pasta")];
    const size = frames.reduce((sum, f) => sum + f.length, 0);
    const header = new Uint8Array([73, 68, 51, 3, 0, 0, 0, 0, size >> 7, size & 127]);
    const file = new Blob([header, ...frames, new Uint8Array(200000)], { type: "audio/mpeg" });
    const original = await parseBlob(file, { duration: false });
    const buffered = await parseBlob(await bufferMusicMetadata(file), { duration: false });
    expect(buffered.common.title).toBe("Canção");
    expect(buffered.common.artist).toBe("Artista");
    expect(buffered.common.album).toBe("Minha pasta");
    expect(buffered.common).toEqual(original.common);
    expect(buffered.format.duration).toBe(original.format.duration);
  });
});