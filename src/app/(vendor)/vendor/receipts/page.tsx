"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Navigation,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Square,
  Truck,
  Upload,
  UserCheck,
  Video,
} from "lucide-react";
import { VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from "@/lib/constants";
import { formatTimer } from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { useMediaRecorder } from "@/features/trader/hooks/useMediaRecorder";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface ConsignmentItemRow {
  id: string;
  item_name: string;
  unit: string;
  requested_qty: number;
  loaded_qty: number | null;
  received_qty: number | null;
}

interface TripAllocRow {
  consignment_item_id: string;
  allocated_qty: number;
  loaded_qty: number | null;
  received_qty: number | null;
}

interface TripRow {
  id: string;
  shipment_number: number | null;
  vehicle_number: string;
  vehicle_label: string | null;
  status: string;
  driver_id: string | null;
  receiver_assigned_to: string | null;
  external_tracking_provider: string | null;
  external_tracking_url: string | null;
  tracking_token: string | null;
  trip_item_allocations?: TripAllocRow[];
}

interface ConsignmentRow {
  id: string;
  consignment_number: string;
  vehicle_number: string | null;
  status: string;
  supply_packages?: { projects?: { name: string; code: string } | null } | null;
  consignment_items?: ConsignmentItemRow[];
  trips?: TripRow[];
}

interface ReceiptRow {
  id: string;
  consignment_id: string;
  trip_id: string | null;
  status: string;
  received_qty: number;
  evidence_drive_id: string | null;
  discrepancy_notes: string | null;
  created_at: string;
}

interface DiscrepancyRow {
  id: string;
  item_name: string;
  expected_qty: number;
  received_qty: number;
  shortage_qty: number;
  damage_qty: number;
  status: string;
}

interface VendorMember {
  user_id: string;
  org_role: "owner" | "manager" | "staff";
  full_name: string | null;
  email: string | null;
}

const ADMIN_TRACK_BASE = "https://ssprojectmanagementhub.vercel.app/track";
const IS_DEV = process.env.NODE_ENV === "development";

export default function VendorReceiptsPage() {
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState("");
  const [orgRole, setOrgRole] = useState<"owner" | "manager" | "staff">("staff");
  const [members, setMembers] = useState<VendorMember[]>([]);
  const [consignments, setConsignments] = useState<ConsignmentRow[]>([]);
  const [driverTokens, setDriverTokens] = useState<Record<string, string>>({});
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [discrepancies, setDiscrepancies] = useState<DiscrepancyRow[]>([]);
  const [busyAssign, setBusyAssign] = useState<string | null>(null);

  const [receiptTarget, setReceiptTarget] = useState<{
    consignment: ConsignmentRow;
    trip?: TripRow;
    items: ConsignmentItemRow[];
  } | null>(null);
  const [qtyMap, setQtyMap] = useState<Record<string, { received: number; damaged: number }>>({});
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [evidenceDriveId, setEvidenceDriveId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    videoPreviewRef,
    status: recStatus,
    elapsedSeconds,
    recordedBlob,
    recordedUrl,
    meetsMinimumDuration,
    initCamera,
    startRecording,
    stopRecording,
    retake,
    stopStream,
  } = useMediaRecorder();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/receipts", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load receipts");
      setCurrentUserId(json.currentUserId || "");
      setOrgRole(json.orgRole || "staff");
      setMembers(json.members || []);
      setConsignments(json.consignments || []);
      setDriverTokens(json.driverTokens || {});
      setReceipts(json.receipts || []);
      setDiscrepancies(json.discrepancies || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load receipts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!receiptTarget) {
      stopStream();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiptTarget]);

  const canDelegate = orgRole === "owner" || orgRole === "manager";

  const receiptByTripId = new Map<string, ReceiptRow>();
  for (const r of receipts) {
    if (r.trip_id) receiptByTripId.set(r.trip_id, r);
  }

  const openModal = (consignment: ConsignmentRow, trip?: TripRow) => {
    const items =
      trip && (trip.trip_item_allocations?.length ?? 0) > 0
        ? (consignment.consignment_items ?? []).filter((it) =>
            trip.trip_item_allocations!.some((al) => al.consignment_item_id === it.id)
          )
        : consignment.consignment_items ?? [];

    const initialQty: Record<string, { received: number; damaged: number }> = {};
    const initialChk: Record<string, boolean> = {};
    for (const it of items) {
      const alloc = trip?.trip_item_allocations?.find((a) => a.consignment_item_id === it.id);
      const expected = alloc
        ? Number(alloc.loaded_qty || alloc.allocated_qty)
        : Number(it.loaded_qty || it.requested_qty);
      initialQty[it.id] = { received: expected, damaged: 0 };
      initialChk[it.id] = false;
    }
    setQtyMap(initialQty);
    setCheckedMap(initialChk);
    setNotes("");
    setEvidenceDriveId(null);
    setReceiptTarget({ consignment, trip, items });
    void initCamera("environment");
  };

  const handleAssignReceiver = async (tripId: string, assignedTo: string | null) => {
    setBusyAssign(tripId);
    try {
      const res = await fetch("/api/vendor/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_receiver",
          trip_id: tripId,
          assigned_to: assignedTo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Assignment failed");
      toast.success("Unloading receipt authority updated");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign");
    } finally {
      setBusyAssign(null);
    }
  };

  const handleUploadVideoBlob = async (blob: Blob, fileName: string, mimeType: string) => {
    setUploading(true);
    try {
      const asset = await mediaService.saveBlob(blob, {
        kind: "unloading_video",
        fileName,
        mimeType,
        durationSeconds: elapsedSeconds || undefined,
      });
      setEvidenceDriveId(asset.id);
      stopStream();
      toast.success("Unloading video uploaded to Google Drive");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Video upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitReceipt = async () => {
    if (!receiptTarget) return;
    const allChecked = receiptTarget.items.every((it) => checkedMap[it.id]);
    if (!allChecked) {
      toast.error("Check and confirm every item in the unloading checklist first.");
      return;
    }
    if (!evidenceDriveId) {
      toast.error("Record or upload the unloading video proof before marking received.");
      return;
    }
    if (notes.trim().length < 2) {
      toast.error("Enter unloading remarks before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/vendor/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_receipt",
          consignment_id: receiptTarget.consignment.id,
          trip_id: receiptTarget.trip?.id ?? null,
          notes: notes.trim(),
          evidence_drive_id: evidenceDriveId,
          items: receiptTarget.items.map((it) => ({
            consignment_item_id: it.id,
            received_qty: Math.max(0, qtyMap[it.id]?.received ?? 0),
            damage_qty: Math.max(0, qtyMap[it.id]?.damaged ?? 0),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Receipt submission failed");
      toast.success("Shipment marked Received & warehouse ledger credited!");
      setReceiptTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Receipt submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-sans text-xs font-semibold uppercase tracking-wider text-sky-700">
            Incoming Logistics &amp; Verification
          </p>
          <h1 className="font-display text-2xl font-bold text-zinc-900">
            Shipment Tracking &amp; Unloading Receipts
          </h1>
          <p className="mt-1 font-sans text-sm text-zinc-600">
            Track live vehicles, delegate unloading verification to team members, complete item checklists, and upload unloading video before marking received.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadData()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
      </section>

      {consignments.length === 0 ? (
        <div className="rounded-3xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
          No incoming consignments assigned to your Vendor organization yet.
        </div>
      ) : (
        <div className="space-y-4">
          {consignments.map((c) => {
            const trips = [...(c.trips ?? [])].sort(
              (a, b) => (a.shipment_number ?? 1) - (b.shipment_number ?? 1)
            );
            const canReceiveConsignment = [
              "cleared",
              "in_transit",
              "partially_received",
            ].includes(c.status);

            return (
              <section
                key={c.id}
                className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Truck className="h-4 w-4 text-sky-600" />
                    <h2 className="font-display text-lg font-bold text-zinc-900">
                      {c.consignment_number}
                    </h2>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-zinc-700">
                      {c.status}
                    </span>
                    {c.supply_packages?.projects && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                        {c.supply_packages.projects.name}
                      </span>
                    )}
                  </div>
                  {trips.length === 0 && canReceiveConsignment && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openModal(c)}
                      leftIcon={<PackageCheck className="h-3.5 w-3.5" />}
                    >
                      Verify &amp; Receive
                    </Button>
                  )}
                </div>

                {trips.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {trips.map((tr) => {
                      const verifiedReceipt = receiptByTripId.get(tr.id);
                      const drvToken = tr.driver_id ? driverTokens[tr.driver_id] : null;
                      const webTrackUrl = drvToken ? `${ADMIN_TRACK_BASE}/${drvToken}` : null;
                      const extTrackUrl = tr.external_tracking_url || null;
                      const assignedMember = members.find(
                        (m) => m.user_id === tr.receiver_assigned_to
                      );
                      const canExecuteReceipt =
                        canDelegate ||
                        !tr.receiver_assigned_to ||
                        tr.receiver_assigned_to === currentUserId;

                      return (
                        <div
                          key={tr.id}
                          className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-display text-sm font-bold text-zinc-900">
                                {tr.vehicle_label || `Shipment #${tr.shipment_number ?? 1}`}
                              </span>
                              <span className="ml-2 rounded bg-white border border-zinc-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                                {tr.vehicle_number}
                              </span>
                            </div>
                            <span className="rounded-full bg-white border border-zinc-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-700">
                              Trip: {tr.status}
                            </span>
                          </div>

                          {/* Item Breakdown */}
                          <div className="flex flex-wrap gap-1.5">
                            {(tr.trip_item_allocations ?? []).map((al) => {
                              const item = c.consignment_items?.find(
                                (i) => i.id === al.consignment_item_id
                              );
                              return (
                                <span
                                  key={al.consignment_item_id}
                                  className="rounded-lg bg-white border border-zinc-200 px-2 py-0.5 text-[11px] text-zinc-700"
                                >
                                  {item?.item_name || "Item"}:{" "}
                                  <b>{al.loaded_qty || al.allocated_qty}</b> {item?.unit || "Nos"}
                                  {verifiedReceipt ? ` (Rcvd: ${al.received_qty ?? 0})` : ""}
                                </span>
                              );
                            })}
                          </div>

                          {/* Tracking Links (Web Driver Stream AND/OR External URL) */}
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            {webTrackUrl && (
                              <a
                                href={webTrackUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                              >
                                <Navigation className="h-3.5 w-3.5" />
                                Live Driver Track <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {extTrackUrl && (
                              <a
                                href={extTrackUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                              >
                                {tr.external_tracking_provider || "External Track"}{" "}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {!webTrackUrl && !extTrackUrl && (
                              <span className="text-[11px] text-zinc-400">
                                Tracking link not available yet
                              </span>
                            )}
                          </div>

                          {/* Step-wise Authority Delegation */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70">
                            {canDelegate && !verifiedReceipt ? (
                              <div className="flex items-center gap-1.5 text-xs">
                                <UserCheck className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                <select
                                  disabled={busyAssign === tr.id}
                                  value={tr.receiver_assigned_to || ""}
                                  onChange={(e) =>
                                    void handleAssignReceiver(tr.id, e.target.value || null)
                                  }
                                  aria-label="Assign unloading receiver"
                                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs"
                                >
                                  <option value="">Assign Receiver (Any)</option>
                                  {members.map((m) => (
                                    <option key={m.user_id} value={m.user_id}>
                                      {m.full_name || m.email} ({m.org_role})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <span className="text-[11px] text-zinc-500">
                                Receiver:{" "}
                                <b>
                                  {assignedMember?.full_name ||
                                    assignedMember?.email ||
                                    "Any team member"}
                                </b>
                              </span>
                            )}

                            {verifiedReceipt ? (
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Receipt Verified
                                </span>
                                {verifiedReceipt.evidence_drive_id && (
                                  <a
                                    href={`https://drive.google.com/file/d/${verifiedReceipt.evidence_drive_id}/view`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-indigo-600 underline"
                                  >
                                    Video <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            ) : canReceiveConsignment && canExecuteReceipt ? (
                              <Button
                                type="button"
                                size="sm"
                                className="bg-[#16232e] hover:bg-[#1e2f3d] text-white"
                                onClick={() => openModal(c, tr)}
                              >
                                Verify &amp; Receive
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {discrepancies.length > 0 && (
        <section className="rounded-3xl border border-amber-200 bg-amber-50/40 p-6 space-y-3">
          <div className="flex items-center gap-2 font-display text-base font-bold text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Open Discrepancies ({discrepancies.length})
          </div>
          <div className="divide-y divide-amber-200/70 text-xs">
            {discrepancies.map((d) => (
              <div key={d.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <span className="font-semibold text-zinc-900">{d.item_name}</span>
                <span className="text-zinc-700">
                  Expected: {d.expected_qty} · Received: <b>{d.received_qty}</b> · Shortage:{" "}
                  <b className="text-rose-700">{d.shortage_qty}</b> · Damaged:{" "}
                  <b className="text-amber-800">{d.damage_qty}</b>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {receiptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Verify Unloading &amp; Record Delivery Receipt
              </h3>
              <p className="text-xs text-zinc-500">
                {receiptTarget.consignment.consignment_number}
                {receiptTarget.trip
                  ? ` · ${receiptTarget.trip.vehicle_label || `Shipment #${receiptTarget.trip.shipment_number ?? 1}`} (${receiptTarget.trip.vehicle_number})`
                  : ""}
              </p>
            </div>

            {/* 1. Item Verification Checklist */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                1. Unloading Item Checklist &amp; Counts *
              </p>
              {receiptTarget.items.map((it) => {
                const alloc = receiptTarget.trip?.trip_item_allocations?.find(
                  (a) => a.consignment_item_id === it.id
                );
                const expected = alloc
                  ? Number(alloc.loaded_qty || alloc.allocated_qty)
                  : Number(it.loaded_qty || it.requested_qty);
                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 space-y-2"
                  >
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checkedMap[it.id] ?? false}
                        onChange={(e) =>
                          setCheckedMap((prev) => ({
                            ...prev,
                            [it.id]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-sky-600"
                      />
                      <span className="text-sm font-semibold text-zinc-900">
                        {it.item_name}
                      </span>
                      <span className="text-xs text-zinc-500">
                        (Dispatched: {expected} {it.unit})
                      </span>
                    </label>
                    <div className="grid grid-cols-2 gap-3 pl-6">
                      <label className="text-xs font-medium text-zinc-700">
                        Received Quantity ({it.unit})
                        <input
                          type="number"
                          min={0}
                          value={qtyMap[it.id]?.received ?? 0}
                          onChange={(e) =>
                            setQtyMap((prev) => ({
                              ...prev,
                              [it.id]: {
                                ...prev[it.id],
                                received: Math.max(0, Number(e.target.value) || 0),
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-semibold"
                        />
                      </label>
                      <label className="text-xs font-medium text-zinc-700">
                        Damaged Quantity ({it.unit})
                        <input
                          type="number"
                          min={0}
                          value={qtyMap[it.id]?.damaged ?? 0}
                          onChange={(e) =>
                            setQtyMap((prev) => ({
                              ...prev,
                              [it.id]: {
                                ...prev[it.id],
                                damaged: Math.max(0, Number(e.target.value) || 0),
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-semibold"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. Mandatory Unloading Video Proof */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  2. Unloading Video Proof * ({VIDEO_MIN_SECONDS}s – {VIDEO_MAX_SECONDS}s)
                </p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Video File
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadVideoBlob(f, f.name, f.type || "video/mp4");
                    }}
                  />
                </label>
              </div>

              {evidenceDriveId ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Unloading video uploaded to Google Drive
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEvidenceDriveId(null);
                      void initCamera("environment");
                    }}
                    className="text-zinc-600 font-semibold hover:underline"
                  >
                    Re-record
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200 bg-zinc-950 p-3 space-y-2 text-white">
                  <div className="relative aspect-video max-h-52 w-full overflow-hidden rounded-lg bg-black flex items-center justify-center">
                    {recStatus === "recorded" && recordedUrl ? (
                      <video
                        src={recordedUrl}
                        controls
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <video
                        ref={videoPreviewRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    )}
                    {recStatus === "recording" && (
                      <div className="absolute top-2.5 left-2.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold">
                        REC {formatTimer(elapsedSeconds)}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-300">
                      {recStatus === "recording"
                        ? `${elapsedSeconds}s elapsed (min ${VIDEO_MIN_SECONDS}s)`
                        : recStatus === "recorded"
                        ? `Recorded ${formatTimer(elapsedSeconds)}`
                        : "Camera ready"}
                    </span>
                    <div className="flex gap-2">
                      {(recStatus === "ready" || recStatus === "initializing") && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={recStatus !== "ready"}
                          onClick={() => startRecording()}
                          leftIcon={<Video className="h-3.5 w-3.5" />}
                        >
                          Start Recording
                        </Button>
                      )}
                      {recStatus === "recording" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => stopRecording()}
                          leftIcon={<Square className="h-3.5 w-3.5" />}
                        >
                          Stop
                        </Button>
                      )}
                      {recStatus === "recorded" && recordedBlob && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              retake();
                              void initCamera("environment");
                            }}
                            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                          >
                            Retake
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            isLoading={uploading}
                            loadingText="Uploading..."
                            disabled={!meetsMinimumDuration && !IS_DEV}
                            onClick={() =>
                              void handleUploadVideoBlob(
                                recordedBlob,
                                `unloading_${receiptTarget.consignment.consignment_number}_${Date.now()}.webm`,
                                recordedBlob.type || "video/webm"
                              )
                            }
                          >
                            Upload Video
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Mandatory Remarks */}
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700">
              3. Unloading Remarks *
              <textarea
                rows={2}
                required
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Condition on arrival, seal check, shortage or damage notes..."
                className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs font-normal normal-case"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReceiptTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                isLoading={submitting}
                loadingText="Submitting..."
                className="bg-[#16232e] hover:bg-[#1e2f3d] text-white"
                onClick={() => void handleSubmitReceipt()}
              >
                Mark Received &amp; Save Proof
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
