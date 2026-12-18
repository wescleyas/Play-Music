/** Keeps the screen on during long cloud uploads, since browsers pause uploads when it turns off. */
export async function keepScreenAwake(): Promise<{ release: () => Promise<void> } | undefined> {
  try {
    const lock = (navigator as never as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    return lock ? await lock.request("screen") : undefined;
  } catch {
    return undefined;
  }
}
