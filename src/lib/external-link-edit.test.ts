import { expect, it } from "vitest";
import { externalLinkPatch } from "./external-link-edit";

const track = {
  id: "link",
  album_id: "links",
  title: "Original",
  artist: "",
  duration: 30,
  external_url: "https://example.com/old.mp3",
};
it("edits title and URL together while clearing the old duration", () => {
  expect(externalLinkPatch(track, " Novo título ", " https://example.com/new.mp3 ")).toEqual({
    title: "Novo título",
    external_url: "https://example.com/new.mp3",
    duration: 0,
  });
});
it("keeps playback metadata on title-only edits", () => {
  expect(externalLinkPatch(track, "Novo", track.external_url)).toEqual({
    title: "Novo",
    external_url: track.external_url,
  });
});
it("accepts official YouTube playlist URLs", () => {
  expect(
    externalLinkPatch(track, "Lista", "https://music.youtube.com/playlist?list=PLabcdefghijk")
      .external_url,
  ).toBe("https://music.youtube.com/playlist?list=PLabcdefghijk");
});
it("rejects unsupported or unsafe URLs before saving", () => {
  for (const url of [
    "javascript:alert(1)",
    "http://example.com/music.mp3",
    "https://example.com/page",
  ])
    expect(() => externalLinkPatch(track, "Nome", url)).toThrow();
});
