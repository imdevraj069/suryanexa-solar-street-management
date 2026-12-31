"use client";

import React, { useEffect } from "react";
import { ErrorView } from "@/components/ui/ErrorView";

export default function ManagementError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("Management Console Error:", error);
  }, [error]);

  return (
    <ErrorView
      title="Console View Error"
      error={error}
      homeHref="/management/dashboard"
      homeLabel="Console Dashboard"
      onRetry={() => (retry ? retry() : reset?.())}
    />
  );
}
