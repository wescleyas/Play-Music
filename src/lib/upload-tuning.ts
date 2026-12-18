/** Pure helpers that tune cloud uploads to the connection and skip songs already uploaded. */
export type ConnectionInfo = {
  type?: string;
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
};

/** More parallel uploads on fast Wi-Fi, fewer on weak or metered networks. */
export function uploadConcurrencyFor(c: ConnectionInfo | undefined) {
  if (!c) return 6;
  if (c.saveData) return 2;
  if (c.effectiveType === "slow-2g" || c.effectiveType === "2g") return 1;
  if (c.effectiveType === "3g") return 2;
  const cellular = c.type === "cellular";
  const downlink = typeof c.downlink === "number" ? c.downlink : undefined;
  if (downlink !== undefined) {
    if (downlink < 1.5) return cellular ? 2 : 3;
    if (downlink >= 10) return cellular ? 4 : 8;
  }
  return cellular ? 3 : 6;
}

export function normalizeSongName(value: string) {
  return value
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/^\s*\d{1,3}\s*[-._)]\s*/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Drops repeated picks and songs whose name already exists in the target album. */
export function skipDuplicateUploads<F extends { name: string; size: number }>(
  files: F[],
  existingTitles: Iterable<string> = [],
) {
  const known = new Set([...existingTitles].map(normalizeSongName).filter(Boolean));
  const seen = new Set<string>();
  const keep: F[] = [];
  let skipped = 0;
  for (const file of files) {
    const name = normalizeSongName(file.name);
    const key = `${name}|${file.size}`;
    if ((name && known.has(name)) || seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);
    keep.push(file);
  }
  return { files: keep, skipped };
}

/** Files above this size go up in resumable pieces so a dropped connection resumes mid-file. */
export const RESUMABLE_MIN_BYTES = 6 * 1024 * 1024;
export function useResumableUpload(size: number) {
  return size > RESUMABLE_MIN_BYTES;
}
