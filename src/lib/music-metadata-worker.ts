import { parseBlob } from "music-metadata";
import { bufferMusicMetadata } from "./music-metadata-buffer";

self.onmessage = async (event: MessageEvent<{ id: number; file: File; covers: boolean }>) => {
  const { id, file, covers } = event.data;
  try {
    const metadata = await parseBlob(await bufferMusicMetadata(file), { skipCovers: !covers, duration: false });
    self.postMessage({ id, metadata });
  } catch {
    // Missing or malformed tags must not prevent otherwise playable MP3 imports.
    self.postMessage({ id, metadata: null });
  }
};
