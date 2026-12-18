import { describe, expect, it } from "vitest";
import { albumAlternatives } from "./album-alternatives";

describe("albumAlternatives", () => {
  it("searches the exact artist and album title on every service", () => {
    const links = albumAlternatives("Zé Vaqueiro", " Balaio 2 (Ao Vivo) ");
    expect(links.map((l) => l.id)).toEqual(["itunes", "amazon", "youtube", "spotify", "deezer"]);
    const q = encodeURIComponent("Zé Vaqueiro Balaio 2 (Ao Vivo)");
    expect(links.find((l) => l.id === "youtube")?.url).toBe(
      `https://music.youtube.com/search?q=${q}`,
    );
    for (const link of links) expect(link.url).toContain(q);
  });
  it("only points to official https services", () => {
    for (const link of albumAlternatives("A", "B"))
      expect(link.url.startsWith("https://")).toBe(true);
  });
});
