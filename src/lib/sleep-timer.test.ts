import { expect, it } from "vitest";
import { SLEEP_MINUTES, sleepDeadline } from "./sleep-timer";
it("pauses after exactly 50 minutes", () => {
  expect(SLEEP_MINUTES).toBe(50);
  expect(sleepDeadline(1000)).toBe(3_001_000);
});
