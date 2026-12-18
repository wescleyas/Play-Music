import { useEffect, useRef } from "react";

type HistoryScreen<V extends string> = { musicView?: V; musicSelected?: string | null };

/**
 * Connects the phone/browser back button to in-app navigation.
 * Each screen (view + open collection) is one history entry, and open dialogs
 * own one extra entry so back closes them before leaving the screen.
 */
export function useMusicHistory<V extends string>({
  view,
  selected,
  fallbackView,
  onScreen,
  overlayOpen,
  closeOverlays,
}: {
  view: V;
  selected: string | null;
  fallbackView: V;
  onScreen: (view: V, selected: string | null) => void;
  overlayOpen: boolean;
  closeOverlays: () => void;
}) {
  const handlers = useRef({ onScreen, closeOverlays });
  handlers.current = { onScreen, closeOverlays };
  const fromHistory = useRef(false);
  const ready = useRef(false);
  const overlay = useRef({ pushed: false, ignorePop: false });

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (overlay.current.ignorePop) {
        overlay.current.ignorePop = false;
        return;
      }
      if (overlay.current.pushed) {
        overlay.current.pushed = false;
        handlers.current.closeOverlays();
        return;
      }
      const state = e.state as HistoryScreen<V> | null;
      fromHistory.current = true;
      handlers.current.onScreen(state?.musicView || fallbackView, state?.musicSelected ?? null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [fallbackView]);

  useEffect(() => {
    const entry = { ...(window.history.state || {}), musicView: view, musicSelected: selected };
    if (!ready.current) {
      ready.current = true;
      window.history.replaceState(entry, "");
      return;
    }
    if (fromHistory.current) {
      fromHistory.current = false;
      return;
    }
    const state = window.history.state as HistoryScreen<V> | null;
    if (state?.musicView === view && (state?.musicSelected ?? null) === selected) return;
    window.history.pushState(entry, "");
  }, [view, selected]);

  useEffect(() => {
    const state = overlay.current;
    if (overlayOpen && !state.pushed) {
      state.pushed = true;
      window.history.pushState({ ...(window.history.state || {}), musicOverlay: true }, "");
    } else if (!overlayOpen && state.pushed) {
      state.pushed = false;
      state.ignorePop = true;
      window.history.back();
    }
  }, [overlayOpen]);
}
