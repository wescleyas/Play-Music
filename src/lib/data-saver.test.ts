import { describe, expect, it } from "vitest";
import { onMobileData, shouldPreload } from "./data-saver";

describe("data saver", () => {
  it("detects mobile data and save-data mode", () => {
    expect(onMobileData({ connection: { type: "cellular" } })).toBe(true);
    expect(onMobileData({ connection: { saveData: true } })).toBe(true);
    expect(onMobileData({ connection: { type: "wifi" } })).toBe(false);
    expect(onMobileData({})).toBe(false);
  });
  it("never preloads internet songs while a device song plays on mobile data", () => {
    expect(shouldPreload(true, true)).toBe(false);
    expect(shouldPreload(true, false)).toBe(true);
    expect(shouldPreload(false, true)).toBe(true);
  });
});
