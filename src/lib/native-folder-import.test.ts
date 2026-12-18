import { describe, expect, it, vi } from "vitest";
import { readNativeFolder, type NativeFolderPicker } from "./native-folder-import";
import { selectedFolderFiles, stagedFolders } from "./folder-selection";

function picker(paths: string[]): NativeFolderPicker {
  return {
    pickFolderFiles: vi.fn(async () => ({ files: paths.map((path) => ({
      uri: `content://${path}`, path, name: path.split("/").at(-1) || "", modified: 123,
    })) })),
    readFolderFile: vi.fn(async () => ({ data: btoa("audio") })),
  };
}
describe("Android parent-folder importing", () => {
  it("keeps Music subfolder album names and imports only checked albums", async () => {
    const source = picker(["Music/Album A/1.mp3", "Music/Album A/2.mp3", "Music/Rock/Album B/3.flac", "Music/cover.jpg"]);
    const files: File[] = [];
    expect(await readNativeFolder(source, (batch) => files.push(...batch))).toEqual({ cancelled: false, count: 3 });
    expect(stagedFolders(files).map((f) => [f.name, f.files.length])).toEqual([["Album A", 2], ["Album B", 1]]);
    expect(selectedFolderFiles(files, new Set(["Album A"])).map((f) => f.webkitRelativePath)).toEqual(["Music/Rock/Album B/3.flac"]);
    expect(files.every((f) => f.lastModified === 123 && f.size === 5)).toBe(true);
    expect(source.readFolderFile).toHaveBeenCalledTimes(3);
  });
  it("cancelling the Android picker reads and stages nothing", async () => {
    const source = picker([]);
    source.pickFolderFiles = vi.fn(async () => ({ cancelled: true, files: [] }));
    const stage = vi.fn();
    expect(await readNativeFolder(source, stage)).toEqual({ cancelled: true, count: 0 });
    expect(stage).not.toHaveBeenCalled();
    expect(source.readFolderFile).not.toHaveBeenCalled();
  });
  it("does not silently report success when a song is unreadable", async () => {
    const source = picker(["Music/A/1.mp3"]);
    source.readFolderFile = vi.fn(async () => { throw new Error("Permission denied"); });
    await expect(readNativeFolder(source, vi.fn())).rejects.toThrow("Permission denied");
  });
  it("bounds native audio reads to two and stages batches of at most four", async () => {
    const source = picker(Array.from({ length: 17 }, (_, i) => `Music/A/${i}.mp3`));
    let active = 0, peak = 0;
    source.readFolderFile = vi.fn(async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return { data: btoa("audio") };
    });
    const batches: File[][] = [];
    await readNativeFolder(source, (batch) => { batches.push(batch); });
    expect(peak).toBe(2);
    expect(batches.map((batch) => batch.length)).toEqual([4, 4, 4, 4, 1]);
  });
});
