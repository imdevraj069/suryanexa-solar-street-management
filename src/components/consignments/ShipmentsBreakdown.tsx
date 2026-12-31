"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Download,
  FileText,
  GitFork,
  MapPin,
  Package,
  Truck,
  User as UserIcon,
  Video,
} from "lucide-react";
import type { Consignment, ConsignmentShipment } from "@/types";
import {
  formatDateTime,
  formatIndianPhone,
  formatINR,
  formatShortDate,
  formatTimer,
} from "@/lib/formatters";
import {
  getShipmentLabelById,
  getShipmentTotalUnits,
  isShipmentSubmitted,
  resolveShipmentDriver,
  resolveShipmentEWayBill,
  resolveShipmentLoadingProof,
  resolveShipmentVehicle,
  summarizeShipmentTransport,
} from "@/lib/shipments";
import { mediaService } from "@/services/shared/mediaService";
import { Badge } from "@/components/ui/Badge";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { cn } from "@/lib/cn";

function ShipmentDetailPanel({
  shipment,
  shipments,
  consignmentId,
}: {
  shipment: ConsignmentShipment;
  shipments: ConsignmentShipment[];
  consignmentId: string;
}) {
  const ewb = resolveShipmentEWayBill(shipment, shipments);
  const drv = resolveShipmentDriver(shipment, shipments);
  const veh = resolveShipmentVehicle(shipment, shipments);
  const proof = resolveShipmentLoadingProof(shipment);

  const sameEwbLabel = getShipmentLabelById(shipments, shipment.sameEwayBillAs);
  const sameDrvLabel = getShipmentLabelById(shipments, shipment.sameDriverAs);
  const sameVehLabel = getShipmentLabelById(shipments, shipment.sameVehicleAs);
  const submitted = isShipmentSubmitted(shipment);

  const [ewbUrl, setEwbUrl] = useState<string | null>(null);
  const [ewbMime, setEwbMime] = useState<string | null>(null);
  const [drvUrl, setDrvUrl] = useState<string | null>(null);
  const [vehUrl, setVehUrl] = useState<string | null>(null);
  const [vidUrl, setVidUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    async function hydrate() {
      if (ewb?.fileAssetId) {
        const rec = await mediaService.getBlob(ewb.fileAssetId);
        if (active && rec) {
          const u = URL.createObjectURL(rec.blob);
          urls.push(u);
          setEwbUrl(u);
          setEwbMime(rec.meta.mimeType);
        }
      } else {
        setEwbUrl(null);
        setEwbMime(null);
      }
      if (drv?.photoAssetId) {
        const u = await mediaService.getObjectUrl(drv.photoAssetId);
        if (active && u) {
          urls.push(u);
          setDrvUrl(u);
        }
      } else {
        setDrvUrl(null);
      }
      if (veh?.photoAssetId) {
        const u = await mediaService.getObjectUrl(veh.photoAssetId);
        if (active && u) {
          urls.push(u);
          setVehUrl(u);
        }
      } else {
        setVehUrl(null);
      }
      if (proof?.videoAssetId) {
        const u = await mediaService.getObjectUrl(proof.videoAssetId);
        if (active && u) {
          urls.push(u);
          setVidUrl(u);
        }
      } else {
        setVidUrl(null);
      }
    }

    void hydrate();
    return () => {
      active = false;
      urls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [ewb?.fileAssetId, drv?.photoAssetId, veh?.photoAssetId, proof?.videoAssetId]);

  return (
    <div className="space-y-4">
      {/* Cargo Items */}
      <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-2.5">
        <h4 className="flex items-center gap-1.5 font-display text-xs sm:text-sm font-bold text-zinc-950">
          <Package className="h-4 w-4 text-emerald-700" />
          Cargo in {shipment.label} ({shipment.items.length} products ·{" "}
          {getShipmentTotalUnits(shipment)} units)
        </h4>
        <div className="space-y-2">
          {shipment.items.map((item) => {
            const loaded = item.loadedQuantity ?? item.plannedQuantity;
            const mismatch =
              item.loadedQuantity !== undefined &&
              item.loadedQuantity !== item.plannedQuantity;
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
                    {item.brand} · {item.modelSpec}
                  </p>
                  {mismatch && item.mismatchRemark && (
                    <p className="mt-1 font-sans text-[11px] font-medium text-amber-800">
                      Remark: {item.mismatchRemark}
                    </p>
                  )}
                </div>
                <Badge
                  variant={mismatch ? "amber" : "green"}
                  className="font-mono text-[11px] shrink-0"
                >
                  Loaded {loaded} / {item.plannedQuantity} {item.unit}
                </Badge>
              </div>
            );
          })}
        </div>
      </div>

      {/* E-Way Bill / Driver / Vehicle */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* E-Way Bill */}
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <FileText className="h-4 w-4 text-emerald-700" />
              E-Way Bill
            </span>
            {sameEwbLabel && (
              <Badge variant="slate" className="text-[10px]">
                Same as {sameEwbLabel}
              </Badge>
            )}
          </div>
          <p className="font-mono text-sm font-bold text-zinc-950">
            {ewb?.ewayBillNumber || "—"}
          </p>
          <p className="text-zinc-600">
            {ewb?.fromState || "—"} → {ewb?.toState || "—"}
          </p>
          <p className="font-mono font-extrabold text-emerald-700">
            {ewb?.invoiceValue ? formatINR(ewb.invoiceValue) : "—"}
          </p>
          <p className="font-mono text-[11px] text-zinc-500">
            Valid: {formatDateTime(ewb?.validityDate)}
          </p>
          {ewbUrl && (
            <div className="pt-1 space-y-2">
              {ewbMime?.startsWith("image/") && (
                <img
                  src={ewbUrl}
                  alt={`E-Way Bill ${shipment.label}`}
                  className="h-28 w-full rounded-xl border border-zinc-200 object-contain bg-zinc-50"
                />
              )}
              <a
                href={ewbUrl}
                download={ewb?.fileName || `${consignmentId}-${shipment.id}-ewb`}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-sans text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-3 w-3" />
                Download E-Way Bill
              </a>
            </div>
          )}
        </div>

        {/* Driver */}
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <UserIcon className="h-4 w-4 text-emerald-700" />
              Driver
            </span>
            {sameDrvLabel && (
              <Badge variant="slate" className="text-[10px]">
                Same driver as {sameDrvLabel}
              </Badge>
            )}
          </div>
          <div className="flex items-start gap-3">
            {drvUrl && (
              <img
                src={drvUrl}
                alt={drv?.name || "Driver"}
                className="h-14 w-14 rounded-xl border border-zinc-200 object-cover shrink-0"
              />
            )}
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-sm text-zinc-950">
                {drv?.name || "—"}
              </p>
              <p className="font-mono text-zinc-600">
                {drv?.phone ? formatIndianPhone(drv.phone) : "—"}
              </p>
              <p className="font-mono font-semibold text-zinc-800">
                DL: {drv?.licenceNumber || "—"}
              </p>
              <p className="font-mono text-[11px] text-zinc-500">
                Exp: {formatShortDate(drv?.licenceExpiryDate)}
              </p>
            </div>
          </div>
        </div>

        {/* Vehicle */}
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <Truck className="h-4 w-4 text-emerald-700" />
              Vehicle
            </span>
            {sameVehLabel && (
              <Badge variant="slate" className="text-[10px]">
                Same vehicle as {sameVehLabel}
              </Badge>
            )}
          </div>
          <p className="font-mono text-sm font-extrabold text-zinc-950">
            {veh?.registrationNumber || "—"}
          </p>
          <p className="text-zinc-600">
            {veh?.vehicleType || "—"}
            {veh?.capacityTons ? ` · ${veh.capacityTons} Tons` : ""}
          </p>
          {vehUrl && (
            <img
              src={vehUrl}
              alt={veh?.registrationNumber || "Vehicle plate"}
              className="mt-1 h-28 w-full rounded-xl border border-zinc-200 bg-zinc-50 object-contain"
            />
          )}
        </div>
      </div>

      {/* Loading Video Proof */}
      <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
            <Video className="h-4 w-4 text-emerald-700" />
            Loading Video Proof · {shipment.label}
          </span>
          <Badge variant={submitted ? "green" : "amber"} dot>
            {submitted ? "Sent for verification" : "Pending video / dispatch"}
          </Badge>
        </div>

        {proof ? (
          <>
            <VideoPlayer
              src={vidUrl}
              fileName={`${consignmentId}-${shipment.id}-loading-proof.webm`}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="green" className="font-mono">
                Duration: {formatTimer(proof.durationSeconds)}
              </Badge>
              <Badge variant="zinc" className="font-mono">
                {formatDateTime(proof.recordedAt)}
              </Badge>
              {proof.locationMissing ? (
                <Badge variant="amber">
                  <AlertTriangle className="h-3 w-3" />
                  Location missing
                </Badge>
              ) : (
                <Badge variant="emerald" className="font-mono">
                  <MapPin className="h-3 w-3" />
                  {proof.latitude?.toFixed(4)}, {proof.longitude?.toFixed(4)}
                </Badge>
              )}
            </div>
          </>
        ) : (
          <p className="font-sans text-xs text-zinc-500">
            No loading proof video recorded for this shipment yet.
          </p>
        )}
      </div>
    </div>
  );
}

export function ShipmentsBreakdown({
  consignment,
}: {
  consignment: Consignment;
}) {
  const shipments = consignment.shipments || [];
  const [selectedId, setSelectedId] = useState(shipments[0]?.id || "");

  if (shipments.length <= 1) return null;

  const active =
    shipments.find((s) => s.id === selectedId) || shipments[0];
  const transport = summarizeShipmentTransport(consignment);

  return (
    <section className="rounded-3xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base sm:text-lg font-bold text-zinc-950">
            <GitFork className="h-4 w-4 text-emerald-700" />
            Split Shipments Breakdown ({shipments.length})
          </h2>
          <p className="mt-0.5 font-sans text-xs text-zinc-600">
            This single consignment is dispatched in {shipments.length} separate
            shipments ({transport.summaryText}).
          </p>
        </div>
        <Badge variant="emerald" className="font-mono shrink-0">
          {transport.summaryText}
        </Badge>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {shipments.map((shp, idx) => {
          const isActive = shp.id === active.id;
          const veh = resolveShipmentVehicle(shp, shipments);
          const drv = resolveShipmentDriver(shp, shipments);

          return (
            <button
              key={shp.id}
              type="button"
              onClick={() => setSelectedId(shp.id)}
              className={cn(
                "shrink-0 rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer",
                isActive
                  ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                  : "border-[#e5e1d4] bg-[#FAF8F3] text-zinc-800 hover:border-zinc-300"
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-800"
                  )}
                >
                  {idx + 1}
                </span>
                <span className="font-display text-xs font-bold whitespace-nowrap">
                  {shp.label}
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] whitespace-nowrap",
                    isActive ? "text-emerald-100" : "text-zinc-500"
                  )}
                >
                  {isShipmentSubmitted(shp) ? "Sent" : "Pending"} ·{" "}
                  {getShipmentTotalUnits(shp)}u
                </span>
              </div>
              <p
                className={cn(
                  "mt-1 font-mono text-[10px] truncate max-w-[160px]",
                  isActive ? "text-emerald-100" : "text-zinc-500"
                )}
              >
                {veh?.registrationNumber || "Vehicle pending"} ·{" "}
                {drv?.name || "Driver pending"}
              </p>
            </button>
          );
        })}
      </div>

      <ShipmentDetailPanel
        shipment={active}
        shipments={shipments}
        consignmentId={consignment.id}
      />
    </section>
  );
}
