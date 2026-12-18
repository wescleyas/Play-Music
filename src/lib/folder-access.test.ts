import { describe, expect, it } from "vitest";
import { scanMusicFolder, scanMusicFolders, type DirHandle } from "./folder-access";

describe("device folder scan", () => {
  it("opens songs from multiple folders together without multiplying the 16-file limit", async () => {
    let active = 0;
    let peak = 0;
    const started: string[] = [];
    const sources = ["Álbum A", "Álbum B", "Álbum C"].map((name) => ({
      root: name,
      handle: {
        kind: "directory" as const, name,
        async *values() {
          for (let i = 0; i < 20; i++) yield {
            kind: "file" as const, name: `${i}.mp3`,
            async getFile() {
              started.push(name);
              peak = Math.max(peak, ++active);
              await new Promise((resolve) => setTimeout(resolve, 2));
              active--;
              return new File(["mp3"], `${i}.mp3`);
            },
          };
        },
        async getDirectoryHandle() { throw new Error("Not used"); },
        async getFileHandle() { throw new Error("Not used"); },
      },
    }));
    const songs = await scanMusicFolders(sources);
    expect(peak).toBe(16);
    expect(started.slice(0, 3)).toEqual(["Álbum A", "Álbum B", "Álbum C"]);
    expect(songs).toHaveLength(60);
    for (const source of sources) expect(songs.filter((song) => song.root === source.root)).toHaveLength(20);
  });
  it("limits simultaneous file opens and keeps names and paths in order", async () => {
    let active = 0;
    let peak = 0;
    const handle: DirHandle = {
      kind: "directory", name: "Minha pasta",
      async *values() {
        for (let i = 39; i >= 0; i--) yield {
          kind: "file" as const, name: `${String(i).padStart(2, "0")}.mp3`,
          async getFile() {
            active++;
            peak = Math.max(peak, active);
            await new Promise((resolve) => setTimeout(resolve, 1));
            active--;
            return new File(["mp3"], `${i}.mp3`, { lastModified: 123 });
          },
        };
      },
      async getDirectoryHandle() { throw new Error("Not used"); },
      async getFileHandle() { throw new Error("Not used"); },
    };
    const songs = await scanMusicFolder(handle, "root");
    expect(peak).toBe(16);
    expect(songs).toHaveLength(40);
    expect(songs[0]?.rootName).toBe("Minha pasta");
    expect(songs[0]?.path).toBe("00.mp3");
    expect(songs[39]?.path).toBe("39.mp3");
    expect(songs.every((song) => song.modified === 123 && song.root === "root")).toBe(true);
  });
});