import { youtubeId } from "./music";

export type YoutubeDraft = { title: string; url: string };

export function youtubeMusicSearchUrl(artist: string, title: string) {
  const query = `${artist.trim()} ${title.trim()}`.replace(/\s+/g, " ").trim();
  return `https://music.youtube.com/search?q=${encodeURIComponent(query)}`;
}

/** Shared text may contain a title, a URL and YouTube's tracking parameters. */
export function sharedYoutubeDraft(text: string, title = "", fallback = ""): YoutubeDraft | null {
  for (const candidate of text.slice(0, 8192).match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
    try {
      const url = new URL(candidate);
      if (!["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(url.hostname)) continue;
      if (!youtubeId(url.href)) continue;
      url.protocol = "https:";
      url.searchParams.delete("si");
      const givenTitle = /^(YouTube|YouTube Music)$/i.test(title.trim()) ? "" : title.trim();
      const sharedTitle = givenTitle || text.replace(candidate, "").trim();
      return { url: url.href, title: (sharedTitle || fallback || "YouTube Music").slice(0, 200) };
    } catch { /* Try the next URL, never accept unrelated sites. */ }
  }
  return null;
}

export function youtubeShareFromSearch(search: string, fallback = "") {
  const params = new URLSearchParams(search);
  if (!params.has("share_url") && !params.has("share_text")) return null;
  return sharedYoutubeDraft(
    `${params.get("share_url") ?? ""}\n${params.get("share_text") ?? ""}`.trim(),
    params.get("share_title") ?? "",
    fallback,
  );
}