export const SLEEP_MINUTES = 50;
/** Minutes offered by the sleep timer menu. */
export const SLEEP_OPTIONS = [15, 30, 45, 60, 90] as const;
export function sleepDeadline(now: number, minutes: number = SLEEP_MINUTES) {
  return now + minutes * 60_000;
}
