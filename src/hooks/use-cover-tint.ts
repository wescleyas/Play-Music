import { useEffect, useState } from "react";

const FALLBACKS = ["var(--art-coral)", "var(--art-mint)", "var(--art-lilac)", "var(--primary)"];

/** Average color of a cover image, or a stable theme color when there is no readable cover. */
export function useCoverTint(src: string | undefined, seed: string) {
  const fallback = FALLBACKS[[...seed].reduce((n, c) => n + c.charCodeAt(0), 0) % FALLBACKS.length];
  const [tint, setTint] = useState<string | null>(null);
  useEffect(() => {
    setTint(null);
    if (!src) return;
    let active = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0,
          g = 0,
          b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] ?? 0;
          g += data[i + 1] ?? 0;
          b += data[i + 2] ?? 0;
        }
        const n = data.length / 4;
        if (active) setTint(`rgb(${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)})`);
      } catch {
        // Unreadable covers keep the theme color.
      }
    };
    img.src = src;
    return () => {
      active = false;
    };
  }, [src]);
  return tint || fallback;
}
