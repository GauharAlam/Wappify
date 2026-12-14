import { log } from "../log";

export interface Loop {
  /** Run now instead of waiting for the next poll. */
  wake(): void;
  stop(): Promise<void>;
}

/** Calls `tick` until it reports no more work, then polls. Ticks never overlap. */
export function startLoop(name: string, pollMs: number, tick: () => Promise<boolean>): Loop {
  let stopped = false;
  let wakeRequested = false;
  let timer: NodeJS.Timeout | undefined;
  let current: Promise<void> | null = null;

  const run = () => {
    if (stopped) return;
    if (current) {
      wakeRequested = true;
      return;
    }
    clearTimeout(timer);
    current = (async () => {
      try {
        do {
          wakeRequested = false;
          while (!stopped && (await tick()));
        } while (wakeRequested && !stopped);
      } catch (error) {
        log.error(name, "Loop failed, will retry", error);
      } finally {
        current = null;
        if (!stopped) timer = setTimeout(run, wakeRequested ? 0 : pollMs);
      }
    })();
  };

  run();
  return {
    wake: run,
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await current;
    },
  };
}
