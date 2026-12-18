import { describe, expect, it } from "vitest";
import { albumEntryNames, albumFolderPath, safeFileName } from "./album-export";

describe("album export names", () => {
  it("numbers tracks in album order", () => {
    expect(albumEntryNames(["Intro", "Fim"])).toEqual(["01 - Intro.mp3", "02 - Fim.mp3"]);
  });
  it("removes characters invalid in file names", () => {
    expect(safeFileName('A/B:C?"')).toBe("A_B_C__");
  });
  it("saves Android albums under the Music Online folder", () => {
    expect(albumFolderPath("Ao Vivo")).toBe("Music Online/Ao Vivo");
  });
});
