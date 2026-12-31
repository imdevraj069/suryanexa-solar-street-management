"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ErrorViewProps {
  title?: string;
  error: unknown;
  homeHref: string;
  homeLabel?: string;
  onRetry?: () => void;
}

function extractErrorMeta(error: unknown): {
  message: string;
  requestId?: string;
  status?: number;
  code?: string;
} {
  if (error && typeof error === "object") {
    const e = error as {
      message?: string;
      requestId?: string;
      digest?: string;
      status?: number;
      code?: string;
    };
    return {
      message:
        typeof e.message === "string" && e.message.trim()
          ? e.message
          : "An unexpected error occurred. Please retry.",
      requestId: e.requestId || e.digest,
      status: typeof e.status === "number" ? e.status : undefined,
      code: typeof e.code === "string" ? e.code : undefined,
    };
  }
  return {
    message: "An unexpected error occurred. Please retry.",
  };
}

export function ErrorView({
  title = "Something went wrong",
  error,
  homeHref,
  homeLabel = "Back to Dashboard",
  onRetry,
}: ErrorViewProps) {
  const [copied, setCopied] = useState(false);
  const meta = extractErrorMeta(error);

  const handleCopy = async () => {
    const details = [
      `Error: ${meta.message}`,
      meta.code ? `Code: ${meta.code}` : null,
      meta.status ? `Status: ${meta.status}` : null,
      meta.requestId ? `Ref: ${meta.requestId}` : null,
      typeof window !== "undefined" ? `Page: ${window.location.pathname}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(details);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="mx-auto max-w-xl py-10">
      <div
        role="alert"
        className="rounded-3xl border border-rose-200 bg-white p-6 sm:p-8 text-center shadow-sm"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#C5221F]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-zinc-950">
          {title}
        </h1>
        <p className="mt-1.5 font-sans text-xs sm:text-sm text-zinc-600">
          {meta.message}
        </p>
        {meta.requestId && (
          <p className="mt-2 font-mono text-[11px] text-zinc-500">
            Reference ID: {meta.requestId}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          {onRetry && (
            <Button
              type="button"
              onClick={onRetry}
              leftIcon={<RotateCcw className="h-4 w-4" />}
            >
              Try again
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleCopy()}
            leftIcon={
              copied ? (
                <Check className="h-4 w-4 text-emerald-700" />
              ) : (
                <Copy className="h-4 w-4" />
              )
            }
          >
            {copied ? "Details copied" : "Copy details"}
          </Button>
          <Link href={homeHref}>
            <Button type="button" variant="outline">
              {homeLabel}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
