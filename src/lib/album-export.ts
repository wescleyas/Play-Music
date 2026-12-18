/** Pure naming helpers for saving cloud albums as real files on the device. */
export function safeFileName(value: string, fallback = "Música") {
  return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || fallback;
}
export function trackFileName(index: number, title: string) {
  return `${String(index + 1).padStart(2, "0")} - ${safeFileName(title)}.mp3`;
}
/** Unique, ordered entry names; duplicates get a numeric suffix so none overwrite another. */
export function albumEntryNames(titles: string[]) {
  const seen = new Set<string>();
  return titles.map((title, index) => {
    let name = trackFileName(index, title);
    for (let n = 2; seen.has(name.toLowerCase()); n++) name = trackFileName(index, `${title} (${n})`);
    seen.add(name.toLowerCase());
    return name;
  });
}
export function albumFolderPath(album: string) {
  return `Music Online/${safeFileName(album, "Álbum")}`;
}
