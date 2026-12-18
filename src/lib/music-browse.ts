import type { MusicCollection, MusicTrack } from "./music";

export type StorageFilter = "all" | "local" | "cloud";
export type MusicSort = "original" | "title" | "artist" | "duration";
export function matchesStorage(item: { local?: boolean }, filter: StorageFilter) {
  return filter === "all" || (filter === "local" ? !!item.local : !item.local);
}
const norm = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
/** "Todos": merges local and cloud items, keeping the local one when the same item exists in both. */
export function preferLocal<T extends { local?: boolean }>(rows: T[], key: (item: T) => string) {
  const localKeys = new Set(rows.filter((r) => r.local).map(key));
  return rows.filter((r) => r.local || !localKeys.has(key(r)));
}
export const trackKey = (t: MusicTrack) => `${norm(t.title)}|${norm(t.artist)}`;
export const collectionKey = (c: MusicCollection) => `${c.kind}|${norm(c.name)}`;
export function browseTracks(
  rows: MusicTrack[],
  search: string,
  storage: StorageFilter,
  sort: MusicSort,
) {
  const term = search.toLocaleLowerCase("pt-BR");
  const source = storage === "all" ? preferLocal(rows, trackKey) : rows;
  const result = source.filter(
    (t) =>
      matchesStorage(t, storage) &&
      `${t.title} ${t.artist}`.toLocaleLowerCase("pt-BR").includes(term),
  );
  if (sort === "original") return result;
  return result.sort((a, b) =>
    sort === "duration"
      ? b.duration - a.duration
      : a[sort].localeCompare(b[sort], "pt-BR", { numeric: true, sensitivity: "base" }),
  );
}
/** The links collection always opens the album list; the rest stay alphabetical. */
export const PINNED_COLLECTION = "Links";
export function browseCollections(
  rows: MusicCollection[],
  search: string,
  storage: StorageFilter,
  sort: MusicSort,
) {
  const source = storage === "all" ? preferLocal(rows, collectionKey) : rows;
  const result = source.filter(
    (c) =>
      matchesStorage(c, storage) &&
      c.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")),
  );
  return sort === "original"
    ? result
    : result.sort((a, b) =>
        Number(b.name === PINNED_COLLECTION) - Number(a.name === PINNED_COLLECTION) ||
        a.name.localeCompare(b.name, "pt-BR", { numeric: true, sensitivity: "base" }),
      );
}
export function visibleSelection(rows: MusicTrack[], ids: Set<string>) {
  return rows.filter((track) => ids.has(track.id));
}
