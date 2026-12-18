/**
 * Pure helpers for albums played straight from connected device folders: grouping files
 * into albums and comparing a new scan with what the library already shows.
 */
import type { FolderRef } from "@/lib/music";

/** A connected folder. Desktop roots keep the browser's folder handle; Android roots a media path. */
export type FolderRoot = {
  id: string;
  name: string;
  kind: "desktop" | "android";
  handle?: unknown;
  path?: string;
  /**
   * A parent folder that contains this one: permission is asked for it alone, so many
   * folders under one parent need a single browser prompt. `path` leads from it to this folder.
   */
  access?: { id: string; handle: unknown; path: string[] };
  /** Albums the user removed, so a rescan does not bring them back. */
  excluded: string[];
  /** Songs the user removed from the app (paths inside this root), kept hidden on rescans. */
  excludedPaths?: string[];
};

/** One music file found in a connected folder; `path` is relative to the root, "/"-separated. */
export type FolderEntry = {
  root: string;
  rootName: string;
  path: string;
  size: number;
  modified: number;
  uri?: string;
};

const albumKey = (name: string) => name.trim().toLocaleLowerCase("pt-BR");

/** The file's own folder is the album, so a parent folder like "Música" yields one album per subfolder. */
export function folderAlbumName(entry: Pick<FolderEntry, "path" | "rootName">) {
  const parts = entry.path.split("/").filter(Boolean);
  return parts.length > 1 ? (parts.at(-2) as string) : entry.rootName;
}

/** Albums in name order, songs in path order, skipping albums the user removed. */
export function groupFolderEntries<T extends FolderEntry>(
  entries: T[],
  excluded: string[] = [],
  excludedPaths: string[] = [],
) {
  const skip = new Set(excluded.map(albumKey));
  const hidden = new Set(excludedPaths);
  const groups = new Map<string, T[]>();
  const sorted = [...entries].sort((a, b) =>
    a.path.localeCompare(b.path, "pt-BR", { numeric: true, sensitivity: "base" }),
  );
  for (const entry of sorted) {
    const name = folderAlbumName(entry);
    if (skip.has(albumKey(name)) || hidden.has(entry.path)) continue;
    const rows = groups.get(name);
    if (rows) rows.push(entry);
    else groups.set(name, [entry]);
  }
  return groups;
}

export function folderRef(entry: FolderEntry): FolderRef {
  return {
    root: entry.root,
    path: entry.path,
    size: entry.size,
    modified: entry.modified,
    ...(entry.uri ? { uri: entry.uri } : {}),
  };
}

/** New, removed and changed files for one root; a changed file is replaced, never duplicated. */
export function diffFolderScan<T extends FolderEntry>(
  existing: { id: string; folder_ref?: FolderRef }[],
  scanned: T[],
  root: string,
) {
  const known = new Map<string, { id: string; ref: FolderRef }>();
  for (const row of existing) {
    if (row.folder_ref?.root === root) known.set(row.folder_ref.path, { id: row.id, ref: row.folder_ref });
  }
  const added: T[] = [];
  const seen = new Map<string, T>();
  for (const entry of scanned) {
    if (entry.root !== root) continue;
    seen.set(entry.path, entry);
    const match = known.get(entry.path);
    if (match && match.ref.size === entry.size && match.ref.modified === entry.modified) continue;
    added.push(entry);
  }
  const removedIds = [...known.entries()]
    .filter(([path, row]) => {
      if (!seen.has(path)) return true;
      const entry = seen.get(path);
      return !!entry && (entry.size !== row.ref.size || entry.modified !== row.ref.modified);
    })
    .map(([, row]) => row.id);
  return { added, removedIds };
}

/** Hides one removed song from future rescans. */
export function excludeSong(root: FolderRoot, path: string): FolderRoot {
  const paths = root.excludedPaths || [];
  return paths.includes(path) ? root : { ...root, excludedPaths: [...paths, path] };
}

/** Adds an album name to a root's removed list once. */
export function excludeAlbum(root: FolderRoot, name: string): FolderRoot {
  if (root.excluded.some((n) => albumKey(n) === albumKey(name))) return root;
  return { ...root, excluded: [...root.excluded, name] };
}
