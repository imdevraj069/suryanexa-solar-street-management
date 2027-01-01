"use client";

import React, { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => {
      setOffline(!navigator.onLine);
    };

    const t = window.setTimeout(sync, 0);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);

    return () => {
      window.clearTimeout(t);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="sticky top-0 z-[100] flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-center font-sans text-xs font-semibold text-amber-950 shadow-xs"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      <span>
        You are offline. Drafts stay saved locally; live submissions will resume
        when your connection returns.
      </span>
    </div>
  );
}
