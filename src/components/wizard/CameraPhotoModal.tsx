"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

interface CameraPhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (file: File) => void | Promise<void>;
}

export function CameraPhotoModal({
  isOpen,
  onClose,
  onCapture,
}: CameraPhotoModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      setError(null);
      setStarting(true);
      stopStream();

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setError(
          "Live camera capture is unsupported in this browser. Please use a device/browser with camera access to capture the vehicle plate."
        );
        setStarting(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError(
            "Camera permission was denied. Please enable camera access in your browser settings to capture the vehicle photo."
          );
        } else {
          setError(
            "No camera detected on this device. Connect a camera or open this step on a mobile device to take the photo."
          );
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode]);

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9)
    );
    if (!blob) return;

    const file = new File([blob], `vehicle-plate-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    stopStream();
    await onCapture(file);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Capture Vehicle Number Plate"
      description="Frame the entire rear or front number plate clearly inside the view."
      size="md"
    >
      <div className="space-y-4">
        {error ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center space-y-2">
            <AlertCircle className="mx-auto h-7 w-7 text-amber-600" />
            <p className="font-sans text-xs sm:text-sm font-medium text-amber-900">
              {error}
            </p>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-2xl bg-[#16232e] aspect-video">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-emerald-400/75" />
            <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-zinc-950/75 px-3 py-1 font-sans text-[11px] font-medium text-white backdrop-blur-xs">
              Number plate must be clearly readable
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setFacingMode((prev) =>
                prev === "environment" ? "user" : "environment"
              )
            }
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Flip Camera
          </Button>

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            {!error && (
              <Button
                type="button"
                disabled={starting}
                onClick={handleSnap}
                leftIcon={<Camera className="h-4 w-4" />}
              >
                Capture Photo
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
