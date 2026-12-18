import { useLayoutEffect, useRef, useState } from "react";

/** Single-line text that scrolls horizontally only when it does not fit. */
export function MarqueeText({ text, className = "" }: { text: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const b = box.current;
      const i = inner.current;
      if (!b || !i) return;
      const over = i.scrollWidth - b.clientWidth;
      setShift(over > 2 ? over : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [text]);
  return (
    <span ref={box} className={`marquee ${className}`} title={text}>
      <span
        ref={inner}
        className={shift ? "marquee-inner is-moving" : "marquee-inner"}
        style={shift ? ({ "--marquee-shift": `-${shift}px`, "--marquee-time": `${Math.max(6, shift / 25 + 4)}s` } as React.CSSProperties) : undefined}
      >
        {text}
      </span>
    </span>
  );
}
