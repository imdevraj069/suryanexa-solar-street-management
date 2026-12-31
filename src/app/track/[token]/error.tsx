"use client";

import React from "react";
import { ErrorView } from "@/components/ui/ErrorView";

export default function TrackError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen bg-[#ECEFF0] px-4 py-12">
      <ErrorView
        title="Tracking link unavailable"
        error={error}
        homeHref="/"
        homeLabel="Go Home"
        onRetry={reset}
      />
    </main>
  );
}
