"use client";

import React, { useEffect } from "react";
import { ErrorView } from "@/components/ui/ErrorView";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Root Error:", error);
  }, [error]);

  return (
    <main className="min-h-screen bg-[#ECEFF0] px-4 py-12">
      <ErrorView
        title="Unable to load page"
        error={error}
        homeHref="/"
        homeLabel="Go Home"
        onRetry={reset}
      />
    </main>
  );
}
