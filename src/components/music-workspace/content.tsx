import { lazy, Suspense, useEffect, useState } from "react";
import { OfflineAlbumActions, OfflineAlbumTrigger, OfflineAlbumCheckbox, OfflineAlbumResults } from "./offline-albums";
const MusicAbout = lazy(() => import("./about").then((m) => ({ default: m.MusicAbout })));
import {
  Headphones,
  ListMusic,
  Folder,
  Plus,
  ArrowUpRight,
  Link2,
  Music2,
  Play,
  Shuffle,
  ChevronLeft,
  Disc3,
  LayoutGrid,
  List,
  LoaderCircle,
  X,
  CheckSquare,
  ListChecks,
  CloudUpload,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { songCount, formatTime } from "@/lib/music";
import { ForYou } from "./for-you";
import { TrackRows } from "./track-rows";
import { AlbumCard } from "./album-card";
import { AlbumPickActions } from "./album-pick-actions";
import { BrowseControls, TrackActions } from "./browse-controls";
import { useCoverTint } from "@/hooks/use-cover-tint";
import { useProgressiveList } from "@/hooks/use-progressive-list";

export function MusicContent({ workspace }: { workspace: MusicWorkspace }) {
  const {
    user,
    ready,
    library,
    player,
    queryClient,
    view,
    selected,
    setSelected,
    search,
    activeCollection,
    accountName,
    filteredTracks,
    filteredCollections,
    grid,
    setGrid,
    showModal,
    openImport,
    navigate,
  } = workspace;
  const [highlightedAlbum, setHighlightedAlbum] = useState<string | null>(null);
  useEffect(() => {
    setHighlightedAlbum(null);
  }, [view, selected, search, user?.id]);
  const albumCover = selected
    ? library.index.tracksByCollection.get(selected)?.find((t) => t.cover)?.cover
    : undefined;
  const tint = useCoverTint(albumCover, selected || "");
  const albumList = useProgressiveList(
    filteredCollections.length,
    `${view}:${search}:${workspace.storage}:${workspace.sort}:${user?.id}`,
    48,
  );
  // Until the sign-in check finishes we don't know whether a library is coming.
  const pending = !ready || library.loading;
  return (
    <main
      key={`${view}:${selected || ""}`}
      className={`page-content view-enter ${selected ? "album-tinted" : ""} ${view === "library" && !selected ? "library-view" : ""}`}
      style={selected ? ({ "--album-tint": tint } as React.CSSProperties) : undefined}
      aria-busy={pending}
    >
      <div className={selected ? "album-hero" : "page-heading"}>
        {selected && (
          <div className="album-hero-art">
            {albumCover ? <img src={albumCover} alt="" /> : <Disc3 size={64} />}
          </div>
        )}
        <div className="min-w-0">
          <h1>
            {activeCollection?.name ||
              {
                library: "Sua biblioteca",
                albums: "Seus álbuns",
                about: "Sobre o Music Online",
                links: "Links",
              }[view]}
          </h1>
          {selected && (
            <p className="album-hero-eyebrow">
              {activeCollection?.kind === "playlist" ? "Coleção" : "Álbum"}
              {filteredTracks[0]?.artist ? ` · ${filteredTracks[0].artist}` : ""}
            </p>
          )}
          <p className="text-sm text-muted-foreground mt-2">
            {selected
              ? `${songCount(filteredTracks.length)}${filteredTracks.length ? ` · ${formatTime(filteredTracks.reduce((n, t) => n + (t.duration || 0), 0))}` : ""}${search ? (filteredTracks.length === 1 ? " encontrada" : " encontradas") : ""} · ${activeCollection?.local ? "Local" : "Nuvem"}`
              : search
                ? `Resultados para “${search}”`
                : user
                  ? `Bom te ver, ${accountName || "de volta"}. O que vamos ouvir hoje?`
                  : "Um lugar para tudo o que você gosta de ouvir."}
          </p>
          {selected && (
            <div className="album-hero-actions">
              <Button size="icon" variant="outline" className="shrink-0" aria-label="Voltar" onClick={() => setSelected(null)}>
                <ChevronLeft />
              </Button>
              <Button
                disabled={!filteredTracks.length}
                onClick={() => {
                  player.setShuffle(false);
                  const first = filteredTracks[0];
                  if (first) void player.play(first, filteredTracks);
                }}
              >
                <Play fill="currentColor" />
                Reproduzir
              </Button>
              <Button
                size="icon"
                variant="outline"
                className="album-hero-icon"
                title="Aleatório"
                aria-label="Aleatório"
                disabled={!filteredTracks.length}
                onClick={() => {
                  player.setShuffle(true);
                  const pick = filteredTracks[Math.floor(Math.random() * filteredTracks.length)];
                  if (pick) void player.play(pick, filteredTracks);
                }}
              >
                <Shuffle />
              </Button>
              <Button size="icon" variant="outline" className="album-hero-icon" title="Fila" aria-label="Fila" onClick={() => workspace.showModal("queue")}>
                <ListMusic />
              </Button>
              <Button
                size="icon"
                variant={workspace.selecting ? "secondary" : "outline"}
                className="album-hero-icon"
                title={workspace.selecting ? "Cancelar seleção" : "Selecionar"}
                aria-label={workspace.selecting ? "Cancelar seleção" : "Selecionar"}
                aria-pressed={workspace.selecting}
                disabled={!filteredTracks.length || workspace.selectionBusy}
                onClick={() => {
                  workspace.setSelecting(!workspace.selecting);
                  workspace.setSelectedTrackIds(new Set());
                }}
              >
                {workspace.selecting ? <X /> : <CheckSquare />}
              </Button>
            </div>
          )}
        </div>
      </div>
      {library.importProgress?.offline ? null : library.importProgress ? (
        <div className="notice flex-col items-stretch" role="status" aria-live="polite">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 font-medium">
              {library.importProgress.waiting ? <RefreshCw size={18} className="shrink-0" /> : <CloudUpload size={18} className="shrink-0" />}
              {library.importProgress.cancelling
                ? "Cancelando envio…"
                : library.importProgress.waiting
                  ? "Conexão interrompida · nova tentativa automática"
                  : library.importProgress.phase === "preparing"
                ? "Preparando pastas…"
                : library.importProgress.offline
                  ? "Baixando para ouvir off-line"
                  : library.importProgress.syncing
                    ? "Salvando na nuvem"
                    : library.importProgress.local
                      ? "Lendo arquivos locais"
                      : "Importando para a nuvem"}
            </span>
            <div className="flex items-center gap-2">
            <strong>
              {library.importProgress.total > 0 ? Math.min(100, Math.round((library.importProgress.saved / library.importProgress.total) * 100)) : 0}% salvo
            </strong>
            {!library.importProgress.local && (
              <Button
                variant="ghost"
                size="icon"
                title="Cancelar envio para a nuvem"
                aria-label="Cancelar envio para a nuvem"
                disabled={library.importProgress.cancelling}
                onClick={library.cancelCloudImport}
              >
                <X />
              </Button>
            )}
            </div>
          </div>
          <progress
            className="h-2 w-full accent-primary"
            aria-label="Progresso da importação"
            max={Math.max(1, library.importProgress.total)}
            value={library.importProgress.saved}
          />
          <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
            <span>{library.importProgress.saved} de {library.importProgress.total} músicas salvas</span>
            <span>{library.importProgress.processed} arquivos processados</span>
          </div>
          {library.importProgress.waiting && !library.importProgress.cancelling && (
            <p className="text-sm text-muted-foreground">As músicas já salvas estão preservadas. O envio continua quando a conexão voltar.</p>
          )}
        </div>
      ) : (
        library.busy && (
          <div className="notice" role="status" aria-live="polite">
            <LoaderCircle className="animate-spin" size={17} />
            {library.busy}
          </div>
        )
      )}
      <OfflineAlbumResults workspace={workspace} />
      {pending && (
        // Screen-reader only: the skeleton rows below hold the layout so nothing jumps.
        <span className="sr-only" role="status">
          Carregando sua coleção…
        </span>
      )}
      {library.error && (
        <div className="notice text-destructive" role="alert">
          Não foi possível carregar sua coleção.{" "}
          <Button
            variant="link"
            onClick={() => void queryClient.invalidateQueries({ queryKey: ["music"] })}
          >
            Tentar novamente
          </Button>
        </div>
      )}
      {view !== "about" && <BrowseControls workspace={workspace} />}
      {selected ? (
        <section className="mt-4">
          {filteredTracks.length ? (
            <TrackRows rows={filteredTracks} workspace={workspace} />
          ) : (
            <div className="empty-tracks">
              <ListMusic size={32} />
              <h3>
                {search
                  ? "Nenhuma música encontrada"
                  : activeCollection?.kind === "playlist"
                    ? "Um novo mix, uma página em branco."
                    : "Seu álbum está esperando o primeiro play."}
              </h3>
              {!search && (
                <Button
                  variant="outline"
                  onClick={() =>
                    activeCollection?.kind === "album"
                      ? openImport(false, activeCollection.id)
                      : navigate("library")
                  }
                >
                  {activeCollection?.kind === "album"
                    ? "Adicionar músicas"
                    : "Escolher músicas na biblioteca"}
                </Button>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {view === "about" && !search ? <Suspense fallback={<Skeleton className="h-64 w-full" />}><MusicAbout /></Suspense> : null}
          {view === "albums" && (
            <section className="mt-8">
              <div className="section-heading">
                <div>
                  <h2>
                    Seus álbuns
                    <span className="count-label">{filteredCollections.length}</span>
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="view-toggle">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={workspace.pickingAlbums ? "text-primary bg-accent" : "text-muted-foreground"}
                      aria-label={workspace.pickingAlbums ? "Cancelar seleção de álbuns" : "Selecionar álbuns"}
                      aria-pressed={workspace.pickingAlbums}
                      title={workspace.pickingAlbums ? "Cancelar seleção" : "Selecionar álbuns"}
                      disabled={!filteredCollections.length}
                      onClick={() => {
                        workspace.setPickingAlbums(!workspace.pickingAlbums);
                        workspace.setPickedAlbumIds(new Set());
                        workspace.setSelectingAlbums(false);
                      }}
                    >
                      <ListChecks size={15} />
                    </Button>
                    <OfflineAlbumTrigger workspace={workspace} />
                    <Button
                      variant="ghost"
                      size="icon"
                      className={grid ? "text-primary bg-accent" : "text-muted-foreground"}
                      aria-label="Visualizar em grade"
                      aria-pressed={grid}
                      disabled={!filteredCollections.length}
                      title="Grade"
                      onClick={() => setGrid(true)}
                    >
                      <LayoutGrid size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={!grid ? "text-primary bg-accent" : "text-muted-foreground"}
                      aria-label="Visualizar em lista"
                      aria-pressed={!grid}
                      disabled={!filteredCollections.length}
                      title="Lista"
                      onClick={() => setGrid(false)}
                    >
                      <List size={15} />
                    </Button>
                  </div>
                </div>
              </div>
              <OfflineAlbumActions workspace={workspace} />
              <AlbumPickActions workspace={workspace} albums={filteredCollections} />
              {pending && !filteredCollections.length ? (
                <div className="album-grid" aria-hidden="true">
                  {[0, 1, 2, 3].map((item) => (
                    <div key={item} className="space-y-3">
                      <Skeleton className="aspect-square bg-muted" />
                      <Skeleton className="h-4 w-3/4 bg-muted" />
                      <Skeleton className="h-3 w-1/2 bg-muted" />
                    </div>
                  ))}
                </div>
              ) : filteredCollections.length ? (
                <>
                  <div className={grid ? "album-grid" : "album-list"}>
                    {filteredCollections.slice(0, albumList.count).map((c, i) => (
                      <div key={c.id}>
                        <OfflineAlbumCheckbox workspace={workspace} albumId={c.id} name={c.name} />
                        <AlbumCard
                          collection={c}
                          index={i}
                          workspace={workspace}
                          highlighted={highlightedAlbum === c.id}
                          onHighlight={() => setHighlightedAlbum(c.id)}
                        />
                      </div>
                    ))}
                    {!albumList.hasMore && (
                      <Button
                        variant="ghost"
                        className="new-album"
                        onClick={() =>
                          workspace.storage === "local"
                            ? openImport(true, undefined, "local")
                            : user
                              ? openImport(true, undefined, "cloud")
                              : workspace.setAccount(true)
                        }
                      >
                        <div className="new-album-icon">
                          <Plus size={24} />
                        </div>
                        <span>Adicionar álbum</span>
                      </Button>
                    )}
                  </div>
                  {albumList.hasMore && (
                    <div ref={albumList.sentinel} className="h-px" aria-hidden="true" />
                  )}
                </>
              ) : search ? (
                <div className="empty-state" role="status">
                  <Disc3 size={30} />
                  <strong>Nenhum álbum encontrado para “{search}”</strong>
                  <span>Confira a escrita ou tente outro nome.</span>
                  <Button variant="ghost" onClick={() => workspace.setSearch("")}>Limpar busca</Button>
                </div>
              ) : workspace.storage !== "all" ? (
                <div className="empty-state" role="status">
                  <Disc3 size={30} />
                  <strong>Nenhum álbum {workspace.storage === "local" ? "no aparelho" : "na nuvem"} ainda</strong>
                  <span>
                    {workspace.storage === "local"
                      ? "Abra músicas do seu aparelho para ouvir agora. Nada é copiado nem enviado."
                      : "Envie uma pasta para ouvir em qualquer aparelho."}
                  </span>
                  <Button
                    onClick={() =>
                      workspace.storage === "local"
                        ? openImport(true, undefined, "local")
                        : user
                          ? openImport(true, undefined, "cloud")
                          : workspace.setAccount(true)
                    }
                  >
                    <Plus />
                    {workspace.storage === "local" ? "Abrir músicas" : user ? "Importar para a nuvem" : "Entrar para usar a nuvem"}
                  </Button>
                  <Button variant="ghost" onClick={() => workspace.setStorage("all")}>Ver todos</Button>
                </div>
              ) : (
                <div className="import-grid">
                  <Button variant="ghost" className="import-card" onClick={() => openImport(true)}>
                    <div className="import-art folder-art">
                      <Folder size={44} />
                      <span className="art-corner">01</span>
                    </div>
                    <div className="import-card-copy">
                      <strong>Uma pasta. Um álbum.</strong>
                      <span>Importar pasta de músicas</span>
                    </div>
                    <ArrowUpRight size={19} />
                  </Button>
                  <Button variant="ghost" className="import-card" onClick={() => openImport(false)}>
                    <div className="import-art file-art">
                      <Disc3 size={46} />
                      <span className="art-corner">02</span>
                    </div>
                    <div className="import-card-copy">
                      <strong>Faixa por faixa.</strong>
                      <span>Adicionar arquivos MP3</span>
                    </div>
                    <ArrowUpRight size={19} />
                  </Button>
                  <Button variant="ghost" className="import-card" onClick={() => showModal("link")}>
                    <div className="import-art link-art">
                      <Link2 size={42} />
                      <span className="art-corner">03</span>
                    </div>
                    <div className="import-card-copy">
                      <strong>Além da sua coleção.</strong>
                      <span>Adicionar um link</span>
                    </div>
                    <ArrowUpRight size={19} />
                  </Button>
                </div>
              )}
            </section>
          )}
          {view === "library" && !search && !pending && <ForYou workspace={workspace} />}
          {view === "library" && !search && pending && (
            <section className="for-you" aria-hidden="true">
              <Skeleton className="h-7 w-32" />
              <div className="for-you-shelf">
                <Skeleton className="mb-3 h-5 w-44" />
                <div className="for-you-row">
                  {[0, 1, 2].map((id) => <div key={id} className="for-you-card"><Skeleton className="aspect-square w-full" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>)}
                </div>
              </div>
            </section>
          )}
          {(view === "library" || view === "links" || !!search) && (
            <section className="mt-8">
              <div className="section-heading">
                <h2>
                  {view === "links"
                    ? "Da internet para o seu play"
                    : search
                      ? "Músicas encontradas"
                      : "Suas músicas"}
                  <span className="count-label">{filteredTracks.length}</span>
                </h2>
              </div>
              {pending && !filteredTracks.length ? (
                <div className="space-y-3 py-4" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
                    <Skeleton key={item} className="h-14 w-full bg-muted" />
                  ))}
                </div>
              ) : filteredTracks.length ? (
                <>
                  <TrackActions workspace={workspace} />
                  <TrackRows rows={filteredTracks} workspace={workspace} />
                </>
              ) : (
                <div className="empty-library-line">
                  <Music2 size={20} />
                  <span>
                    {workspace.storage !== "all"
                      ? `Nenhuma música ${workspace.storage === "local" ? "local" : "na nuvem"}${search ? ` para “${search}”` : ""}.`
                      : search
                        ? "Nenhuma música encontrada."
                        : view === "links"
                          ? "Seus links favoritos vão aparecer aqui."
                          : "Sua coleção está pronta para receber a primeira música."}
                  </span>
                  {workspace.storage !== "all" && view !== "links" && (
                    <Button variant="ghost" onClick={() => workspace.setStorage("all")}>Ver todos</Button>
                  )}
                  {view === "links" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Adicionar link"
                      title="Adicionar link"
                      onClick={() => showModal("link")}
                    >
                      <Link2 />
                    </Button>
                  )}
                  {view === "library" && !search && (
                    <Button
                      className="empty-library-add"
                      disabled={!!library.busy}
                      onClick={() => workspace.storage === "cloud"
                        ? user ? openImport(true, undefined, "cloud") : workspace.setAccount(true)
                        : openImport(false, undefined, "local")}
                    >
                      <Plus />
                      Adicionar música
                    </Button>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
      <footer className="content-foot">
        <span>Music Online</span>
        <span>
          Boa música. Sem fronteiras.
          <Headphones size={13} />
        </span>
      </footer>
    </main>
  );
}
