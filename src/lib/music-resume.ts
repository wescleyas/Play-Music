/** Persisted "continue listening" state and recently played history (device storage). */
export type MusicResume = { trackId: string; queueIds: string[]; at: number };

const RESUME_KEY = "music-online:resume";
const RECENT_KEY = "music-online:recent";
const POSITION_KEY = "music-online:position";
export const RECENT_LIMIT = 12;

/** Puts the played track first without duplicates, keeping at most `limit` entries. */
export function recordRecent(ids: string[], id: string, limit = RECENT_LIMIT) {
  return [id, ...ids.filter((item) => item !== id)].slice(0, limit);
}

export function parseResume(raw: string | null): MusicResume | null {
  try {
    const value = JSON.parse(raw || "null") as Partial<MusicResume> | null;
    if (
      !value ||
      typeof value.trackId !== "string" ||
      !Array.isArray(value.queueIds) ||
      !value.queueIds.every((id) => typeof id === "string") ||
      typeof value.at !== "number" ||
      !Number.isFinite(value.at) ||
      value.at < 0
    )
      return null;
    return { trackId: value.trackId, queueIds: value.queueIds, at: value.at };
  } catch {
    return null;
  }
}

export function parseRecent(raw: string | null): string[] {
  try {
    const value = JSON.parse(raw || "[]");
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string").slice(0, RECENT_LIMIT)
      : [];
  } catch {
    return [];
  }
}

function storage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
export const resumeStore = {
  load: () => {
    try {
      const saved = parseResume(storage()?.getItem(RESUME_KEY) ?? null);
      const position = JSON.parse(storage()?.getItem(POSITION_KEY) ?? "null") as { trackId?: unknown; at?: unknown } | null;
      return saved && position?.trackId === saved.trackId && typeof position.at === "number" && Number.isFinite(position.at) && position.at >= 0
        ? { ...saved, at: position.at } : saved;
    } catch { return null; }
  },
  save: (value: MusicResume) => {
    try { storage()?.setItem(RESUME_KEY, JSON.stringify(value)); storage()?.removeItem(POSITION_KEY); } catch { /* Session playback remains available. */ }
  },
  savePosition: (trackId: string, at: number) => {
    try { storage()?.setItem(POSITION_KEY, JSON.stringify({ trackId, at })); } catch { /* Storage can be full. */ }
  },
  clear: () => { try { storage()?.removeItem(RESUME_KEY); storage()?.removeItem(POSITION_KEY); } catch { /* Blocked storage. */ } },
  loadRecent: () => { try { return parseRecent(storage()?.getItem(RECENT_KEY) ?? null); } catch { return []; } },
  saveRecent: (ids: string[]) => { try { storage()?.setItem(RECENT_KEY, JSON.stringify(ids)); } catch { /* Session history only. */ } },
};

const PLAYS_KEY = "music-online:plays";
const PLAYS_LIMIT = 200;
/** Adds one play to a track, keeping only the most played entries. */
export function recordPlay(counts: Record<string, number>, id: string) {
  const next = { ...counts, [id]: (counts[id] || 0) + 1 };
  const entries = Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, PLAYS_LIMIT);
  return Object.fromEntries(entries);
}
/** Track IDs ordered by play count (at least two plays). */
export function mostPlayed(counts: Record<string, number>, limit = 12) {
  return Object.entries(counts)
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}
export function parsePlays(raw: string | null): Record<string, number> {
  try {
    const value = JSON.parse(raw || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0),
    );
  } catch {
    return {};
  }
}
export const playStore = {
  load: () => {
    try {
      return parsePlays(typeof window === "undefined" ? null : window.localStorage.getItem(PLAYS_KEY));
    } catch {
      return {};
    }
  },
  save: (counts: Record<string, number>) => {
    try {
      window.localStorage.setItem(PLAYS_KEY, JSON.stringify(counts));
    } catch {
      // Storage full or blocked: counts stay in memory.
    }
  },
};
