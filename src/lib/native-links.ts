/**
 * Android app only: opens a page in an in-app browser tab so other installed apps
 * (e.g. Sua Música) don't intercept the link and fail on paths they can't handle.
 * Returns false in a normal browser so the regular link behaviour applies.
 */
export async function openInAppBrowser(url: string) {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return false;
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
    return true;
  } catch {
    return false;
  }
}
