/**
 * Fast album-name reader for sorting picked songs into albums. Reads only the ID3 tag bytes
 * (never the audio), so hundreds of songs are grouped in moments instead of full tag parses.
 */
const MAX_TAG_BYTES = 4 * 1024 * 1024;

function decodeText(bytes: Uint8Array): string {
  const encoding = bytes[0];
  const body = bytes.subarray(1);
  let text: string;
  if (encoding === 1 || encoding === 2) {
    let label = encoding === 2 ? "utf-16be" : "utf-16le";
    let start = 0;
    if (body[0] === 0xfe && body[1] === 0xff) (label = "utf-16be"), (start = 2);
    else if (body[0] === 0xff && body[1] === 0xfe) (label = "utf-16le"), (start = 2);
    text = new TextDecoder(label).decode(body.subarray(start));
  } else text = new TextDecoder(encoding === 3 ? "utf-8" : "latin1").decode(body);
  return text.split("\u0000")[0]?.trim() ?? "";
}

const synchsafe = (b: Uint8Array, o: number) =>
  ((b[o]! & 0x7f) << 21) | ((b[o + 1]! & 0x7f) << 14) | ((b[o + 2]! & 0x7f) << 7) | (b[o + 3]! & 0x7f);

/** Album from an ID3v2 tag buffer; `null` = no tag, `undefined` = tag without an album. */
export function albumFromId3v2(tag: Uint8Array): string | undefined | null {
  if (tag.length < 10 || tag[0] !== 0x49 || tag[1] !== 0x44 || tag[2] !== 0x33) return null;
  const version = tag[3]!;
  const flags = tag[5]!;
  if (flags & 0x80 && version < 4) return null; // unsynchronised tags: let the full parser handle it
  const end = Math.min(tag.length, 10 + synchsafe(tag, 6));
  let pos = 10;
  if (flags & 0x40 && version >= 3) {
    pos += version === 4 ? synchsafe(tag, 10) : 4 + ((tag[10]! << 24) | (tag[11]! << 16) | (tag[12]! << 8) | tag[13]!);
  }
  const idLen = version === 2 ? 3 : 4;
  const head = version === 2 ? 6 : 10;
  const wanted = version === 2 ? "TAL" : "TALB";
  while (pos + head <= end) {
    if (tag[pos] === 0) break; // padding
    const id = String.fromCharCode(...tag.subarray(pos, pos + idLen));
    const size =
      version === 2
        ? (tag[pos + 3]! << 16) | (tag[pos + 4]! << 8) | tag[pos + 5]!
        : version === 4
          ? synchsafe(tag, pos + 4)
          : ((tag[pos + 4]! << 24) | (tag[pos + 5]! << 16) | (tag[pos + 6]! << 8) | tag[pos + 7]!) >>> 0;
    if (size <= 0) break;
    if (id === wanted) return decodeText(tag.subarray(pos + head, pos + head + size)) || undefined;
    pos += head + size;
  }
  return undefined;
}

/** Album from the 128-byte ID3v1 trailer. */
export function albumFromId3v1(trailer: Uint8Array): string | undefined {
  if (trailer.length < 128 || trailer[0] !== 0x54 || trailer[1] !== 0x41 || trailer[2] !== 0x47) return undefined;
  return new TextDecoder("latin1").decode(trailer.subarray(63, 93)).split("\u0000")[0]?.trim() || undefined;
}

async function bytes(blob: Blob) {
  if (typeof blob.arrayBuffer === "function") return new Uint8Array(await blob.arrayBuffer());
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

export async function readAlbumTag(file: File): Promise<string | undefined> {
  try {
    let blockStart = 0;
    let block = await bytes(file.slice(0, 65536));
    const range = async (start: number, size: number) => {
      if (start < blockStart || start + size > blockStart + block.length) {
        blockStart = start;
        block = await bytes(file.slice(start, start + Math.max(65536, size)));
      }
      return block.subarray(start - blockStart, start - blockStart + size);
    };
    const header = block.subarray(0, 10);
    if (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) {
      if (header.length < 10) return undefined;
      const version = header[3] ?? 0;
      const flags = header[5] ?? 0;
      if ((flags & 0x80) && version < 4) return undefined;
      if (version < 2 || version > 4) return undefined;
      const end = Math.min(file.size, 10 + synchsafe(header, 6), MAX_TAG_BYTES);
      let pos = 10;
      if ((flags & 0x40) && version >= 3) {
        const extended = await range(pos, 4);
        if (extended.length < 4) return undefined;
        pos += version === 4 ? synchsafe(extended, 0) : 4 + new DataView(extended.buffer, extended.byteOffset, 4).getUint32(0);
      }
      const headSize = version === 2 ? 6 : 10;
      const wanted = version === 2 ? "TAL" : "TALB";
      while (pos + headSize <= end) {
        const frame = await range(pos, headSize);
        if (frame.length < headSize || frame[0] === 0) break;
        const id = String.fromCharCode(...frame.subarray(0, version === 2 ? 3 : 4));
        const size = version === 2
          ? ((frame[3] ?? 0) << 16) | ((frame[4] ?? 0) << 8) | (frame[5] ?? 0)
          : version === 4 ? synchsafe(frame, 4)
          : new DataView(frame.buffer, frame.byteOffset, frame.length).getUint32(4);
        if (size <= 0 || pos + headSize + size > end) break;
        if (id === wanted) {
          const album = decodeText(await range(pos + headSize, size));
          if (album) return album;
          break;
        }
        // Skip cover/audio payloads by offset; grouping only needs the album text.
        pos += headSize + size;
      }
    }
    return albumFromId3v1(await bytes(file.slice(Math.max(0, file.size - 128))));
  } catch {
    return undefined;
  }
}

/** Album names for many songs with bounded parallel reads, in input order. */
export async function readAlbumTags(files: readonly File[], concurrency = 16) {
  const albums: (string | undefined)[] = new Array(files.length);
  let next = 0;
  async function lane() {
    while (next < files.length) {
      const index = next++;
      albums[index] = await readAlbumTag(files[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, lane));
  return albums;
}
