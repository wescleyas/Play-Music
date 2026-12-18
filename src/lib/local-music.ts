/**
 * Android app only: lists music folders on the phone and plays their songs in place,
 * through the local `capacitor-local-music` plugin. In browsers everything reports unavailable.
 */
export type AndroidMusicFolder = { path: string; name: string; count: number };
export type AndroidMusicTrack = {
  uri: string;
  name: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  folder: string;
  size: number;
  modified: number;
};
type Plugin = {
  ensurePermission(): Promise<{ granted: boolean }>;
  listFolders(): Promise<{ folders: AndroidMusicFolder[] }>;
  listTracks(o: { folders: string[] }): Promise<{ tracks: AndroidMusicTrack[] }>;
};
type Native = { plugin: Plugin; playable(uri: string): string };

let cached: Promise<Native | null> | undefined;
function native() {
  cached ??= (async () => {
    const { Capacitor, registerPlugin } = await import("@capacitor/core");
    if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("LocalMusic"))
      return null;
    return {
      plugin: registerPlugin<Plugin>("LocalMusic"),
      playable: (uri: string) => Capacitor.convertFileSrc(uri),
    };
  })().catch(() => null);
  return cached;
}

export async function androidMusicAvailable() {
  return !!(await native());
}

async function permitted() {
  const app = await native();
  if (!app) throw new Error("Atualize o aplicativo Android para usar as pastas do aparelho.");
  const { granted } = await app.plugin.ensurePermission();
  if (!granted)
    throw new Error("Permita o acesso às músicas nas configurações do Android para continuar.");
  return app;
}

/** Android app: true when the phone still lets the app read its music (asks if needed). */
export async function androidMusicAllowed() {
  const app = await native();
  if (!app) return false;
  try {
    return (await app.plugin.ensurePermission()).granted;
  } catch {
    return false;
  }
}

export async function androidMusicFolders() {
  return (await (await permitted()).plugin.listFolders()).folders;
}

export async function androidMusicTracks(folders: string[]) {
  return (await (await permitted()).plugin.listTracks({ folders })).tracks;
}

/** Turns a phone song address into one the app's player can stream; null outside Android. */
export async function androidPlayableFactory() {
  return (await native())?.playable ?? null;
}
