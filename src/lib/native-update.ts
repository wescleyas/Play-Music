/**
 * Android app only: offers a newer installer published with the site.
 * The phone always asks the owner to confirm; nothing installs silently.
 */
export type UpdateManifest = {
  versionCode: number;
  versionName: string;
  url: string;
  sha256: string;
};
export type NativeUpdater = {
  appVersion(): Promise<{ versionCode: number; versionName: string }>;
  installUpdate(options: { url: string; sha256: string }): Promise<void>;
};

export const UPDATE_MANIFEST_URL = "/android-update.json";

/** Accept only a complete manifest with a secure download and its checksum. */
export function parseUpdateManifest(value: unknown): UpdateManifest | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Record<string, unknown>;
  const versionCode = entry["versionCode"];
  const versionName = entry["versionName"];
  const url = entry["url"];
  const sha256 = entry["sha256"];
  if (typeof versionCode !== "number" || !Number.isSafeInteger(versionCode) || versionCode < 1)
    return null;
  if (typeof versionName !== "string" || !versionName.trim() || versionName.length > 40)
    return null;
  if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256)) return null;
  if (typeof url !== "string") return null;
  try {
    if (new URL(url).protocol !== "https:") return null;
  } catch {
    return null;
  }
  return { versionCode, versionName: versionName.trim(), url, sha256: sha256.toLowerCase() };
}

/** Only a strictly newer installer is offered; equal or older ones never are. */
export function pendingUpdate(installed: number, manifest: UpdateManifest | null) {
  if (!manifest || !Number.isSafeInteger(installed) || installed < 1) return null;
  return manifest.versionCode > installed ? manifest : null;
}

/** null in browsers and in installations without the LocalMusic plugin. */
export async function nativeUpdater(): Promise<NativeUpdater | null> {
  try {
    const { Capacitor, registerPlugin } = await import("@capacitor/core");
    if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("LocalMusic"))
      return null;
    return registerPlugin<NativeUpdater>("LocalMusic");
  } catch {
    return null;
  }
}

/** Installations too old to report their version are never offered an update here. */
export async function checkNativeUpdate(updater: NativeUpdater, fetcher: typeof fetch = fetch) {
  const installed = await updater.appVersion();
  const response = await fetcher(UPDATE_MANIFEST_URL, { cache: "no-store" });
  if (!response.ok) return { installed, update: null };
  const manifest = parseUpdateManifest(await response.json().catch(() => null));
  return { installed, update: pendingUpdate(installed.versionCode, manifest) };
}
