import { describe, expect, it } from "vitest";
import { autoCatalog } from "./android-auto";
import type { MusicCollection, MusicTrack } from "./music";

const t = (id: string, extra: Partial<MusicTrack> = {}): MusicTrack => ({
  id, album_id: "a", title: id, artist: "Ana", duration: 60, ...extra,
});

describe("autoCatalog", () => {
  it("leaves out YouTube links and albums with only links", () => {
    const albums: MusicCollection[] = [
      { id: "a", name: "Disco", kind: "album" },
      { id: "b", name: "Só links", kind: "album" },
    ];
    const map = new Map([
      ["a", [t("1"), t("2", { external_url: "https://youtu.be/x" })]],
      ["b", [t("3", { external_url: "https://youtu.be/y" })]],
    ]);
    const result = autoCatalog(albums, map);
    expect(result.map((a) => a.id)).toEqual(["a"]);
    expect(result[0]?.tracks.map((x) => x.id)).toEqual(["1"]);
  });
  it("sends only public https covers to the car", () => {
    const albums: MusicCollection[] = [
      { id: "a", name: "A", kind: "album", cover_url: "blob:local" },
      { id: "b", name: "B", kind: "album", cover_url: "https://img/x.jpg" },
    ];
    const map = new Map([["a", [t("1")]], ["b", [t("2")]]]);
    const [a, b] = autoCatalog(albums, map);
    expect(a?.cover).toBeUndefined();
    expect(b?.cover).toBe("https://img/x.jpg");
  });
});
