import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deviceLibrary } from "@/lib/device-library";
import { validateCoverImage } from "@/lib/album-cover-review";
import type { MusicTrack } from "@/lib/music";
import { useServerFn } from "@tanstack/react-start";
import { getLinkArtwork } from "@/lib/link-artwork.functions";
import { supabase } from "@/integrations/supabase/client";
import { MUSIC_BUCKET } from "@/lib/music-cloud";
import { versionedCoverPath } from "@/lib/music";

/** Cloud link covers live in the owner's storage folder, so every device shows the same image. */
export const linkCoverPath = (owner: string, trackId: string) => `${owner}/links/${trackId}/cover`;

/** Device links keep images on this device; cloud links sync images through the owner storage folder. */
const version = (path: string | null | undefined) => path ? `:${path.slice(path.lastIndexOf("/") + 1)}` : "";
const linkKey = (track: MusicTrack, owner: string | undefined) =>
  `link:${track.local ? "device" : owner || "signed-out"}:${track.id}${track.local ? "" : version(track.cover_path)}`;

export function useLinkArtwork(
  tracks: MusicTrack[],
  owner: string | undefined,
  onCloudCover?: (trackId: string, path: string) => Promise<void> | void,
) {
  const coverSaved = useRef(onCloudCover);
  coverSaved.current = onCloudCover;
  const lookup = useServerFn(getLinkArtwork);
  const currentTracks = useRef(tracks);
  currentTracks.current = tracks;
  const revisions = useRef(new Map<string, number>());
  const paths = new Map(tracks.filter((t) => t.external_url && t.cover_path).map((t) => [t.id, t.cover_path as string]));
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  const keys = tracks.filter((t) => t.external_url).map((t) => linkKey(t, owner)).sort().join("\n");
  const [covers, setCovers] = useState<Record<string, string>>({});
  const urls = useRef(new Map<string, string>());
  const attempted = useRef(new Set<string>());
  const identity = useRef(owner);
  const mounted = useRef(true);
  identity.current = owner;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    setCovers({});
    attempted.current.clear();
    return () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current.clear();
    };
  }, [owner]);
  useEffect(() => {
    let active = true;
    const list = keys ? keys.split("\n") : [];
    const keep = new Set(list);
    for (const [key, url] of urls.current) {
      if (keep.has(key)) continue;
      URL.revokeObjectURL(url);
      urls.current.delete(key);
      attempted.current.delete(key);
    }
    let cursor = 0;
    const worker = async () => {
      while (active && cursor < list.length) {
        const key = list[cursor++];
        if (!key || attempted.current.has(key)) continue;
        attempted.current.add(key);
        try {
          let blob = await deviceLibrary.loadArtwork(key);
          const [, scope, trackId] = key.split(":");
          if (!blob && owner && scope === owner && trackId && navigator.onLine) {
            const { data } = await supabase.storage.from(MUSIC_BUCKET)
              .download(pathsRef.current.get(trackId) || linkCoverPath(owner, trackId));
            if (data && data.size && active && identity.current === owner) {
              blob = data;
              await deviceLibrary.saveArtwork(key, data);
            }
          }
          if (!active) { attempted.current.delete(key); return; }
          if (blob && !urls.current.has(key)) urls.current.set(key, URL.createObjectURL(blob));
        } catch { attempted.current.delete(key); }
      }
    };
    void Promise.all(Array.from({ length: 4 }, worker)).then(() => {
      if (active) setCovers(Object.fromEntries(urls.current));
    });
    return () => { active = false; };
  }, [keys, owner]);
  const keyFor = useCallback((track: MusicTrack) => linkKey(track, owner), [owner]);
  const save = useCallback(async (track: MusicTrack, file: File) => {
    if (!track.external_url) throw new Error("Link indisponível.");
    validateCoverImage(file);
    const startOwner = owner;
    const key = keyFor(track);
    revisions.current.set(key, (revisions.current.get(key) ?? 0) + 1);
    await deviceLibrary.saveArtwork(key, file);
    let savedKey = key;
    if (!track.local && startOwner) {
      const path = versionedCoverPath(linkCoverPath(startOwner, track.id).replace(/\/cover$/, ""));
      const { error } = await supabase.storage.from(MUSIC_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw new Error("Não foi possível salvar a capa na sua conta.");
      const { error: rowError } = await supabase.from("tracks").update({ cover_path: path })
        .eq("id", track.id).eq("user_id", startOwner);
      if (rowError) throw new Error("Não foi possível salvar a capa na sua conta.");
      const old = track.cover_path;
      if (old && old !== path && old.startsWith(`${startOwner}/`))
        void supabase.storage.from(MUSIC_BUCKET).remove([old]).then(() => {}, () => {});
      savedKey = linkKey({ ...track, cover_path: path }, startOwner);
      await deviceLibrary.saveArtwork(savedKey, file);
      attempted.current.add(savedKey);
      if (mounted.current && identity.current === startOwner) await coverSaved.current?.(track.id, path);
    }
    if (!mounted.current || identity.current !== startOwner) throw new Error("A conta mudou. Abra o link novamente.");
    for (const k of new Set([key, savedKey])) {
      const previous = urls.current.get(k);
      if (previous) URL.revokeObjectURL(previous);
      urls.current.set(k, URL.createObjectURL(file));
    }
    setCovers(Object.fromEntries(urls.current));
  }, [keyFor, owner]);
  const automatic = useCallback(async (track: MusicTrack) => {
    if (!track.external_url || !navigator.onLine) return;
    const startOwner = owner;
    const key = keyFor(track);
    const revision = revisions.current.get(key) ?? 0;
    try {
      if (await deviceLibrary.loadArtwork(key)) return;
      const image = await lookup({ data: { url: track.external_url, title: track.title } });
      if (!image || !mounted.current || identity.current !== startOwner ||
        (revisions.current.get(key) ?? 0) !== revision ||
        !currentTracks.current.some((t) => t.id === track.id && t.external_url === track.external_url) ||
        await deviceLibrary.loadArtwork(key)) return;
      const bytes = Uint8Array.from(atob(image.base64), (c) => c.charCodeAt(0));
      await save(track, new File([bytes], "capa.jpg", { type: image.type }));
    } catch { /* Saving a link must succeed even offline or without a matching image. */ }
  }, [keyFor, lookup, owner, save]);
  return useMemo(() => ({ cover: (track: MusicTrack) => covers[keyFor(track)], save, automatic }), [covers, keyFor, save, automatic]);
}