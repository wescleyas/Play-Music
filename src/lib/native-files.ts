/**
 * Android app only: writes album files into the phone's Download/Music Online folder.
 * Returns false in a normal browser so the ZIP download is used instead.
 */
export async function isNativeApp() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}
function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export async function writeNativeFile(path: string, blob: Blob) {
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  await Filesystem.writeFile({
    path: `Download/${path}`,
    data: toBase64(new Uint8Array(await blob.arrayBuffer())),
    directory: Directory.ExternalStorage,
    recursive: true,
  });
}
