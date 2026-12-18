import { describe, expect, it, vi } from "vitest";
import { pathInside, rootHandle, uniqueAccess, type DirHandle } from "./folder-access";

const dir = (name: string, extra: Partial<DirHandle> = {}) =>
  ({ kind: "directory", name, ...extra }) as unknown as DirHandle;

describe("shared folder permission", () => {
  it("asks once for 50 folders that share one parent", () => {
    const parent = dir("Música");
    const roots = Array.from({ length: 50 }, (_, i) => ({
      id: `r${i}`,
      handle: dir(`Album ${i}`),
      access: { id: "shared", handle: parent, path: [`Album ${i}`] },
    }));
    const prompts = uniqueAccess(roots);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]?.handle).toBe(parent);
  });

  it("keeps one prompt per folder without a shared parent", () => {
    const roots = [1, 2, 3].map((i) => ({ id: `r${i}`, handle: dir(`A${i}`) }));
    expect(uniqueAccess(roots)).toHaveLength(3);
  });

  it("opens the folder by walking down from the shared parent", async () => {
    const leaf = dir("Disco");
    const mid = dir("Rock", { getDirectoryHandle: vi.fn(async () => leaf) });
    const parent = dir("Música", { getDirectoryHandle: vi.fn(async () => mid) });
    const root = { id: "r", handle: dir("Disco"), access: { id: "s", handle: parent, path: ["Rock", "Disco"] } };
    expect(await rootHandle(root)).toBe(leaf);
    expect(parent.getDirectoryHandle).toHaveBeenCalledWith("Rock");
    expect(mid.getDirectoryHandle).toHaveBeenCalledWith("Disco");
  });

  it("reports folders outside the chosen parent as null", async () => {
    const parent = dir("Música", { resolve: vi.fn(async () => null) });
    expect(await pathInside(parent, dir("Outra"))).toBeNull();
    const failing = dir("Música", { resolve: vi.fn(async () => { throw new Error("x"); }) });
    expect(await pathInside(failing, dir("Outra"))).toBeNull();
  });
});
