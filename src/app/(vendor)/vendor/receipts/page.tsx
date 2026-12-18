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
  Truck,
  Upload,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mediaService } from "@/services/shared/mediaService";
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

interface DiscrepancyRow {
  id: string;
  item_name: string;
  expected_qty: number;
  received_qty: number;
  shortage_qty: number;
  damage_qty: number;
  status: string;
}

const ADMIN_TRACK_BASE = "https://ssprojectmanagementhub.vercel.app/track";

export default function VendorReceiptsPage() {
  const [loading, setLoading] = useState(true);
  const [consignments, setConsignments] = useState<ConsignmentRow[]>([]);
  const [discrepancies, setDiscrepancies] = useState<DiscrepancyRow[]>([]);
  const [driverTokens, setDriverTokens] = useState<Map<string, string>>(new Map());

  const [receiptTarget, setReceiptTarget] = useState<{
    consignment: ConsignmentRow;
    trip?: TripRow;
    items: ConsignmentItemRow[];
  } | null>(null);
  const [qtyMap, setQtyMap] = useState<Record<string, { received: number; damaged: number }>>({});
  const [notes, setNotes] = useState("");
  const [evidenceDriveId, setEvidenceDriveId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: mem } = await supabase
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle();

      if (!mem?.organization_id) return;

      const { data: pkgs } = await supabase
        .from("supply_packages")
        .select("id")
        .eq("vendor_org_id", mem.organization_id);

      const pkgIds = (pkgs ?? []).map((p) => p.id as string);
      if (pkgIds.length === 0) {
        setConsignments([]);
        setDiscrepancies([]);
        return;
      }

      const { data: consRows } = await supabase
        .from("consignments")
        .select(
          "id, consignment_number, vehicle_number, status, supply_packages(projects(name, code)), consignment_items(id, item_name, unit, requested_qty, loaded_qty, received_qty), trips(id, shipment_number, vehicle_number, vehicle_label, status, driver_id, external_tracking_url, tracking_token, trip_item_allocations(consignment_item_id, allocated_qty, loaded_qty, received_qty))"
        )
        .in("supply_package_id", pkgIds)
        .order("created_at", { ascending: false });

      const cList = (consRows as unknown as ConsignmentRow[]) ?? [];
      setConsignments(cList);

      const driverIds = Array.from(
        new Set(
          cList.flatMap((c) =>
            (c.trips ?? []).map((t) => t.driver_id).filter((id): id is string => Boolean(id))
          )
        )
      );
      if (driverIds.length > 0) {
        const { data: trRows } = await supabase
          .from("driver_tracking")
          .select("driver_id, tracking_token")
          .in("driver_id", driverIds);
        const tokenMap = new Map<string, string>();
        for (const r of trRows ?? []) {
          if (r.tracking_token) tokenMap.set(r.driver_id as string, r.tracking_token as string);
        }
        setDriverTokens(tokenMap);
      }

      const cIds = cList.map((c) => c.id);
      if (cIds.length > 0) {
        const { data: discRows } = await supabase
          .from("discrepancies")
          .select("id, item_name, expected_qty, received_qty, shortage_qty, damage_qty, status")
          .in("consignment_id", cIds)
          .order("created_at", { ascending: false });
        setDiscrepancies((discRows as unknown as DiscrepancyRow[]) ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openModal = (consignment: ConsignmentRow, trip?: TripRow) => {
    const items =
      trip && (trip.trip_item_allocations?.length ?? 0) > 0
        ? (consignment.consignment_items ?? []).filter((it) =>
            trip.trip_item_allocations!.some((al) => al.consignment_item_id === it.id)
          )
        : consignment.consignment_items ?? [];

    const initial: Record<string, { received: number; damaged: number }> = {};
    for (const it of items) {
      const alloc = trip?.trip_item_allocations?.find((a) => a.consignment_item_id === it.id);
      const expected = alloc
        ? Number(alloc.loaded_qty || alloc.allocated_qty)
        : Number(it.loaded_qty || it.requested_qty);
      initial[it.id] = { received: expected, damaged: 0 };
    }
    setQtyMap(initial);
    setNotes("");
    setEvidenceDriveId(null);
    setReceiptTarget({ consignment, trip, items });
  };

  const handleUploadEvidence = async (file: File) => {
    setUploading(true);
    try {
      const asset = await mediaService.saveBlob(file, {
        kind: "unloading_video",
        fileName: file.name,
        mimeType: file.type,
      });
      setEvidenceDriveId(asset.id);
      toast.success("Unloading evidence uploaded to Drive");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitReceipt = async () => {
    if (!receiptTarget) return;
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("submit_delivery_receipt", {
        p_consignment_id: receiptTarget.consignment.id,
        p_items: receiptTarget.items.map((it) => ({
          consignment_item_id: it.id,
          received_qty: Math.max(0, qtyMap[it.id]?.received ?? 0),
          damage_qty: Math.max(0, qtyMap[it.id]?.damaged ?? 0),
        })),
        p_notes: notes.trim() || "Physical unloading receipt submitted by Vendor",
        p_idempotency_key: `vendor-receipt-${receiptTarget.consignment.id}-${receiptTarget.trip?.id ?? "all"}-${Date.now()}`,
        p_evidence_drive_id: evidenceDriveId,
        p_trip_id: receiptTarget.trip?.id ?? null,
      });
      if (error) throw new Error(error.message);
      toast.success("Delivery receipt recorded & warehouse ledger updated!");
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
            Shipment Tracking &amp; Delivery Receipts
          </h1>
          <p className="mt-1 font-sans text-sm text-zinc-600">
            Track live vehicles from Trader dispatch and record physical unloading receipts per shipment.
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
                      Record Receipt
                    </Button>
                  )}
                </div>

                {trips.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {trips.map((tr) => {
                      const drvToken = tr.driver_id ? driverTokens.get(tr.driver_id) : null;
                      const trackUrl =
                        tr.external_tracking_url ||
                        (drvToken ? `${ADMIN_TRACK_BASE}/${drvToken}` : null);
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
                              {tr.status}
                            </span>
                          </div>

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
                                  {al.received_qty ? ` (Rcvd: ${al.received_qty})` : ""}
                                </span>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            {trackUrl ? (
                              <a
                                href={trackUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                              >
                                <Navigation className="h-3.5 w-3.5" />
                                Live Track <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="text-[11px] text-zinc-400">
                                Tracking link pending
                              </span>
                            )}

                            {tr.status === "completed" ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Received
                              </span>
                            ) : canReceiveConsignment ? (
                              <Button
                                type="button"
                                size="sm"
                                className="bg-[#16232e] hover:bg-[#1e2f3d] text-white"
                                onClick={() => openModal(c, tr)}
                              >
                                Record Receipt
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
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Record Physical Delivery Receipt
              </h3>
              <p className="text-xs text-zinc-500">
                {receiptTarget.consignment.consignment_number}
                {receiptTarget.trip
                  ? ` · ${receiptTarget.trip.vehicle_label || `Shipment #${receiptTarget.trip.shipment_number ?? 1}`} (${receiptTarget.trip.vehicle_number})`
                  : ""}
              </p>
            </div>

            <div className="space-y-3">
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
                    <div className="text-sm font-semibold text-zinc-900">
                      {it.item_name}{" "}
                      <span className="text-xs font-normal text-zinc-500">
                        (Expected: {expected} {it.unit})
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-zinc-600">
                        Received Qty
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
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </label>
                      <label className="text-xs text-zinc-600">
                        Damaged Qty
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
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700">
                Unloading Evidence (Photo / PDF / Video)
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100">
                <Upload className="h-4 w-4 text-sky-600" />
                {uploading
                  ? "Uploading to Google Drive..."
                  : evidenceDriveId
                  ? "Evidence uploaded ✓ (Replace)"
                  : "Upload Unloading Evidence"}
                <input
                  type="file"
                  accept="image/*,video/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadEvidence(f);
                  }}
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-zinc-700">
              Remarks / Unloading Notes
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Condition on arrival, seal check, shortage notes..."
                className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs"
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
                Submit Delivery Receipt
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
