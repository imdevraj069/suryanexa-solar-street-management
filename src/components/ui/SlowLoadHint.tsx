"use client";

import React, { useEffect, useState } from "react";
import { Wifi } from "lucide-react";

/**
 * Appears only if a route or data load stays in the loading state for longer than `delayMs` (default 8s).
 */
export function SlowLoadHint({ delayMs = 8000 }: { delayMs?: number }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs]);

  if (!slow) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 font-sans text-xs font-medium text-amber-900"
    >
      <Wifi className="h-3.5 w-3.5 text-amber-700" />
      <span>Still working… please check your connection.</span>
    </div>
  );
}
