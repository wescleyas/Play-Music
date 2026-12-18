import { useRef } from "react";

/** Fires `onLongPress` after holding a pointer still for `delay` ms; suppresses the follow-up click. */
export function useLongPress(onLongPress: () => void, delay = 500) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    /** True once if the last press was a long press; resets on read. */
    consumeFired() {
      const value = fired.current;
      fired.current = false;
      return value;
    },
    handlers: {
      onPointerDown(event: React.PointerEvent) {
        if (event.button !== 0) return;
        fired.current = false;
        start.current = { x: event.clientX, y: event.clientY };
        cancel();
        timer.current = setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(30);
          onLongPress();
        }, delay);
      },
      onPointerMove(event: React.PointerEvent) {
        const s = start.current;
        if (s && Math.hypot(event.clientX - s.x, event.clientY - s.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
      onContextMenu(event: React.MouseEvent) {
        if (fired.current || timer.current) event.preventDefault();
      },
    },
  };
}
