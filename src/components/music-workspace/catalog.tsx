import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search, LoaderCircle, ExternalLink, Disc3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { searchCatalog, getDiscoveryAlbums } from "@/lib/music-catalog.functions";
import { latestDiscoveryAlbums, mergeCatalogArtists, type CatalogAlbum, type CatalogArtist } from "@/lib/music-catalog";
import { openInAppBrowser } from "@/lib/native-links";
import { youtubeMusicSearchUrl } from "@/lib/youtube-links";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";

export function MusicCatalog({ workspace }: { workspace: MusicWorkspace }) {
  const search = useServerFn(searchCatalog);
  const readDiscovery = useServerFn(getDiscoveryAlbums);
  const [artist, setArtist] = useState("");
  const [albums, setAlbums] = useState<CatalogAlbum[]>([]);
  const [matches, setMatches] = useState<CatalogArtist[]>([]);
  const [matchedArtist, setMatchedArtist] = useState("");
  const [searchedTerm, setSearchedTerm] = useState("");
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [albumsLoading, setAlbumsLoading] = useState(false);
  const searchVersion = useRef(0);
  const artistVersion = useRef(0);
  useEffect(() => () => {
    searchVersion.current++;
    artistVersion.current++;
  }, []);

  async function chooseArtist(match: CatalogArtist) {
    const version = ++artistVersion.current;
    setMatchedArtist(match.name);
    setAlbums(match.albums);
    setAlbumsLoading(true);
    try {
      const providers = match.providers.filter(
        (provider): provider is { source: "apple" | "musicbrainz" | "deezer" | "discogs"; id: string } =>
          ["apple", "musicbrainz", "deezer", "discogs"].includes(provider.source),
      ).slice(0, 8);
      const result = providers.length ? await readDiscovery({ data: { providers } }) : { albums: [] };
      if (version !== artistVersion.current) return;
      setAlbums([
        ...result.albums.map((album) => ({ ...album, artist: album.artist || match.name })),
        ...match.albums,
      ]);
    } catch {
      // Provider failures never hide releases that were already found.
      if (version === artistVersion.current) setAlbums(match.albums);
    } finally {
      if (version === artistVersion.current) setAlbumsLoading(false);
    }
  }

  async function findAlbums(event: React.FormEvent) {
    event.preventDefault();
    const version = ++searchVersion.current;
    const selectionVersion = ++artistVersion.current;
    setAlbumsLoading(false);
    setSearching(true);
    setAlbums([]);
    setMatches([]);
    setMatchedArtist("");
    setSearched(false);
    const term = artist.trim();
    const found: CatalogArtist[] = [];
    const sources = ["deezer", "apple", "musicbrainz", "blocsonic", "discogs", "lastfm", "enough_records"] as const;
    try {
      await Promise.all(sources.map(async (source) => {
        try {
          const result = await search({ data: { artist: term, source } });
          found.push(...result.artists);
          if (version === searchVersion.current) setMatches(mergeCatalogArtists(found));
        } catch { /* Show only successful results from independent searches. */ }
      }));
      if (version !== searchVersion.current) return;
      const artists = mergeCatalogArtists(found);
      window.__lovableEvents?.track?.("project.artist_search", { has_results: artists.length > 0 });
      setMatches(artists);
      if (artists[0] && artistVersion.current === selectionVersion) void chooseArtist(artists[0]);
      setSearchedTerm(term);
      setSearched(true);
    } finally {
      if (version === searchVersion.current) setSearching(false);
    }
  }

  const releases = useMemo(() => {
    return latestDiscoveryAlbums(albums);
  }, [albums]);

  function openYoutube(event: React.MouseEvent<HTMLAnchorElement>, album: CatalogAlbum) {
    workspace.addLinkFromYoutube(`${album.artist} - ${album.title}`);
    if (!(window as { Capacitor?: unknown }).Capacitor) return;
    event.preventDefault();
    const url = youtubeMusicSearchUrl(album.artist, album.title);
    void openInAppBrowser(url).then((opened) => {
      if (!opened) window.open(url, "_blank", "noreferrer");
    });
  }

  return (
    <Dialog open={workspace.catalogOpen} onOpenChange={workspace.setCatalogOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pesquisar lançamentos</DialogTitle>
          <DialogDescription>Artistas e álbuns</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void findAlbums(e)} className="flex gap-2">
          <Input aria-label="Artista ou banda no catálogo" placeholder="Artista ou banda" value={artist}
            onChange={(e) => setArtist(e.target.value)} minLength={2} maxLength={100} required autoFocus
            disabled={searching} className="min-w-0" />
          <Button type="submit" size="icon" aria-label="Pesquisar no catálogo" title="Pesquisar" disabled={searching}>
            {searching ? <LoaderCircle className="animate-spin" /> : <Search />}
          </Button>
        </form>
        {matches.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{matches.length === 1 ? "Artista encontrado" : "Artistas encontrados"}</p>
            <div className="flex max-h-40 overflow-y-auto flex-wrap gap-2">
              {matches.map((match) => (
                <Button key={match.name} className="h-auto min-h-9 max-w-full whitespace-normal text-left break-words"
                  size="sm" variant={matchedArtist === match.name ? "default" : "outline"}
                  aria-pressed={matchedArtist === match.name} onClick={() => void chooseArtist(match)}>
                  {match.name}
                </Button>
              ))}
            </div>
          </div>
        )}
        {albumsLoading && <p role="status" className="text-sm text-muted-foreground">Carregando álbuns…</p>}
        {searched && !releases.length && !searching && !albumsLoading && (
          <p role="status" className="text-sm text-muted-foreground">
            {matches.length ? `Nenhum álbum encontrado para ${matchedArtist}.` : `Nenhum artista encontrado para “${searchedTerm}”.`}
          </p>
        )}
        <div className="divide-y divide-border">
          {releases.map((album) => (
            <article key={album.id} className="py-4 first:pt-0 space-y-3">
              <div className="flex items-start gap-3">
                {album.cover ? <img src={album.cover} alt="" loading="lazy" decoding="async" className="size-16 shrink-0 rounded-md object-cover" />
                  : <Disc3 className="text-primary shrink-0 mt-1" size={30} />}
                <div className="min-w-0">
                  <h3 className="font-semibold break-words">{album.title}</h3>
                  <p className="text-sm text-muted-foreground break-words">{album.artist} · {new Date(album.date).getUTCFullYear()}</p>
                </div>
              </div>
              <Button variant="outline" size="sm" asChild>
                <a href={youtubeMusicSearchUrl(album.artist, album.title)} target="_blank" rel="noreferrer" onClick={(event) => openYoutube(event, album)}>
                  <ExternalLink /> Onde Baixar
                </a>
              </Button>
            </article>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
