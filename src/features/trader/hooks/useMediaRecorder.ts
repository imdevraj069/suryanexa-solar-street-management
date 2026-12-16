"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from "@/lib/constants";

export type CameraErrorKind =
  | "permission_denied"
  | "no_camera"
  | "unsupported"
  | "recording_failed"
  | null;

export type RecorderStatus =
  | "initializing"
  | "ready"
  | "recording"
  | "recorded"
  | "error";

function getSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

export function useMediaRecorder() {
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtMsRef = useRef<number>(0);

  const [status, setStatus] = useState<RecorderStatus>("initializing");
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<CameraErrorKind>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
  }, []);

  const revokeRecordedUrl = useCallback(() => {
    setRecordedUrl((prev) => {
      if (prev) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return null;
    });
  }, []);

  const initCamera = useCallback(
    async (mode: "environment" | "user" = facingMode) => {
      clearTimer();
      stopStream();
      setErrorKind(null);
      setErrorMessage(null);
      setStatus("initializing");

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setErrorKind("unsupported");
        setErrorMessage(
          "Your browser does not support in-browser video recording (getUserMedia / MediaRecorder)."
        );
        setStatus("error");
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: true,
          });
        } catch (audioOrConstraintErr) {
          // Retry without audio if microphone is unavailable or blocked while camera exists
          const errName =
            audioOrConstraintErr instanceof Error
              ? audioOrConstraintErr.name
              : "";
          if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
            throw audioOrConstraintErr;
          }
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode } },
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          await videoPreviewRef.current.play().catch(() => {});
        }
        setStatus("ready");
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setErrorKind("permission_denied");
          setErrorMessage(
            "Camera access was denied. Enable camera permissions in your browser settings and tap Retry."
          );
        } else if (
          name === "NotFoundError" ||
          name === "DevicesNotFoundError" ||
          name === "OverconstrainedError"
        ) {
          setErrorKind("no_camera");
          setErrorMessage(
            "No usable camera was detected on this device. Connect or enable a camera to record live yard proof."
          );
        } else {
          setErrorKind("recording_failed");
          setErrorMessage(
            "Unable to initialize camera stream. Close other camera apps and retry."
          );
        }
        setStatus("error");
      }
    },
    [clearTimer, facingMode, stopStream]
  );

  const finalizeStopRef = useRef<(() => void) | null>(null);

  const stopRecording = useCallback(() => {
    clearTimer();
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        if (typeof rec.requestData === "function") {
          rec.requestData();
        }
      } catch {
        // ignore
      }
      try {
        rec.stop();
      } catch {
        // ignore
      }
      // Safety fallback if browser MediaRecorder.onstop fails to fire
      window.setTimeout(() => {
        finalizeStopRef.current?.();
      }, 400);
    } else {
      finalizeStopRef.current?.();
    }
  }, [clearTimer]);

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) {
      setErrorKind("no_camera");
      setErrorMessage("Camera stream is not ready. Retry camera setup.");
      setStatus("error");
      return false;
    }

    revokeRecordedUrl();
    setRecordedBlob(null);
    chunksRef.current = [];
    setElapsedSeconds(0);
    setErrorKind(null);
    setErrorMessage(null);

    try {
      const mimeType = getSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearTimer();
        setErrorKind("recording_failed");
        setErrorMessage("Recording interrupted unexpectedly. Please retake.");
        setStatus("error");
      };

      let finalized = false;
      const finalizeRecording = () => {
        if (finalized) return;
        finalized = true;
        clearTimer();
        const finalElapsed = Math.max(
          1,
          Math.round((Date.now() - startedAtMsRef.current) / 1000)
        );
        setElapsedSeconds(Math.min(VIDEO_MAX_SECONDS, finalElapsed));
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "video/webm",
        });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        stopStream();
        setStatus("recorded");
      };
      finalizeStopRef.current = finalizeRecording;

      recorder.onstop = finalizeRecording;

      startedAtMsRef.current = Date.now();
      recorder.start(500);
      setStatus("recording");

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtMsRef.current) / 1000);
        setElapsedSeconds(secs);
        if (secs >= VIDEO_MAX_SECONDS) {
          stopRecording();
        }
      }, 250);

      return true;
    } catch {
      setErrorKind("recording_failed");
      setErrorMessage("Failed to start video recorder on this device.");
      setStatus("error");
      return false;
    }
  }, [clearTimer, revokeRecordedUrl, stopRecording, stopStream]);

  const flipCamera = useCallback(async () => {
    if (status === "recording") return;
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    await initCamera(nextMode);
  }, [facingMode, initCamera, status]);

  const retake = useCallback(async () => {
    clearTimer();
    revokeRecordedUrl();
    setRecordedBlob(null);
    setElapsedSeconds(0);
    await initCamera(facingMode);
  }, [clearTimer, facingMode, initCamera, revokeRecordedUrl]);

  useEffect(() => {
    return () => {
      clearTimer();
      stopStream();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [clearTimer, stopStream]);

  const meetsMinimumDuration = elapsedSeconds >= VIDEO_MIN_SECONDS;

  return {
    videoPreviewRef,
    status,
    facingMode,
    elapsedSeconds,
    recordedBlob,
    recordedUrl,
    errorKind,
    errorMessage,
    meetsMinimumDuration,
    initCamera,
    startRecording,
    stopRecording,
    flipCamera,
    retake,
    stopStream,
  };
}
