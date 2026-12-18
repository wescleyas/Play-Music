import { useEffect, useRef, useState } from "react";

/**
 * Renders long lists in steps: the first `step` items at once, then more as the end
 * comes near the screen. Keeps taps and playback snappy in large libraries.
 */
export function useProgressiveList(total: number, resetKey: string, step = 60) {
  const [count, setCount] = useState(step);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => setCount(step), [resetKey, step]);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || count >= total) return;
    if (typeof IntersectionObserver === "undefined") {
      setCount(total);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setCount((c) => c + step);
      },
      { rootMargin: "1200px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [count, total, step]);
  return { count: Math.min(count, total), sentinel, hasMore: count < total };
}
