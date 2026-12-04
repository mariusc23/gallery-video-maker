// Chrome throttles main-thread timers in hidden windows, which would stall a
// real-time export. Timers in a dedicated worker keep their rate.
let worker: null | Worker = null;
let nextId = 0;
const pending = new Map<number, () => void>();

export function workerSleep(delay: number): Promise<void> {
  worker ??= createWorker();
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ delay, id });
  });
}

function createWorker(): Worker {
  const timerWorker = new Worker(
    new URL("./timer.worker.ts", import.meta.url),
    {
      type: "module",
    }
  );
  timerWorker.onmessage = (event: MessageEvent<number>) => {
    pending.get(event.data)?.();
    pending.delete(event.data);
  };
  return timerWorker;
}
