"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";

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

  const message =
    error instanceof Error
      ? error.message
      : "An unexpected error occurred in the Management Console.";

  return (
    <div className="mx-auto max-w-xl py-10">
      <div className="rounded-3xl border border-rose-200 bg-white p-6 sm:p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#C5221F]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-zinc-950">
          Console View Error
        </h1>
        <p className="mt-1.5 font-sans text-xs sm:text-sm text-zinc-600">
          {message}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button
            type="button"
            onClick={() => (retry ? retry() : reset?.())}
            leftIcon={<RotateCcw className="h-4 w-4" />}
          >
            Retry view
          </Button>
          <Link href="/management/dashboard">
            <Button type="button" variant="outline">
              Console Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
