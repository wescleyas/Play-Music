import { describe, expect, it, vi, afterEach } from "vitest";
import { matchingSuaMusicaUrl, type SuaMusicaRelease } from "./sua-musica";
import { resolveSuaMusicaAlbum } from "./sua-musica.server";

const release: SuaMusicaRelease = {
  title: "Zé Vaqueiro - Diamante, Pt. 1 (Ao Vivo em Belém)",
  nome: "Zé Vaqueiro",
  username: "zevaqueiro",
  slug: "ze-vaqueiro-diamante-pt-1-ao-vivo-em-belem",
  liberado: 1,
  isverified: 1,
};
describe("exact Sua Música CD destinations", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("opens the exact result URL rather than an artist search", () => {
    expect(matchingSuaMusicaUrl("Zé Vaqueiro", "Diamante, Pt. 1", [release])).toBe(
      "https://suamusica.com.br/zevaqueiro/ze-vaqueiro-diamante-pt-1-ao-vivo-em-belem",
    );
  });
  it("does not substitute a different CD or volume", () => {
    expect(matchingSuaMusicaUrl("Zé Vaqueiro", "Balaio 2 (Ao Vivo)", [release])).toBeNull();
    expect(matchingSuaMusicaUrl("Zé Vaqueiro", "Diamante, Pt. 2", [release])).toBeNull();
  });
  it("does not use another uploader or an unreleased result", () => {
    expect(
      matchingSuaMusicaUrl("Zé Vaqueiro", "Diamante, Pt. 1", [
        { ...release, nome: "CDs Gravações" },
      ]),
    ).toBeNull();
    expect(
      matchingSuaMusicaUrl("Zé Vaqueiro", "Diamante, Pt. 1", [{ ...release, liberado: 0 }]),
    ).toBeNull();
  });
  it("does not allow paths outside the matching album page", () => {
    expect(
      matchingSuaMusicaUrl("Zé Vaqueiro", "Diamante, Pt. 1", [{ ...release, slug: "../busca" }]),
    ).toBeNull();
  });
  it("reads public CD metadata and ignores an incomplete row", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ data: { cds: [{ title: "bad" }, release] } })),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await resolveSuaMusicaAlbum("Zé Vaqueiro", "Diamante, Pt. 1")).toBe(
      "https://suamusica.com.br/zevaqueiro/ze-vaqueiro-diamante-pt-1-ao-vivo-em-belem",
    );
    const url = fetchMock.mock.calls[0]?.[0] as URL;
    expect(url.origin).toBe("https://app.suamusica.com.br");
    expect(url.searchParams.get("term")).toBe("Zé Vaqueiro diamante pt 1");
  });
  it("reports source failure without falling back to an artist search", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("blocked", { status: 403 })));
    await expect(resolveSuaMusicaAlbum("Zé Vaqueiro", "Diamante, Pt. 1")).rejects.toThrow(
      "Não foi possível consultar",
    );
  });
});
