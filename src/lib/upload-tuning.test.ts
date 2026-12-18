import { describe, expect, it } from "vitest";
import { skipDuplicateUploads, uploadConcurrencyFor, useResumableUpload } from "./upload-tuning";

const f = (name: string, size = 100) => ({ name, size });

describe("upload tuning", () => {
  it("uses more uploads on fast Wi-Fi and fewer on weak networks", () => {
    expect(uploadConcurrencyFor({ type: "wifi", downlink: 20 })).toBe(8);
    expect(uploadConcurrencyFor({ type: "cellular" })).toBe(3);
    expect(uploadConcurrencyFor({ effectiveType: "3g" })).toBe(2);
    expect(uploadConcurrencyFor({ effectiveType: "2g" })).toBe(1);
    expect(uploadConcurrencyFor({ saveData: true })).toBe(2);
  });
  it("skips songs already in the album and repeated picks", () => {
    const result = skipDuplicateUploads(
      [f("01 - Amor.mp3"), f("Saudade.mp3"), f("Saudade.mp3"), f("Nova.mp3")],
      ["Amor"],
    );
    expect(result.files.map((x) => x.name)).toEqual(["Saudade.mp3", "Nova.mp3"]);
    expect(result.skipped).toBe(2);
  });
  it("sends files above 6 MB in resumable pieces", () => {
    expect(useResumableUpload(5 * 1024 * 1024)).toBe(false);
    expect(useResumableUpload(7 * 1024 * 1024)).toBe(true);
  });
});
