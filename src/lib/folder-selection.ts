import { folderName, isMp3 } from "./music";
import type { MusicCollection } from "./music";
import { albumNameKey } from "./album-transfer";

/** Compare folder names before reading audio; cloud albums never exclude local imports. */
export function newDeviceAlbumFiles(files: readonly File[], collections: readonly MusicCollection[]) {
  const existing = new Set(collections.filter((c) => c.local && c.kind === "album").map((c) => albumNameKey(c.name)));
  const skipped = new Set<string>();
  const fresh = files.filter((file) => {
    if (!isMp3(file)) return false;
    const name = folderName(file);
    if (!existing.has(albumNameKey(name))) return true;
    skipped.add(name);
    return false;
  });
  return { files: fresh, skippedAlbums: skipped.size };
}

export type StagedFolder = { name: string; files: File[]; bytes: number };

export function stagedFolders(files: readonly File[]): StagedFolder[] {
  const groups = new Map<string, StagedFolder>();
  for (const file of files) {
    if (!isMp3(file)) continue;
    const name = folderName(file);
    const group = groups.get(name) || { name, files: [], bytes: 0 };
    group.files.push(file);
    group.bytes += file.size;
    groups.set(name, group);
  }
  return [...groups.values()];
}

export function selectedFolderFiles(files: readonly File[], excluded: ReadonlySet<string>) {
  return files.filter((file) => isMp3(file) && !excluded.has(folderName(file)));
}

/** Files picked one by one have no folder path; file them under the album name the user typed. */
export function asAlbumFiles(files: File[], album: string) {
  const name = album.replace(/[\\/]/g, "-").trim() || "Novo álbum";
  return files.map((file) => {
    Object.defineProperty(file, "webkitRelativePath", {
      value: `${name}/${file.name}`,
      configurable: true,
    });
    return file;
  });
}

/**
 * Songs picked one by one on phones: group them by the album written in each song's tags,
 * so a whole set of albums can be picked at once. Songs without an album tag stay ungrouped.
 */
export function groupByAlbumTag(files: File[], albums: readonly (string | undefined)[]) {
  const grouped: File[] = [];
  const untagged: File[] = [];
  files.forEach((file, index) => {
    const album = albums[index]?.trim();
    if (album) grouped.push(...asAlbumFiles([file], album));
    else untagged.push(file);
  });
  return { grouped, untagged };
}
