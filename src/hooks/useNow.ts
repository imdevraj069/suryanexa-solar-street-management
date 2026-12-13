"use client";

import { useEffect, useState } from "react";

/**
 * Hydration-safe client clock hook. Returns 0 during SSR/first paint and updates after mount.
 */
export function useNow(intervalMs = 30000): number {
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const update = () => setNowMs(Date.now());
    const initTimer = window.setTimeout(update, 0);
    const interval = window.setInterval(update, intervalMs);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [intervalMs]);

  return nowMs;
}
