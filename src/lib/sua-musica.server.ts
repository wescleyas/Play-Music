import { z } from "zod";
import { matchingSuaMusicaUrl, suaMusicaAlbumQuery } from "./sua-musica";

const releaseSchema = z.object({
  title: z.string(),
  nome: z.string(),
  username: z.string(),
  slug: z.string(),
  liberado: z.coerce.number(),
  isverified: z.coerce.number().default(0),
});

export async function resolveSuaMusicaAlbum(artist: string, title: string) {
  const url = new URL("https://app.suamusica.com.br/v2/search/presearch");
  url.searchParams.set("term", suaMusicaAlbumQuery(artist, title));
  const response = await fetch(url, {
    headers: { appplatform: "web" },
    signal: AbortSignal.timeout(15_000),
    redirect: "manual",
  });
  if (!response.ok) throw new Error("Não foi possível consultar o Sua Música. Tente novamente.");
  const result = z
    .object({ data: z.object({ cds: z.array(z.unknown()) }) })
    .parse(await response.json());
  const rows = result.data.cds.flatMap((row) => {
    const parsed = releaseSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  return matchingSuaMusicaUrl(artist, title, rows);
}
