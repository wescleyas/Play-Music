import { useEffect, useRef } from "react";
import { sharedYoutubeDraft, youtubeShareFromSearch, type YoutubeDraft } from "@/lib/youtube-links";

const PENDING_KEY = "music-youtube-return";
const MAX_AGE = 30 * 60 * 1000;
type Pending = { title: string; at: number };

/** One subscriber receives native/PWA shares and returns from an explicit catalog action. */
export function useYoutubeHandoff(onDraft: (draft: YoutubeDraft) => void) {
  const receive = useRef(onDraft);
  receive.current = onDraft;
  const pending = useRef<Pending | null>(null);
  const generation = useRef(0);
  const left = useRef(false);
  useEffect(() => {
    let active = true;
    const removers: (() => Promise<void>)[] = [];
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null");
      if (saved && typeof saved === "object" && "title" in saved && typeof saved.title === "string" && "at" in saved && typeof saved.at === "number" && Date.now() - saved.at < MAX_AGE)
        pending.current = { title: saved.title, at: saved.at };
    } catch { /* Private browsing can disable storage. */ }
    function clearPending() {
      pending.current = null;
      left.current = false;
      try { sessionStorage.removeItem(PENDING_KEY); } catch { /* Optional context. */ }
    }
    function accept(draft: YoutubeDraft) {
      generation.current++;
      clearPending();
      if (active) receive.current(draft);
    }
    const shared = youtubeShareFromSearch(window.location.search, pending.current?.title);
    if (shared) {
      accept(shared);
      const clean = new URL(window.location.href);
      for (const key of ["share_title", "share_text", "share_url"]) clean.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", `${clean.pathname}${clean.search}${clean.hash}`);
    }
    async function returned() {
      const context = pending.current;
      if (!context || Date.now() - context.at >= MAX_AGE) { clearPending(); return; }
      clearPending();
      if (!active) return;
      const version = ++generation.current;
      let draft: YoutubeDraft = { title: context.title, url: "" };
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const copied = await Promise.race([
          navigator.clipboard?.readText(),
          new Promise<string>((resolve) => { timeout = setTimeout(() => resolve(""), 1000); }),
        ]);
        draft = sharedYoutubeDraft(copied ?? "", "", context.title) ?? draft;
      } catch { /* Browser permission is required to read copied links. */ }
      finally { if (timeout !== undefined) clearTimeout(timeout); }
      // Only one delivery, and a newer share cancels a pending clipboard return.
      if (active && version === generation.current) receive.current(draft);
    }
    const onBlur = () => { if (pending.current) left.current = true; };
    const onFocus = () => { if (left.current && document.visibilityState === "visible") void returned(); };
    const onVisible = () => {
      if (document.visibilityState === "hidden") onBlur();
      else onFocus();
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    void (async () => {
      try {
        const { Capacitor, registerPlugin } = await import("@capacitor/core");
        if (!active || !Capacitor.isNativePlatform()) return;
        const { Browser } = await import("@capacitor/browser");
        const browser = await Browser.addListener("browserFinished", () => void returned());
        if (!active) { await browser.remove(); return; }
        removers.push(() => browser.remove());
        const plugin = registerPlugin<{
          addListener(event: "sharedLink", listener: (data: { text: string; title: string }) => void): Promise<{ remove: () => Promise<void> }>;
        }>("LocalMusic");
        const listener = await plugin.addListener("sharedLink", (data) => {
          const draft = sharedYoutubeDraft(data.text, data.title, pending.current?.title);
          if (draft) accept(draft);
        });
        if (!active) { await listener.remove(); return; }
        removers.push(() => listener.remove());
      } catch { /* Older Android installations still support manual paste. */ }
    })();
    return () => {
      active = false;
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      for (const remove of removers) void remove().catch(() => {});
    };
  }, []);
  return (title: string) => {
    generation.current++;
    pending.current = { title, at: Date.now() };
    left.current = false;
    try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending.current)); } catch { /* Optional. */ }
  };
}