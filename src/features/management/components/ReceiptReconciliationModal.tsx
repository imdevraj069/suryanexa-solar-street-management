"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import type { Consignment, ReceiptLineItem, Trip } from "@/types";
import { mediaService } from "@/services/shared/mediaService";
import { receiptService } from "@/services/management/receiptService";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";

interface ReceiptReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  consignment: Consignment;
  trip: Trip | null;
  onSuccess: () => Promise<void>;
}

export function ReceiptReconciliationModal({
  isOpen,
  onClose,
  consignment,
  trip,
  onSuccess,
}: ReceiptReconciliationModalProps) {
  const [otpCode, setOtpCode] = useState(trip?.arrivalOtp || "4829");
  const [insideGeofence, setInsideGeofence] = useState(
    trip?.arrivalInsideGeofence ?? true
  );
  const [distanceMeters, setDistanceMeters] = useState(
    trip?.arrivalDistanceMeters ?? 65
  );
  const [unloadingAssetId, setUnloadingAssetId] = useState<string | undefined>(
    undefined
  );
  const [unloadingFileName, setUnloadingFileName] = useState<string | null>(
    null
  );
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [lines, setLines] = useState<ReceiptLineItem[]>(() =>
    consignment.items.map((item) => {
      const loaded = item.loadedQuantity ?? item.plannedQuantity;
      return {
        productId: item.productId,
        productName: item.productName,
        unit: item.unit,
        serialTracking: item.serialTracking,
        loadedQuantity: loaded,
        receivedQuantity: loaded,
        damagedQuantity: 0,
        serialsMatched: [...item.serialNumbers],
        serialsMissing: [],
      };
    })
  );

  const toggleSerial = (lineIdx: number, serial: string) => {
    setLines((prev) =>
      prev.map((l, idx) => {
        if (idx !== lineIdx) return l;
        const isMatched = l.serialsMatched.includes(serial);
        return {
          ...l,
          serialsMatched: isMatched
            ? l.serialsMatched.filter((s) => s !== serial)
            : [...l.serialsMatched, serial],
          serialsMissing: isMatched
            ? [...l.serialsMissing, serial]
            : l.serialsMissing.filter((s) => s !== serial),
        };
      })
    );
  };

  const handleVideoFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingVideo(true);
    try {
      const asset = await mediaService.saveBlob(file, {
        kind: "unloading_video",
        fileName: file.name,
        mimeType: file.type,
      });
      setUnloadingAssetId(asset.id);
      setUnloadingFileName(asset.fileName);
      toast.success("Unloading proof video attached");
    } catch {
      toast.error("Failed to store unloading video");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleGenerateSampleUnloadingVideo = async () => {
    setUploadingVideo(true);
    try {
      const { blob, durationSeconds } =
        await mediaService.generateDevSampleVideo(
          38,
          `Unloading Proof · ${consignment.id}`
        );
      const asset = await mediaService.saveBlob(blob, {
        kind: "unloading_video",
        fileName: `${consignment.id}-unloading.webm`,
        mimeType: blob.type || "video/webm",
        durationSeconds,
        isSimulated: true,
      });
      setUnloadingAssetId(asset.id);
      setUnloadingFileName(asset.fileName);
      toast.success("Sample unloading video generated");
    } catch {
      toast.error("Failed to generate sample clip");
    } finally {
      setUploadingVideo(false);
    }
  };

  const willAutoDiscrepancy = lines.some(
    (l) =>
      l.receivedQuantity !== l.loadedQuantity ||
      l.damagedQuantity > 0 ||
      l.serialsMissing.length > 0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await receiptService.submitAndReconcile({
        consignmentId: consignment.id,
        siteId:
          consignment.siteId ||
          trip?.destinationSiteId ||
          "site-prayagraj-naini",
        siteName:
          consignment.siteName ||
          trip?.destinationSiteName ||
          "Assigned UPEDA Site",
        installerId: "inst-sangam-01",
        installerName: "Sangam Grid Engineers",
        arrivalTime:
          consignment.arrivalRecordedAt || new Date().toISOString(),
        distanceFromGeofenceMeters: Number(distanceMeters) || 0,
        insideGeofence,
        otpCode: otpCode.trim() || "4829",
        otpVerified: Boolean(otpCode.trim()),
        unloadingVideoAssetId: unloadingAssetId || "seed-unloading-rec",
        items: lines,
      });

      if (res.discrepancy) {
        toast.warning(
          `Mismatch logged: Discrepancy ${res.discrepancy.id} raised automatically`
        );
      } else {
        toast.success(
          `Receipt ${res.receipt.id} verified — payment milestone unlocked!`
        );
      }
      await onSuccess();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit unloading receipt"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Unloading Receipt & Reconciliation · ${consignment.id}`}
      description="Confirm geofence arrival, OTP handshake, unloading proof, and received vs loaded quantities."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Arrival Check-in Metadata */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 text-xs">
          <div>
            <label
              htmlFor="rcp-otp"
              className="block font-semibold text-zinc-800"
            >
              Installer OTP Handshake *
            </label>
            <input
              id="rcp-otp"
              type="text"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              className="mt-1 h-9 w-full rounded-xl border border-zinc-200 bg-white px-2.5 font-mono font-bold text-zinc-950"
            />
          </div>

          <div>
            <label
              htmlFor="rcp-dist"
              className="block font-semibold text-zinc-800"
            >
              Distance from Geofence (m)
            </label>
            <input
              id="rcp-dist"
              type="number"
              min={0}
              value={distanceMeters}
              onChange={(e) => {
                const d = Math.max(0, Number(e.target.value));
                setDistanceMeters(d);
                setInsideGeofence(d <= 200);
              }}
              className="mt-1 h-9 w-full rounded-xl border border-zinc-200 bg-white px-2.5 font-mono text-zinc-950"
            />
          </div>

          <div className="flex flex-col justify-between">
            <span className="font-semibold text-zinc-800">Geofence Status</span>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant={insideGeofence ? "green" : "amber"} dot>
                {insideGeofence ? "Inside 200m Zone" : "Outside Geofence"}
              </Badge>
            </div>
          </div>
        </div>

        {/* Unloading Video Upload / Sample */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ece8dc] bg-white p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <Video className="h-4 w-4 text-emerald-700" />
            <div>
              <p className="font-semibold text-zinc-950">
                Unloading Video Proof
              </p>
              <p className="text-zinc-500">
                {unloadingFileName || "Uses specimen clip if no custom video uploaded"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-sans text-xs font-semibold text-zinc-800 hover:bg-zinc-100">
              <span>Upload Video</span>
              <input
                type="file"
                accept="video/*"
                className="sr-only"
                onChange={(e) => void handleVideoFile(e.target.files?.[0])}
              />
            </label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={uploadingVideo}
              onClick={handleGenerateSampleUnloadingVideo}
            >
              Generate Clip
            </Button>
          </div>
        </div>

        {/* Per-item reconciliation */}
        <div className="space-y-2.5 max-h-[38vh] overflow-y-auto pr-1">
          {lines.map((line, idx) => {
            const hasDiff =
              line.receivedQuantity !== line.loadedQuantity ||
              line.damagedQuantity > 0 ||
              line.serialsMissing.length > 0;
            const origItem = consignment.items.find(
              (i) => i.productId === line.productId
            );
            const allSerials = origItem?.serialNumbers || [];

            return (
              <div
                key={line.productId}
                className={cn(
                  "rounded-2xl border p-3.5 space-y-2.5 text-xs",
                  hasDiff
                    ? "border-amber-300 bg-amber-50/50"
                    : "border-[#ece8dc] bg-[#FAF8F3]"
                )}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-display text-sm font-bold text-zinc-950">
                      {line.productName}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      Loaded: {line.loadedQuantity} {line.unit}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-zinc-600">
                        Received
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={line.receivedQuantity}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value));
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, receivedQuantity: v } : x
                            )
                          );
                        }}
                        className="h-9 w-20 rounded-xl border border-zinc-200 bg-white px-2 text-center font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-zinc-600">
                        Damaged
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={line.damagedQuantity}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value));
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, damagedQuantity: v } : x
                            )
                          );
                        }}
                        className="h-9 w-20 rounded-xl border border-zinc-200 bg-white px-2 text-center font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>

                {allSerials.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-zinc-700">
                      Serial Verification (click to mark Missing):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {allSerials.map((sn) => {
                        const matched = line.serialsMatched.includes(sn);
                        return (
                          <button
                            key={sn}
                            type="button"
                            onClick={() => toggleSerial(idx, sn)}
                            className={cn(
                              "rounded-lg border px-2 py-0.5 font-mono text-[11px] cursor-pointer transition-colors",
                              matched
                                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                : "border-rose-300 bg-[#FCE8E6] text-[#C5221F] line-through"
                            )}
                          >
                            {sn} {matched ? "✓" : "Missing"}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Auto Outcome Banner */}
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-2xl border p-3.5 text-xs font-medium",
            willAutoDiscrepancy
              ? "border-rose-200 bg-[#FCE8E6] text-[#C5221F]"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          )}
        >
          {willAutoDiscrepancy ? (
            <>
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>Auto Outcome: DiscrepancyRaised</strong> — Variance /
                damage / missing serials detected. Discrepancy will open
                automatically and Payment Milestone will stay Locked.
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                <strong>Auto Outcome: DeliveryVerified</strong> — Received
                counts &amp; serials match cleanly. Payment Milestone becomes
                Eligible.
              </span>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={willAutoDiscrepancy ? "danger" : "primary"}
            isLoading={submitting}
            leftIcon={<ClipboardCheck className="h-4 w-4" />}
          >
            {willAutoDiscrepancy
              ? "Record Receipt & Raise Discrepancy"
              : "Verify Delivery Receipt"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
