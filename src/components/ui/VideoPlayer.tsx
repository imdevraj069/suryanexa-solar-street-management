"use client";

import React, { useState } from "react";
import { AlertTriangle, Download, Film, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";

interface VideoPlayerProps {
  src: string | null;
  fileName?: string;
  mimeType?: string;
  loadingText?: string;
  className?: string;
  onRefreshUrl?: () => void | Promise<void>;
}

export function VideoPlayer({
  src,
  fileName = "loading-proof.webm",
  mimeType,
  loadingText = "Loading video stream...",
  className,
  onRefreshUrl,
}: VideoPlayerProps) {
  const [hasError, setHasError] = useState(false);
  const [retrying, setRetrying] = useState(false);

  if (!src) {
    return (
      <div
        className={cn(
          "flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-[#16232e] px-4 text-center text-xs text-zinc-300",
          className
        )}
      >
        <Film className="mb-2 h-6 w-6 text-zinc-400" />
        <span>{loadingText}</span>
      </div>
    );
  }

  if (hasError) {
    return (
      <div
        role="alert"
        className={cn(
          "flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-amber-300 bg-[#16232e] px-5 py-6 text-center text-white",
          className
        )}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="max-w-sm space-y-1">
          <p className="font-display text-sm font-bold">
            Cannot play this video format in this browser
          </p>
          <p className="font-sans text-xs text-zinc-300">
            {mimeType
              ? `Stream codec (${mimeType}) is unsupported on this device.`
              : "This browser cannot decode the recorded container format."}{" "}
            Download the original proof file to inspect locally.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onRefreshUrl && (
            <button
              type="button"
              disabled={retrying}
              onClick={async () => {
                setRetrying(true);
                setHasError(false);
                try {
                  await onRefreshUrl();
                } finally {
                  setRetrying(false);
                }
              }}
              className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 font-sans text-xs font-semibold text-white hover:bg-white/25 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RotateCcw className={cn("h-3.5 w-3.5", retrying && "animate-spin")} />
              {retrying ? "Refreshing link..." : "Retry stream"}
            </button>
          )}
          <a
            href={src}
            download={fileName}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 font-sans text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Download Video Proof
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-zinc-200 bg-[#16232e]",
        className
      )}
    >
      <video
        key={src}
        src={src}
        controls
        playsInline
        preload="metadata"
        onError={() => setHasError(true)}
        className="aspect-video w-full object-contain"
      />
    </div>
  );
}
