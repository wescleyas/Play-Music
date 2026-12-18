import { describe, expect, it } from "vitest";
import { browseTracks, browseCollections, visibleSelection } from "./music-browse";
const rows = [
  { id: "1", album_id: "a", title: "Zebra", artist: "Ana", duration: 20, local: true },
  { id: "2", album_id: "b", title: "Amor", artist: "Zeca", duration: 90 },
  {
    id: "3",
    album_id: "a",
    title: "Brisa",
    artist: "Bia",
    duration: 50,
    local: true,
    external_url: "https://youtu.be/abcdefghijk",
  },
];
describe("music browsing", () => {
  it("filters device tracks including device links", () =>
    expect(browseTracks(rows, "", "local", "original").map((t) => t.id)).toEqual(["1", "3"]));
  it("filters cloud tracks", () =>
    expect(browseTracks(rows, "", "cloud", "original").map((t) => t.id)).toEqual(["2"]));
  it("sorts by title without changing source order", () => {
    expect(browseTracks(rows, "", "all", "title").map((t) => t.id)).toEqual(["2", "3", "1"]);
    expect(rows.map((t) => t.id)).toEqual(["1", "2", "3"]);
  });
  it("sorts by artist", () =>
    expect(browseTracks(rows, "", "all", "artist").map((t) => t.id)).toEqual(["1", "3", "2"]));
  it("sorts longest first", () =>
    expect(browseTracks(rows, "", "all", "duration").map((t) => t.id)).toEqual(["2", "3", "1"]));
  it("combines search with storage filter", () =>
    expect(browseTracks(rows, "Zeca", "local", "title")).toEqual([]));
  it("filters and sorts folders", () =>
    expect(
      browseCollections(
        [
          { id: "1", name: "Z", kind: "album", local: true },
          { id: "2", name: "A", kind: "album" },
        ],
        "",
        "cloud",
        "title",
      ).map((c) => c.id),
    ).toEqual(["2"]));
  it("restricts actions to visible selected songs", () =>
    expect(visibleSelection(rows.slice(0, 2), new Set(["1", "3"])).map((t) => t.id)).toEqual([
      "1",
    ]));
});
