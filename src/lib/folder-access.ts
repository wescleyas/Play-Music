/**
 * Computer browsers (Chrome/Edge): remembers chosen music folders and reads songs straight
 * from them, so nothing is copied. Other browsers report no support and keep the copy import.
 */
import { isMp3 } from "@/lib/music";
import type { FolderEntry } from "@/lib/folder-library";
import { importInBatches } from "@/lib/music-import";

type Permissioned = {
  queryPermission?(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" }): Promise<PermissionState>;
};
type FileHandle = { kind: "file"; name: string; getFile(): Promise<File> };
export type DirHandle = Permissioned & {
  kind: "directory";
  name: string;
  values(): AsyncIterable<FileHandle | DirHandle>;
  getDirectoryHandle(name: string): Promise<DirHandle>;
  getFileHandle(name: string): Promise<FileHandle>;
  /** Path from this folder to a folder inside it; null when it is outside. */
  resolve?(other: DirHandle): Promise<string[] | null>;
};

type AccessRoot = { id: string; handle?: unknown; access?: { id: string; handle: unknown; path: string[] } };

/** The folder whose permission covers this root: its shared parent when it has one. */
export function accessHandle(root: AccessRoot) {
  return (root.access?.handle ?? root.handle) as DirHandle | undefined;
}

/** One entry per distinct permission, so 50 folders under one parent yield one prompt. */
export function uniqueAccess<T extends AccessRoot>(roots: T[]) {
  const seen = new Map<string, DirHandle>();
  for (const root of roots) {
    const handle = accessHandle(root);
    const key = root.access?.id ?? root.id;
    if (handle && !seen.has(key)) seen.set(key, handle);
  }
  return [...seen.entries()].map(([key, handle]) => ({ key, handle }));
}

/** Opens the root's own folder, walking down from its shared parent when needed. */
export async function rootHandle(root: AccessRoot): Promise<DirHandle | undefined> {
  if (!root.access) return root.handle as DirHandle | undefined;
  let dir = root.access.handle as DirHandle;
  for (const name of root.access.path) dir = await dir.getDirectoryHandle(name);
  return dir;
}

/** Path from `parent` to `child`, or null when the child is not inside it (or cannot be compared). */
export async function pathInside(parent: DirHandle, child: DirHandle) {
  try {
    return (await parent.resolve?.(child)) ?? null;
  } catch {
    return null;
  }
}

export function folderAccessSupported() {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

/** Opens the folder picker; null when the user cancels. */
export async function pickMusicFolder(): Promise<DirHandle | null> {
  const picker = (window as unknown as { showDirectoryPicker(o: object): Promise<DirHandle> })
    .showDirectoryPicker;
  try {
    return await picker({ mode: "read", id: "music-online", startIn: "music" });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    if (error instanceof DOMException && error.name === "SecurityError")
      throw new Error("Abra o Music Online numa aba própria do navegador para conectar pastas.");
    throw new Error("Não foi possível abrir a pasta.");
  }
}

/** True when the folder can be read; `ask` may show the browser prompt (needs a tap). */
export async function folderPermission(handle: DirHandle, ask: boolean) {
  try {
    const state = (await handle.queryPermission?.({ mode: "read" })) ?? "granted";
    if (state === "granted") return true;
    if (!ask) return false;
    return (await handle.requestPermission?.({ mode: "read" })) === "granted";
  } catch {
    return false;
  }
}

/** True inside another site's frame (like an editor preview), where folder prompts are blocked. */
export function framedPage() {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

export type FolderAccessResult = "granted" | "denied" | "framed";

/**
 * Starts every folder prompt synchronously, so the single tap that triggered it covers all
 * folders (an await before any request would let the browser drop the tap and fail silently).
 */
export function requestFolderAccess(handles: DirHandle[]): Promise<FolderAccessResult[]> {
  const framed = framedPage();
  return Promise.all(
    handles.map((handle) => {
      let asked: Promise<PermissionState>;
      try {
        asked = handle.requestPermission?.({ mode: "read" }) ?? Promise.resolve("granted");
      } catch (error) {
        asked = Promise.reject(error);
      }
      return asked.then(
        (state): FolderAccessResult => (state === "granted" ? "granted" : "denied"),
        (error): FolderAccessResult =>
          framed && error instanceof DOMException && error.name === "SecurityError" ? "framed" : "denied",
      );
    }),
  );
}

/**
 * Asks the browser to keep this site's saved data, which lets Chrome remember folder
 * access ("Permitir em todas as visitas") instead of asking again after each reload.
 */
export async function keepFolderAccess() {
  try {
    if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.();
  } catch {
    // Not supported: the browser simply asks again when needed.
  }
}

/** Every MP3 inside the folder and its subfolders, with paths relative to it. */
export async function scanMusicFolder(handle: DirHandle, root: string) {
  return scanMusicFolders([{ handle, root }]);
}

/** Multiple roots share one bounded file-opening queue; large folders cannot starve others. */
export async function scanMusicFolders(sources: { handle: DirHandle; root: string }[]) {
  const found: (FolderEntry & { file: File })[] = [];
  type PendingFile = { handle: FileHandle; path: string; root: string; rootName: string };
  const queues = sources.map(() => [] as PendingFile[]);
  // Enumerate first, then open with bounded concurrency instead of flooding device storage.
  async function walk(dir: DirHandle, prefix: string, depth: number, source: { root: string; handle: DirHandle }, files: PendingFile[]): Promise<void> {
    if (depth > 8) return;
    const work: Promise<void>[] = [];
    for await (const item of dir.values()) {
      if (item.kind === "directory") {
        if (!item.name.startsWith(".")) work.push(walk(item, `${prefix}${item.name}/`, depth + 1, source, files));
      } else if (isMp3(item)) {
        files.push({ handle: item, path: `${prefix}${item.name}`, root: source.root, rootName: source.handle.name });
      }
    }
    await Promise.all(work);
  }
  await importInBatches(sources.map((source, index) => ({ source, queue: queues[index] })), async ({ source, queue }) => {
    if (queue) await walk(source.handle, "", 0, source, queue);
  }, () => {}, { concurrency: 4 });
  const files: PendingFile[] = [];
  const longest = Math.max(0, ...queues.map((queue) => queue.length));
  for (let i = 0; i < longest; i++) for (const queue of queues) {
    const file = queue[i];
    if (file) files.push(file);
  }
  await importInBatches(files, async ({ handle: fileHandle, path, root, rootName }) => {
    try {
      const file = await fileHandle.getFile();
      return { root, rootName, path, size: file.size, modified: file.lastModified, file };
    } catch {
      return null;
    }
  }, (batch) => {
    for (const entry of batch) if (entry) found.push(entry);
  }, { concurrency: 16, batchSize: 64 });
  // Keep a stable order regardless of which file opened first.
  return found.sort((a, b) => a.root.localeCompare(b.root) || a.path.localeCompare(b.path));
}

/** Opens saved songs by path; songs that were moved or deleted are left out. */
export async function folderFiles(handle: DirHandle, paths: string[]) {
  const files = new Map<string, File>();
  const dirs = new Map<string, Promise<DirHandle>>([["", Promise.resolve(handle)]]);
  const dirOf = (path: string): Promise<DirHandle> => {
    const cached = dirs.get(path);
    if (cached) return cached;
    const cut = path.lastIndexOf("/");
    const parent = cut < 0 ? "" : path.slice(0, cut);
    const name = cut < 0 ? path : path.slice(cut + 1);
    const next = dirOf(parent).then((d) => d.getDirectoryHandle(name));
    dirs.set(path, next);
    return next;
  };
  await importInBatches(
    paths, async (path) => {
      const cut = path.lastIndexOf("/");
      try {
        const dir = await dirOf(cut < 0 ? "" : path.slice(0, cut));
        files.set(path, await (await dir.getFileHandle(path.slice(cut + 1))).getFile());
      } catch {
        // Missing file: a rescan removes it from the library.
      }
    }, () => {}, { concurrency: 16, batchSize: 64 },
  );
  return files;
}
