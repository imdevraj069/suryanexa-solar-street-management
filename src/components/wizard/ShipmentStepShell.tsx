"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileText,
  Lock,
  Package,
  Truck,
  User as UserIcon,
  Video,
} from "lucide-react";
import type { ConsignmentShipment } from "@/types";
import { VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from "@/lib/constants";
import {
  getShipmentTotalUnits,
  isShipmentStepComplete,
  isShipmentSubmitted,
  resolveShipmentDriver,
  resolveShipmentEWayBill,
  resolveShipmentVehicle,
} from "@/lib/shipments";
import {
  formatDateTime,
  formatIndianPhone,
  formatINR,
  formatShortDate,
} from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

interface ShipmentStepShellProps {
  step: 2 | 3 | 4 | 5;
  shipments: ConsignmentShipment[];
  activeShipmentId: string;
  onSelectShipment: (shipmentId: string) => void;
  /** Optional handler to link/unlink reuse of another shipment's value for this step. */
  sameAsId?: string;
  onChangeSameAs: (sourceShipmentId: string | undefined) => void;
  /** Navigation buttons shown when a shipment is linked (reusing another shipment's data). */
  onBack: () => void;
  onNext: () => void;
  backLabel?: string;
  nextLabel?: string;
  children: React.ReactNode;
}

const STEP_META: Record<
  2 | 3 | 4 | 5,
  {
    noun: string;
    reuseTitle: string;
    separateLabel: string;
    reuseLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  2: {
    noun: "E-Way Bill",
    reuseTitle: "E-Way Bill Assignment",
    separateLabel: "Different E-Way Bill",
    reuseLabel: "Same E-Way Bill as",
    icon: FileText,
  },
  3: {
    noun: "Driver",
    reuseTitle: "Driver Assignment",
    separateLabel: "Different Driver",
    reuseLabel: "Same Driver as",
    icon: UserIcon,
  },
  4: {
    noun: "Vehicle",
    reuseTitle: "Vehicle Assignment",
    separateLabel: "Different Vehicle",
    reuseLabel: "Same Vehicle as",
    icon: Truck,
  },
  5: {
    noun: "Loading Video",
    reuseTitle: "Loading Video Proof",
    separateLabel: "Record Separate Video",
    reuseLabel: "Same Video as",
    icon: Video,
  },
};

export function ShipmentStepShell({
  step,
  shipments,
  activeShipmentId,
  onSelectShipment,
  sameAsId,
  onChangeSameAs,
  onBack,
  onNext,
  backLabel = "Back",
  nextLabel = "Continue",
  children,
}: ShipmentStepShellProps) {
  const activeIdx = Math.max(
    0,
    shipments.findIndex((s) => s.id === activeShipmentId)
  );
  const activeShipment = shipments[activeIdx] || shipments[0];
  const meta = STEP_META[step];
  const Icon = meta.icon;

  // Candidate shipments to copy/reuse from (preferring earlier shipments, then any other completed/non-self shipment)
  const candidateSources = shipments.filter((s) => {
    if (s.id === activeShipment.id) return false;
    if (step === 2 && s.sameEwayBillAs === activeShipment.id) return false;
    if (step === 3 && s.sameDriverAs === activeShipment.id) return false;
    if (step === 4 && s.sameVehicleAs === activeShipment.id) return false;
    return true;
  });

  const activeIsSubmitted = isShipmentSubmitted(activeShipment);
  // Step 5 (loading video) NEVER allows reusing the same video across shipments.
  const canOfferReuse =
    step !== 5 &&
    !activeIsSubmitted &&
    activeIdx > 0 &&
    candidateSources.length > 0;
  const linkedSource =
    step !== 5 && sameAsId
      ? shipments.find((s) => s.id === sameAsId)
      : undefined;

  const isLinkedStepComplete = linkedSource
    ? step === 2
      ? Boolean(
          resolveShipmentEWayBill(linkedSource, shipments)?.ewayBillNumber &&
            resolveShipmentEWayBill(linkedSource, shipments)?.fileAssetId
        )
      : step === 3
      ? Boolean(resolveShipmentDriver(linkedSource, shipments)?.name)
      : step === 4
      ? Boolean(
          resolveShipmentVehicle(linkedSource, shipments)?.registrationNumber
        )
      : false
    : false;

  const [linkedVehicleUrl, setLinkedVehicleUrl] = useState<string | null>(null);
  const [linkedDriverUrl, setLinkedDriverUrl] = useState<string | null>(null);

  const resolvedVehAsset =
    step === 4 && linkedSource
      ? resolveShipmentVehicle(linkedSource, shipments)?.photoAssetId
      : undefined;
  const resolvedDrvAsset =
    step === 3 && linkedSource
      ? resolveShipmentDriver(linkedSource, shipments)?.photoAssetId
      : undefined;

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    async function loadThumbs() {
      if (resolvedVehAsset) {
        const u = await mediaService.getObjectUrl(resolvedVehAsset);
        if (active && u) {
          urls.push(u);
          setLinkedVehicleUrl(u);
        }
      } else {
        setLinkedVehicleUrl(null);
      }

      if (resolvedDrvAsset) {
        const u = await mediaService.getObjectUrl(resolvedDrvAsset);
        if (active && u) {
          urls.push(u);
          setLinkedDriverUrl(u);
        }
      } else {
        setLinkedDriverUrl(null);
      }
    }

    void loadThumbs();
    return () => {
      active = false;
      urls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [resolvedVehAsset, resolvedDrvAsset]);

  const completedCount = shipments.filter((s) =>
    isShipmentStepComplete(step, s, shipments)
  ).length;

  return (
    <div className="space-y-5">
      {/* Shipment Switcher Bar */}
      <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-emerald-700" />
            <span className="font-display text-xs sm:text-sm font-bold text-zinc-950">
              Configuring {meta.noun} per Shipment
            </span>
          </div>
          <Badge
            variant={completedCount === shipments.length ? "green" : "amber"}
            className="font-mono text-[11px]"
          >
            {completedCount}/{shipments.length} ready
          </Badge>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {shipments.map((shp, idx) => {
            const isActive = shp.id === activeShipment.id;
            const isSubmitted = isShipmentSubmitted(shp);
            const isDone = isSubmitted || isShipmentStepComplete(step, shp, shipments);
            const units = getShipmentTotalUnits(shp);

            return (
              <button
                key={shp.id}
                type="button"
                onClick={() => onSelectShipment(shp.id)}
                className={cn(
                  "shrink-0 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
                  isActive
                    ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                    : isSubmitted
                    ? "border-emerald-300 bg-emerald-50 text-emerald-950 hover:border-emerald-400"
                    : isDone
                    ? "border-emerald-200 bg-white text-emerald-900 hover:border-emerald-400"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold",
                    isActive
                      ? "bg-white/20 text-white"
                      : isSubmitted
                      ? "bg-emerald-700 text-white"
                      : isDone
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-zinc-100 text-zinc-600"
                  )}
                >
                  {isSubmitted ? (
                    <Lock className="h-3 w-3" />
                  ) : isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="leading-tight">
                  <p className="font-display text-xs font-bold whitespace-nowrap">
                    {shp.label}
                  </p>
                  <p
                    className={cn(
                      "font-mono text-[10px] whitespace-nowrap",
                      isActive ? "text-emerald-100" : "text-zinc-500"
                    )}
                  >
                    {isSubmitted ? "Sent" : `${units} units`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Shipment Cargo Summary */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e5e1d4] pt-2.5">
          <span className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-zinc-500 mr-1">
            <Package className="h-3 w-3 text-emerald-700" />
            {activeShipment.label} cargo:
          </span>
          {activeShipment.items.map((item) => (
            <span
              key={item.productId}
              className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-sans text-[11px] text-zinc-800"
            >
              {item.productName}{" "}
              <span className="font-mono font-bold text-emerald-700">
                ×{item.plannedQuantity}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Same / Different Assignment Selector (for Shipment 2+) */}
      {canOfferReuse && (
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Copy className="h-4 w-4 text-emerald-700 shrink-0" />
              <p className="font-display text-xs sm:text-sm font-bold text-zinc-950">
                {meta.reuseTitle} for {activeShipment.label}
              </p>
            </div>

            <div className="inline-flex flex-wrap rounded-xl border border-zinc-200 bg-white p-1 gap-1">
              <button
                type="button"
                onClick={() => onChangeSameAs(undefined)}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-sans text-xs font-semibold transition-colors cursor-pointer",
                  !sameAsId
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100"
                )}
              >
                {meta.separateLabel}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeSameAs(candidateSources[0]?.id || undefined)
                }
                className={cn(
                  "rounded-lg px-3 py-1.5 font-sans text-xs font-semibold transition-colors cursor-pointer",
                  Boolean(sameAsId)
                    ? "bg-emerald-700 text-white"
                    : "text-zinc-600 hover:bg-zinc-100"
                )}
              >
                {meta.reuseLabel}{" "}
                {candidateSources.find((c) => c.id === sameAsId)?.label ||
                  candidateSources[0]?.label}
              </button>
            </div>
          </div>

          {sameAsId && candidateSources.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-sans font-medium text-zinc-600">
                Copy from:
              </span>
              {candidateSources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => onChangeSameAs(src.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 font-sans text-xs font-semibold cursor-pointer",
                    sameAsId === src.id
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-emerald-400"
                  )}
                >
                  {src.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Locked banner if this shipment was already sent for verification */}
      {activeIsSubmitted ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-800" />
              <h3 className="font-display text-sm sm:text-base font-bold text-emerald-950">
                {activeShipment.label} has already been submitted for verification
              </h3>
              <Badge variant="green" dot>
                {activeShipment.status?.replaceAll("_", " ") || "SUBMITTED"}
              </Badge>
            </div>
            <p className="font-sans text-xs sm:text-sm text-emerald-900/80">
              {activeShipment.submittedAt
                ? `Submitted on ${formatDateTime(activeShipment.submittedAt)}. `
                : ""}
              This shipment is locked while under review. Select another pending
              shipment above to continue preparing or uploading its loading video.
            </p>
          </div>
          <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={onBack}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              {backLabel}
            </Button>
            <Button
              type="button"
              onClick={onNext}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {nextLabel}
            </Button>
          </div>
        </div>
      ) : sameAsId && linkedSource && step !== 5 ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <h3 className="font-display text-sm sm:text-base font-bold text-zinc-950">
                  Reusing {meta.noun} from {linkedSource.label}
                </h3>
              </div>
              <Badge variant={isLinkedStepComplete ? "green" : "amber"}>
                {isLinkedStepComplete
                  ? "Ready"
                  : `Finish ${linkedSource.label} first`}
              </Badge>
            </div>

            {step === 2 && (() => {
              const ewb = resolveShipmentEWayBill(linkedSource, shipments);
              return (
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm pt-1">
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                    <dt className="text-xs text-zinc-500">E-Way Bill Number</dt>
                    <dd className="mt-0.5 font-mono font-bold text-zinc-950">
                      {ewb?.ewayBillNumber || "Pending on source shipment"}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                    <dt className="text-xs text-zinc-500">Invoice Value</dt>
                    <dd className="mt-0.5 font-mono font-bold text-emerald-700">
                      {ewb?.invoiceValue ? formatINR(ewb.invoiceValue) : "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                    <dt className="text-xs text-zinc-500">Route</dt>
                    <dd className="mt-0.5 font-semibold text-zinc-900">
                      {ewb?.fromState || "—"} → {ewb?.toState || "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                    <dt className="text-xs text-zinc-500">Valid Until</dt>
                    <dd className="mt-0.5 font-mono text-zinc-900">
                      {formatDateTime(ewb?.validityDate)}
                    </dd>
                  </div>
                </dl>
              );
            })()}

            {step === 3 && (() => {
              const drv = resolveShipmentDriver(linkedSource, shipments);
              return (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center pt-1">
                  {linkedDriverUrl && (
                    <img
                      src={linkedDriverUrl}
                      alt={drv?.name || "Driver"}
                      className="h-20 w-20 rounded-2xl border border-zinc-200 object-cover shrink-0"
                    />
                  )}
                  <dl className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm">
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Driver Name</dt>
                      <dd className="mt-0.5 font-semibold text-zinc-950">
                        {drv?.name || "Pending on source shipment"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Mobile</dt>
                      <dd className="mt-0.5 font-mono text-zinc-900">
                        {drv?.phone ? formatIndianPhone(drv.phone) : "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Driving Licence</dt>
                      <dd className="mt-0.5 font-mono font-bold text-zinc-950">
                        {drv?.licenceNumber || "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Licence Expiry</dt>
                      <dd className="mt-0.5 font-mono text-zinc-900">
                        {formatShortDate(drv?.licenceExpiryDate)}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })()}

            {step === 4 && (() => {
              const veh = resolveShipmentVehicle(linkedSource, shipments);
              return (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center pt-1">
                  {linkedVehicleUrl && (
                    <img
                      src={linkedVehicleUrl}
                      alt={veh?.registrationNumber || "Vehicle"}
                      className="h-24 w-36 rounded-2xl border border-zinc-200 object-cover shrink-0"
                    />
                  )}
                  <dl className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3 text-xs sm:text-sm">
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Registration Plate</dt>
                      <dd className="mt-0.5 font-mono font-extrabold text-zinc-950">
                        {veh?.registrationNumber || "Pending on source shipment"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Vehicle Type</dt>
                      <dd className="mt-0.5 font-semibold text-zinc-900">
                        {veh?.vehicleType || "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
                      <dt className="text-xs text-zinc-500">Capacity</dt>
                      <dd className="mt-0.5 font-mono text-zinc-900">
                        {veh?.capacityTons ? `${veh.capacityTons} Tons` : "—"}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })()}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={onBack}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              {backLabel}
            </Button>

            <Button
              type="button"
              disabled={!isLinkedStepComplete}
              onClick={onNext}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {nextLabel}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {step === 5 && (
            <div className="flex items-start gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-900">
              <Video className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Each shipment requires its own live{" "}
                <strong>
                  {VIDEO_MIN_SECONDS}–{VIDEO_MAX_SECONDS}s loading video
                </strong>{" "}
                (reusing the same video across shipments is disabled). You can
                send <strong>{activeShipment.label}</strong> for verification as
                soon as its video is ready, and come back later for the remaining
                shipments.
              </span>
            </div>
          )}
          {children}
        </>
      )}
    </div>
  );
}
