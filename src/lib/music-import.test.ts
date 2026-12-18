import { describe, expect, it, vi } from "vitest";
import { importInBatches, IMPORT_BATCH_SIZE } from "./music-import";

describe("parallel music imports", () => {
  it("commits completed offline songs before a slow first song without retaining the whole album", async () => {
    let release: (() => void) | undefined;
    const slow = new Promise<void>((resolve) => { release = resolve; });
    const saved: number[] = [];
    const job = importInBatches(Array.from({ length: 40 }, (_, i) => i), async (item) => {
      if (item === 0) await slow;
      return item;
    }, (batch) => { saved.push(...batch); }, { concurrency: 8, batchSize: 2, preserveOrder: false });
    await vi.waitFor(() => expect(saved).toHaveLength(38));
    expect(saved).not.toContain(0);
    release?.();
    await job;
    expect([...saved].sort((a, b) => a - b)).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(new Set(saved).size).toBe(40);
  });
  it("bounds completion-order results behind blocked device writes", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const processed: number[] = [];
    const saved: number[] = [];
    const job = importInBatches(Array.from({ length: 100 }, (_, i) => i), async (item) => {
      processed.push(item);
      return item;
    }, async (batch) => { await gate; saved.push(...batch); }, { concurrency: 8, batchSize: 2, preserveOrder: false });
    await vi.waitFor(() => expect(processed).toHaveLength(12));
    expect(saved).toEqual([]);
    release?.();
    await job;
    expect(new Set(saved).size).toBe(100);
  });
  it("bounds completed files behind a blocked save to two batches plus active slots", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const processed: number[] = [];
    const saved: number[] = [];
    const job = importInBatches(Array.from({ length: 100 }, (_, i) => i), async (item) => {
      processed.push(item);
      return item;
    }, async (batch) => { await gate; saved.push(...batch); }, { concurrency: 6, batchSize: 12 });
    await vi.waitFor(() => expect(processed).toHaveLength(30));
    expect(saved).toEqual([]);
    release?.();
    await job;
    expect(saved).toEqual(Array.from({ length: 100 }, (_, i) => i));
  });
  it("uses six rolling upload slots and writes groups of twelve during cloud saves", async () => {
    let active = 0;
    let peak = 0;
    const batches: number[][] = [];
    await importInBatches(
      Array.from({ length: 25 }, (_, i) => i),
      async (item) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        active--;
        return item;
      },
      (batch) => {
        batches.push(batch);
      },
      { concurrency: 6, batchSize: 12 },
    );
    expect(peak).toBe(6);
    expect(batches.map((batch) => batch.length)).toEqual([12, 12, 1]);
    expect(batches.flat()).toEqual(Array.from({ length: 25 }, (_, i) => i));
  });

  it("keeps uploads moving while an earlier database write waits", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const processed: number[] = [];
    const saved: number[] = [];
    const job = importInBatches(
      Array.from({ length: 24 }, (_, i) => i),
      async (item) => {
        processed.push(item);
        return item;
      },
      async (batch) => {
        await gate;
        saved.push(...batch);
      },
      { concurrency: 6, batchSize: 12 },
    );
    await vi.waitFor(() => expect(processed).toHaveLength(24));
    expect(saved).toEqual([]);
    release?.();
    await job;
    expect(saved).toEqual(processed);
  });

  it("processes multiple files concurrently with a bounded batch and retains selection order", async () => {
    let active = 0;
    let peak = 0;
    const imported: number[] = [];
    await importInBatches(
      [0, 1, 2, 3, 4, 5, 6],
      async (item) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, item === 0 ? 10 : 1));
        active--;
        return item;
      },
      (batch) => {
        imported.push(...batch);
      },
    );
    expect(peak).toBe(IMPORT_BATCH_SIZE);
    expect(peak).toBeGreaterThan(1);
    expect(imported).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("retains successful files and waits for in-flight files before reporting failure", async () => {
    const imported: number[] = [];
    let active = 0;
    const process = vi.fn(async (item: number) => {
      active++;
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      if (item === 1) throw new Error("Upload failed");
      return item;
    });
    await expect(
      importInBatches([0, 1, 2, 3, 4], process, (batch) => {
        imported.push(...batch);
      }),
    ).rejects.toThrow("Upload failed");
    expect(active).toBe(0);
    expect(process.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(imported).toEqual(process.mock.calls.map(([item]) => item).filter((item) => item !== 1));
  });

  it("starts the next file while an earlier slow file is still running", async () => {
    let release: (() => void) | undefined;
    const slow = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started: number[] = [];
    const imported: number[] = [];
    const job = importInBatches(
      [0, 1, 2, 3, 4, 5],
      async (item) => {
        started.push(item);
        if (item === 0) await slow;
        return item;
      },
      (batch) => {
        imported.push(...batch);
      },
    );
    await vi.waitFor(() => expect(started).toContain(4));
    expect(imported).toEqual([]);
    release?.();
    await job;
    expect(imported).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("drains every completed group after a save fails before releasing the operation", async () => {
    const saved: number[][] = [];
    await expect(
      importInBatches(
        [0, 1, 2, 3, 4, 5],
        async (item) => item,
        async (batch) => {
          saved.push(batch);
          if (batch.includes(0)) throw new Error("Save failed");
        },
      ),
    ).rejects.toThrow("Save failed");
    expect(saved.flat()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
