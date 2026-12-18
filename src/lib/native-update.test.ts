import { expect, it, vi } from "vitest";
import { checkNativeUpdate, parseUpdateManifest, pendingUpdate } from "./native-update";

const sha256 = "a".repeat(64);
const manifest = { versionCode: 3, versionName: "1.2", url: "https://cdn.example/app.apk", sha256 };

it("offers only a strictly newer installer", () => {
  expect(pendingUpdate(2, manifest)).toEqual(manifest);
  expect(pendingUpdate(3, manifest)).toBeNull();
  expect(pendingUpdate(4, manifest)).toBeNull();
  expect(pendingUpdate(Number.NaN, manifest)).toBeNull();
  expect(pendingUpdate(2, null)).toBeNull();
});

it("rejects manifests without a secure download and checksum", () => {
  expect(parseUpdateManifest(manifest)).toEqual(manifest);
  expect(parseUpdateManifest({ ...manifest, url: "http://cdn.example/app.apk" })).toBeNull();
  expect(parseUpdateManifest({ ...manifest, url: "app.apk" })).toBeNull();
  expect(parseUpdateManifest({ ...manifest, sha256: "abc" })).toBeNull();
  expect(parseUpdateManifest({ ...manifest, versionCode: "3" })).toBeNull();
  expect(parseUpdateManifest({ ...manifest, versionCode: 1.5 })).toBeNull();
  expect(parseUpdateManifest(null)).toBeNull();
});

it("compares the published installer with the installed version", async () => {
  const updater = {
    appVersion: vi.fn().mockResolvedValue({ versionCode: 2, versionName: "1.1" }),
    installUpdate: vi.fn(),
  };
  const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify(manifest)));
  expect((await checkNativeUpdate(updater, ok)).update).toEqual(manifest);
  const missing = vi.fn().mockResolvedValue(new Response("", { status: 404 }));
  expect((await checkNativeUpdate(updater, missing)).update).toBeNull();
  const broken = vi.fn().mockResolvedValue(new Response("<html>"));
  expect((await checkNativeUpdate(updater, broken)).update).toBeNull();
  expect(updater.installUpdate).not.toHaveBeenCalled();
});
