"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  IndianRupee,
  MapPin,
  Package,
  Phone,
  ScrollText,
  ShieldCheck,
  Truck,
  User as UserIcon,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AuditLogEntry,
  Consignment,
  ConsignmentStatus,
  Discrepancy,
  PaymentMilestone,
  ReceiptRecord,
  Trip,
  VerificationReview,
} from "@/types";
import { CONSIGNMENT_STATUS_META } from "@/lib/constants";
import { can } from "@/lib/permissions";
import {
  formatDateTime,
  formatIndianPhone,
  formatINR,
  formatShortDate,
  formatTimer,
} from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { consignmentAdminService } from "@/services/management/consignmentAdminService";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { ReceiptReconciliationModal } from "@/features/management/components/ReceiptReconciliationModal";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

export default function ManagementConsignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const staff = useStaff();
  const consignmentId = params?.id || "";

  const [consignment, setConsignment] = useState<Consignment | null>(null);
  const [review, setReview] = useState<VerificationReview | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [receipt, setReceipt] = useState<ReceiptRecord | null>(null);
  const [discrepancy, setDiscrepancy] = useState<Discrepancy | null>(null);
  const [payment, setPayment] = useState<PaymentMilestone | null>(null);
  const [auditTrail, setAuditTrail] = useState<AuditLogEntry[]>([]);
  const [nextTransitions, setNextTransitions] = useState<
    Array<{ to: ConsignmentStatus; label: string }>
  >([]);
  const [loading, setLoading] = useState(true);

  const [pendingTransition, setPendingTransition] = useState<{
    to: ConsignmentStatus;
    label: string;
  } | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [ewbUrl, setEwbUrl] = useState<string | null>(null);
  const [ewbMime, setEwbMime] = useState<string | undefined>(undefined);
  const [vehUrl, setVehUrl] = useState<string | null>(null);
  const [drvUrl, setDrvUrl] = useState<string | null>(null);
  const [unloadingUrl, setUnloadingUrl] = useState<string | null>(null);

  const canTransition = can(staff.role, "consignment:transition");

  const loadDetail = useCallback(async () => {
    try {
      const detail = await consignmentAdminService.getDetail(consignmentId);
      setConsignment(detail.consignment);
      setReview(detail.review);
      setTrip(detail.trip);
      setReceipt(detail.receipt);
      setDiscrepancy(detail.discrepancy);
      setPayment(detail.payment);
      setAuditTrail(detail.auditTrail);
      setNextTransitions(detail.nextTransitions);
    } catch {
      toast.error("Failed to load consignment detail");
    } finally {
      setLoading(false);
    }
  }, [consignmentId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadDetail]);

  useEffect(() => {
    if (!consignment) return;
    let active = true;
    const urls: string[] = [];

    async function hydrate() {
      if (consignment?.loadingProof?.videoAssetId) {
        const u = await mediaService.getObjectUrl(
          consignment.loadingProof.videoAssetId
        );
        if (active && u) {
          urls.push(u);
          setVideoUrl(u);
        }
      }
      if (consignment?.ewayBill?.fileAssetId) {
        const rec = await mediaService.getBlob(consignment.ewayBill.fileAssetId);
        if (active && rec) {
          const u = URL.createObjectURL(rec.blob);
          urls.push(u);
          setEwbUrl(u);
          setEwbMime(rec.meta.mimeType);
        }
      }
      if (consignment?.vehicle?.photoAssetId) {
        const u = await mediaService.getObjectUrl(
          consignment.vehicle.photoAssetId
        );
        if (active && u) {
          urls.push(u);
          setVehUrl(u);
        }
      }
      if (consignment?.driver?.photoAssetId) {
        const u = await mediaService.getObjectUrl(consignment.driver.photoAssetId);
        if (active && u) {
          urls.push(u);
          setDrvUrl(u);
        }
      }
      if (receipt?.unloadingVideoAssetId) {
        const u = await mediaService.getObjectUrl(receipt.unloadingVideoAssetId);
        if (active && u) {
          urls.push(u);
          setUnloadingUrl(u);
        }
      }
    }

    void hydrate();
    return () => {
      active = false;
      urls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [consignment, receipt?.unloadingVideoAssetId]);

  const handleConfirmTransition = async () => {
    if (!pendingTransition || !consignment) return;
    setTransitioning(true);
    try {
      await consignmentAdminService.transitionStatus(
        consignment.id,
        pendingTransition.to
      );
      toast.success(
        `Status updated to ${CONSIGNMENT_STATUS_META[pendingTransition.to].label}`
      );
      setPendingTransition(null);
      await loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Transition failed");
    } finally {
      setTransitioning(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!consignment) {
    return (
      <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
        <h1 className="font-display text-xl font-bold text-zinc-950">
          Consignment Not Found
        </h1>
        <p className="mt-1 font-sans text-sm text-zinc-600">
          No record found for {consignmentId}.
        </p>
        <div className="mt-4">
          <Link href="/management/consignments">
            <Button type="button" variant="outline">
              Back to Consignments
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // Verification / reconciliation actions have dedicated workspaces when appropriate
  const directStepButtons = nextTransitions.filter(
    (t) =>
      consignment.status !== "LOADED_PENDING_VERIFICATION" &&
      t.to !== "DISCREPANCY_RAISED" &&
      t.to !== "DISCREPANCY_RESOLVED"
  );

  return (
    <div className="space-y-5">
      <div>
        <ManagementBreadcrumbs
          items={[
            { label: "Consignments", href: "/management/consignments" },
            { label: consignment.id },
          ]}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/management/consignments"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <h1 className="font-mono text-2xl sm:text-3xl font-extrabold text-zinc-950">
                {consignment.id}
              </h1>
              <ConsignmentStatusBadge status={consignment.status} />
            </div>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              {consignment.traderBusinessName || consignment.traderId}
              {consignment.poNumber ? ` · ${consignment.poNumber}` : ""}
              {consignment.siteName ? ` · ${consignment.siteName}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {consignment.status === "LOADED_PENDING_VERIFICATION" && (
              <Link href={`/management/verification/${consignment.id}`}>
                <Button
                  type="button"
                  size="sm"
                  leftIcon={<ShieldCheck className="h-4 w-4" />}
                >
                  Open Verification Review
                </Button>
              </Link>
            )}

            {discrepancy && (
              <Link href={`/management/discrepancies/${discrepancy.id}`}>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  leftIcon={<AlertOctagon className="h-4 w-4" />}
                >
                  Open Discrepancy ({discrepancy.id})
                </Button>
              </Link>
            )}

            {can(staff.role, "receipt:verify") &&
              (consignment.status === "ARRIVED" ||
                consignment.status === "UNLOADED") && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setReceiptModalOpen(true)}
                  leftIcon={<ClipboardCheck className="h-4 w-4" />}
                >
                  Reconcile Arrival Receipt
                </Button>
              )}

            {canTransition &&
              directStepButtons.map((btn) => (
                <Button
                  key={btn.to}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setPendingTransition(btn)}
                >
                  {btn.label}
                </Button>
              ))}
          </div>
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Status transitions and verification actions" />

      {/* 1. Overview & Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Lifecycle Overview
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
              <dt className="text-zinc-500">Invoice Value</dt>
              <dd className="mt-0.5 font-mono text-sm font-extrabold text-emerald-700">
                {formatINR(consignment.ewayBill?.invoiceValue)}
              </dd>
            </div>
            <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
              <dt className="text-zinc-500">Destination Site</dt>
              <dd className="mt-0.5 font-semibold text-zinc-900">
                {consignment.siteName || consignment.district || "Prayagraj Cluster"}
              </dd>
            </div>
            <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
              <dt className="text-zinc-500">Submitted At</dt>
              <dd className="mt-0.5 font-mono text-zinc-800">
                {formatDateTime(consignment.submittedAt || consignment.createdAt)}
              </dd>
            </div>
            <div className="rounded-xl bg-[#FAF8F3] border border-[#ece8dc] p-3">
              <dt className="text-zinc-500">Approved By</dt>
              <dd className="mt-0.5 font-semibold text-zinc-900">
                {consignment.approvedBy || review?.reviewerName || "Pending"}
              </dd>
            </div>
          </dl>

          <div className="space-y-2.5 pt-2 border-t border-zinc-100">
            <h3 className="font-display text-sm font-bold text-zinc-950">
              Full Stage Timeline ({consignment.timeline.length})
            </h3>
            <ol className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {consignment.timeline.map((ev, idx) => (
                <li
                  key={`${ev.status}-${idx}`}
                  className="flex items-start gap-2.5 rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-2.5 text-xs"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-bold text-zinc-950">
                        {CONSIGNMENT_STATUS_META[ev.status]?.shortLabel ||
                          ev.status}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">
                        {formatDateTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600">
                      {ev.actor}
                      {ev.actorRole ? ` (${ev.actorRole})` : ""}
                      {ev.note ? ` · ${ev.note}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 2. Products Planned / Loaded / Received */}
        <section className="lg:col-span-7 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3.5">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-emerald-700" />
            <h2 className="font-display text-base font-bold text-zinc-950">
              Products: Planned / Loaded / Received ({consignment.items.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500">
                  <th className="py-2 pr-3 font-semibold">Item</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Planned</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Loaded</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Received</th>
                  <th className="py-2 pl-2.5 font-semibold text-right">Damaged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {consignment.items.map((item) => {
                  const recLine = receipt?.items.find(
                    (ri) => ri.productId === item.productId
                  );
                  const received =
                    recLine?.receivedQuantity ?? item.receivedQuantity;
                  const damaged = recLine?.damagedQuantity ?? item.damagedQuantity;
                  return (
                    <tr key={item.productId} className="align-top">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-zinc-950">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {item.brand} · {item.serialNumbers.length} serials
                        </p>
                        {item.mismatchRemark && (
                          <p className="mt-1 text-[11px] font-medium text-amber-800">
                            Load remark: {item.mismatchRemark}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono">
                        {item.plannedQuantity}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-bold text-zinc-950">
                        {item.loadedQuantity ?? item.plannedQuantity}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-bold text-emerald-700">
                        {received !== undefined ? received : "—"}
                      </td>
                      <td
                        className={cn(
                          "py-3 pl-2.5 text-right font-mono font-bold",
                          (damaged || 0) > 0 ? "text-rose-600" : "text-zinc-500"
                        )}
                      >
                        {damaged !== undefined ? damaged : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 3. Documents, Driver/Vehicle & Video */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* E-Way Bill */}
        <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
              <FileText className="h-4 w-4 text-emerald-700" />
              Documents (E-Way Bill)
            </h3>
            {ewbUrl && (
              <a
                href={ewbUrl}
                download={consignment.ewayBill?.fileName || "eway-bill"}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </a>
            )}
          </div>
          <dl className="space-y-1 text-xs">
            <div className="flex justify-between">
              <dt className="text-zinc-500">EWB No:</dt>
              <dd className="font-mono font-bold">
                {consignment.ewayBill?.ewayBillNumber || "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-500">Route:</dt>
              <dd>
                {consignment.ewayBill?.fromState} →{" "}
                {consignment.ewayBill?.toState}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-500">Valid Until:</dt>
              <dd className="font-mono">
                {formatDateTime(consignment.ewayBill?.validityDate)}
              </dd>
            </div>
          </dl>
          {ewbUrl &&
            (ewbMime?.startsWith("image/") ? (
              <img
                src={ewbUrl}
                alt="EWB Document"
                className="h-36 w-full rounded-xl border border-zinc-200 object-contain"
              />
            ) : (
              <iframe
                src={ewbUrl}
                title="EWB Preview"
                className="h-36 w-full rounded-xl border border-zinc-200"
              />
            ))}
        </section>

        {/* Driver & Vehicle */}
        <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
            <Truck className="h-4 w-4 text-emerald-700" />
            Driver &amp; Vehicle
          </h3>
          <div className="flex items-center gap-3 rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
            {drvUrl ? (
              <img
                src={drvUrl}
                alt={consignment.driver?.name || "Driver"}
                className="h-12 w-12 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white border border-[#e5e1d4] text-emerald-700">
                <UserIcon className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 text-xs">
              <p className="font-bold text-zinc-950">
                {consignment.driver?.name || "—"}
              </p>
              {consignment.driver?.phone && (
                <a
                  href={`tel:+91${consignment.driver.phone}`}
                  className="inline-flex items-center gap-1 font-mono text-emerald-700 hover:underline"
                >
                  <Phone className="h-3 w-3" />
                  {formatIndianPhone(consignment.driver.phone)}
                </a>
              )}
              <p className="font-mono text-[11px] text-zinc-500">
                DL: {consignment.driver?.licenceNumber || "—"} (Exp:{" "}
                {formatShortDate(consignment.driver?.licenceExpiryDate)})
              </p>
            </div>
          </div>

          {vehUrl && (
            <img
              src={vehUrl}
              alt="Vehicle Plate"
              className="h-28 w-full rounded-xl border border-zinc-200 bg-zinc-50 object-contain"
            />
          )}
          <div className="flex justify-between text-xs">
            <span className="font-mono font-extrabold text-zinc-950">
              {consignment.vehicle?.registrationNumber || "—"}
            </span>
            <span className="text-zinc-600">
              {consignment.vehicle?.vehicleType}
            </span>
          </div>
        </section>

        {/* Loading Video */}
        <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
            <Video className="h-4 w-4 text-emerald-700" />
            Yard Loading Video
          </h3>
          <VideoPlayer
            src={videoUrl}
            fileName={`${consignment.id}-loading.webm`}
          />
          {consignment.loadingProof && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <Badge variant="green" className="font-mono">
                {formatTimer(consignment.loadingProof.durationSeconds)}
              </Badge>
              <Badge variant="zinc" className="font-mono">
                {formatDateTime(consignment.loadingProof.recordedAt)}
              </Badge>
            </div>
          )}
        </section>
      </div>

      {/* 4. Tracking, Receipt, Discrepancy & Payment Summary */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Tracking & Receipt */}
        <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm sm:text-base font-bold text-zinc-950">
              <MapPin className="h-4 w-4 text-emerald-700" />
              Tracking &amp; Delivery Receipt
            </h3>
            {trip && (
              <Link
                href={`/management/tracking?tripId=${trip.id}`}
                className="font-sans text-xs font-semibold text-emerald-700 hover:underline"
              >
                Track on Map
              </Link>
            )}
          </div>

          {trip ? (
            <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="font-mono font-bold text-zinc-950">
                  {trip.id}
                </span>
                <Badge
                  variant={
                    trip.health === "ALERT"
                      ? "red"
                      : trip.health === "DELAYED"
                      ? "amber"
                      : "green"
                  }
                >
                  {trip.status} · {trip.health}
                </Badge>
              </div>
              <p className="text-zinc-600">
                {trip.originCity} → {trip.destinationSiteName} ({trip.totalDistanceKm}{" "}
                km)
              </p>
              <p className="font-mono text-[11px] text-zinc-500">
                Last Ping: {formatDateTime(trip.lastPingAt)} · Speed{" "}
                {trip.currentSpeedKmph} km/h
              </p>
            </div>
          ) : (
            <p className="font-sans text-xs text-zinc-500">
              No trip assigned yet (created automatically upon dispatch approval).
            </p>
          )}

          {receipt ? (
            <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-display font-bold text-zinc-950">
                  <ClipboardCheck className="h-4 w-4 text-emerald-700" />
                  Receipt {receipt.id}
                </span>
                <Badge variant={receipt.allMatched ? "green" : "red"}>
                  {receipt.allMatched ? "All Matched" : "Mismatch Detected"}
                </Badge>
              </div>
              <p className="text-zinc-600">
                Installer: {receipt.installerName} · Arrival:{" "}
                {formatDateTime(receipt.arrivalTime)} · Geofence Distance:{" "}
                <strong className="font-mono">
                  {receipt.distanceFromGeofenceMeters}m
                </strong>{" "}
                ({receipt.insideGeofence ? "Inside Zone" : "Outside Zone"}) ·
                OTP{" "}
                <span className="font-mono font-bold">
                  {receipt.otpCode} ({receipt.otpVerified ? "Verified" : "Unverified"})
                </span>
              </p>
              <div className="space-y-1.5 pt-1">
                {receipt.items.map((ri) => (
                  <div
                    key={ri.productId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 border border-[#e5e1d4]"
                  >
                    <span className="font-semibold text-zinc-900">
                      {ri.productName}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      <span>
                        Rec {ri.receivedQuantity}/{ri.loadedQuantity}
                      </span>
                      {ri.damagedQuantity > 0 && (
                        <Badge variant="red" className="px-1.5 py-0 text-[10px]">
                          {ri.damagedQuantity} damaged
                        </Badge>
                      )}
                      {ri.serialsMatched.length > 0 && (
                        <Badge variant="green" className="px-1.5 py-0 text-[10px]">
                          {ri.serialsMatched.length} serials ✓
                        </Badge>
                      )}
                      {ri.serialsMissing.length > 0 && (
                        <Badge variant="red" className="px-1.5 py-0 text-[10px]">
                          {ri.serialsMissing.length} missing
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {unloadingUrl && (
                <VideoPlayer
                  src={unloadingUrl}
                  fileName={`${receipt.id}-unloading.webm`}
                />
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-sans text-xs text-zinc-500">
                Unloading receipt has not been submitted yet.
                {trip?.arrivalDistanceMeters !== undefined
                  ? ` Vehicle arrival logged ${trip.arrivalDistanceMeters}m from geofence center (OTP ${trip.arrivalOtp || "—"}).`
                  : ""}
              </p>
              {can(staff.role, "receipt:verify") &&
                (consignment.status === "ARRIVED" ||
                  consignment.status === "UNLOADED") && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setReceiptModalOpen(true)}
                    leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                  >
                    Launch Unloading Receipt Reconciliation
                  </Button>
                )}
            </div>
          )}
        </section>

        {/* Payment & Audit Trail */}
        <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm sm:text-base font-bold text-zinc-950">
              <IndianRupee className="h-4 w-4 text-emerald-700" />
              Payment Milestone &amp; Audit
            </h3>
            {can(staff.role, "payments:view") && (
              <Link
                href="/management/payments"
                className="font-sans text-xs font-semibold text-emerald-700 hover:underline"
              >
                Open Payments
              </Link>
            )}
          </div>

          {payment ? (
            <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-zinc-950">
                  {payment.id} · {formatINR(payment.amountInr)}
                </span>
                <Badge
                  variant={
                    payment.status === "RELEASED"
                      ? "green"
                      : payment.status === "ELIGIBLE"
                      ? "emerald"
                      : "amber"
                  }
                >
                  {payment.status}
                </Badge>
              </div>
              <p className="text-zinc-600">{payment.eligibilityReason}</p>
              {payment.referenceNumber && (
                <p className="font-mono text-emerald-800 font-semibold">
                  UTR / Reference: {payment.referenceNumber}
                </p>
              )}
            </div>
          ) : (
            <p className="font-sans text-xs text-zinc-500">
              Payment milestone becomes visible once arrival/receipt is logged.
            </p>
          )}

          <div className="space-y-2 border-t border-zinc-100 pt-3">
            <h4 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-zinc-500">
              <ScrollText className="h-3.5 w-3.5" />
              Audit Trail ({auditTrail.length})
            </h4>
            {auditTrail.length === 0 ? (
              <p className="font-sans text-xs text-zinc-500">
                No audit logs recorded for this consignment yet.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {auditTrail.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] px-3 py-2 text-[11px]"
                  >
                    <div className="flex justify-between gap-2 font-semibold text-zinc-900">
                      <span>{log.action}</span>
                      <span className="font-mono text-zinc-500">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                    <p className="text-zinc-600">
                      {log.actorName} ({log.actorRole}) — {log.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingTransition)}
        onClose={() => setPendingTransition(null)}
        onConfirm={handleConfirmTransition}
        isLoading={transitioning}
        variant="primary"
        title={pendingTransition ? pendingTransition.label : "Confirm Transition"}
        description={
          pendingTransition
            ? `Advance consignment ${consignment.id} from "${consignment.status}" to "${pendingTransition.to}"?`
            : ""
        }
        confirmLabel="Confirm Status Change"
      />

      <ReceiptReconciliationModal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        consignment={consignment}
        trip={trip}
        onSuccess={loadDetail}
      />
    </div>
  );
}
