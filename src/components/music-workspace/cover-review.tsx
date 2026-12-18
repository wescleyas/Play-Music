import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Disc3, ImagePlus, LoaderCircle, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { reviewAlbumCovers, validateCoverImage } from "@/lib/album-cover-review";
import { songCount } from "@/lib/music";
import { useServerFn } from "@tanstack/react-start";
import { getArtistCoverOptions } from "@/lib/album-artwork.functions";
import { canFetchArtwork, type ArtworkCandidate } from "@/lib/album-artwork";
import { onMobileData } from "@/lib/data-saver";

/** Eager-loaded like device storage: local artwork editing is available offline. */
export function AlbumCoverReview({ workspace }: { workspace: MusicWorkspace }) {
  const { library, coversOpen, setCoversOpen, user } = workspace;
  const linkMode = !!workspace.coverLinkId;
  const link = coversOpen ? library.tracks.find((t) => t.id === workspace.coverLinkId && t.external_url) : undefined;
  const focusId = coversOpen ? (workspace.coverLinkId ?? workspace.coverAlbumId ?? null) : null;
  const rows = useMemo(
    () => linkMode ? link ? [{ album: { id: link.id, name: link.title, kind: "album" as const, local: true }, cover: link.cover, artist: link.artist, songs: 1 }] : [] : reviewAlbumCovers(library.collections, library.tracks, library.albumCovers),
    [library.collections, library.tracks, library.albumCovers, link, linkMode],
  );
  const [filter, setFilter] = useState<"missing" | "all">("missing");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ file: File; url: string; albumId: string } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const searchCovers = useServerFn(getArtistCoverOptions);
  const [searchAlbum, setSearchAlbum] = useState<string | null>(null);
  const [artist, setArtist] = useState("");
  const [options, setOptions] = useState<ArtworkCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  useEffect(() => {
    generation.current++;
    setDraft(null);
    setTarget(null);
    setError("");
    setSearchAlbum(null);
    setOptions([]);
    setSearching(false);
    setSearched(false);
    // Opened from an album's menu: show just that album, whether local or cloud, with or without cover.
    const focused = focusId ? library.collections.find((c) => c.id === focusId) : undefined;
    setQuery(focused?.name ?? "");
    setFilter(focusId ? "all" : "missing");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coversOpen, focusId, user?.id]);
  useEffect(
    () => () => {
      if (draft) URL.revokeObjectURL(draft.url);
    },
    [draft],
  );
  const preview = useRef<HTMLElement>(null);
  useEffect(() => {
    if (draft) preview.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [draft]);
  const missing = useMemo(() => rows.filter((r) => !r.cover).length, [rows]);
  const shown = useMemo(() => rows.filter(
    (r) =>
      (!focusId || r.album.id === focusId) &&
      (filter === "all" || !r.cover) &&
      `${r.album.name} ${r.artist}`
        .toLocaleLowerCase("pt-BR")
        .includes(query.toLocaleLowerCase("pt-BR")),
  ), [rows, filter, query, focusId]);
  const editing = draft ? rows.find((r) => r.album.id === draft.albumId) : undefined;

  async function choose(file: File, albumId: string) {
    const current = ++generation.current;
    let url: string | undefined;
    setError("");
    try {
      validateCoverImage(file);
      url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("Imagem inválida.");
      if (current !== generation.current) {
        URL.revokeObjectURL(url);
        return;
      }
      setDraft({ file, url, albumId });
    } catch {
      if (url) URL.revokeObjectURL(url);
      if (current === generation.current)
        setError("Não foi possível abrir a imagem. Escolha um arquivo JPG, PNG ou WebP válido.");
    }
  }
  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    setError("");
    try {
      if (linkMode) {
        if (!link || link.id !== draft.albumId) throw new Error("Link indisponível. Abra a capa novamente.");
        await library.replaceLinkCover(link, draft.file);
      }
      else await library.replaceAlbumCover(draft.albumId, draft.file);
      setDraft(null);
      toast.success(link ? "Capa do link salva" : "Capa do álbum atualizada");
      setCoversOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar a capa. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  function allowSearch() {
    if (canFetchArtwork(navigator.onLine, onMobileData())) return true;
    setError("Sem internet. Você pode escolher uma imagem do aparelho.");
    return false;
  }
  async function findCovers() {
    if (!artist.trim() || !searchAlbum || !allowSearch()) return;
    const current = ++generation.current;
    const album = rows.find((row) => row.album.id === searchAlbum);
    setSearching(true);
    setSearched(false);
    setOptions([]);
    setError("");
    try {
      const found = await searchCovers({ data: { artist: artist.trim(), album: album?.album.name || "", byAlbum: true } });
      if (current === generation.current) { setOptions(found); setSearched(true); }
    } catch {
      if (current === generation.current) setError("Não foi possível pesquisar as capas. Tente novamente.");
    } finally {
      if (current === generation.current) setSearching(false);
    }
  }
  async function chooseOnline(option: ArtworkCandidate) {
    if (!searchAlbum || searching || !allowSearch()) return;
    const albumId = searchAlbum;
    const current = ++generation.current;
    setSearching(true);
    setError("");
    try {
      const response = await fetch(option.url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("Imagem indisponível");
      const blob = await response.blob();
      if (current !== generation.current) return;
      setSearching(false);
      await choose(new File([blob], "capa.jpg", { type: blob.type }), albumId);
    } catch {
      if (current === generation.current) setError("Não foi possível abrir esta capa. Escolha outra ou uma imagem do aparelho.");
    } finally {
      if (current === generation.current) setSearching(false);
    }
  }

  return (
    <Dialog
      open={coversOpen}
      onOpenChange={(open) => {
        if (!saving) setCoversOpen(open);
      }}
    >
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl"
        onInteractOutside={(e) => {
          if (saving) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{linkMode ? "Capa do link" : "Capas dos álbuns"}</DialogTitle>
          <DialogDescription>
            {link ? `${link.title} · Capa do link` : `${missing} sem capa · ${rows.length} álbuns`}
          </DialogDescription>
        </DialogHeader>
        <input
          ref={input}
          className="hidden"
          type="file"
          accept="image/*"
          aria-label="Escolher imagem de capa"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && target) void choose(file, target);
            e.target.value = "";
          }}
        />
        {!focusId && <><div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar capas">
          <Button
            size="sm"
            variant={filter === "missing" ? "secondary" : "ghost"}
            aria-pressed={filter === "missing"}
            onClick={() => setFilter("missing")}
          >
            Sem capa ({missing})
          </Button>
          <Button
            size="sm"
            variant={filter === "all" ? "secondary" : "ghost"}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            Todos ({rows.length})
          </Button>
        </div>
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar álbum para revisar capa"
            placeholder="Buscar álbum ou artista"
          />
        </div></>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {searchAlbum && !draft && (
          <section className="space-y-3 border-y border-border py-4" aria-label="Pesquisar capas do artista">
            <form className="flex min-w-0 gap-2" onSubmit={(event) => { event.preventDefault(); void findCovers(); }}>
              <Input className="min-w-0 flex-1" aria-label="Nome do álbum para pesquisar capas" placeholder="Nome do álbum" value={artist} maxLength={300} onChange={(event) => { generation.current++; setArtist(event.target.value); setOptions([]); setSearched(false); setSearching(false); }} />
              <Button type="submit" size="icon" aria-label="Pesquisar capas" title="Pesquisar capas" disabled={searching || !artist.trim()}>{searching ? <LoaderCircle className="animate-spin" /> : <Search />}</Button>
            </form>
            {searching && <p role="status" className="text-sm text-muted-foreground">Buscando capa…</p>}
            {searched && !options.length && <p role="status" className="text-sm text-muted-foreground">Nenhuma capa encontrada para esse álbum.</p>}
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {options.map((option) => (
                <Button key={option.url} variant="ghost" className="h-auto min-w-0 flex-col p-0 whitespace-normal" disabled={saving || searching} onClick={() => void chooseOnline(option)} aria-label={`Escolher capa ${option.album || option.artist}`}>
                  <img src={option.url} alt={option.album || option.artist} loading="lazy" decoding="async" className="aspect-square w-full rounded-md object-cover" />
                  <span className="w-full truncate text-xs">{option.album || option.artist}</span>
                </Button>
              ))}
            </div>
          </section>
        )}
        {draft && editing && (
          <section
            ref={preview}
            className="border-y border-border py-4 space-y-4"
            aria-label="Prévia da nova capa"
          >
            <div className="flex items-center gap-4">
              <img
                src={draft.url}
                alt={`Nova capa de ${editing.album.name}`}
                className="w-24 h-24 sm:w-32 sm:h-32 object-cover rounded-md shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs text-primary mb-1">Nova capa</p>
                <h3 className="font-semibold break-words">{editing.album.name}</h3>
                <p className="text-sm text-muted-foreground break-words">{editing.artist}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => void save()} disabled={saving || !!library.busy}>
                {saving ? <LoaderCircle className="animate-spin" /> : <Check />}Salvar capa
              </Button>
              <Button
                variant="ghost"
                disabled={saving}
                onClick={() => {
                  generation.current++;
                  setDraft(null);
                  setError("");
                }}
              >
                <X />
                Cancelar
              </Button>
            </div>
          </section>
        )}
        {draft ? null : library.loading ? (
          <p role="status" className="text-sm text-muted-foreground py-8">
            Carregando álbuns…
          </p>
        ) : shown.length ? (
          <ul className="divide-y divide-border">
            {shown.map((row) => (
              <li key={row.album.id} className="flex items-center gap-3 py-3">
                <div className="w-14 h-14 shrink-0 rounded-md overflow-hidden bg-muted flex items-center justify-center text-muted-foreground">
                  {row.cover ? (
                    <img
                      src={row.cover}
                      alt={`Capa de ${row.album.name}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3 size={24} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm break-words">{row.album.name}</p>
                  <p className="text-xs text-muted-foreground break-words">{row.artist}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {link ? "Link" : `${songCount(row.songs)} · ${row.album.local ? "Local" : "Nuvem"}`}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Pesquisar capas de ${row.album.name}`}
                  title="Pesquisar capas do artista"
                  disabled={saving || !!library.busy}
                  onClick={() => {
                    generation.current++;
                    setSearchAlbum(row.album.id);
                    setDraft(null);
                    setArtist(row.album.name);
                    setOptions([]);
                    setSearched(false);
                    setSearching(false);
                    setError("");
                  }}
                ><Search size={18} /></Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label={`${row.cover ? "Substituir" : "Escolher"} capa de ${row.album.name}`}
                  title={row.cover ? "Substituir capa" : "Escolher capa"}
                  disabled={saving || !!library.busy}
                  onClick={() => {
                    setTarget(row.album.id);
                    input.current?.click();
                  }}
                >
                  <ImagePlus size={18} />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="py-8 text-center text-muted-foreground">
            <Disc3 size={32} className="mx-auto mb-3" />
            <p className="text-sm">
              {query
                ? "Nenhum álbum encontrado."
                : !rows.length
                  ? "Nenhum álbum na biblioteca."
                  : "Todos os álbuns têm capa."}
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
