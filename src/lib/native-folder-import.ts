import { importInBatches } from "./music-import";
import { isMp3 } from "./music";

export type NativeFolderFile = { uri: string; path: string; name: string; modified: number };
export type NativeFolderPicker = {
  pickFolderFiles(): Promise<{ cancelled?: boolean; files: NativeFolderFile[] }>;
  readFolderFile(options: { uri: string }): Promise<{ data: string }>;
};

/** Preserve the chosen parent's relative paths; never regroup native files by tags. */
export async function readNativeFolder(picker: NativeFolderPicker, onBatch: (files: File[]) => void) {
  const result = await picker.pickFolderFiles();
  if (result.cancelled) return { cancelled: true, count: 0 };
  const audio = result.files.filter(isMp3);
  await importInBatches(audio, async (entry) => {
    const { data } = await picker.readFolderFile({ uri: entry.uri });
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    const file = new File([bytes], entry.name, { lastModified: entry.modified });
    Object.defineProperty(file, "webkitRelativePath", { value: entry.path, configurable: true });
    return file;
  }, onBatch, { concurrency: 2, batchSize: 4 });
  return { cancelled: false, count: audio.length };
}

/** null means ordinary browser: keep its existing directory input. */
export async function nativeFolderPicker(): Promise<NativeFolderPicker | null> {
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (Capacitor.getPlatform() !== "android") return null;
  if (!Capacitor.isPluginAvailable("LocalMusic"))
    throw new Error("Atualize o aplicativo Android para escolher pastas. Você também pode selecionar músicas pelo outro botão.");
  return registerPlugin<NativeFolderPicker>("LocalMusic");
}
