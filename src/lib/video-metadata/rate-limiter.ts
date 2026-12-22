// "At most one request every N ms" for one source.
//
// After Javinizer-Go's `internal/ratelimit` (MIT, Copyright (c) 2026 Javinizer
// contributors): a fixed minimum gap between requests, not a token bucket (no bursts),
// plus a cooldown that pushes the next slot out after a 429/503.

export interface MinimumGapLimiter {
  /** Resolves when this caller may send. Callers are served in order. */
  wait(): Promise<void>;
  /** Holds every later request back for at least `ms` from now. */
  cooldown(ms: number): void;
}

export function createMinimumGapLimiter(
  gapMs: number,
  clock: { now(): number; sleep(ms: number): Promise<void> } = {
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
): MinimumGapLimiter {
  let nextAllowedAt = 0;
  return {
    async wait() {
      const now = clock.now();
      // Reserve the slot before sleeping, so concurrent callers queue one gap apart.
      const slot = Math.max(now, nextAllowedAt);
      nextAllowedAt = slot + Math.max(0, gapMs);
      if (slot > now) await clock.sleep(slot - now);
    },
    cooldown(ms) {
      nextAllowedAt = Math.max(nextAllowedAt, clock.now() + Math.max(0, ms));
    },
  };
}
