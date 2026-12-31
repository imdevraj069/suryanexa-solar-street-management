"use client";

import React, { useEffect } from "react";
import { ErrorView } from "@/components/ui/ErrorView";

export default function TraderError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("Trader Portal Error:", error);
  }, [error]);

  return (
    <ErrorView
      title="Unable to load view"
      error={error}
      homeHref="/trader/dashboard"
      homeLabel="Go to Dashboard"
      onRetry={() => (retry ? retry() : reset?.())}
    />
  );
}
