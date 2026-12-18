import { afterEach, describe, expect, it, vi } from "vitest";
import { blockedHost, UPDATE_INTERVAL, watchWorkerUpdates } from "./pwa-register";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("offline worker hosts", () => {
  it("works offline on the published site", () => {
    expect(blockedHost("melody-meadow-hub.lovable.app")).toBe(false);
  });
  it("never runs in the editor preview", () => {
    expect(blockedHost("id-preview--55ff208e-19b6-4ff9-be62-dd3eb1b1bc8b.lovable.app")).toBe(true);
  });
  it("can be switched off with ?sw=off", () => {
    expect(blockedHost("melody-meadow-hub.lovable.app", "?sw=off")).toBe(true);
  });
});

describe("automatic published web updates", () => {
  it("checks on opening and hourly without navigating or reloading the app", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const update = vi.fn().mockResolvedValue(undefined);
    const before = window.location.href;
    const stop = watchWorkerUpdates({ update });
    expect(update).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UPDATE_INTERVAL);
    expect(update).toHaveBeenCalledTimes(2);
    expect(window.location.href).toBe(before);
    stop();
    await vi.advanceTimersByTimeAsync(UPDATE_INTERVAL);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("waits offline or hidden and checks when the app returns online and visible", async () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const update = vi.fn().mockResolvedValue(undefined);
    const stop = watchWorkerUpdates({ update });
    await vi.advanceTimersByTimeAsync(UPDATE_INTERVAL);
    expect(update).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    expect(update).not.toHaveBeenCalled();
    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(update).toHaveBeenCalledTimes(1);
    stop();
  });

  it("retries failed checks and coalesces repeated foreground events", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const update = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const stop = watchWorkerUpdates({ update });
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(update).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    window.dispatchEvent(new Event("focus"));
    expect(update).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(60_000);
    window.dispatchEvent(new Event("online"));
    expect(update).toHaveBeenCalledTimes(2);
  });
});
