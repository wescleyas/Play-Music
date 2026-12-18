/** Import retries have no attempt limit; cancellation and owner checks remain authoritative. */
export async function retryCloudImport<T>(
  action: () => PromiseLike<T>,
  options: {
    signal: AbortSignal;
    assertActive: () => void;
    onWaiting?: (waiting: boolean) => void;
  },
): Promise<T> {
  let attempt = 0;
  for (;;) {
    options.signal.throwIfAborted();
    options.assertActive();
    try {
      // Acknowledged writes stay confirmed even if cancellation arrives with the response.
      return await action();
    } catch (error) {
      options.signal.throwIfAborted();
      options.assertActive();
      if (isPermanentImportError(error)) throw error;
      options.onWaiting?.(true);
      try {
        await waitForImportRetry(Math.min(30_000, 1000 * 2 ** Math.min(attempt++, 5)), options.signal);
      } finally {
        options.onWaiting?.(false);
      }
    }
  }
}

function waitForImportRetry(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const clean = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      globalThis.removeEventListener?.("online", wake);
      globalThis.document?.removeEventListener("visibilitychange", visible);
    };
    const wake = () => { clean(); resolve(); };
    const visible = () => {
      if (globalThis.document?.visibilityState === "visible") wake();
    };
    const abort = () => { clean(); reject(signal.reason); };
    timer = setTimeout(wake, delay);
    signal.addEventListener("abort", abort, { once: true });
    globalThis.addEventListener?.("online", wake);
    globalThis.document?.addEventListener("visibilitychange", visible);
    if (signal.aborted) abort();
  });
}
/** Database refusals (missing account data, rules, invalid values) never succeed on retry. */
export function isPermanentImportError(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return false;
  if (code === "40001" || code === "40P01" || code === "57014") return false;
  return /^(23|42|22)\w{3}$/.test(code) || code === "PGRST204";
}
