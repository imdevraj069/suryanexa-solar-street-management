"use client";

import React, { useEffect } from "react";
import { ErrorView } from "@/components/ui/ErrorView";

export default function VendorError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Vendor Portal Error:", error);
  }, [error]);

  return (
    <ErrorView
      title="Unable to load vendor view"
      error={error}
      homeHref="/vendor/dashboard"
      homeLabel="Back to Dashboard"
      onRetry={reset}
    />
  );
}
