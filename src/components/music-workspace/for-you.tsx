import { Disc3 } from "lucide-react";
import { useMemo } from "react";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";

/** "Para você": continue listening and recent albums, built from device history. */
export function ForYou({ workspace }: { workspace: MusicWorkspace }) {
  const { library, navigate, setSelected } = workspace;
  const albums = useMemo(
    () =>
      library.collections
        .filter((c) => c.kind === "album" && (library.index.tracksByCollection.get(c.id)?.length || 0) > 0)
        .slice(-10)
        .reverse(),
    [library.collections, library.index],
  );
  if (!albums.length) return null;
  return (
    <section className="for-you" aria-label="Para você">
      <h2>Para você</h2>
      {albums.length > 0 && (
        <div className="for-you-shelf">
          <h3>Adicionados recentemente</h3>
          <div className="for-you-row">
            {albums.map((c) => {
              const cover = library.index.tracksByCollection.get(c.id)?.find((t) => t.cover)?.cover;
              return (
                <button key={c.id} type="button" className="for-you-card" onClick={() => {
                    navigate("albums");
                    setSelected(c.id);
                  }}>
                  <span className="for-you-art">
                    {cover ? <img src={cover} alt="" loading="lazy" /> : <Disc3 size={30} />}
                  </span>
                  <strong>{c.name}</strong>
                  <span>{c.local ? "No aparelho" : "Na nuvem"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
