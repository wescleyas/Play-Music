import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Disc3, Download, ExternalLink, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { getSuaMusicaAlbumUrl } from "@/lib/music-catalog.functions";
import { openInAppBrowser } from "@/lib/native-links";
import { albumAlternatives } from "@/lib/album-alternatives";

export function SuaMusicaLink({
  artist,
  title,
  cover,
  onYoutubeClosed,
}: {
  artist: string;
  title: string;
  cover?: string | undefined;
  onYoutubeClosed?: () => void;
}) {
  const resolve = useServerFn(getSuaMusicaAlbumUrl);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ url: string | null; error: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    void resolve({ data: { artist, title } }).then(
      (url) => {
        if (active) setResult({ url, error: false });
      },
      () => {
        if (active) setResult({ url: null, error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [artist, title, attempt, resolve]);

  if (result?.url) {
    const url = result.url;
    return (
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <Button
          size="sm"
          onClick={() => {
            setPreviewOpen(true);
            window.__lovableEvents?.track?.("project.cd_download_clicked", {});
          }}
        >
          <Download />
          Baixar CD
        </Button>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Prévia do CD</DialogTitle>
            <DialogDescription>Sua Música</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {cover ? (
              <img
                src={cover}
                alt={`Capa de ${title}`}
                className="mx-auto aspect-square w-full max-w-64 rounded-md object-cover"
              />
            ) : (
              <div className="mx-auto flex aspect-square w-full max-w-64 items-center justify-center rounded-md bg-muted">
                <Disc3 className="size-20 text-muted-foreground" aria-label="Álbum sem capa" />
              </div>
            )}
            <div className="space-y-1">
              <h3 className="text-lg font-semibold break-words">{title}</h3>
              <p className="text-sm text-muted-foreground break-words">{artist}</p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button asChild>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  if (!(window as { Capacitor?: unknown }).Capacitor) {
                    window.__lovableEvents?.track?.("project.sua_musica_album_opened", {
                      platform: "web",
                    });
                    return;
                  }
                  event.preventDefault();
                  void openInAppBrowser(url).then((opened) => {
                    if (opened) {
                      window.__lovableEvents?.track?.("project.sua_musica_album_opened", {
                        platform: "native",
                      });
                    } else {
                      window.open(url, "_blank", "noreferrer");
                      window.__lovableEvents?.track?.("project.sua_musica_album_opened", {
                        platform: "web",
                      });
                    }
                  });
                }}
              >
                <ExternalLink />
                Abrir no Sua Música
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  if (result && !result.error) {
    const links = albumAlternatives(artist, title);
    return (
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <Button size="sm" variant="outline" onClick={() => setPreviewOpen(true)}>
          <Download />
          Onde baixar
        </Button>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Não está no Sua Música</DialogTitle>
            <DialogDescription>
              Compre ou ouça “{title}” de {artist} em um serviço oficial.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {links.map((link) => (
              <li key={link.id}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 hover:bg-accent"
                  onClick={(event) => {
                    const native = !!(window as { Capacitor?: unknown }).Capacitor;
                    if (link.id === "youtube" && onYoutubeClosed) {
                      watchReturn(native, () => {
                        setPreviewOpen(false);
                        onYoutubeClosed();
                      });
                    }
                    if (!native) return;
                    event.preventDefault();
                    void openInAppBrowser(link.url).then((opened) => {
                      if (!opened) window.open(link.url, "_blank", "noreferrer");
                    });
                  }}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{link.label}</span>
                    <span className="block text-xs text-muted-foreground">{link.hint}</span>
                  </span>
                  <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
                </a>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Fechar</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={!result}
        onClick={() => setAttempt((value) => value + 1)}
      >
        {!result ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
        {!result ? "Localizando CD…" : "Tentar novamente"}
      </Button>
      {result?.error && (
        <span role="status" className="text-xs text-muted-foreground">
          Sua Música indisponível.
        </span>
      )}
    </div>
  );
}

/** Calls `done` once when the user comes back from the external YouTube Music page. */
function watchReturn(native: boolean, done: () => void) {
  if (native) {
    void import("@capacitor/browser").then(async ({ Browser }) => {
      const handle = await Browser.addListener("browserFinished", () => {
        void handle.remove();
        done();
      });
    });
    return;
  }
  let left = false;
  const onHide = () => {
    if (document.visibilityState === "hidden") left = true;
  };
  const onBack = () => {
    if (!left && document.visibilityState !== "visible") return;
    if (!left && !document.hasFocus()) return;
    window.removeEventListener("focus", onBack);
    document.removeEventListener("visibilitychange", onVisible);
    done();
  };
  const onVisible = () => {
    onHide();
    if (document.visibilityState === "visible" && left) onBack();
  };
  document.addEventListener("visibilitychange", onVisible);
  // Opening a new tab blurs this window; focus returns when that tab is closed.
  setTimeout(() => window.addEventListener("focus", onBack), 300);
}
