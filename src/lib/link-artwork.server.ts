import { z } from "zod";
import { youtubeId, safeAudioUrl } from "./music";
import { artworkName } from "./album-artwork";
import { searchAlbumCovers, findAlbumArtwork } from "./album-artwork.server";

/** Only official metadata/image hosts are fetched; never fetch a user's audio URL. */
export async function resolveLinkArtwork(url: string, title: string) {
  const youtube = youtubeId(url);
  if (!youtube && !safeAudioUrl(url)) return null;
  let image: string | null = null;
  if (youtube) {
    const [, list, video] = youtube.split(":");
    const canonical = youtube.startsWith("list:")
      ? video ? `https://www.youtube.com/watch?v=${video}&list=${list}` : `https://www.youtube.com/playlist?list=${list}`
      : `https://www.youtube.com/watch?v=${youtube}`;
    try {
      const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(canonical)}&format=json`, { signal: AbortSignal.timeout(6000), redirect: "manual" });
      if (response.ok) {
        const metadata = z.object({ thumbnail_url: z.string().url() }).safeParse(await response.json());
        if (metadata.success) image = metadata.data.thumbnail_url;
      }
    } catch { /* Unavailable/private videos can still use a title match. */ }
  }
  if (!image) {
    try {
      const candidates = await searchAlbumCovers(title);
      image = candidates.find((c) => artworkName(c.album ?? "") === artworkName(title))?.url ?? null;
      image ??= await findAlbumArtwork(title, title);
    } catch { return null; }
  }
  if (!image) return null;
  const parsed = new URL(image);
  if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password ||
    !["i.ytimg.com", "img.youtube.com", "e-cdns-images.dzcdn.net", "cdn-images.dzcdn.net"].includes(parsed.hostname) && !/^(?:[a-z0-9-]+\.)+mzstatic\.com$/.test(parsed.hostname)) return null;
  try {
    const response = await fetch(image, { signal: AbortSignal.timeout(6000), redirect: "manual" });
    const type = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!response.ok || !["image/jpeg", "image/png", "image/webp"].includes(type) || Number(response.headers.get("content-length")) > 2_000_000) return null;
    const reader = response.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2_000_000) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    if (!size) return null;
    let binary = "";
    for (const chunk of chunks) for (const byte of chunk) binary += String.fromCharCode(byte);
    return { base64: btoa(binary), type };
  } catch { return null; }
}