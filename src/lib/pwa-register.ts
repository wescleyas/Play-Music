/** The only place the offline service worker is registered; never in dev or Lovable preview. */
const SW_URL = "/sw.js";
export const UPDATE_INTERVAL = 60 * 60 * 1000;

/** Download updates without reloading playback or interrupting an import. */
export function watchWorkerUpdates(registration: Pick<ServiceWorkerRegistration, "update">) {
  let disposed = false;
  let checking = false;
  let lastAttempt = -Infinity;
  const check = () => {
    if (disposed || checking || !navigator.onLine || document.visibilityState !== "visible") return;
    if (Date.now() - lastAttempt < 60_000) return;
    checking = true;
    lastAttempt = Date.now();
    void registration.update().catch(() => {
      // Keep the installed offline version on network failure; retry on the next check.
    }).finally(() => { checking = false; });
  };
  const interval = window.setInterval(check, UPDATE_INTERVAL);
  window.addEventListener("online", check);
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  check();
  return () => {
    disposed = true;
    window.clearInterval(interval);
    window.removeEventListener("online", check);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}

export function blockedHost(hostname: string, search = "") {
  const host = hostname.toLowerCase();
  const label = host.split(".")[0] ?? "";
  const lovableHost = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host);
  return (
    new URLSearchParams(search).get("sw") === "off" ||
    (lovableHost && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label)) ||
    (lovableHost && /^project--.+-dev$/.test(label)) ||
    host === "lovableproject.com" ||
    host.endsWith(".lovableproject.com") ||
    host === "lovableproject-dev.com" ||
    host.endsWith(".lovableproject-dev.com") ||
    host === "beta.lovable.dev" ||
    host.endsWith(".beta.lovable.dev")
  );
}

async function unregisterAppWorker() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((r) => (r.active || r.installing || r.waiting)?.scriptURL.endsWith(SW_URL))
      .map((r) => r.unregister()),
  );
}

export function registerOfflineWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  let framed = true;
  try {
    framed = window.self !== window.top;
  } catch {
    // Cross-origin parent: treat as framed.
  }
  if (!import.meta.env.PROD || framed || blockedHost(location.hostname, location.search)) {
    void unregisterAppWorker().catch(() => {});
    return;
  }
  let disposed = false;
  let stopUpdates: (() => void) | undefined;
  let idle: number | undefined;
  let timer: number | undefined;
  const install = () => {
    if (disposed) return;
    void navigator.serviceWorker.register(SW_URL, { updateViaCache: "none" }).then((registration) => {
      if (!disposed) stopUpdates = watchWorkerUpdates(registration);
    }).catch(() => {});
  };
  // Preserve complete offline availability, but install after the first page settles.
  const register = () => {
    if (window.requestIdleCallback)
      idle = window.requestIdleCallback(install, { timeout: 5000 });
    else timer = window.setTimeout(install, 1500);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
  return () => {
    disposed = true;
    window.removeEventListener("load", register);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    if (timer !== undefined) window.clearTimeout(timer);
    stopUpdates?.();
  };
}
