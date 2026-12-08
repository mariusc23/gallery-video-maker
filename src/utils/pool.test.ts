import { describe, expect, it } from "vitest";

import { mapWithConcurrency } from "./pool";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe("mapWithConcurrency", () => {
  it("keeps the input order when tasks finish out of order", async () => {
    const delays = [30, 5, 20, 0, 10];
    const results = await mapWithConcurrency(delays, 3, async (ms, index) => {
      await new Promise((r) => setTimeout(r, ms));
      return index;
    });
    expect(results).toEqual([0, 1, 2, 3, 4]);
  });

  it("never runs more tasks at once than the limit", async () => {
    let running = 0;
    let most = 0;
    await mapWithConcurrency(Array.from({ length: 10 }), 3, async () => {
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
    });
    expect(most).toBe(3);
  });

  it("starts the next item as soon as one task finishes", async () => {
    const gates = [deferred(), deferred(), deferred()];
    const started: number[] = [];
    const done = mapWithConcurrency(gates, 2, async (gate, index) => {
      started.push(index);
      await gate.promise;
    });
    await Promise.resolve();
    expect(started).toEqual([0, 1]);

    gates[1].resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(started).toEqual([0, 1, 2]);

    gates[0].resolve();
    gates[2].resolve();
    await done;
  });

  it("runs one at a time when the limit is below one", async () => {
    let running = 0;
    let most = 0;
    await mapWithConcurrency([1, 2, 3], 0, async () => {
      most = Math.max(most, ++running);
      await Promise.resolve();
      running--;
    });
    expect(most).toBe(1);
  });

  it("gives an empty list for no items", async () => {
    expect(await mapWithConcurrency([], 4, async () => 1)).toEqual([]);
  });

  it("rejects and starts no new items after a task fails", async () => {
    const started: number[] = [];
    const result = mapWithConcurrency([0, 1, 2, 3], 1, async (item) => {
      started.push(item);
      if (item === 1) throw new Error("bad");
    });
    await expect(result).rejects.toThrow("bad");
    expect(started).toEqual([0, 1]);
  });
});
