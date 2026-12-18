"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Video,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { ConsignmentItem, LoadingProof } from "@/types";
import { VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from "@/lib/constants";
import { formatDateTime, formatTimer } from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { useMediaRecorder } from "@/features/trader/hooks/useMediaRecorder";
import { useGeolocation } from "@/hooks/useGeolocation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";

interface Step5LoadingVideoProps {
  items: ConsignmentItem[];
  loadingProof?: LoadingProof;
  onChangeItems: (items: ConsignmentItem[]) => void;
  onChangeProof: (proof?: LoadingProof) => void;
  onBack: () => void;
  onNext: () => void;
}

const IS_DEV = process.env.NODE_ENV === "development";

export function Step5LoadingVideo({
  items,
  loadingProof,
  onChangeItems,
  onChangeProof,
  onBack,
  onNext,
}: Step5LoadingVideoProps) {
  const {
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
  } = useMediaRecorder();

  const { geo, requestLocation } = useGeolocation();

  const [savedVideoUrl, setSavedVideoUrl] = useState<string | null>(null);
  const [savingVideo, setSavingVideo] = useState(false);
  const [devBypassMin, setDevBypassMin] = useState(false);
  const [devSimulating, setDevSimulating] = useState(false);
  const [recordedAtLocal, setRecordedAtLocal] = useState<string | null>(null);

  // Initialize loadedQuantity defaults if missing when arriving on Step 5
  useEffect(() => {
    const needsDefaults = items.some(
      (item) => item.loadedQuantity === undefined
    );
    if (needsDefaults) {
      onChangeItems(
        items.map((item) => ({
          ...item,
          loadedQuantity: item.loadedQuantity ?? item.plannedQuantity,
        }))
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load persisted video from IndexedDB if proof already saved, otherwise boot camera
  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;

    async function hydrateOrBootCamera() {
      if (loadingProof?.videoAssetId) {
        stopStream();
        const url = await mediaService.getObjectUrl(loadingProof.videoAssetId);
        if (!active) {
          if (url) mediaService.revokeObjectUrl(url);
          return;
        }
        objUrl = url;
        setSavedVideoUrl(url);
      } else {
        setSavedVideoUrl(null);
        await initCamera("environment");
      }
    }

    hydrateOrBootCamera();
    return () => {
      active = false;
      if (objUrl) mediaService.revokeObjectUrl(objUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingProof?.videoAssetId]);

  const handleStartRecording = () => {
    setRecordedAtLocal(new Date().toISOString());
    void requestLocation();
    startRecording();
  };

  const handleUseRecordedVideo = async () => {
    if (!recordedBlob) return;
    const effectiveMinMet = meetsMinimumDuration || (IS_DEV && devBypassMin);
    if (!effectiveMinMet) {
      toast.error(
        `Recording must be at least ${VIDEO_MIN_SECONDS} seconds to qualify as valid loading proof.`
      );
      return;
    }

    setSavingVideo(true);
    try {
      const capturedAt = recordedAtLocal || new Date().toISOString();
      const geoSnapshot =
        geo.status === "idle" ? await requestLocation() : geo;

      const prevId = loadingProof?.videoAssetId;
      const asset = await mediaService.saveBlob(recordedBlob, {
        kind: "loading_video",
        fileName: `loading-proof-${Date.now()}.webm`,
        mimeType: recordedBlob.type || "video/webm",
        durationSeconds: Math.max(1, elapsedSeconds),
        capturedAt,
        latitude: geoSnapshot.latitude,
        longitude: geoSnapshot.longitude,
        locationMissing: Boolean(geoSnapshot.locationMissing),
        isSimulated: IS_DEV && devBypassMin && !meetsMinimumDuration,
      });

      if (prevId && prevId !== asset.id) {
        void mediaService.deleteBlob(prevId);
      }

      onChangeProof({
        videoAssetId: asset.id,
        durationSeconds: Math.max(1, elapsedSeconds),
        recordedAt: capturedAt,
        latitude: geoSnapshot.latitude,
        longitude: geoSnapshot.longitude,
        locationMissing: Boolean(geoSnapshot.locationMissing),
        isSimulated: IS_DEV && devBypassMin && !meetsMinimumDuration,
      });
      toast.success("Loading video proof saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save recorded video");
    } finally {
      setSavingVideo(false);
    }
  };

  const handleRetakeSavedProof = async () => {
    if (loadingProof?.videoAssetId) {
      void mediaService.deleteBlob(loadingProof.videoAssetId);
    }
    if (savedVideoUrl) {
      mediaService.revokeObjectUrl(savedVideoUrl);
      setSavedVideoUrl(null);
    }
    onChangeProof(undefined);
    await retake();
  };

  // Dev-only sample recording generator for desktop QA without camera
  const handleDevGenerateVideo = async () => {
    if (!IS_DEV) return;
    setDevSimulating(true);
    try {
      const geoSnapshot =
        geo.status === "idle" ? await requestLocation() : geo;
      const { blob, durationSeconds } =
        await mediaService.generateDevSampleVideo(64);
      const capturedAt = new Date().toISOString();

      const prevId = loadingProof?.videoAssetId;
      const asset = await mediaService.saveBlob(blob, {
        kind: "loading_video",
        fileName: `dev-loading-proof-${Date.now()}.webm`,
        mimeType: blob.type || "video/webm",
        durationSeconds,
        capturedAt,
        latitude: geoSnapshot.latitude,
        longitude: geoSnapshot.longitude,
        locationMissing: Boolean(geoSnapshot.locationMissing),
        isSimulated: true,
      });
      if (prevId && prevId !== asset.id) {
        void mediaService.deleteBlob(prevId);
      }

      stopStream();
      onChangeProof({
        videoAssetId: asset.id,
        durationSeconds,
        recordedAt: capturedAt,
        latitude: geoSnapshot.latitude,
        longitude: geoSnapshot.longitude,
        locationMissing: Boolean(geoSnapshot.locationMissing),
        isSimulated: true,
      });
      toast.success("Dev sample loading video saved (64s QA clip)");
    } catch {
      toast.error("Failed to synthesize dev video");
    } finally {
      setDevSimulating(false);
    }
  };

  const updateLoadedItem = (
    productId: string,
    patch: Partial<ConsignmentItem>
  ) => {
    onChangeItems(
      items.map((item) =>
        item.productId === productId ? { ...item, ...patch } : item
      )
    );
  };

  const loadedListValidation = useMemo(() => {
    let valid = items.length > 0;
    let mismatchCount = 0;

    for (const item of items) {
      const loaded = item.loadedQuantity ?? item.plannedQuantity;
      if (loaded < 0 || !Number.isFinite(loaded)) {
        valid = false;
      }
      if (loaded !== item.plannedQuantity) {
        mismatchCount += 1;
        if (!item.mismatchRemark || !item.mismatchRemark.trim()) {
          valid = false;
        }
      }
    }

    return { valid, mismatchCount };
  }, [items]);

  const progressPct = Math.min(
    100,
    Math.round((elapsedSeconds / VIDEO_MAX_SECONDS) * 100)
  );
  const minThresholdPct = Math.round(
    (VIDEO_MIN_SECONDS / VIDEO_MAX_SECONDS) * 100
  );
  const canConfirmRecording =
    meetsMinimumDuration || (IS_DEV && devBypassMin);
  const canProceedToReview =
    Boolean(loadingProof?.videoAssetId) && loadedListValidation.valid;

  const activeTimestamp = loadingProof?.recordedAt || recordedAtLocal;
  const activeLat = loadingProof?.latitude ?? geo.latitude;
  const activeLng = loadingProof?.longitude ?? geo.longitude;
  const activeLocationMissing =
    loadingProof?.locationMissing ?? geo.locationMissing;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
          5. Loading Video &amp; Loaded Product List
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
          Record a continuous 60–180 second live yard video (no gallery uploads)
          and confirm actual loaded quantities.
        </p>
      </div>

      {/* Section A: Video Recorder or Confirmed Proof */}
      <div className="rounded-3xl border border-[#ece8dc] bg-[#FAF8F3] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-emerald-700" />
            <span className="font-display text-sm font-bold text-zinc-950">
              Live Yard Loading Proof
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="slate" className="font-mono text-[11px]">
              Min {VIDEO_MIN_SECONDS}s · Max {VIDEO_MAX_SECONDS}s
            </Badge>
            {loadingProof?.videoAssetId && (
              <Badge variant="green" dot>
                Video Confirmed
              </Badge>
            )}
          </div>
        </div>

        {/* Framing Hint Banner */}
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2.5 text-emerald-900">
          <p className="font-sans text-xs sm:text-sm font-semibold">
            Show the truck, the plate and every product being loaded
          </p>
        </div>

        {/* Confirmed Saved Video Preview */}
        {loadingProof?.videoAssetId ? (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-[#16232e]">
              {savedVideoUrl ? (
                <video
                  src={savedVideoUrl}
                  controls
                  playsInline
                  className="aspect-video w-full object-contain"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center text-xs text-zinc-300">
                  Loading proof preview from IndexedDB...
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 border border-[#e5e1d4] font-mono">
                  <Clock className="h-3 w-3 text-emerald-700" />
                  {formatTimer(loadingProof.durationSeconds)} recorded
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 border border-[#e5e1d4] font-mono">
                  {formatDateTime(loadingProof.recordedAt)}
                </span>
                {loadingProof.locationMissing ? (
                  <Badge variant="amber">
                    <AlertTriangle className="h-3 w-3" />
                    Location missing
                  </Badge>
                ) : (
                  <Badge variant="emerald" className="font-mono">
                    <MapPin className="h-3 w-3" />
                    {loadingProof.latitude?.toFixed(4)},{" "}
                    {loadingProof.longitude?.toFixed(4)}
                  </Badge>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRetakeSavedProof}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Retake Video
              </Button>
            </div>
          </div>
        ) : status === "error" ? (
          /* Camera Error Fallback Screen */
          <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#C5221F]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-bold text-zinc-950">
              {errorKind === "permission_denied"
                ? "Camera Permission Required"
                : errorKind === "no_camera"
                ? "No Camera Detected"
                : errorKind === "unsupported"
                ? "Browser Recording Unsupported"
                : "Camera Unavailable"}
            </h3>
            <p className="mx-auto max-w-md font-sans text-xs sm:text-sm text-zinc-600">
              {errorMessage}
            </p>
            <p className="font-sans text-[11px] text-zinc-500">
              Gallery uploads are disabled to ensure authentic loading-yard proof.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void initCamera(facingMode)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Retry Camera
              </Button>
              {IS_DEV && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isLoading={devSimulating}
                  loadingText="Generating QA clip..."
                  onClick={handleDevGenerateVideo}
                  leftIcon={<Wrench className="h-3.5 w-3.5" />}
                >
                  Dev: Generate 64s QA Video
                </Button>
              )}
            </div>
          </div>
        ) : status === "recorded" && recordedUrl ? (
          /* Recorded Preview Before Confirming */
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-[#16232e]">
              <video
                src={recordedUrl}
                controls
                playsInline
                className="aspect-video w-full object-contain"
              />
            </div>

            {!canConfirmRecording && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Recorded {elapsedSeconds}s — minimum required duration is{" "}
                  {VIDEO_MIN_SECONDS}s ({VIDEO_MIN_SECONDS - elapsedSeconds}s
                  short). Please retake and record for at least 1 minute.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant={canConfirmRecording ? "green" : "amber"}>
                  Duration: {formatTimer(elapsedSeconds)}
                </Badge>
                {activeTimestamp && (
                  <span className="font-mono text-[11px] text-zinc-600">
                    {formatDateTime(activeTimestamp)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void retake()}
                  disabled={savingVideo}
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                >
                  Retake
                </Button>
                <Button
                  type="button"
                  disabled={!canConfirmRecording || savingVideo}
                  isLoading={savingVideo}
                  loadingText="Saving to vault..."
                  onClick={handleUseRecordedVideo}
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                >
                  Use this video
                </Button>
              </div>
            </div>
          </div>
        ) : (
          /* Live Camera Viewfinder */
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-[#16232e]">
              <div className="relative aspect-[4/3] sm:aspect-video">
                <video
                  ref={videoPreviewRef}
                  muted
                  playsInline
                  autoPlay
                  className="h-full w-full object-cover"
                />

                {/* Live Timer & Flip Overlay */}
                <div
                  aria-live="polite"
                  className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2 sm:left-3 sm:right-3 sm:top-3"
                >
                  <div className="inline-flex items-center gap-2 rounded-full bg-zinc-950/75 px-3 py-1.5 text-white backdrop-blur-sm">
                    <span
                      className={cn(
                        "h-2.5 w-2.5 rounded-full",
                        status === "recording"
                          ? "bg-[#F43F5E] animate-ping"
                          : "bg-emerald-400"
                      )}
                    />
                    <span className="font-mono text-xs sm:text-sm font-bold tabular-nums">
                      {formatTimer(elapsedSeconds)} /{" "}
                      {formatTimer(VIDEO_MAX_SECONDS)}
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={status === "recording" || status === "initializing"}
                    onClick={() => void flipCamera()}
                    className="border-white/20 bg-zinc-950/70 text-white hover:bg-zinc-900"
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  >
                    {facingMode === "environment" ? "Rear" : "Front"}
                  </Button>
                </div>
              </div>

              {/* Burned-In Metadata Strip (UI only, docked cleanly below viewfinder) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-zinc-950/90 px-3 py-2 text-[11px] text-zinc-100">
                <span className="font-mono">
                  {activeTimestamp
                    ? formatDateTime(activeTimestamp)
                    : "Ready · Timestamp captured on REC"}
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <MapPin className="h-3 w-3 text-emerald-400" />
                  {geo.status === "granted" && activeLat !== undefined
                    ? `${activeLat}, ${activeLng}`
                    : geo.status === "requesting"
                    ? "Acquiring GPS..."
                    : activeLocationMissing
                    ? "Location missing"
                    : "GPS requested on REC"}
                </span>
              </div>
            </div>

            {/* Progress Bar with 60s Threshold Marker */}
            <div className="space-y-1.5">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-zinc-200">
                <div
                  className="absolute top-0 bottom-0 z-10 w-0.5 bg-zinc-950/40"
                  style={{ left: `${minThresholdPct}%` }}
                  title="60s minimum mark"
                />
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-200",
                    meetsMinimumDuration ? "bg-emerald-600" : "bg-amber-500"
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-sans text-[11px] text-zinc-500">
                <span>
                  {status === "recording"
                    ? meetsMinimumDuration
                      ? "60s minimum reached — you may stop whenever loading finishes"
                      : `Keep recording (${Math.max(
                          0,
                          VIDEO_MIN_SECONDS - elapsedSeconds
                        )}s until 60s minimum)`
                    : "Tap Record when ready at the loading bay"}
                </span>
                <span className="font-mono">Auto-stop at 03:00</span>
              </div>
            </div>

            {/* Big Record / Stop Button */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {status === "recording" ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="btn-press inline-flex h-12 items-center gap-2.5 rounded-full bg-[#F43F5E] px-7 font-display text-sm font-bold text-white shadow-lg hover:bg-rose-600 cursor-pointer"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>
                    {meetsMinimumDuration
                      ? "Stop & Preview"
                      : `Stop Early (${elapsedSeconds}s)`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={status === "initializing"}
                  onClick={handleStartRecording}
                  className="btn-press inline-flex h-12 items-center gap-2.5 rounded-full bg-emerald-700 px-7 font-display text-sm font-bold text-white shadow-lg hover:bg-emerald-800 disabled:bg-zinc-200 disabled:text-zinc-400 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span>
                    {status === "initializing"
                      ? "Starting Camera..."
                      : "Start Recording"}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Geolocation Warning */}
        {activeLocationMissing && (
          <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-sans text-xs text-amber-900">
              <span className="font-bold">Location missing:</span> GPS access was
              denied or unavailable. You can still continue, flagged as{" "}
              <code className="font-mono font-semibold">location missing</code>.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void requestLocation()}
            >
              Retry GPS
            </Button>
          </div>
        )}

        {/* Dev-only QA Controls */}
        {IS_DEV && !loadingProof?.videoAssetId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-zinc-300 bg-white/80 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-600">
              <Wrench className="h-3.5 w-3.5 text-zinc-500" />
              Dev QA Controls (hidden in production)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 font-sans text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={devBypassMin}
                  onChange={(e) => setDevBypassMin(e.target.checked)}
                  className="rounded border-zinc-300 text-emerald-700 focus:ring-emerald-600"
                />
                Allow &lt;60s clip
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                isLoading={devSimulating}
                loadingText="Generating..."
                onClick={handleDevGenerateVideo}
              >
                Use 64s Sample Clip
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Section B: Loaded Product List */}
      <div className="space-y-3 border-t border-zinc-200/80 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-zinc-950">
              Loaded Product List Verification
            </h3>
            <p className="font-sans text-xs text-zinc-500">
              Confirm actual physical quantity loaded into the vehicle. Any
              variance requires a remark.
            </p>
          </div>
          {loadedListValidation.mismatchCount > 0 && (
            <Badge variant="amber">
              {loadedListValidation.mismatchCount} quantity{" "}
              {loadedListValidation.mismatchCount === 1
                ? "mismatch"
                : "mismatches"}
            </Badge>
          )}
        </div>

        <div className="space-y-3">
          {items.map((item) => {
            const loadedQty = item.loadedQuantity ?? item.plannedQuantity;
            const isMismatch = loadedQty !== item.plannedQuantity;
            const missingRemark =
              isMismatch && (!item.mismatchRemark || !item.mismatchRemark.trim());

            return (
              <div
                key={item.productId}
                className={cn(
                  "rounded-2xl border p-4 transition-colors space-y-3",
                  isMismatch
                    ? "border-amber-300 bg-amber-50/60"
                    : "border-[#ece8dc] bg-white"
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-zinc-950">
                        {item.productName}
                      </p>
                      {isMismatch && (
                        <Badge variant="amber" className="px-2 py-0.5 text-[10px]">
                          Qty Mismatch
                        </Badge>
                      )}
                    </div>
                    <p className="font-sans text-xs text-zinc-500">
                      Planned: <span className="font-mono font-bold text-zinc-800">{item.plannedQuantity} {item.unit}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`loaded-${item.productId}`}
                      className="font-sans text-xs font-semibold text-zinc-700 whitespace-nowrap"
                    >
                      Actual Loaded:
                    </label>
                    <input
                      id={`loaded-${item.productId}`}
                      type="number"
                      min={0}
                      max={100000}
                      value={loadedQty}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const val = raw === "" ? 0 : Math.max(0, Math.floor(Number(raw)));
                        updateLoadedItem(item.productId, {
                          loadedQuantity: val,
                        });
                      }}
                      className="h-10 w-24 rounded-xl border border-zinc-200 bg-white px-3 text-center font-mono text-sm font-bold text-zinc-950 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <span className="font-mono text-xs text-zinc-500">
                      {item.unit}
                    </span>
                  </div>
                </div>

                {isMismatch && (
                  <div className="space-y-1">
                    <label
                      htmlFor={`remark-${item.productId}`}
                      className="block font-sans text-xs font-semibold text-amber-900"
                    >
                      Mismatch Remark (Required){" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id={`remark-${item.productId}`}
                      type="text"
                      value={item.mismatchRemark || ""}
                      onChange={(e) =>
                        updateLoadedItem(item.productId, {
                          mismatchRemark: e.target.value,
                        })
                      }
                      placeholder="Explain short-load or excess load (e.g. 2 panels held for frame check)"
                      className={cn(
                        "h-10 w-full rounded-xl border bg-white px-3.5 font-sans text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2",
                        missingRemark
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-amber-300 focus:border-emerald-600 focus:ring-emerald-500/20"
                      )}
                    />
                    {missingRemark && (
                      <p className="font-sans text-[11px] font-medium text-rose-600">
                        Enter a reason for the quantity difference before proceeding.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to Vehicle
        </Button>

        <Button
          type="button"
          disabled={!canProceedToReview}
          onClick={onNext}
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Continue to Review
        </Button>
      </div>
    </div>
  );
}
