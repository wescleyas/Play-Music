import { describe, expect, it } from "vitest";
import { sharedYoutubeDraft, youtubeMusicSearchUrl, youtubeShareFromSearch } from "./youtube-links";

describe("YouTube Music handoff", () => {
  it("opens only the YouTube Music search for the chosen artist and album", () => {
    expect(youtubeMusicSearchUrl(" Zé Vaqueiro ", " Balaio  2 ")).toBe(
      "https://music.youtube.com/search?q=Z%C3%A9%20Vaqueiro%20Balaio%202",
    );
  });
  it("extracts a shared video URL and title without tracking parameters", () => {
    expect(sharedYoutubeDraft("Minha música\nhttps://music.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking")).toEqual({
      title: "Minha música", url: "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    });
  });
  it("prefills an installed-app share with the shared title and album URL", () => {
    const params = new URLSearchParams({ share_title: "Meu álbum", share_text: "https://music.youtube.com/playlist?list=PLabcdefghijk" });
    expect(youtubeShareFromSearch(params.toString())).toEqual({
      title: "Meu álbum", url: "https://music.youtube.com/playlist?list=PLabcdefghijk",
    });
  });
  it("keeps the chosen release title when only a URL was copied", () => {
    expect(sharedYoutubeDraft("https://youtu.be/dQw4w9WgXcQ", "", "Artista - Álbum")?.title).toBe("Artista - Álbum");
  });
  it("rejects lookalike sites, unrelated playlists, and YouTube search URLs", () => {
    expect(sharedYoutubeDraft("https://music.youtube.com.evil.test/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(sharedYoutubeDraft("https://evil.test/?list=PLabcdefghijk")).toBeNull();
    expect(sharedYoutubeDraft("https://music.youtube.com/search?q=artist")).toBeNull();
    expect(youtubeShareFromSearch("url=https://youtu.be/dQw4w9WgXcQ")).toBeNull();
  });
});