"use client";

import React, { useId, useRef, useState } from "react";
import { Camera, FileText, Image as ImageIcon, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatFileSize } from "@/lib/formatters";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";
import { Button } from "./Button";

export interface SelectedFilePreview {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
}

interface FileDropzoneProps {
  label: string;
  required?: boolean;
  accept: string;
  allowedMimeTypes: string[];
  maxSizeBytes?: number;
  value?: SelectedFilePreview | null;
  onFileSelect: (file: File) => void | Promise<void>;
  onRemove?: () => void;
  error?: string;
  hint?: string;
  enableCameraCapture?: boolean;
  cameraOnly?: boolean;
  onOpenCamera?: () => void;
  isBusy?: boolean;
}

export function FileDropzone({
  label,
  required = false,
  accept,
  allowedMimeTypes,
  maxSizeBytes = MAX_UPLOAD_BYTES,
  value,
  onFileSelect,
  onRemove,
  error,
  hint,
  enableCameraCapture = false,
  cameraOnly = false,
  onOpenCamera,
  isBusy = false,
}: FileDropzoneProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const cameraEnabled = enableCameraCapture || cameraOnly;
  const displayError = error || localError;

  const validateAndEmit = async (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);

    const lowerName = file.name.toLowerCase();
    if (file.type === "image/svg+xml" || lowerName.endsWith(".svg")) {
      setLocalError("SVG uploads are blocked for security. Please upload PNG, JPG, WebP, or PDF.");
      return;
    }

    const EXT_MIME_MAP: Record<string, string[]> = {
      ".pdf": ["application/pdf"],
      ".png": ["image/png"],
      ".jpg": ["image/jpeg"],
      ".jpeg": ["image/jpeg"],
      ".webp": ["image/webp"],
      ".mp4": ["video/mp4"],
      ".webm": ["video/webm"],
      ".mov": ["video/quicktime"],
    };
    const dotIdx = lowerName.lastIndexOf(".");
    const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
    if (ext && EXT_MIME_MAP[ext] && file.type && !EXT_MIME_MAP[ext].includes(file.type)) {
      setLocalError(
        `File extension (${ext}) does not match detected type (${file.type}).`
      );
      return;
    }

    const isAllowedType =
      allowedMimeTypes.length === 0 || allowedMimeTypes.includes(file.type);
    if (!isAllowedType) {
      setLocalError(
        `Unsupported file format (${file.type || "unknown"}). Allowed: ${accept}`
      );
      return;
    }

    if (file.size > maxSizeBytes) {
      setLocalError(
        `File exceeds maximum size of ${formatFileSize(maxSizeBytes)} (selected ${formatFileSize(
          file.size
        )}).`
      );
      return;
    }

    await onFileSelect(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (isBusy || cameraOnly) return;
    await validateAndEmit(e.dataTransfer.files?.[0]);
  };

  const isImage = value?.mimeType?.startsWith("image/");

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={cameraOnly ? undefined : inputId}
        className="flex items-center gap-1 font-sans text-xs sm:text-[13px] font-semibold text-zinc-800"
      >
        <span>{label}</span>
        {required && (
          <span className="text-rose-500" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {/* Hidden standard file picker (disabled in cameraOnly mode) */}
      {!cameraOnly && (
        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            await validateAndEmit(f);
          }}
        />
      )}

      {/* Hidden mobile rear camera capture input */}
      {cameraEnabled && (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            await validateAndEmit(f);
          }}
        />
      )}

      {value ? (
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-3.5 sm:p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
            {isImage && value.previewUrl ? (
              <div className="h-24 w-full sm:w-32 shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
                <img
                  src={value.previewUrl}
                  alt={value.fileName}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                {isImage ? (
                  <ImageIcon className="h-7 w-7" />
                ) : (
                  <FileText className="h-7 w-7" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate font-sans text-sm font-semibold text-zinc-900">
                {value.fileName}
              </p>
              <p className="mt-0.5 font-mono text-xs text-zinc-500">
                {formatFileSize(value.sizeBytes)} ·{" "}
                {isImage ? "Image" : "PDF Document"}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {cameraEnabled && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isBusy}
                    leftIcon={<Camera className="h-3.5 w-3.5" />}
                    onClick={() => {
                      if (onOpenCamera) {
                        onOpenCamera();
                      } else {
                        cameraInputRef.current?.click();
                      }
                    }}
                  >
                    Retake Photo
                  </Button>
                )}

                {!cameraOnly && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Replace
                  </Button>
                )}

                {onRemove && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isBusy}
                    leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                    onClick={onRemove}
                    className="text-rose-600 hover:bg-rose-50"
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={
            cameraOnly
              ? undefined
              : (e) => {
                  e.preventDefault();
                  setDragActive(true);
                }
          }
          onDragLeave={cameraOnly ? undefined : () => setDragActive(false)}
          onDrop={cameraOnly ? undefined : handleDrop}
          className={cn(
            "rounded-2xl border-2 border-dashed p-5 text-center transition-all",
            dragActive && !cameraOnly
              ? "border-emerald-500 bg-emerald-50/60"
              : displayError
              ? "border-rose-300 bg-rose-50/30"
              : "border-zinc-200 bg-zinc-50/60 hover:border-zinc-300 hover:bg-white"
          )}
        >
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white border border-zinc-200 text-emerald-700 shadow-xs">
            {cameraOnly ? (
              <Camera className="h-5 w-5" />
            ) : (
              <UploadCloud className="h-5 w-5" />
            )}
          </div>

          <p className="mt-3 font-sans text-xs sm:text-sm font-semibold text-zinc-900">
            {isBusy
              ? "Saving photo..."
              : cameraOnly
              ? "Capture a live photo using your camera"
              : "Drop file here or choose an option"}
          </p>
          {hint && (
            <p className="mt-1 font-sans text-xs text-zinc-500">{hint}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {cameraEnabled && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isBusy}
                leftIcon={<Camera className="h-4 w-4" />}
                onClick={() => {
                  if (onOpenCamera) {
                    onOpenCamera();
                  } else {
                    cameraInputRef.current?.click();
                  }
                }}
              >
                Take photo
              </Button>
            )}
            {!cameraOnly && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                leftIcon={<UploadCloud className="h-4 w-4" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Upload file
              </Button>
            )}
          </div>
        </div>
      )}

      {displayError && (
        <p role="alert" className="font-sans text-xs font-medium text-rose-600">
          {displayError}
        </p>
      )}
    </div>
  );
}
