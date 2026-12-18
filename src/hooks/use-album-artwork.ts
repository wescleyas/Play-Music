import { useEffect, useRef, useState } from "react";
import { getAlbumArtwork } from "@/lib/album-artwork.functions";
import { artworkName, canFetchArtwork } from "@/lib/album-artwork";
import { deviceLibrary } from "@/lib/device-library";
import { onMobileData } from "@/lib/data-saver";
import { albumArtworkKey, type MusicCollection, type MusicTrack } from "@/lib/music";

/** Cache artwork bytes on the device; never fetch automatic covers on mobile data. */
export function useAlbumArtwork(
  collections: MusicCollection[],
  tracks: MusicTrack[],
  owner: string | undefined,
  persist: (collection: MusicCollection, url: string) => Promise<void>,
  revision = 0,
) {
  const [covers, setCovers] = useState<Record<string, string>>({});
  const attempted = useRef(new Set<string>());
  const urls = useRef(new Map<string, string>());
  const persistRef = useRef(persist);
  persistRef.current = persist;
  const [network, setNetwork] = useState(0);
  useEffect(() => {
    const retry = () => {
      attempted.current.clear();
      setNetwork((n) => n + 1);
    };
    const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
    window.addEventListener("online", retry);
    connection?.addEventListener("change", retry);
    return () => {
      window.removeEventListener("online", retry);
      connection?.removeEventListener("change", retry);
    };
  }, []);
  useEffect(() => {
    attempted.current.clear();
    setCovers({});
    return () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current.clear();
    };
  }, [owner]);
  useEffect(() => {
    let active = true;
    const inFlight = new Set<string>();
    const albums = collections.filter((c) => c.kind === "album");
    const albumIds = new Set(albums.map((album) => album.id));
    for (const [id, url] of urls.current) {
      if (albumIds.has(id)) continue;
      URL.revokeObjectURL(url);
      urls.current.delete(id);
    }
    const tracksByAlbum = new Map<string, MusicTrack[]>();
    for (const track of tracks) {
      const rows = tracksByAlbum.get(track.album_id);
      if (rows) rows.push(track);
      else tracksByAlbum.set(track.album_id, [track]);
    }
    let cursor = 0;
    const worker = async () => {
      while (active && cursor < albums.length) {
        const album = albums[cursor++];
        if (!album) continue;
        const rows = tracksByAlbum.get(album.id) || [];
        if (
          !rows.length ||
          (!album.cover_custom &&
            !album.cover_path &&
            rows.some((t) => t.cover?.startsWith("blob:")))
        )
          continue;
        const artist = rows.find(
          (t) => !["artista desconhecido", "link externo", ""].includes(artworkName(t.artist)),
        )?.artist;
        const title = rows.find((t) => t.album_title)?.album_title || album.name;
        const key = `${owner || "device"}:${album.id}:${artist}:${title}:${album.cover_url || ""}:${album.cover_path || ""}:${revision}`;
        if (attempted.current.has(key)) continue;
        attempted.current.add(key);
        inFlight.add(key);
        try {
          const cacheKey = albumArtworkKey(album);
          const stored = await deviceLibrary.loadArtwork(cacheKey).catch(() => undefined);
          let blob = stored;
          let remote = album.cover_url;
          if (!blob && canFetchArtwork(navigator.onLine, onMobileData())) {
            if (!remote && artist && !album.cover_path && !album.cover_custom) {
              remote = (await getAlbumArtwork({ data: { artist, album: title } })).url;
            }
            if (!active) return;
            if (remote) {
              const response = await fetch(remote, { signal: AbortSignal.timeout(12000) });
              if (response.ok) {
                const downloaded = await response.blob();
                if (downloaded.type.startsWith("image/") && downloaded.size <= 5_000_000) {
                  blob = downloaded;
                  await deviceLibrary.saveArtwork(cacheKey, blob).catch(() => undefined);
                }
              }
            }
          }
          if (!active) return;
          if (blob) {
            const url = URL.createObjectURL(blob);
            const previous = urls.current.get(album.id);
            urls.current.set(album.id, url);
            if (previous) URL.revokeObjectURL(previous);
            setCovers((c) => ({ ...c, [album.id]: url }));
          }
          if (remote && remote !== album.cover_url && active) {
            await persistRef.current(album, remote);
          }
        } catch {
          // Offline/service errors do not interrupt listening; retry after reconnection.
          attempted.current.delete(key);
        } finally {
          inFlight.delete(key);
        }
      }
    };
    void Promise.all([worker(), worker()]);
    return () => {
      active = false;
      inFlight.forEach((key) => attempted.current.delete(key));
    };
  }, [collections, tracks, owner, network, revision]);
  return covers;
}
