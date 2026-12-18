// @vitest-environment node
import { expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { musicZip } from "./music-zip";
it("consumes files incrementally and preserves names and attribution", async () => {
  const visited: string[] = [];
  async function* entries() {
    for (const name of ["Album/one.mp3", "Album/two.mp3", "Album/LICENSE.txt"]) {
      visited.push(name);
      yield { name, blob: new Blob([name.endsWith("txt") ? "Artist · license" : "audio"]) };
    }
  }
  const blob = await musicZip(entries());
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  expect(Object.keys(files)).toEqual(visited);
  const license = files["Album/LICENSE.txt"];
  if (!license) throw new Error("Missing license");
  expect(strFromU8(license)).toBe("Artist · license");
});