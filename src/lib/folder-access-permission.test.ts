import { describe, expect, it, vi } from "vitest";
import { requestFolderAccess, type DirHandle } from "./folder-access";

function handle(result: () => Promise<PermissionState>) {
  return { kind: "directory", name: "x", requestPermission: vi.fn(result) } as unknown as DirHandle & {
    requestPermission: ReturnType<typeof vi.fn>;
  };
}

describe("requestFolderAccess", () => {
  it("asks every folder synchronously inside the same tap", () => {
    const handles = [1, 2, 3].map(() => handle(() => new Promise(() => {})));
    void requestFolderAccess(handles);
    // No await happened yet: all three prompts must already be requested.
    for (const h of handles) expect(h.requestPermission).toHaveBeenCalledTimes(1);
  });

  it("reports granted and denied folders separately", async () => {
    const results = await requestFolderAccess([
      handle(async () => "granted"),
      handle(async () => "denied"),
      handle(() => Promise.reject(new DOMException("no tap", "SecurityError"))),
    ]);
    expect(results).toEqual(["granted", "denied", "denied"]);
  });
});
