import { ID3Writer } from "browser-id3-writer";
import { musicZip } from "./music-zip";
import {
  catalogFileUrl,
  safeCatalogName,
  type CatalogAlbum,
  type CatalogTrack,
} from "./music-catalog";

export async function fetchCatalogFile(
  album: CatalogAlbum,
  track: CatalogTrack,
  signal: AbortSignal,
) {
  const response = await fetch(catalogFileUrl(album.id, track.name), { signal });
  if (!response.ok) throw new Error("Não foi possível baixar uma faixa. Tente novamente.");
  const bytes = await response.arrayBuffer();
  const { parseBlob } = await import("music-metadata");
  const tags = await parseBlob(new Blob([bytes], { type: "audio/mpeg" })).catch(() => null);
  // Keep cover art and credits when replacing the original ID3 tag.
  const writer = new ID3Writer(bytes);
  writer.setFrame("TIT2", track.title || track.name.replace(/\.mp3$/i, ""));
  writer.setFrame("TPE1", [album.artist]);
  writer.setFrame("TALB", album.title);
  writer.setFrame("TCOP", `${album.artist} · ${album.license}`);
  writer.setFrame("WOAS", `https://archive.org/details/${album.id}`);
  writer.setFrame("WCOP", album.license);
  const picture = tags?.common.picture?.[0];
  if (picture)
    writer.setFrame("APIC", {
      type: 3,
      data: new Uint8Array(picture.data).buffer,
      description: "Capa",
    });
  if (tags?.common.copyright)
    writer.setFrame("COMM", { description: "Créditos originais", text: tags.common.copyright });
  if (track.track) writer.setFrame("TRCK", track.track);
  writer.addTag();
  const file = new File([writer.getBlob()], safeCatalogName(track.name), { type: "audio/mpeg" });
  Object.defineProperty(file, "webkitRelativePath", {
    value: `${safeCatalogName(album.title)}/${file.name}`,
  });
  return file;
}

export async function downloadCatalogZip(album: CatalogAlbum, files: File[] | AsyncIterable<File>) {
  const folder = safeCatalogName(album.title);
  async function* entries() {
    for await (const file of files) yield { name: `${folder}/${file.name}`, blob: file };
    yield { name: `${folder}/LICENSE.txt`, blob: new Blob([`${album.title}\n${album.artist}\nFonte: https://archive.org/details/${album.id}\nLicença: ${album.license}\nUso sujeito à licença indicada.\n`]) };
  }
  const url = URL.createObjectURL(await musicZip(entries()));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${folder}.zip`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
