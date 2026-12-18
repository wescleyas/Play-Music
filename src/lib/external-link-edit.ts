import { safeAudioUrl, youtubeId, type MusicTrack } from "./music";

export function externalLinkPatch(track: MusicTrack, name: string, address: string) {
  const title = name.trim();
  const external_url = address.trim();
  if (!track.external_url || !title) throw new Error("Informe um título para o link.");
  if (!youtubeId(external_url) && !safeAudioUrl(external_url))
    throw new Error("Use um link do YouTube ou um endereço HTTPS direto de áudio.");
  return {
    title,
    external_url,
    ...(track.external_url !== external_url ? { duration: 0 } : {}),
  };
}
