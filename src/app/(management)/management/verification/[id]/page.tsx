"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MapPin,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  Truck,
  User as UserIcon,
  Video,
  XCircle,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Consignment,
  Site,
  SlaConfig,
  VendorPartner,
  VerificationChecklistItem,
  VerificationReview,
} from "@/types";
import {
  formatDateTime,
  formatElapsedAge,
  formatIndianPhone,
  formatINR,
  formatShortDate,
  formatTimer,
  getElapsedHours,
} from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { getEwayValidityStatus, isDateExpired } from "@/lib/validators";
import { useNow } from "@/hooks/useNow";
import { mediaService } from "@/services/shared/mediaService";
import { DEFAULT_SLA_CONFIG } from "@/services/management/seedData";
import { verificationService } from "@/services/management/verificationService";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

const FIXABLE_SECTIONS = [
  "Loading Video (60–180s & Plate Visibility)",
  "Vehicle Number Plate Photo",
  "E-Way Bill Document / Dates",
  "Driver Licence Details",
  "Loaded Product Quantities / Remarks",
] as const;

export default function VerificationReviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const staff = useStaff();
  const consignmentId = params?.id || "";
  const nowMs = useNow(15000);

  const [consignment, setConsignment] = useState<Consignment | null>(null);
  const [review, setReview] = useState<VerificationReview | null>(null);
  const [checklist, setChecklist] = useState<VerificationChecklistItem[]>([]);
  const [site, setSite] = useState<Site | null>(null);
  const [vendor, setVendor] = useState<VendorPartner | null>(null);
  const [sla, setSla] = useState<SlaConfig>(DEFAULT_SLA_CONFIG);
  const [loading, setLoading] = useState(true);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoMime, setVideoMime] = useState<string | undefined>(undefined);
  const [ewbUrl, setEwbUrl] = useState<string | null>(null);
  const [ewbMime, setEwbMime] = useState<string | undefined>(undefined);
  const [vehUrl, setVehUrl] = useState<string | null>(null);
  const [drvUrl, setDrvUrl] = useState<string | null>(null);

  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomed2x, setZoomed2x] = useState(false);

  const [noteInput, setNoteInput] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [savingChecklist, setSavingChecklist] = useState(false);

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveNote, setApproveNote] = useState("");
  const [resubmitModalOpen, setResubmitModalOpen] = useState(false);
  const [resubmitFixes, setResubmitFixes] = useState<string[]>([]);
  const [resubmitReason, setResubmitReason] = useState("");
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const canReview = can(staff.role, "verification:review");

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const ws = await verificationService.getReviewWorkspace(consignmentId);
      setConsignment(ws.consignment);
      setReview(ws.review);
      setChecklist(ws.review?.checklist || []);
      setSite(ws.site);
      setVendor(ws.vendor);
      setSla(ws.sla);
    } catch {
      toast.error("Failed to load verification workspace");
    } finally {
      setLoading(false);
    }
  }, [consignmentId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadWorkspace();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadWorkspace]);

  // Hydrate evidence blobs from IndexedDB and revoke object URLs on cleanup
  useEffect(() => {
    if (!consignment) return;
    let active = true;
    const createdUrls: string[] = [];

    async function hydrateAssets(target: Consignment) {
      if (target.loadingProof?.videoAssetId) {
        const rec = await mediaService.getBlob(target.loadingProof.videoAssetId);
        if (active && rec) {
          const url = URL.createObjectURL(rec.blob);
          createdUrls.push(url);
          setVideoUrl(url);
          setVideoMime(rec.meta.mimeType);
        }
      }
      if (target.ewayBill?.fileAssetId) {
        const rec = await mediaService.getBlob(target.ewayBill.fileAssetId);
        if (active && rec) {
          const url = URL.createObjectURL(rec.blob);
          createdUrls.push(url);
          setEwbUrl(url);
          setEwbMime(rec.meta.mimeType);
        }
      }
      if (target.vehicle?.photoAssetId) {
        const url = await mediaService.getObjectUrl(target.vehicle.photoAssetId);
        if (active && url) {
          createdUrls.push(url);
          setVehUrl(url);
        }
      }
      if (target.driver?.photoAssetId) {
        const url = await mediaService.getObjectUrl(target.driver.photoAssetId);
        if (active && url) {
          createdUrls.push(url);
          setDrvUrl(url);
        }
      }
    }

    void hydrateAssets(consignment);
    return () => {
      active = false;
      createdUrls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [consignment]);

  const toggleChecklistItem = (key: string) => {
    if (!canReview) return;
    setChecklist((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, checked: !item.checked } : item
      )
    );
  };

  const updateChecklistNote = (key: string, note: string) => {
    if (!canReview) return;
    setChecklist((prev) =>
      prev.map((item) => (item.key === key ? { ...item, note } : item))
    );
  };

  const handleSaveChecklist = async () => {
    setSavingChecklist(true);
    try {
      const updated = await verificationService.saveChecklist(
        consignmentId,
        checklist
      );
      setReview(updated);
      toast.success("Verification checklist progress saved");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save checklist"
      );
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setAddingNote(true);
    try {
      const updated = await verificationService.addNote(
        consignmentId,
        noteInput
      );
      setReview(updated);
      setNoteInput("");
      toast.success("Note added to verification thread");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add note");
    } finally {
      setAddingNote(false);
    }
  };

  const handleApprove = async () => {
    setSubmittingDecision(true);
    try {
      const res = await verificationService.approve(
        consignmentId,
        checklist,
        approveNote
      );
      setConsignment(res.consignment);
      setApproveModalOpen(false);
      toast.success(
        `${res.consignment.id} approved · Trip ${res.trip.id} auto-created`
      );
      router.push(`/management/consignments/${res.consignment.id}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Approval validation failed"
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleRequestResubmission = async () => {
    setSubmittingDecision(true);
    try {
      const updated = await verificationService.requestResubmission(
        consignmentId,
        resubmitFixes,
        resubmitReason,
        checklist
      );
      setConsignment(updated);
      setResubmitModalOpen(false);
      toast.success(`Resubmission requested for ${updated.id}`);
      router.push("/management/verification");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not request resubmission"
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleReject = async () => {
    setSubmittingDecision(true);
    try {
      const updated = await verificationService.reject(
        consignmentId,
        rejectReason,
        checklist
      );
      setConsignment(updated);
      setRejectModalOpen(false);
      toast.success(`${updated.id} marked Rejected`);
      router.push("/management/verification");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rejection failed");
    } finally {
      setSubmittingDecision(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <div className="lg:col-span-5 space-y-4">
            <CardSkeleton />
          </div>
        </div>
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
          Consignment {consignmentId} was not found in Surya Sangam records.
        </p>
        <div className="mt-5">
          <Link href="/management/verification">
            <Button type="button" variant="outline">
              Back to Verification Queue
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const allMandatoryChecked = checklist
    .filter((i) => i.mandatory)
    .every((i) => i.checked);
  const isPendingReview = consignment.status === "LOADED_PENDING_VERIFICATION";
  const refIso = consignment.submittedAt || consignment.updatedAt;
  const ageHours = nowMs ? getElapsedHours(refIso, nowMs) : 0;
  const ageLabel = nowMs ? formatElapsedAge(refIso, nowMs) : "—";
  const ewbStatus = consignment.ewayBill?.validityDate
    ? getEwayValidityStatus(consignment.ewayBill.validityDate)
    : null;
  const dlExpired = isDateExpired(consignment.driver?.licenceExpiryDate || "");

  return (
    <div className="space-y-5">
      <div>
        <ManagementBreadcrumbs
          items={[
            { label: "Verification Queue", href: "/management/verification" },
            { label: consignment.id },
          ]}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/management/verification"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950"
                aria-label="Back to Verification Queue"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <h1 className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
                {consignment.id}
              </h1>
              <ConsignmentStatusBadge status={consignment.status} />
              <Badge
                variant={
                  ageHours >= sla.verificationRoseHours
                    ? "red"
                    : ageHours >= sla.verificationAmberHours
                    ? "amber"
                    : "emerald"
                }
                dot
              >
                <Clock className="h-3 w-3" /> Age: {ageLabel}
              </Badge>
            </div>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              {consignment.traderBusinessName || vendor?.businessName || consignment.traderId}
              {consignment.poNumber ? ` · ${consignment.poNumber}` : ""}
              {site ? ` → ${site.name} (${site.district})` : ""}
            </p>
          </div>
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Verification checklist edits and dispatch decisions" />

      {/* Split Layout: Left Evidence (7 cols) / Right Checklist & Decisions (5 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* LEFT COLUMN: EVIDENCE */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Loading Video Proof */}
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-emerald-700" />
                <h2 className="font-display text-base font-bold text-zinc-950">
                  Loading Proof Video
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="green" className="font-mono text-[11px]">
                  {formatTimer(consignment.loadingProof?.durationSeconds || 0)}
                </Badge>
                {videoMime && (
                  <Badge variant="zinc" className="font-mono text-[10px]">
                    {videoMime}
                  </Badge>
                )}
              </div>
            </div>

            <VideoPlayer
              src={videoUrl}
              fileName={`${consignment.id}-loading-proof.webm`}
              mimeType={videoMime}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] px-3.5 py-2.5 text-xs">
              <span className="font-mono text-zinc-700">
                Captured:{" "}
                {formatDateTime(consignment.loadingProof?.recordedAt)} (IST)
              </span>
              {consignment.loadingProof?.locationMissing ? (
                <Badge variant="amber">
                  <AlertTriangle className="h-3 w-3" />
                  Location missing on capture
                </Badge>
              ) : (
                <Badge variant="emerald" className="font-mono">
                  <MapPin className="h-3 w-3" />
                  {consignment.loadingProof?.latitude?.toFixed(4)},{" "}
                  {consignment.loadingProof?.longitude?.toFixed(4)}
                </Badge>
              )}
            </div>
          </section>

          {/* 2. E-Way Bill + Vehicle + Driver Evidence Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* E-Way Bill */}
            <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
                  <FileText className="h-4 w-4 text-emerald-700" />
                  E-Way Bill
                </h3>
                {ewbUrl && (
                  <a
                    href={ewbUrl}
                    download={consignment.ewayBill?.fileName || "eway-bill"}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-sans text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Download className="h-3 w-3" /> Download
                  </a>
                )}
              </div>

              {ewbUrl && (
                <div className="overflow-hidden rounded-xl border border-zinc-200 bg-[#FAF8F3]">
                  {ewbMime?.startsWith("image/") ? (
                    <img
                      src={ewbUrl}
                      alt="E-Way Bill"
                      className="h-40 w-full object-contain bg-white"
                    />
                  ) : (
                    <iframe
                      src={ewbUrl}
                      title="E-Way Bill PDF"
                      className="h-40 w-full bg-white"
                    />
                  )}
                </div>
              )}

              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">EWB No:</dt>
                  <dd className="font-mono font-bold text-zinc-950">
                    {consignment.ewayBill?.ewayBillNumber || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">States:</dt>
                  <dd className="font-medium text-zinc-900">
                    {consignment.ewayBill?.fromState} →{" "}
                    {consignment.ewayBill?.toState}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Valid Until:</dt>
                  <dd
                    className={cn(
                      "font-mono font-semibold",
                      ewbStatus?.isExpired
                        ? "text-rose-600"
                        : ewbStatus?.isExpiringSoon
                        ? "text-amber-700"
                        : "text-zinc-800"
                    )}
                  >
                    {formatDateTime(consignment.ewayBill?.validityDate)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Invoice:</dt>
                  <dd className="font-mono font-extrabold text-emerald-700">
                    {formatINR(consignment.ewayBill?.invoiceValue)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Vehicle Photo (Zoomable) */}
            <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-zinc-950">
                  <Truck className="h-4 w-4 text-emerald-700" />
                  Vehicle Plate Proof
                </h3>
                {vehUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setZoomed2x(false);
                      setZoomOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-[#FAF8F3] px-2.5 py-1 font-sans text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                  >
                    <ZoomIn className="h-3 w-3" /> Zoom
                  </button>
                )}
              </div>

              {vehUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setZoomed2x(false);
                    setZoomOpen(true);
                  }}
                  className="group relative block w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 cursor-zoom-in"
                >
                  <img
                    src={vehUrl}
                    alt="Vehicle plate"
                    className="h-40 w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                </button>
              )}

              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Number Plate:</dt>
                  <dd className="font-mono font-extrabold text-zinc-950">
                    {consignment.vehicle?.registrationNumber || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Type / Cap:</dt>
                  <dd className="font-medium text-zinc-900">
                    {consignment.vehicle?.vehicleType || "—"}
                    {consignment.vehicle?.capacityTons
                      ? ` (${consignment.vehicle.capacityTons}T)`
                      : ""}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* 3. Driver KYC */}
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {drvUrl ? (
                <img
                  src={drvUrl}
                  alt={consignment.driver?.name || "Driver"}
                  className="h-20 w-20 shrink-0 rounded-2xl border border-zinc-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#FAF8F3] border border-[#e5e1d4] text-emerald-700">
                  <UserIcon className="h-7 w-7" />
                </div>
              )}

              <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                <div>
                  <span className="text-zinc-500">Driver Name</span>
                  <p className="font-display text-sm font-bold text-zinc-950">
                    {consignment.driver?.name || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">Mobile</span>
                  <p className="font-mono font-semibold text-zinc-900">
                    {formatIndianPhone(consignment.driver?.phone)}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">Driving Licence</span>
                  <p className="font-mono font-bold text-zinc-950">
                    {consignment.driver?.licenceNumber || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">DL Expiry</span>
                  <p
                    className={cn(
                      "font-mono font-semibold",
                      dlExpired ? "text-rose-600" : "text-emerald-700"
                    )}
                  >
                    {formatShortDate(consignment.driver?.licenceExpiryDate)}{" "}
                    {dlExpired ? "(Expired)" : "(Active)"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 4. Planned vs Loaded Table */}
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-950">
              Planned vs Loaded Manifest ({consignment.items.length} Items)
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="py-2 pr-3 font-semibold">Equipment</th>
                    <th className="py-2 px-3 font-semibold text-right">Planned</th>
                    <th className="py-2 px-3 font-semibold text-right">Loaded</th>
                    <th className="py-2 pl-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {consignment.items.map((item) => {
                    const loaded = item.loadedQuantity ?? item.plannedQuantity;
                    const mismatch = loaded !== item.plannedQuantity;
                    return (
                      <tr key={item.productId} className="align-top">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-zinc-950">
                            {item.productName}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {item.brand} · {item.serialNumbers.length} serials
                          </p>
                          {mismatch && item.mismatchRemark && (
                            <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 border border-amber-200/80">
                              Trader remark: {item.mismatchRemark}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-zinc-700">
                          {item.plannedQuantity} {item.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-zinc-950">
                          {loaded} {item.unit}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <Badge
                            variant={mismatch ? "amber" : "green"}
                            className="px-2 py-0.5 text-[10px]"
                          >
                            {mismatch ? "Variance" : "Matched"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: CHECKLIST, DECISIONS & NOTES */}
        <div className="lg:col-span-5 space-y-5">
          {/* Verification Checklist */}
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <h2 className="font-display text-base font-bold text-zinc-950">
                  Verification Checklist
                </h2>
              </div>
              {canReview && isPendingReview && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={savingChecklist}
                  onClick={handleSaveChecklist}
                >
                  Save Checks
                </Button>
              )}
            </div>

            <div className="space-y-2.5">
              {checklist.map((item) => (
                <div
                  key={item.key}
                  className={cn(
                    "rounded-2xl border p-3 transition-colors space-y-2",
                    item.checked
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-[#ece8dc] bg-[#FAF8F3]"
                  )}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.checked}
                      disabled={!canReview || !isPendingReview}
                      onClick={() => toggleChecklistItem(item.key)}
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                        item.checked
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-zinc-300 bg-white text-transparent",
                        (!canReview || !isPendingReview) &&
                          "opacity-60 cursor-not-allowed"
                      )}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                    <span className="font-sans text-xs font-medium text-zinc-900 leading-snug">
                      {item.label}
                      {item.mandatory && (
                        <span className="ml-1 text-rose-500" title="Mandatory">
                          *
                        </span>
                      )}
                    </span>
                  </label>

                  <input
                    type="text"
                    disabled={!canReview || !isPendingReview}
                    value={item.note || ""}
                    onChange={(e) => updateChecklistNote(item.key, e.target.value)}
                    placeholder="Optional inspector note..."
                    className="w-full rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 font-sans text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none disabled:bg-zinc-100"
                  />
                </div>
              ))}
            </div>

            {/* Decision Buttons */}
            <div className="border-t border-zinc-200/80 pt-4 space-y-2.5">
              {!isPendingReview ? (
                <div className="rounded-2xl border border-zinc-200 bg-[#FAF8F3] p-3 text-xs text-zinc-700">
                  Consignment is currently{" "}
                  <strong className="font-mono">{consignment.status}</strong>.
                  Verification decisions apply when status is{" "}
                  <code className="font-mono">LOADED_PENDING_VERIFICATION</code>.
                </div>
              ) : (
                <>
                  <Button
                    type="button"
                    size="lg"
                    disabled={!canReview || !allMandatoryChecked}
                    title={
                      !canReview
                        ? "Viewer accounts are read-only"
                        : !allMandatoryChecked
                        ? "Tick all mandatory checklist items first"
                        : undefined
                    }
                    onClick={() => setApproveModalOpen(true)}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    className="w-full"
                  >
                    Approve Dispatch &amp; Create Trip
                  </Button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!canReview}
                      onClick={() => setResubmitModalOpen(true)}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5 text-amber-600" />}
                    >
                      Request Resubmit
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      disabled={!canReview}
                      onClick={() => setRejectModalOpen(true)}
                      leftIcon={<XCircle className="h-3.5 w-3.5" />}
                    >
                      Reject
                    </Button>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Notes Thread */}
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3.5">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-zinc-950">
              <MessageSquarePlus className="h-4 w-4 text-emerald-700" />
              Verification Notes Thread ({review?.notes.length || 0})
            </h3>

            {review && review.notes.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {review.notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-zinc-900">
                        {n.authorName}{" "}
                        <span className="font-mono uppercase text-emerald-700">
                          ({n.authorRole})
                        </span>
                      </span>
                      <span className="font-mono text-zinc-400">
                        {formatDateTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 font-sans text-xs text-zinc-700">
                      {n.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-sans text-xs text-zinc-500">
                No inspection notes recorded yet.
              </p>
            )}

            {canReview && (
              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add an audit remark for ops..."
                  className="h-9 flex-1 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 font-sans text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  isLoading={addingNote}
                  disabled={!noteInput.trim()}
                >
                  Post
                </Button>
              </form>
            )}
          </section>
        </div>
      </div>

      {/* Vehicle Photo Zoom Modal */}
      <Modal
        isOpen={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={`Vehicle Plate Inspection · ${consignment.vehicle?.registrationNumber || ""}`}
        size="xl"
      >
        {vehUrl && (
          <div className="space-y-3">
            <div className="overflow-auto rounded-2xl border border-zinc-200 bg-zinc-950 p-2 max-h-[65vh]">
              <img
                src={vehUrl}
                alt="Zoomed vehicle plate"
                className={cn(
                  "mx-auto transition-transform duration-200",
                  zoomed2x ? "scale-150 cursor-zoom-out" : "max-h-[58vh] cursor-zoom-in"
                )}
                onClick={() => setZoomed2x((z) => !z)}
              />
            </div>
            <div className="flex justify-between items-center text-xs text-zinc-500">
              <span>Click image to toggle magnification</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setZoomed2x((z) => !z)}
              >
                {zoomed2x ? "Reset Zoom" : "Zoom 1.5x"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Approve Confirmation Modal */}
      <Modal
        isOpen={approveModalOpen}
        onClose={() => setApproveModalOpen(false)}
        title={`Approve Dispatch · ${consignment.id}`}
        description="Moving to Dispatch Approved notifies the trader, writes an audit entry, and auto-creates a tracked Trip with route checkpoints."
        size="sm"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="approve-note"
              className="block font-sans text-xs font-semibold text-zinc-800"
            >
              Approval Note (Optional)
            </label>
            <textarea
              id="approve-note"
              rows={2}
              value={approveNote}
              onChange={(e) => setApproveNote(e.target.value)}
              placeholder="e.g. Clear video proof & active EWB confirmed."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 font-sans text-xs text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setApproveModalOpen(false)}
              disabled={submittingDecision}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={submittingDecision}
              onClick={handleApprove}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Approve &amp; Create Trip
            </Button>
          </div>
        </div>
      </Modal>

      {/* Request Resubmission Modal */}
      <Modal
        isOpen={resubmitModalOpen}
        onClose={() => setResubmitModalOpen(false)}
        title={`Request Resubmission · ${consignment.id}`}
        description="Select which evidence sections the trader must correct and provide clear instructions."
        size="md"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="font-sans text-xs font-semibold text-zinc-800">
              Sections to fix *
            </p>
            {FIXABLE_SECTIONS.map((sec) => {
              const selected = resubmitFixes.includes(sec);
              return (
                <label
                  key={sec}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer",
                    selected
                      ? "border-amber-400 bg-amber-50 font-semibold text-amber-950"
                      : "border-zinc-200 bg-[#FAF8F3] text-zinc-800"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() =>
                      setResubmitFixes((prev) =>
                        selected ? prev.filter((x) => x !== sec) : [...prev, sec]
                      )
                    }
                    className="rounded border-zinc-300 text-emerald-700"
                  />
                  <span>{sec}</span>
                </label>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="resubmit-reason"
              className="block font-sans text-xs font-semibold text-zinc-800"
            >
              Reason / Instructions for Trader *
            </label>
            <textarea
              id="resubmit-reason"
              rows={3}
              value={resubmitReason}
              onChange={(e) => setResubmitReason(e.target.value)}
              placeholder="e.g. Rear number plate obscured in dark lighting; please re-record plate view clearly."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 font-sans text-xs text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setResubmitModalOpen(false)}
              disabled={submittingDecision}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={resubmitFixes.length === 0 || !resubmitReason.trim()}
              isLoading={submittingDecision}
              onClick={handleRequestResubmission}
            >
              Send Resubmission Request
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Modal */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title={`Reject Consignment · ${consignment.id}`}
        description="Rejection blocks this dispatch permanently in the audit log and alerts the trader."
        size="sm"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reject-reason"
              className="block font-sans text-xs font-semibold text-zinc-800"
            >
              Mandatory Rejection Reason *
            </label>
            <textarea
              id="reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="State concrete reason for rejection..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 font-sans text-xs text-zinc-900 focus:border-rose-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectModalOpen(false)}
              disabled={submittingDecision}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={!rejectReason.trim()}
              isLoading={submittingDecision}
              onClick={handleReject}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
