import { expect, it } from "vitest";
import { offlineDownloadConcurrency } from "./offline-download";

it("uses eight downstream slots on Wi-Fi and unknown connections", () => {
  expect(offlineDownloadConcurrency()).toBe(12);
  expect(offlineDownloadConcurrency({ type: "wifi", downlink: 10 })).toBe(12);
});
it("bounds parallel audio on low-memory devices", () => {
  expect(offlineDownloadConcurrency({ type: "wifi" }, 2)).toBe(3);
});
it("reduces requests on cellular, data-saving and slow networks", () => {
  expect(offlineDownloadConcurrency({ type: "cellular" })).toBe(6);
  expect(offlineDownloadConcurrency({ saveData: true })).toBe(3);
  expect(offlineDownloadConcurrency({ effectiveType: "3g" })).toBe(3);
  expect(offlineDownloadConcurrency({ effectiveType: "2g" })).toBe(1);
});import { browseCollections } from "./music-browse";
it("pins Links first and sorts the rest alphabetically", () => {
  const rows = ["Zeca", "Links", "Ana"].map((name, i) => ({ id: String(i), name })) as never[];
  expect(browseCollections(rows, "", "cloud" as never, "name" as never).map((c: { name: string }) => c.name)).toEqual(["Links", "Ana", "Zeca"]);
});
