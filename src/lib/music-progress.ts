/** A player-owned external store: only progress controls subscribe to audio ticks. */
export function createMusicProgress() {
  let elapsed = 0;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => elapsed,
    getServerSnapshot: () => 0,
    set(value: number) {
      if (value === elapsed) return;
      elapsed = value;
      listeners.forEach((listener) => listener());
    },
  };
}
