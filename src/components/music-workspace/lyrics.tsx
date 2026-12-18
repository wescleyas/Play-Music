import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import type { MusicTrack } from "@/lib/music";

type State = { id: string; status: "loading" | "done" | "none"; text?: string | undefined };

/** Lyrics from LRCLIB's free public catalog, matched by artist and title. */
export function Lyrics({ track }: { track: MusicTrack }) {
  const [state, setState] = useState<State | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setState({ id: track.id, status: "loading" });
    const params = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    const q = new URLSearchParams({ q: `${track.artist} ${track.title}` });
    (async () => {
      try {
        let res = await fetch(`https://lrclib.net/api/get?${params}`, {
          signal: controller.signal,
        });
        let text: string | undefined;
        if (res.ok) text = (await res.json()).plainLyrics;
        if (!text) {
          res = await fetch(`https://lrclib.net/api/search?${q}`, { signal: controller.signal });
          if (res.ok) {
            const rows = (await res.json()) as { plainLyrics?: string }[];
            text = rows.find((r) => r.plainLyrics)?.plainLyrics;
          }
        }
        setState({ id: track.id, status: text ? "done" : "none", text });
      } catch {
        if (!controller.signal.aborted) setState({ id: track.id, status: "none" });
      }
    })();
    return () => controller.abort();
  }, [track.id, track.title, track.artist]);
  return (
    <div className="lyrics-panel" aria-live="polite">
      {!state || state.status === "loading" ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircle className="animate-spin" size={16} /> Buscando letra…
        </p>
      ) : state.status === "none" ? (
        <p className="text-muted-foreground">Letra não encontrada para esta música.</p>
      ) : (
        <p className="whitespace-pre-line">{state.text}</p>
      )}
    </div>
  );
}
