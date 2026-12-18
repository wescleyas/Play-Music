import { describe, expect, it } from "vitest";
import { selectedFolderFiles, stagedFolders, asAlbumFiles, newDeviceAlbumFiles } from "./folder-selection";

function file(path: string, size: number) {
  const result = new File([new Uint8Array(size)], path.split("/").at(-1) || "song.mp3");
  Object.defineProperty(result, "webkitRelativePath", { value: path });
  return result;
}

describe("staged mobile albums", () => {
  const files = [
    file("Music/Album A/1.mp3", 3),
    file("Music/Album A/2.mp3", 5),
    file("Music/Album B/3.mp3", 7),
    file("Music/Album B/cover.jpg", 9),
  ];
  it("groups subfolders once and counts MP3 bytes only", () => {
    expect(
      stagedFolders(files).map(({ name, files, bytes }) => ({ name, count: files.length, bytes })),
    ).toEqual([
      { name: "Album A", count: 2, bytes: 8 },
      { name: "Album B", count: 1, bytes: 7 },
    ]);
  });
  it("imports only checked albums without removing staged files", () => {
    expect(
      selectedFolderFiles(files, new Set(["Album A"])).map((file) => file.webkitRelativePath),
    ).toEqual(["Music/Album B/3.mp3"]);
    expect(selectedFolderFiles(files, new Set()).length).toBe(3);
    expect(files.length).toBe(4);
  });
  it("does not import anything when all albums are unchecked", () => {
    expect(selectedFolderFiles(files, new Set(["Album A", "Album B"]))).toEqual([]);
  });
});

describe("asAlbumFiles", () => {
  it("imports loose songs under the typed album name", () => {
    const files = asAlbumFiles([new File(["x"], "a.mp3")], "Meu Álbum");
    expect(stagedFolders(files).map((f) => f.name)).toEqual(["Meu Álbum"]);
  });
});

it("skips saved local albums before reading files and accepts new albums", () => {
  const files = [file("Music/Album A/1.mp3", 3), file("Music/Album A/2.mp3", 3), file("Music/Album B/1.mp3", 3)];
  const result = newDeviceAlbumFiles(files, [{ id: "a", name: "  ALBUM  A ", kind: "album", local: true }]);
  expect(result.files).toEqual([files[2]]);
  expect(result.skippedAlbums).toBe(1);
});

it("does not skip an album found only in cloud or a local playlist", () => {
  const files = [file("Music/Album A/1.mp3", 3)];
  expect(newDeviceAlbumFiles(files, [
    { id: "a", name: "Album A", kind: "album" },
    { id: "p", name: "Album A", kind: "playlist", local: true },
  ]).files).toEqual(files);
});

import { groupByAlbumTag as groupTags } from "./folder-selection";
describe("groupByAlbumTag", () => {
  it("files tagged songs under their album and leaves untagged ones", () => {
    const a = new File(["x"], "1.mp3");
    const b = new File(["x"], "2.mp3");
    const c = new File(["x"], "3.mp3");
    const { grouped, untagged } = groupTags([a, b, c], ["Ao Vivo", " ", "Outro"]);
    expect(grouped.map((f) => f.webkitRelativePath)).toEqual(["Ao Vivo/1.mp3", "Outro/3.mp3"]);
    expect(untagged).toEqual([b]);
  });
});
