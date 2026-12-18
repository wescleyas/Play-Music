import { afterEach, expect, it, vi } from "vitest";
import { retryCloudImport } from "./cloud-import-retry";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("keeps retrying connection failures without an attempt limit", async () => {
  vi.useFakeTimers();
  let failures = 0;
  const action = vi.fn(async () => {
    if (failures++ < 12) throw new TypeError("Failed to fetch");
    return "saved";
  });
  const job = retryCloudImport(action, { signal: new AbortController().signal, assertActive: () => {} });
  await vi.runAllTimersAsync();
  await expect(job).resolves.toBe("saved");
  expect(action).toHaveBeenCalledTimes(13);
});

it("resumes a pending import when the minimized app becomes visible", async () => {
  vi.useFakeTimers();
  const action = vi.fn().mockRejectedValueOnce(new TypeError("Offline")).mockResolvedValue("saved");
  const job = retryCloudImport(action, { signal: new AbortController().signal, assertActive: () => {} });
  await vi.advanceTimersByTimeAsync(0);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  document.dispatchEvent(new Event("visibilitychange"));
  await expect(job).resolves.toBe("saved");
  expect(action).toHaveBeenCalledTimes(2);
});

it("cancels a waiting retry immediately and removes its reconnect listener", async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const action = vi.fn().mockRejectedValue(new TypeError("Offline"));
  const job = retryCloudImport(action, { signal: controller.signal, assertActive: () => {} });
  const outcome = expect(job).rejects.toThrow("Manual cancel");
  await vi.advanceTimersByTimeAsync(0);
  controller.abort(new Error("Manual cancel"));
  await outcome;
  window.dispatchEvent(new Event("online"));
  await vi.runAllTimersAsync();
  expect(action).toHaveBeenCalledTimes(1);
});

it("never retries under a different owner", async () => {
  vi.useFakeTimers();
  let owner = "original";
  const action = vi.fn(async () => { owner = "different"; throw new TypeError("Offline"); });
  await expect(retryCloudImport(action, {
    signal: new AbortController().signal,
    assertActive: () => { if (owner !== "original") throw new Error("Account changed"); },
  })).rejects.toThrow("Account changed");
  expect(action).toHaveBeenCalledTimes(1);
});

it("preserves an acknowledged write if cancellation arrives with its response", async () => {
  const controller = new AbortController();
  const result = await retryCloudImport(async () => {
    controller.abort(new Error("Manual cancel"));
    return "confirmed";
  }, { signal: controller.signal, assertActive: () => {} });
  expect(result).toBe("confirmed");
});
import { isPermanentImportError } from "./cloud-import-retry";
import { describe as d2, it as i2, expect as e2 } from "vitest";
d2("isPermanentImportError", () => {
  i2("stops on a missing-account foreign key refusal", () => {
    e2(isPermanentImportError({ code: "23503" })).toBe(true);
  });
  i2("keeps retrying network failures", () => {
    e2(isPermanentImportError(new TypeError("Failed to fetch"))).toBe(false);
  });
});
