"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit2,
  FileText,
  GitFork,
  MapPin,
  Send,
  Truck,
  User as UserIcon,
  Video,
} from "lucide-react";
import type { ConsignmentDraft, ConsignmentShipment } from "@/types";
import {
  formatDateTime,
  formatIndianPhone,
  formatINR,
  formatShortDate,
  formatTimer,
} from "@/lib/formatters";
import {
  canSubmitSingleShipment,
  getShipmentLabelById,
  getShipmentTotalUnits,
  isShipmentStepComplete,
  isShipmentSubmitted,
  isSplitConsignment,
  resolveShipmentDriver,
  resolveShipmentEWayBill,
  resolveShipmentLoadingProof,
  resolveShipmentVehicle,
} from "@/lib/shipments";
import { mediaService } from "@/services/shared/mediaService";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface ReviewStepProps {
  draft: ConsignmentDraft;
  onEditStep: (step: number, shipmentId?: string) => void;
  onToggleDeclaration: (accepted: boolean) => void;
  onBack: () => void;
  onSubmit: () => Promise<void>;
  onSubmitSingleShipment?: (shipmentId: string) => Promise<void>;
  submittingShipmentId?: string | null;
  submitting: boolean;
  uploadProgress: number;
}

function SplitShipmentReviewCard({
  shipment,
  shipments,
  index,
  onEditStep,
  onSubmitSingleShipment,
  submittingShipmentId,
  submitting,
}: {
  shipment: ConsignmentShipment;
  shipments: ConsignmentShipment[];
  index: number;
  onEditStep: (step: number, shipmentId?: string) => void;
  onSubmitSingleShipment?: (shipmentId: string) => Promise<void>;
  submittingShipmentId?: string | null;
  submitting: boolean;
}) {
  const ewb = resolveShipmentEWayBill(shipment, shipments);
  const drv = resolveShipmentDriver(shipment, shipments);
  const veh = resolveShipmentVehicle(shipment, shipments);
  const proof = resolveShipmentLoadingProof(shipment);

  const sameEwbLabel = getShipmentLabelById(shipments, shipment.sameEwayBillAs);
  const sameDrvLabel = getShipmentLabelById(shipments, shipment.sameDriverAs);
  const sameVehLabel = getShipmentLabelById(shipments, shipment.sameVehicleAs);

  const [vehUrl, setVehUrl] = useState<string | null>(null);
  const [vidUrl, setVidUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    async function hydrate() {
      if (veh?.photoAssetId) {
        const u = await mediaService.getObjectUrl(veh.photoAssetId);
        if (active && u) {
          urls.push(u);
          setVehUrl(u);
        }
      }
      if (proof?.videoAssetId) {
        const v = await mediaService.getObjectUrl(proof.videoAssetId);
        if (active && v) {
          urls.push(v);
          setVidUrl(v);
        }
      }
    }

    void hydrate();
    return () => {
      active = false;
      urls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [veh?.photoAssetId, proof?.videoAssetId]);

  const step2Ok = isShipmentStepComplete(2, shipment, shipments);
  const step3Ok = isShipmentStepComplete(3, shipment, shipments);
  const step4Ok = isShipmentStepComplete(4, shipment, shipments);
  const step5Ok = isShipmentStepComplete(5, shipment, shipments);
  const allOk = step2Ok && step3Ok && step4Ok && step5Ok;
  const alreadySubmitted = isShipmentSubmitted(shipment);
  const canSendNow = canSubmitSingleShipment(shipment, shipments);

  return (
    <div className="rounded-2xl border border-[#e5e1d4] bg-white p-4 sm:p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 font-mono text-xs font-bold text-white">
            {index + 1}
          </span>
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-zinc-950">
              {shipment.label}
            </h3>
            <p className="font-mono text-[11px] text-zinc-500">
              {shipment.items.length} products · {getShipmentTotalUnits(shipment)}{" "}
              units
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={alreadySubmitted || allOk ? "green" : "amber"}
            dot
          >
            {alreadySubmitted
              ? "Sent for verification"
              : allOk
              ? "Ready to send"
              : "Pending video / details"}
          </Badge>
          {onSubmitSingleShipment && !alreadySubmitted && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!canSendNow || submitting || Boolean(submittingShipmentId)}
              isLoading={submittingShipmentId === shipment.id}
              loadingText="Sending..."
              onClick={() => void onSubmitSingleShipment(shipment.id)}
              rightIcon={<Send className="h-3 w-3" />}
            >
              Send {shipment.label}
            </Button>
          )}
        </div>
      </div>

      {/* Cargo Lines */}
      <div className="space-y-1.5">
        {shipment.items.map((item) => {
          const loaded = item.loadedQuantity ?? item.plannedQuantity;
          const mismatch = loaded !== item.plannedQuantity;
          return (
            <div
              key={item.productId}
              className="flex flex-col gap-1 rounded-xl border border-[#ece8dc] bg-[#FAF8F3] px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-sans text-xs font-semibold text-zinc-900">
                  {item.productName}
                </p>
                {mismatch && item.mismatchRemark && (
                  <p className="font-sans text-[11px] text-amber-800">
                    Remark: {item.mismatchRemark}
                  </p>
                )}
              </div>
              <Badge
                variant={mismatch ? "amber" : "green"}
                className="font-mono text-[11px]"
              >
                {loaded} / {item.plannedQuantity} {item.unit}
              </Badge>
            </div>
          );
        })}
      </div>

      {/* 4 Mini Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* E-Way Bill */}
        <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-zinc-950">
              <FileText className="h-3.5 w-3.5 text-emerald-700" />
              E-Way Bill
            </span>
            <button
              type="button"
              onClick={() => onEditStep(2, shipment.id)}
              className="font-sans text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          {sameEwbLabel && (
            <Badge variant="slate" className="text-[10px]">
              Same as {sameEwbLabel}
            </Badge>
          )}
          <p className="font-mono font-bold text-zinc-900">
            {ewb?.ewayBillNumber || "Missing"}
          </p>
          <p className="text-zinc-600">
            {ewb?.fromState || "—"} → {ewb?.toState || "—"} ·{" "}
            <span className="font-mono font-bold text-emerald-700">
              {ewb?.invoiceValue ? formatINR(ewb.invoiceValue) : "—"}
            </span>
          </p>
        </div>

        {/* Driver */}
        <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-zinc-950">
              <UserIcon className="h-3.5 w-3.5 text-emerald-700" />
              Driver
            </span>
            <button
              type="button"
              onClick={() => onEditStep(3, shipment.id)}
              className="font-sans text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          {sameDrvLabel && (
            <Badge variant="slate" className="text-[10px]">
              Same driver as {sameDrvLabel}
            </Badge>
          )}
          <p className="font-semibold text-zinc-900">{drv?.name || "Missing"}</p>
          <p className="font-mono text-zinc-600">
            {drv?.phone ? formatIndianPhone(drv.phone) : "—"} ·{" "}
            {drv?.licenceNumber || "—"}
          </p>
        </div>

        {/* Vehicle */}
        <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-zinc-950">
              <Truck className="h-3.5 w-3.5 text-emerald-700" />
              Vehicle
            </span>
            <button
              type="button"
              onClick={() => onEditStep(4, shipment.id)}
              className="font-sans text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          {sameVehLabel && (
            <Badge variant="slate" className="text-[10px]">
              Same vehicle as {sameVehLabel}
            </Badge>
          )}
          <div className="flex items-center gap-3">
            {vehUrl && (
              <img
                src={vehUrl}
                alt={veh?.registrationNumber || "Vehicle"}
                className="h-14 w-20 rounded-lg border border-zinc-200 object-cover shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="font-mono font-extrabold text-zinc-950">
                {veh?.registrationNumber || "Missing"}
              </p>
              <p className="text-zinc-600">
                {veh?.vehicleType || "—"}
                {veh?.capacityTons ? ` · ${veh.capacityTons}T` : ""}
              </p>
            </div>
          </div>
        </div>

        {/* Loading Proof */}
        <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-zinc-950">
              <Video className="h-3.5 w-3.5 text-emerald-700" />
              Loading Proof
            </span>
            <button
              type="button"
              onClick={() => onEditStep(5, shipment.id)}
              className="font-sans text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              {alreadySubmitted ? "View" : "Edit / Record"}
            </button>
          </div>
          {vidUrl && (
            <video
              src={vidUrl}
              controls
              playsInline
              className="h-20 w-full rounded-lg border border-zinc-200 bg-[#16232e] object-contain"
            />
          )}
          <p className="font-mono text-zinc-700">
            {proof
              ? `${formatTimer(proof.durationSeconds)} · ${formatDateTime(
                  proof.recordedAt
                )}`
              : "Missing loading video"}
          </p>
        </div>
      </div>
    </div>
  );
}

export function ReviewStep({
  draft,
  onEditStep,
  onToggleDeclaration,
  onBack,
  onSubmit,
  onSubmitSingleShipment,
  submittingShipmentId = null,
  submitting,
  uploadProgress,
}: ReviewStepProps) {
  const [vehicleThumbUrl, setVehicleThumbUrl] = useState<string | null>(null);
  const [videoThumbUrl, setVideoThumbUrl] = useState<string | null>(null);
  const [pulseSuccess, setPulseSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    const urlsToRevoke: string[] = [];

    async function loadThumbs() {
      if (draft.vehicle?.photoAssetId) {
        const u = await mediaService.getObjectUrl(draft.vehicle.photoAssetId);
        if (active && u) {
          urlsToRevoke.push(u);
          setVehicleThumbUrl(u);
        }
      }
      if (draft.loadingProof?.videoAssetId) {
        const v = await mediaService.getObjectUrl(
          draft.loadingProof.videoAssetId
        );
        if (active && v) {
          urlsToRevoke.push(v);
          setVideoThumbUrl(v);
        }
      }
    }

    loadThumbs();
    return () => {
      active = false;
      urlsToRevoke.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [draft.vehicle?.photoAssetId, draft.loadingProof?.videoAssetId]);

  const handleConfirmSubmit = async () => {
    await onSubmit();
    setPulseSuccess(true);
    window.setTimeout(() => setPulseSuccess(false), 700);
  };

  const isSplit = isSplitConsignment(draft);
  const splitShipments = isSplit && draft.shipments ? draft.shipments : [];
  const allSplitShipmentsComplete =
    !isSplit ||
    splitShipments.every(
      (shp) =>
        isShipmentStepComplete(2, shp, splitShipments) &&
        isShipmentStepComplete(3, shp, splitShipments) &&
        isShipmentStepComplete(4, shp, splitShipments) &&
        isShipmentStepComplete(5, shp, splitShipments)
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
            Final Consignment Review
          </h2>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            {isSplit
              ? `Inspect all ${splitShipments.length} shipments inside this single consignment before submitting for Surya Sangam verification.`
              : "Inspect all 5 steps below before submitting for Surya Sangam verification."}
          </p>
        </div>
        {isSplit && (
          <Badge variant="emerald" className="font-mono">
            <GitFork className="h-3.5 w-3.5" />
            {splitShipments.length} Shipments
          </Badge>
        )}
      </div>

      {isSplit ? (
        <div className="space-y-4">
          {!allSplitShipmentsComplete && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 text-xs sm:text-sm"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                Some shipments still need their loading video or dispatch details.
                You can click <strong>Send Shipment</strong> on any ready shipment
                card to send it for verification now and come back later for the
                rest.
              </p>
            </div>
          )}

          {splitShipments.map((shp, idx) => (
            <SplitShipmentReviewCard
              key={shp.id}
              shipment={shp}
              shipments={splitShipments}
              index={idx}
              onEditStep={onEditStep}
              onSubmitSingleShipment={onSubmitSingleShipment}
              submittingShipmentId={submittingShipmentId}
              submitting={submitting}
            />
          ))}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onEditStep(1)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit product allocation
            </button>
          </div>
        </div>
      ) : (
        <>
      {/* 1. Products Summary */}
      <section className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-zinc-950">
            1. Products &amp; Loaded Verification ({draft.items.length})
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEditStep(1)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit Planned
            </button>
            <button
              type="button"
              onClick={() => onEditStep(5)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit Loaded
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {draft.items.map((item) => {
            const loaded = item.loadedQuantity ?? item.plannedQuantity;
            const mismatch = loaded !== item.plannedQuantity;
            return (
              <div
                key={item.productId}
                className="flex flex-col gap-1 rounded-xl border border-[#e5e1d4] bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-sans text-xs sm:text-sm font-semibold text-zinc-900">
                    {item.productName}
                  </p>
                  <p className="font-sans text-[11px] text-zinc-500">
                    {item.brand} · {item.serialNumbers.length} serials recorded
                  </p>
                  {mismatch && item.mismatchRemark && (
                    <p className="mt-1 font-sans text-[11px] font-medium text-amber-800">
                      Remark: {item.mismatchRemark}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={mismatch ? "amber" : "green"} className="font-mono">
                    {loaded} / {item.plannedQuantity} {item.unit}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2 & 3 Grid: E-Way Bill + Driver */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <FileText className="h-4 w-4 text-emerald-700" />
              2. E-Way Bill
            </h3>
            <button
              type="button"
              onClick={() => onEditStep(2)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit
            </button>
          </div>
          <dl className="space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">EWB No:</dt>
              <dd className="font-mono font-bold text-zinc-900">
                {draft.ewayBill?.ewayBillNumber || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Route:</dt>
              <dd className="font-medium text-zinc-900 text-right">
                {draft.ewayBill?.fromState} → {draft.ewayBill?.toState}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Valid Until:</dt>
              <dd className="font-mono text-zinc-800">
                {formatDateTime(draft.ewayBill?.validityDate)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Invoice Value:</dt>
              <dd className="font-mono font-extrabold text-emerald-700">
                {formatINR(draft.ewayBill?.invoiceValue)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Document:</dt>
              <dd className="truncate max-w-[160px] text-zinc-700">
                {draft.ewayBill?.fileName || "Attached"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <UserIcon className="h-4 w-4 text-emerald-700" />
              3. Driver
            </h3>
            <button
              type="button"
              onClick={() => onEditStep(3)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit
            </button>
          </div>
          <dl className="space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Name:</dt>
              <dd className="font-semibold text-zinc-900">
                {draft.driver?.name || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Mobile:</dt>
              <dd className="font-mono text-zinc-900">
                {formatIndianPhone(draft.driver?.phone)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">DL Number:</dt>
              <dd className="font-mono font-bold text-zinc-900">
                {draft.driver?.licenceNumber || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">DL Expiry:</dt>
              <dd className="font-mono text-zinc-800">
                {formatShortDate(draft.driver?.licenceExpiryDate)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* 4 & 5 Grid: Vehicle + Loading Video */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <Truck className="h-4 w-4 text-emerald-700" />
              4. Vehicle
            </h3>
            <button
              type="button"
              onClick={() => onEditStep(4)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit
            </button>
          </div>

          {vehicleThumbUrl && (
            <div className="h-28 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
              <img
                src={vehicleThumbUrl}
                alt="Vehicle plate"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <dl className="space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Reg Plate:</dt>
              <dd className="font-mono font-extrabold text-zinc-950">
                {draft.vehicle?.registrationNumber || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Type:</dt>
              <dd className="font-medium text-zinc-900">
                {draft.vehicle?.vehicleType || "—"}
              </dd>
            </div>
            {draft.vehicle?.capacityTons && (
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-500">Capacity:</dt>
                <dd className="font-mono text-zinc-800">
                  {draft.vehicle.capacityTons} Tons
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <Video className="h-4 w-4 text-emerald-700" />
              5. Loading Video Proof
            </h3>
            <button
              type="button"
              onClick={() => onEditStep(5)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              <Edit2 className="h-3 w-3" /> Edit
            </button>
          </div>

          {videoThumbUrl && (
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-[#16232e]">
              <video
                src={videoThumbUrl}
                controls
                playsInline
                className="h-28 w-full object-contain"
              />
            </div>
          )}

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Duration:</span>
              <Badge variant="green" className="font-mono px-2 py-0.5 text-[11px]">
                <CheckCircle2 className="h-3 w-3" />
                {formatTimer(draft.loadingProof?.durationSeconds || 0)}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Captured:</span>
              <span className="font-mono text-zinc-800">
                {formatDateTime(draft.loadingProof?.recordedAt)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">GPS:</span>
              {draft.loadingProof?.locationMissing ? (
                <Badge variant="amber" className="px-2 py-0.5 text-[10px]">
                  <AlertTriangle className="h-3 w-3" />
                  Location missing
                </Badge>
              ) : (
                <span className="inline-flex items-center gap-1 font-mono text-emerald-800">
                  <MapPin className="h-3 w-3" />
                  {draft.loadingProof?.latitude?.toFixed(4)},{" "}
                  {draft.loadingProof?.longitude?.toFixed(4)}
                </span>
              )}
            </div>
          </div>
        </section>
      </div>
        </>
      )}

      {/* Declaration Checkbox */}
      <label className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={draft.declarationAccepted}
          onChange={(e) => onToggleDeclaration(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
        />
        <span className="font-sans text-xs sm:text-sm font-medium text-zinc-900">
          {isSplit
            ? `I confirm the details across all ${splitShipments.length} shipments are accurate, loaded quantities match the recorded video proof, and all E-Way Bill and vehicle documents are authentic.`
            : "I confirm the details are accurate, the loaded quantities match the video proof recorded at the yard, and the E-Way Bill and vehicle documents are authentic."}
        </span>
      </label>

      {/* Simulated Upload Progress Bar */}
      {submitting && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-emerald-200 bg-white p-4 space-y-2 shadow-xs"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-sans font-semibold text-zinc-800">
              {uploadProgress < 40
                ? "Packaging IndexedDB video & documents..."
                : uploadProgress < 85
                ? "Uploading dispatch manifest to SuryaNEXA..."
                : "Finalizing consignment registration..."}
            </span>
            <span className="font-mono font-bold text-emerald-700">
              {uploadProgress}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Footer Submit */}
      <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onBack}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to Loading Proof
        </Button>

        <Button
          type="button"
          size="lg"
          disabled={
            !draft.declarationAccepted ||
            !allSplitShipmentsComplete ||
            submitting
          }
          isLoading={submitting}
          loadingText="Submitting..."
          pulseSuccess={pulseSuccess}
          onClick={handleConfirmSubmit}
          rightIcon={<Send className="h-4 w-4" />}
        >
          {isSplit
            ? `Submit Consignment (${splitShipments.length} Shipments)`
            : "Submit Consignment"}
        </Button>
      </div>
    </div>
  );
}
