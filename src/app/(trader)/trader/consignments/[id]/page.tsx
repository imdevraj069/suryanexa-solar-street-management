"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Download,
  FileEdit,
  FileText,
  Lock,
  MapPin,
  Package,
  Truck,
  User as UserIcon,
  Video,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { Consignment, ConsignmentStatus, User } from "@/types";
import { EASE_OUT } from "@/lib/constants";
import {
  formatDateTime,
  formatIndianPhone,
  formatINR,
  formatShortDate,
  formatTimer,
} from "@/lib/formatters";
import { authService } from "@/services/trader/authService";
import { consignmentService } from "@/services/trader/traderConsignmentService";
import { mediaService } from "@/services/shared/mediaService";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ConsignmentStepsWorkspace } from "@/features/trader/components/ConsignmentStepsWorkspace";
import { cn } from "@/lib/cn";

const TIMELINE_STAGES: Array<{
  status: ConsignmentStatus;
  aliases?: ConsignmentStatus[];
  title: string;
  description: string;
  nexaControlled?: boolean;
}> = [
  {
    status: "DRAFT",
    title: "Draft Created",
    description: "Shipment items & paperwork started",
  },
  {
    status: "LOADED",
    title: "Loaded at Yard",
    description: "Physical counts & loading proof captured",
  },
  {
    status: "LOADED_PENDING_VERIFICATION",
    aliases: ["RESUBMISSION_REQUESTED"],
    title: "Pending Verification",
    description: "Submitted to Surya Sangam review queue",
  },
  {
    status: "DISPATCH_APPROVED",
    title: "Dispatch Approved",
    description: "Cleared by Surya Sangam Ops",
    nexaControlled: true,
  },
  {
    status: "IN_TRANSIT",
    aliases: ["ARRIVED", "UNLOADED"],
    title: "In Transit",
    description: "Tracked corridor movement & arrival check",
    nexaControlled: true,
  },
  {
    status: "DELIVERY_VERIFIED",
    aliases: ["DELIVERED", "DISCREPANCY_RAISED", "DISCREPANCY_RESOLVED", "COMPLETED"],
    title: "Delivered & Reconciled",
    description: "Site unloading & delivery outcome verified by NEXA",
    nexaControlled: true,
  },
];

const STATUS_RANK: Record<ConsignmentStatus, number> = {
  DRAFT: 0,
  IN_PROGRESS: 0,
  LOADED: 1,
  LOADED_PENDING_VERIFICATION: 2,
  RESUBMISSION_REQUESTED: 2,
  REJECTED: 2,
  DISPATCH_APPROVED: 3,
  IN_TRANSIT: 4,
  ARRIVED: 4,
  UNLOADED: 4,
  DELIVERY_VERIFIED: 5,
  DELIVERED: 5,
  DISCREPANCY_RAISED: 5,
  DISCREPANCY_RESOLVED: 5,
  COMPLETED: 6,
};

interface ExpandableSectionProps {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

function ExpandableSection({
  id,
  title,
  subtitle,
  icon: Icon,
  defaultOpen = false,
  children,
}: ExpandableSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#ece8dc] bg-white shadow-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 sm:px-5 text-left hover:bg-zinc-50/70 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF8F3] border border-[#e5e1d4] text-emerald-700">
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-zinc-950 truncate">
              {title}
            </h3>
            <p className="font-sans text-xs text-zinc-500 truncate">
              {subtitle}
            </p>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200",
            open && "rotate-180 text-emerald-700"
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{
              height: 0,
              opacity: 0,
              transition: { duration: 0.144, ease: EASE_OUT },
            }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="border-t border-[#ece8dc] px-4 py-4 sm:px-5">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const IS_DEV = process.env.NODE_ENV === "development";

export default function ConsignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const consignmentId = params?.id || "";

  const [user, setUser] = useState<User | null>(null);
  const [consignment, setConsignment] = useState<Consignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);

  const [ewbUrl, setEwbUrl] = useState<string | null>(null);
  const [ewbMime, setEwbMime] = useState<string | null>(null);
  const [driverPhotoUrl, setDriverPhotoUrl] = useState<string | null>(null);
  const [vehiclePhotoUrl, setVehiclePhotoUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const current = await authService.getCurrentUser();
      if (!current) return;
      setUser(current);
      const item = await consignmentService.get(current.id, consignmentId);
      setConsignment(item);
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

  // Hydrate media object URLs from IndexedDB
  useEffect(() => {
    if (!consignment) return;
    let active = true;
    const urls: string[] = [];

    async function hydrateMedia(target: Consignment) {
      if (target.ewayBill?.fileAssetId) {
        const rec = await mediaService.getBlob(target.ewayBill.fileAssetId);
        if (active && rec) {
          const url = URL.createObjectURL(rec.blob);
          urls.push(url);
          setEwbUrl(url);
          setEwbMime(rec.meta.mimeType);
        }
      }
      if (target.driver?.photoAssetId) {
        const url = await mediaService.getObjectUrl(target.driver.photoAssetId);
        if (active && url) {
          urls.push(url);
          setDriverPhotoUrl(url);
        }
      }
      if (target.vehicle?.photoAssetId) {
        const url = await mediaService.getObjectUrl(
          target.vehicle.photoAssetId
        );
        if (active && url) {
          urls.push(url);
          setVehiclePhotoUrl(url);
        }
      }
      if (target.loadingProof?.videoAssetId) {
        const url = await mediaService.getObjectUrl(
          target.loadingProof.videoAssetId
        );
        if (active && url) {
          urls.push(url);
          setVideoUrl(url);
        }
      }
    }

    hydrateMedia(consignment);
    return () => {
      active = false;
      urls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [consignment]);

  const handleSimulateApproval = async () => {
    if (!user || !consignment) return;
    setSimulating(true);
    try {
      const updated = await consignmentService.devSimulateApproval(
        user.id,
        consignment.id
      );
      setConsignment(updated);
      toast.success(`Status advanced to "${updated.status}"`);
    } catch {
      toast.error("Could not advance status");
    } finally {
      setSimulating(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-4">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!consignment) {
    return (
      <div className="max-w-3xl rounded-3xl border border-[#ece8dc] bg-white p-8 text-center shadow-xs">
        <h1 className="font-display text-xl font-bold text-zinc-950">
          Consignment Not Found
        </h1>
        <p className="mt-1 font-sans text-sm text-zinc-600">
          No consignment with ID <span className="font-mono">{consignmentId}</span>{" "}
          was found for this trader account.
        </p>
        <div className="mt-5">
          <Link href="/trader/consignments">
            <Button type="button" variant="outline">
              Back to Consignments
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const currentRank = STATUS_RANK[consignment.status];
  const canSimulateAdvance =
    IS_DEV &&
    (consignment.status === "LOADED" ||
      consignment.status === "LOADED_PENDING_VERIFICATION" ||
      consignment.status === "DISPATCH_APPROVED" ||
      consignment.status === "IN_TRANSIT");

  return (
    <div className="w-full space-y-5">
      {/* Top Breadcrumb & Summary */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/trader/consignments"
            className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-zinc-600 hover:text-zinc-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Consignments</span>
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 font-mono">
              {consignment.id}
            </h1>
            <ConsignmentStatusBadge status={consignment.status} />
          </div>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            Last updated {formatDateTime(consignment.updatedAt)}
            {consignment.submittedAt
              ? ` · Submitted ${formatDateTime(consignment.submittedAt)}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(consignment.status === "DRAFT" ||
            consignment.status === "RESUBMISSION_REQUESTED") && (
            <Link href={`/trader/consignments/new?draftId=${consignment.id}`}>
              <Button
                type="button"
                variant="secondary"
                leftIcon={<FileEdit className="h-4 w-4" />}
              >
                {consignment.status === "RESUBMISSION_REQUESTED"
                  ? "Edit and resubmit"
                  : "Resume in Wizard"}
              </Button>
            </Link>
          )}

          {canSimulateAdvance && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={simulating}
              loadingText="Advancing..."
              onClick={handleSimulateApproval}
              leftIcon={<Wrench className="h-3.5 w-3.5 text-amber-600" />}
            >
              Simulate approval
            </Button>
          )}
        </div>
      </div>

      {/* Parallel Step Delegation & Execution Workspace */}
      <ConsignmentStepsWorkspace
        consignmentIdOrNumber={consignment.id}
        onUpdated={() => void loadDetail()}
      />

      {/* Management Outcome Notices (Rejected / Resubmission / Discrepancy) */}
      {consignment.status === "REJECTED" && consignment.rejectionReason && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-[#FCE8E6] p-4 text-[#C5221F]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-display text-sm font-bold">
              Verification Rejected by Surya Sangam Ops
            </p>
            <p className="mt-0.5 font-sans text-xs sm:text-sm">
              {consignment.rejectionReason}
            </p>
          </div>
        </div>
      )}

      {consignment.status === "RESUBMISSION_REQUESTED" && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-display text-sm font-bold">
                Resubmission Requested by Surya Sangam Ops
              </p>
              <p className="mt-0.5 font-sans text-xs sm:text-sm">
                {consignment.resubmissionReason ||
                  "Please update the highlighted evidence and resubmit."}
              </p>
              {consignment.resubmissionRequestedFields &&
                consignment.resubmissionRequestedFields.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {consignment.resubmissionRequestedFields.map((fld) => (
                      <Badge key={fld} variant="amber" className="text-[11px]">
                        {fld}
                      </Badge>
                    ))}
                  </div>
                )}
            </div>
          </div>
          <Link
            href={`/trader/consignments/new?draftId=${consignment.id}`}
            className="shrink-0"
          >
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<FileEdit className="h-3.5 w-3.5" />}
            >
              Edit and resubmit
            </Button>
          </Link>
        </div>
      )}

      {consignment.status === "DISCREPANCY_RAISED" && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-[#FCE8E6] p-4 text-[#C5221F]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-display text-sm font-bold">
              Site Delivery Discrepancy Flagged
            </p>
            <p className="mt-0.5 font-sans text-xs sm:text-sm">
              Surya Sangam recorded a shortage or damage variance at unloading.
              Payment milestone is held pending discrepancy resolution.
            </p>
          </div>
        </div>
      )}

      {/* Read-Only Status Timeline */}
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
            Verification &amp; Dispatch Timeline
          </h2>
          <Badge variant="zinc" className="text-[11px]">
            <Lock className="h-3 w-3" />
            Later states controlled by NEXA
          </Badge>
        </div>

        <ol className="space-y-3">
          {TIMELINE_STAGES.map((stage, index) => {
            const stageRank = index;
            const isCompleted =
              consignment.status !== "REJECTED" && currentRank > stageRank;
            const isCurrent =
              consignment.status !== "REJECTED" && currentRank === stageRank;
            const isLocked =
              stage.nexaControlled && !isCompleted && !isCurrent;

            const matchingEvent = [...consignment.timeline]
              .reverse()
              .find(
                (ev) =>
                  ev.status === stage.status ||
                  stage.aliases?.includes(ev.status)
              );

            return (
              <li
                key={stage.status}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3.5 transition-colors",
                  isCurrent
                    ? "border-emerald-300 bg-emerald-50/70"
                    : isCompleted
                    ? "border-[#ece8dc] bg-[#FAF8F3]"
                    : "border-dashed border-zinc-200 bg-zinc-50/50 opacity-75"
                )}
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    isCompleted || isCurrent
                      ? "bg-emerald-700 text-white"
                      : "bg-zinc-200 text-zinc-500"
                  )}
                >
                  {isLocked ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-xs sm:text-sm font-bold text-zinc-950">
                      {stage.title}
                    </p>
                    {matchingEvent ? (
                      <span className="font-mono text-[11px] text-zinc-500">
                        {formatDateTime(matchingEvent.timestamp)}
                      </span>
                    ) : isLocked ? (
                      <Badge variant="zinc" className="px-2 py-0.5 text-[10px]">
                        Locked · Coming from NEXA
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 font-sans text-xs text-zinc-600">
                    {matchingEvent?.note || stage.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Expandable Inspection Sections */}
      <div className="space-y-3">
        {/* 1. Products */}
        <ExpandableSection
          id="section-products"
          title={`Products & Loaded Quantities (${consignment.items.length})`}
          subtitle="Planned vs loaded units, serial numbers, and variance remarks"
          icon={Package}
          defaultOpen
        >
          <div className="space-y-3">
            {consignment.items.map((item) => {
              const loaded = item.loadedQuantity ?? item.plannedQuantity;
              const mismatch =
                item.loadedQuantity !== undefined &&
                item.loadedQuantity !== item.plannedQuantity;
              return (
                <div
                  key={item.productId}
                  className={cn(
                    "rounded-xl border p-3.5 space-y-2",
                    mismatch
                      ? "border-amber-300 bg-amber-50/50"
                      : "border-[#ece8dc] bg-[#FAF8F3]"
                  )}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-display text-sm font-bold text-zinc-950">
                        {item.productName}
                      </p>
                      <p className="font-sans text-xs text-zinc-500">
                        {item.brand} · {item.modelSpec}
                      </p>
                    </div>
                    <Badge variant={mismatch ? "amber" : "green"} className="font-mono">
                      Loaded {loaded} / Planned {item.plannedQuantity}{" "}
                      {item.unit}
                    </Badge>
                  </div>

                  {mismatch && item.mismatchRemark && (
                    <p className="font-sans text-xs font-medium text-amber-900">
                      Mismatch remark: {item.mismatchRemark}
                    </p>
                  )}

                  {item.serialNumbers.length > 0 && (
                    <div className="pt-1">
                      <p className="font-sans text-[11px] font-semibold text-zinc-500">
                        Recorded Serials ({item.serialNumbers.length}):
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {item.serialNumbers.map((sn) => (
                          <span
                            key={sn}
                            className="rounded-lg border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-800"
                          >
                            {sn}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </ExpandableSection>

        {/* 2. E-Way Bill */}
        <ExpandableSection
          id="section-eway-bill"
          title="E-Way Bill & Tax Invoice"
          subtitle={
            consignment.ewayBill?.ewayBillNumber
              ? `EWB ${consignment.ewayBill.ewayBillNumber} · ${formatINR(
                  consignment.ewayBill.invoiceValue
                )}`
              : "Not yet attached"
          }
          icon={FileText}
        >
          {consignment.ewayBill ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm">
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">E-Way Bill Number</dt>
                  <dd className="mt-0.5 font-mono font-bold text-zinc-950">
                    {consignment.ewayBill.ewayBillNumber || "—"}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">Invoice Value</dt>
                  <dd className="mt-0.5 font-mono font-extrabold text-emerald-700">
                    {formatINR(consignment.ewayBill.invoiceValue)}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">Inter/Intra-State Route</dt>
                  <dd className="mt-0.5 font-semibold text-zinc-900">
                    {consignment.ewayBill.fromState || "—"} →{" "}
                    {consignment.ewayBill.toState || "—"}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">Valid Until</dt>
                  <dd className="mt-0.5 font-mono text-zinc-900">
                    {formatDateTime(consignment.ewayBill.validityDate)}
                  </dd>
                </div>
              </dl>

              {ewbUrl ? (
                <div className="space-y-3 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-sans text-xs font-semibold text-zinc-800 truncate">
                      {consignment.ewayBill.fileName || "E-Way Bill Document"}
                    </span>
                    <a
                      href={ewbUrl}
                      download={consignment.ewayBill.fileName || "eway-bill"}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-sans text-xs font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </div>

                  {ewbMime?.startsWith("image/") ? (
                    <img
                      src={ewbUrl}
                      alt="E-Way Bill Preview"
                      className="max-h-72 w-full rounded-xl border border-zinc-200 bg-white object-contain"
                    />
                  ) : (
                    <iframe
                      src={ewbUrl}
                      title="E-Way Bill PDF Preview"
                      className="h-72 w-full rounded-xl border border-zinc-200 bg-white"
                    />
                  )}
                </div>
              ) : consignment.ewayBill.fileAssetId && !consignment.ewayBill.fileAssetId.startsWith("media-") ? (
                <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-800">Stored in Google Drive</span>
                  <a
                    href={`https://drive.google.com/file/d/${consignment.ewayBill.fileAssetId}/view`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
                  >
                    View on Google Drive
                  </a>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="font-sans text-xs text-zinc-500">
              No E-Way Bill saved on this consignment yet.
            </p>
          )}
        </ExpandableSection>

        {/* 3. Driver */}
        <ExpandableSection
          id="section-driver"
          title="Driver Details"
          subtitle={consignment.driver?.name || "Driver not yet assigned"}
          icon={UserIcon}
        >
          {consignment.driver ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {driverPhotoUrl && (
                <img
                  src={driverPhotoUrl}
                  alt={consignment.driver.name || "Driver"}
                  className="h-24 w-24 shrink-0 rounded-2xl border border-zinc-200 object-cover"
                />
              )}
              <dl className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm">
                <div>
                  <dt className="text-zinc-500 text-xs">Driver Name</dt>
                  <dd className="font-semibold text-zinc-950">
                    {consignment.driver.name || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 text-xs">Mobile</dt>
                  <dd className="font-mono text-zinc-900">
                    {formatIndianPhone(consignment.driver.phone)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 text-xs">Driving Licence</dt>
                  <dd className="font-mono font-bold text-zinc-950">
                    {consignment.driver.licenceNumber || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 text-xs">Licence Expiry</dt>
                  <dd className="font-mono text-zinc-900">
                    {formatShortDate(consignment.driver.licenceExpiryDate)}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="font-sans text-xs text-zinc-500">
              Driver details not recorded yet.
            </p>
          )}
        </ExpandableSection>

        {/* 4. Vehicle */}
        <ExpandableSection
          id="section-vehicle"
          title="Vehicle & Plate Photo"
          subtitle={
            consignment.vehicle?.registrationNumber
              ? `${consignment.vehicle.registrationNumber} · ${consignment.vehicle.vehicleType}`
              : "Vehicle not yet assigned"
          }
          icon={Truck}
        >
          {consignment.vehicle ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs sm:text-sm">
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">Registration Plate</dt>
                  <dd className="mt-0.5 font-mono font-extrabold text-zinc-950">
                    {consignment.vehicle.registrationNumber || "—"}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">Vehicle Type</dt>
                  <dd className="mt-0.5 font-semibold text-zinc-900">
                    {consignment.vehicle.vehicleType || "—"}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3">
                  <dt className="text-zinc-500 text-xs">Load Capacity</dt>
                  <dd className="mt-0.5 font-mono text-zinc-900">
                    {consignment.vehicle.capacityTons
                      ? `${consignment.vehicle.capacityTons} Tons`
                      : "Not specified"}
                  </dd>
                </div>
              </dl>

              {vehiclePhotoUrl ? (
                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50">
                  <img
                    src={vehiclePhotoUrl}
                    alt="Vehicle number plate photo"
                    className="max-h-72 w-full object-contain"
                  />
                </div>
              ) : consignment.vehicle.photoAssetId && !consignment.vehicle.photoAssetId.startsWith("media-") ? (
                <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-800">Vehicle Plate Photo (Google Drive)</span>
                  <a
                    href={`https://drive.google.com/file/d/${consignment.vehicle.photoAssetId}/view`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
                  >
                    View on Google Drive
                  </a>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="font-sans text-xs text-zinc-500">
              Vehicle details not recorded yet.
            </p>
          )}
        </ExpandableSection>

        {/* 5. Loading Video */}
        <ExpandableSection
          id="section-loading-video"
          title="Loading Video Proof"
          subtitle={
            consignment.loadingProof
              ? `${formatTimer(
                  consignment.loadingProof.durationSeconds
                )} recorded · ${formatDateTime(
                  consignment.loadingProof.recordedAt
                )}`
              : "No loading video recorded yet"
          }
          icon={Video}
          defaultOpen={Boolean(consignment.loadingProof)}
        >
          {consignment.loadingProof ? (
            <div className="space-y-3">
              {videoUrl ? (
                <VideoPlayer
                  src={videoUrl}
                  fileName={`${consignment.id}-loading-proof.webm`}
                />
              ) : consignment.loadingProof.videoAssetId && !consignment.loadingProof.videoAssetId.startsWith("media-") ? (
                <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-800">Loading Video Uploaded to Google Drive</span>
                  <a
                    href={`https://drive.google.com/file/d/${consignment.loadingProof.videoAssetId}/view`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
                  >
                    Watch on Google Drive
                  </a>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="green" className="font-mono">
                  Duration: {formatTimer(consignment.loadingProof.durationSeconds)}
                </Badge>
                <Badge variant="zinc" className="font-mono">
                  {formatDateTime(consignment.loadingProof.recordedAt)}
                </Badge>
                {consignment.loadingProof.locationMissing ? (
                  <Badge variant="amber">
                    <AlertTriangle className="h-3 w-3" />
                    Location missing
                  </Badge>
                ) : (
                  <Badge variant="emerald" className="font-mono">
                    <MapPin className="h-3 w-3" />
                    {consignment.loadingProof.latitude?.toFixed(4)},{" "}
                    {consignment.loadingProof.longitude?.toFixed(4)}
                  </Badge>
                )}
              </div>
            </div>
          ) : (
            <p className="font-sans text-xs text-zinc-500">
              Loading proof video has not been captured yet.
            </p>
          )}
        </ExpandableSection>
      </div>
    </div>
  );
}
