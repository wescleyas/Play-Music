import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const getLinkArtwork = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ url: z.string().url().max(2048), title: z.string().trim().min(1).max(300) }).parse(input))
  .handler(async ({ data }) => {
    const { resolveLinkArtwork } = await import("./link-artwork.server");
    return resolveLinkArtwork(data.url, data.title);
  });