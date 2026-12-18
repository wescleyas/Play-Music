import { describe, expect, it, vi } from "vitest";
import { albumFromId3v1, readAlbumTags, readAlbumTag } from "./album-tag";

function id3v23(album: string) {
  const text = new TextEncoder().encode(album);
  const frame = new Uint8Array(10 + 1 + text.length);
  frame.set([0x54, 0x41, 0x4c, 0x42], 0);
  new DataView(frame.buffer).setUint32(4, text.length + 1);
  frame[10] = 3;
  frame.set(text, 11);
  const tag = new Uint8Array(10 + frame.length);
  tag.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frame.length], 0);
  tag.set(frame, 10);
  return tag;
}

describe("album tag", () => {
  it("skips a large embedded cover instead of reading it to find the folder's album", async () => {
    const cover = new Uint8Array(1024 * 1024 + 10);
    cover.set(new TextEncoder().encode("APIC"));
    new DataView(cover.buffer).setUint32(4, cover.length - 10);
    const album = id3v23("Álbum depois da capa").slice(10);
    const size = cover.length + album.length;
    const header = new Uint8Array([73, 68, 51, 3, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127]);
    const file = new File([header, cover, album], "song.mp3");
    const slice = vi.spyOn(file, "slice");
    expect(await readAlbumTag(file)).toBe("Álbum depois da capa");
    const bytesRequested = slice.mock.calls.reduce((sum, [start = 0, end = file.size]) => sum + Math.max(0, Math.min(end, file.size) - start), 0);
    expect(bytesRequested).toBeLessThan(128 * 1024);
  });
  it("reads the album from ID3v2 tags in input order", async () => {
    const files = [
      new File([id3v23("Ao Vivo em Recife"), new Uint8Array(500)], "a.mp3"),
      new File([new Uint8Array(500)], "b.mp3"),
      new File([id3v23("Acústico")], "c.mp3"),
    ];
    expect(await readAlbumTags(files, 2)).toEqual(["Ao Vivo em Recife", undefined, "Acústico"]);
  });
  it("reads the album from the ID3v1 trailer", () => {
    const t = new Uint8Array(128);
    t.set([0x54, 0x41, 0x47], 0);
    t.set(new TextEncoder().encode("Forro"), 63);
    expect(albumFromId3v1(t)).toBe("Forro");
  });
});
