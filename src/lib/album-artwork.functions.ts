import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { findAlbumArtwork } from "./album-artwork.server";

export const getAlbumArtwork = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        artist: z.string().trim().min(1).max(300),
        album: z.string().trim().min(1).max(300),
      })
      .parse(input),
  )
  .handler(async ({ data }) => ({ url: await findAlbumArtwork(data.artist, data.album) }));

export const getArtistCoverOptions = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ artist: z.string().trim().min(1).max(300), album: z.string().trim().max(300), byAlbum: z.boolean().optional() }).parse(input))
  .handler(async ({ data }) => {
    const { searchArtistCovers, searchAlbumCovers } = await import("./album-artwork.server");
    return data.byAlbum ? searchAlbumCovers(data.artist) : searchArtistCovers(data.artist, data.album);
  });
