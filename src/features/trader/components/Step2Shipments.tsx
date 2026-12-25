"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Plus,
  Save,
  Trash2,
  Truck,
  Upload,
  User,
} from "lucide-react";
import type { VehicleType } from "@/types";
import { MAX_UPLOAD_BYTES, VEHICLE_TYPES } from "@/lib/constants";
import { normalizeVehiclePlate } from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { Button } from "@/components/ui/Button";

export interface ConsignmentItemLite {
  id: string;
  item_name: string;
  unit: string;
  requested_qty: number;
  loaded_qty?: number;
}

export interface ProvisionedDriverOption {
  user_id: string;
  vehicle_number: string | null;
  profiles: {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
}

export interface ExistingTripRecord {
  id: string;
  shipment_number?: number | null;
  vehicle_label?: string | null;
  vehicle_number: string;
  vehicle_type?: string | null;
  capacity_tons?: number | null;
  vehicle_photo_drive_id?: string | null;
  external_tracking_provider?: string | null;
  external_tracking_url?: string | null;
  driver_id?: string | null;
  driver_dl_no?: string | null;
  driver_dl_expiry?: string | null;
  driver_dl_photo_drive_id?: string | null;
  status: string;
  trip_item_allocations?: Array<{
    consignment_item_id: string;
    allocated_qty: number;
    loaded_qty?: number;
  }>;
}

interface ShipmentDraftState {
  id?: string;
  shipment_number: number;
  vehicle_label: string;
  vehicle_number: string;
  vehicle_type: VehicleType;
  capacity_tons: string;
  vehicle_photo_drive_id: string;
  external_tracking_provider: string;
  external_tracking_url: string;
  driver_mode: "existing" | "new";
  driver_id: string;
  driver_name: string;
  driver_phone: string;
  driver_email: string;
  driver_dl_no: string;
  driver_dl_expiry: string;
  driver_dl_photo_drive_id: string;
  allocations: Record<string, number>;
  origin_name?: string;
  origin_lat?: string;
  origin_lng?: string;
  dest_name?: string;
  dest_lat?: string;
  dest_lng?: string;
  route_checkpoints?: Array<{ name: string; lat: string; lng: string }>;
}

interface Step2ShipmentsProps {
  consignmentId: string;
  items: ConsignmentItemLite[];
  existingTrips: ExistingTripRecord[];
  drivers: ProvisionedDriverOption[];
  defaultWarehouse?: { name: string; lat: number; lng: number } | null;
  onSaved: () => void;
  onCancel?: () => void;
}

export function Step2Shipments({
  consignmentId,
  items,
  existingTrips,
  drivers,
  onSaved,
  onCancel,
}: Step2ShipmentsProps) {
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const initialShipments: ShipmentDraftState[] = useMemo(() => {
    const editableTrips = existingTrips
      .filter((t) => t.status === "planned")
      .sort((a, b) => (a.shipment_number ?? 1) - (b.shipment_number ?? 1));

    if (editableTrips.length > 0) {
      return editableTrips.map((tr, idx) => {
        const allocMap: Record<string, number> = {};
        for (const it of items) {
          const found = tr.trip_item_allocations?.find((a) => a.consignment_item_id === it.id);
          allocMap[it.id] = found ? found.allocated_qty : 0;
        }
        const isPendingPlaceholder = tr.vehicle_number.startsWith("PENDING-");
        return {
          id: tr.id,
          shipment_number: tr.shipment_number ?? idx + 1,
          vehicle_label: tr.vehicle_label || `Shipment #${idx + 1}`,
          vehicle_number: isPendingPlaceholder ? "" : tr.vehicle_number,
          vehicle_type: (tr.vehicle_type as VehicleType) || "Mini Truck",
          capacity_tons: tr.capacity_tons != null ? String(tr.capacity_tons) : "",
          vehicle_photo_drive_id: tr.vehicle_photo_drive_id || "",
          external_tracking_provider: tr.external_tracking_provider || "",
          external_tracking_url: tr.external_tracking_url || "",
          driver_mode: tr.driver_id ? "existing" : "new",
          driver_id: tr.driver_id || "",
          driver_name: "",
          driver_phone: "",
          driver_email: "",
          driver_dl_no: tr.driver_dl_no || "",
          driver_dl_expiry: tr.driver_dl_expiry ? tr.driver_dl_expiry.slice(0, 10) : "",
          driver_dl_photo_drive_id: tr.driver_dl_photo_drive_id || "",
          allocations: allocMap,
        };
      });
    }

    const fullAlloc: Record<string, number> = {};
    for (const it of items) fullAlloc[it.id] = it.requested_qty;

    return [
      {
        shipment_number: 1,
        vehicle_label: "Shipment #1",
        vehicle_number: "",
        vehicle_type: "Mini Truck",
        capacity_tons: "",
        vehicle_photo_drive_id: "",
        external_tracking_provider: "",
        external_tracking_url: "",
        driver_mode: drivers.length > 0 ? "existing" : "new",
        driver_id: "",
        driver_name: "",
        driver_phone: "",
        driver_email: "",
        driver_dl_no: "",
        driver_dl_expiry: "",
        driver_dl_photo_drive_id: "",
        allocations: fullAlloc,
      },
    ];
  }, [existingTrips, items, drivers.length]);

  const [shipments, setShipments] = useState<ShipmentDraftState[]>(initialShipments);

  const allocationTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const it of items) totals.set(it.id, 0);
    for (const sh of shipments) {
      for (const it of items) {
        totals.set(it.id, (totals.get(it.id) ?? 0) + (sh.allocations[it.id] ?? 0));
      }
    }
    return totals;
  }, [items, shipments]);

  const allBalanced = items.every(
    (it) => (allocationTotals.get(it.id) ?? 0) === it.requested_qty
  );

  const updateShipment = (idx: number, patch: Partial<ShipmentDraftState>) => {
    setShipments((prev) =>
      prev.map((sh, i) => (i === idx ? { ...sh, ...patch } : sh))
    );
  };

  const addShipment = () => {
    setShipments((prev) => {
      const nextNum = prev.length + 1;
      const zeroAlloc: Record<string, number> = {};
      for (const it of items) {
        const used = prev.reduce((sum, s) => sum + (s.allocations[it.id] ?? 0), 0);
        zeroAlloc[it.id] = Math.max(0, it.requested_qty - used);
      }
      return [
        ...prev,
        {
          shipment_number: nextNum,
          vehicle_label: `Shipment #${nextNum}`,
          vehicle_number: "",
          vehicle_type: "Mini Truck",
          capacity_tons: "",
          vehicle_photo_drive_id: "",
          external_tracking_provider: "",
          external_tracking_url: "",
          driver_mode: drivers.length > 0 ? "existing" : "new",
          driver_id: "",
          driver_name: "",
          driver_phone: "",
          driver_email: "",
          driver_dl_no: "",
          driver_dl_expiry: "",
          driver_dl_photo_drive_id: "",
          allocations: zeroAlloc,
        },
      ];
    });
  };

  const removeShipment = (idx: number) => {
    setShipments((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((_, i) => i !== idx);
      return filtered.map((sh, i) => ({
        ...sh,
        shipment_number: i + 1,
        vehicle_label:
          sh.vehicle_label === `Shipment #${sh.shipment_number}`
            ? `Shipment #${i + 1}`
            : sh.vehicle_label,
      }));
    });
  };

  const copyFromShipmentOne = (idx: number) => {
    const first = shipments[0];
    if (!first || idx === 0) return;
    updateShipment(idx, {
      vehicle_number: first.vehicle_number,
      vehicle_type: first.vehicle_type,
      capacity_tons: first.capacity_tons,
      vehicle_photo_drive_id: first.vehicle_photo_drive_id,
      external_tracking_provider: first.external_tracking_provider,
      external_tracking_url: first.external_tracking_url,
      driver_mode: first.driver_mode,
      driver_id: first.driver_id,
      driver_name: first.driver_name,
      driver_phone: first.driver_phone,
      driver_email: first.driver_email,
      driver_dl_no: first.driver_dl_no,
      driver_dl_expiry: first.driver_dl_expiry,
      driver_dl_photo_drive_id: first.driver_dl_photo_drive_id,
    });
    toast.success("Copied Vehicle & Driver details from Shipment #1");
  };

  const fillRemainingIntoShipment = (idx: number) => {
    setShipments((prev) =>
      prev.map((sh, i) => {
        if (i !== idx) return sh;
        const nextAlloc = { ...sh.allocations };
        for (const it of items) {
          const usedByOthers = prev.reduce(
            (sum, s, si) => (si === idx ? sum : sum + (s.allocations[it.id] ?? 0)),
            0
          );
          nextAlloc[it.id] = Math.max(0, it.requested_qty - usedByOthers);
        }
        return { ...sh, allocations: nextAlloc };
      })
    );
  };

  const handleUploadDriveFile = async (
    file: File,
    kind: "vehicle_photo" | "driver_photo",
    idx: number
  ) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("File exceeds 10 MB limit");
      return;
    }
    const key = `${idx}-${kind}`;
    setUploadingKey(key);
    try {
      const asset = await mediaService.saveBlob(file, {
        kind,
        fileName: file.name,
        mimeType: file.type,
      });
      if (kind === "vehicle_photo") {
        updateShipment(idx, { vehicle_photo_drive_id: asset.id });
        toast.success("Vehicle plate photo uploaded");
      } else {
        updateShipment(idx, { driver_dl_photo_drive_id: asset.id });
        toast.success("Driver licence photo uploaded");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSaveShipments = async () => {
    if (!allBalanced) {
      toast.error("Allocate 100% of every product's requested quantity across your shipments.");
      return;
    }

    for (const sh of shipments) {
      if (sh.vehicle_number.trim().length < 4) {
        toast.error(`Enter a valid Vehicle Registration Number for Shipment #${sh.shipment_number}`);
        return;
      }
      if (sh.driver_mode === "existing" && !sh.driver_id) {
        toast.error(`Select an existing Driver or switch to New Driver on Shipment #${sh.shipment_number}`);
        return;
      }
      if (sh.driver_mode === "new" && sh.driver_name.trim().length < 2) {
        toast.error(`Enter Driver Name on Shipment #${sh.shipment_number}`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/trader/consignments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_shipments",
          consignment_id: consignmentId,
          shipments: shipments.map((sh) => ({
            id: sh.id || null,
            shipment_number: sh.shipment_number,
            vehicle_label: sh.vehicle_label.trim() || `Shipment #${sh.shipment_number}`,
            vehicle_number: sh.vehicle_number.trim().toUpperCase(),
            vehicle_type: sh.vehicle_type,
            capacity_tons: sh.capacity_tons ? Number(sh.capacity_tons) : null,
            vehicle_photo_drive_id: sh.vehicle_photo_drive_id || null,
            external_tracking_provider: sh.external_tracking_provider.trim() || null,
            external_tracking_url: sh.external_tracking_url.trim() || null,
            driver_id: sh.driver_mode === "existing" ? sh.driver_id : null,
            driver_name: sh.driver_mode === "new" ? sh.driver_name.trim() : null,
            driver_phone: sh.driver_mode === "new" ? sh.driver_phone.trim() || null : null,
            driver_email: sh.driver_mode === "new" ? sh.driver_email.trim() || null : null,
            driver_dl_no: sh.driver_dl_no.trim() || null,
            driver_dl_expiry: sh.driver_dl_expiry || null,
            driver_dl_photo_drive_id: sh.driver_dl_photo_drive_id || null,
            allocations: items.map((it) => ({
              consignment_item_id: it.id,
              allocated_qty: Math.max(0, Number(sh.allocations[it.id] ?? 0)),
            })),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save shipments");
      toast.success(`Saved ${shipments.length} shipment(s) and updated loading tasks`);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save shipments");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-lg font-bold text-zinc-950">
            Shipments, Item Split, Vehicle &amp; Driver Setup
          </h3>
          <p className="text-xs text-zinc-500">
            Send everything in 1 shipment or split any product quantities across multiple vehicles / return rounds.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={addShipment}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
        >
          Add Shipment / Split Consignment
        </Button>
      </div>

      {/* Live Allocation Pool Summary */}
      <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-700">
            Consignment Allocation Balance
          </span>
          {allBalanced ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> 100% Allocated
            </span>
          ) : (
            <span className="text-xs font-semibold text-amber-700">
              Allocate 100% of every product below
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => {
            const alloc = allocationTotals.get(it.id) ?? 0;
            const rem = it.requested_qty - alloc;
            const isExact = rem === 0;
            return (
              <div
                key={it.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  isExact
                    ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                <div className="font-semibold truncate">{it.item_name}</div>
                <div className="mt-0.5 flex justify-between text-[11px]">
                  <span>
                    Allocated: {alloc} / {it.requested_qty} {it.unit}
                  </span>
                  <span className="font-bold">
                    {rem === 0 ? "Balanced" : rem > 0 ? `${rem} left` : `${Math.abs(rem)} over`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shipment Cards */}
      <div className="space-y-4">
        {shipments.map((sh, idx) => (
          <div
            key={sh.id || `new-${idx}`}
            className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
                  #{sh.shipment_number}
                </span>
                <input
                  value={sh.vehicle_label}
                  onChange={(e) => updateShipment(idx, { vehicle_label: e.target.value })}
                  placeholder={`Shipment #${sh.shipment_number}`}
                  className="rounded-lg border border-zinc-300 px-2.5 py-1 text-sm font-bold text-zinc-900"
                />
              </div>
              <div className="flex items-center gap-2">
                {idx > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => copyFromShipmentOne(idx)}
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                  >
                    Reuse Shipment #1 Truck &amp; Driver
                  </Button>
                )}
                {shipments.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => removeShipment(idx)}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>

            {/* Item Quantities for This Shipment */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Items in this Shipment
                </p>
                {shipments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => fillRemainingIntoShipment(idx)}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Auto-fill remaining quantities
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((it) => (
                  <label
                    key={it.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-xs space-y-1"
                  >
                    <div className="font-semibold text-zinc-800 truncate">{it.item_name}</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={it.requested_qty}
                        value={sh.allocations[it.id] ?? 0}
                        onChange={(e) => {
                          const qty = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          updateShipment(idx, {
                            allocations: { ...sh.allocations, [it.id]: qty },
                          });
                        }}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-sm font-semibold"
                      />
                      <span className="text-zinc-500 shrink-0">
                        / {it.requested_qty} {it.unit}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Vehicle & Driver Details Side-by-Side */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Vehicle Section */}
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700">
                  <Truck className="h-3.5 w-3.5 text-emerald-600" />
                  Vehicle Details
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">
                      Registration Plate *
                    </label>
                    <input
                      value={sh.vehicle_number}
                      onChange={(e) =>
                        updateShipment(idx, {
                          vehicle_number: normalizeVehiclePlate(e.target.value),
                        })
                      }
                      placeholder="UP70AB1234"
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">Vehicle Type *</label>
                    <select
                      value={sh.vehicle_type}
                      onChange={(e) =>
                        updateShipment(idx, { vehicle_type: e.target.value as VehicleType })
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {VEHICLE_TYPES.map((vt) => (
                        <option key={vt} value={vt}>
                          {vt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">
                      Load Capacity (Tons)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={sh.capacity_tons}
                      onChange={(e) => updateShipment(idx, { capacity_tons: e.target.value })}
                      placeholder="e.g. 5"
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">
                      Vehicle Plate Photo
                    </label>
                    <label className="mt-1 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingKey === `${idx}-vehicle_photo`
                        ? "Uploading..."
                        : sh.vehicle_photo_drive_id
                        ? "Uploaded ✓ (Replace)"
                        : "Upload Plate Photo"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadDriveFile(f, "vehicle_photo", idx);
                        }}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">
                      Tracking Provider (Optional)
                    </label>
                    <input
                      value={sh.external_tracking_provider}
                      onChange={(e) =>
                        updateShipment(idx, { external_tracking_provider: e.target.value })
                      }
                      placeholder="e.g. Fleetx / Porter"
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">
                      External Tracking URL (https://)
                    </label>
                    <input
                      value={sh.external_tracking_url}
                      onChange={(e) =>
                        updateShipment(idx, { external_tracking_url: e.target.value })
                      }
                      placeholder="https://track.provider.com/..."
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Driver Section */}
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700">
                    <User className="h-3.5 w-3.5 text-sky-600" />
                    Driver Assignment
                  </div>
                  <div className="inline-flex rounded-lg border border-zinc-300 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => updateShipment(idx, { driver_mode: "existing" })}
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        sh.driver_mode === "existing"
                          ? "bg-zinc-900 text-white"
                          : "text-zinc-600"
                      }`}
                    >
                      Existing Driver
                    </button>
                    <button
                      type="button"
                      onClick={() => updateShipment(idx, { driver_mode: "new", driver_id: "" })}
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        sh.driver_mode === "new" ? "bg-zinc-900 text-white" : "text-zinc-600"
                      }`}
                    >
                      + New Driver
                    </button>
                  </div>
                </div>

                {sh.driver_mode === "existing" ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-zinc-600">
                        Select Driver *
                      </label>
                      <select
                        value={sh.driver_id}
                        onChange={(e) => {
                          const picked = drivers.find((d) => d.user_id === e.target.value);
                          updateShipment(idx, {
                            driver_id: e.target.value,
                            vehicle_number:
                              sh.vehicle_number || picked?.vehicle_number || "",
                          });
                        }}
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Choose driver...</option>
                        {drivers.map((d) => (
                          <option key={d.user_id} value={d.user_id}>
                            {d.profiles?.full_name || d.profiles?.email}
                            {d.profiles?.phone ? ` (${d.profiles.phone})` : ""}
                            {d.vehicle_number ? ` · ${d.vehicle_number}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="text-[11px] font-semibold text-zinc-600">
                        Driver Full Name *
                      </label>
                      <input
                        value={sh.driver_name}
                        onChange={(e) => updateShipment(idx, { driver_name: e.target.value })}
                        placeholder="e.g. Ramesh Yadav"
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-zinc-600">
                        Phone Number *
                      </label>
                      <input
                        value={sh.driver_phone}
                        onChange={(e) => updateShipment(idx, { driver_phone: e.target.value })}
                        placeholder="10-digit mobile"
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-semibold text-zinc-600">
                        Email (Optional — auto-generated if empty)
                      </label>
                      <input
                        type="email"
                        value={sh.driver_email}
                        onChange={(e) => updateShipment(idx, { driver_email: e.target.value })}
                        placeholder="driver@fleet.com"
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 pt-1">
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">DL Number</label>
                    <input
                      value={sh.driver_dl_no}
                      onChange={(e) =>
                        updateShipment(idx, { driver_dl_no: e.target.value.toUpperCase() })
                      }
                      placeholder="UP70 20200012345"
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">DL Expiry</label>
                    <input
                      type="date"
                      value={sh.driver_dl_expiry}
                      onChange={(e) => updateShipment(idx, { driver_dl_expiry: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600">DL Photo</label>
                    <label className="mt-1 flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-300 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50">
                      <Upload className="h-3 w-3" />
                      {uploadingKey === `${idx}-driver_photo`
                        ? "..."
                        : sh.driver_dl_photo_drive_id
                        ? "Saved ✓"
                        : "Upload DL"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadDriveFile(f, "driver_photo", idx);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Route (Origin -> Checkpoints -> Destination) */}
                <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-700">
                      Route (Origin → Checkpoints → Destination)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateShipment(idx, {
                          route_checkpoints: [
                            ...(sh.route_checkpoints ?? []),
                            { name: "", lat: "", lng: "" },
                          ],
                        })
                      }
                      className="text-[11px] font-semibold text-amber-700 hover:underline"
                    >
                      + Add Checkpoint
                    </button>
                  </div>

                  {/* Origin */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      placeholder="Origin name"
                      value={sh.origin_name ?? ""}
                      onChange={(e) => updateShipment(idx, { origin_name: e.target.value })}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      placeholder="Origin lat"
                      value={sh.origin_lat ?? ""}
                      onChange={(e) => updateShipment(idx, { origin_lat: e.target.value })}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      placeholder="Origin lng"
                      value={sh.origin_lng ?? ""}
                      onChange={(e) => updateShipment(idx, { origin_lng: e.target.value })}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!navigator.geolocation) {
                          toast.error("Geolocation not supported");
                          return;
                        }
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            updateShipment(idx, {
                              origin_name: sh.origin_name || "Current Location",
                              origin_lat: pos.coords.latitude.toFixed(6),
                              origin_lng: pos.coords.longitude.toFixed(6),
                            });
                            toast.success("Origin set to current location");
                          },
                          (err) => toast.error(`Location error: ${err.message}`),
                          { enableHighAccuracy: true, timeout: 10000 }
                        );
                      }}
                      className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2 py-1.5 text-[11px] font-semibold text-amber-800"
                    >
                      Use My Location
                    </button>
                  </div>

                  {/* Checkpoints */}
                  {(sh.route_checkpoints ?? []).map((cp, cpIdx) => (
                    <div key={cpIdx} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input
                        placeholder={`Checkpoint #${cpIdx + 1} name`}
                        value={cp.name}
                        onChange={(e) => {
                          const next = [...(sh.route_checkpoints ?? [])];
                          next[cpIdx] = { ...cp, name: e.target.value };
                          updateShipment(idx, { route_checkpoints: next });
                        }}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Lat"
                        value={cp.lat}
                        onChange={(e) => {
                          const next = [...(sh.route_checkpoints ?? [])];
                          next[cpIdx] = { ...cp, lat: e.target.value };
                          updateShipment(idx, { route_checkpoints: next });
                        }}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <input
                        placeholder="Lng"
                        value={cp.lng}
                        onChange={(e) => {
                          const next = [...(sh.route_checkpoints ?? [])];
                          next[cpIdx] = { ...cp, lng: e.target.value };
                          updateShipment(idx, { route_checkpoints: next });
                        }}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = (sh.route_checkpoints ?? []).filter((_, i) => i !== cpIdx);
                          updateShipment(idx, { route_checkpoints: next });
                        }}
                        className="rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2 py-1.5 text-[11px] font-semibold text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                  ))}

                  {/* Destination */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      placeholder="Destination name"
                      value={sh.dest_name ?? ""}
                      onChange={(e) => updateShipment(idx, { dest_name: e.target.value })}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      placeholder="Dest lat"
                      value={sh.dest_lat ?? ""}
                      onChange={(e) => updateShipment(idx, { dest_lat: e.target.value })}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      placeholder="Dest lng"
                      value={sh.dest_lng ?? ""}
                      onChange={(e) => updateShipment(idx, { dest_lng: e.target.value })}
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!navigator.geolocation) {
                          toast.error("Geolocation not supported");
                          return;
                        }
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            updateShipment(idx, {
                              dest_name: sh.dest_name || "Current Location",
                              dest_lat: pos.coords.latitude.toFixed(6),
                              dest_lng: pos.coords.longitude.toFixed(6),
                            });
                            toast.success("Destination set to current location");
                          },
                          (err) => toast.error(`Location error: ${err.message}`),
                          { enableHighAccuracy: true, timeout: 10000 }
                        );
                      }}
                      className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2 py-1.5 text-[11px] font-semibold text-amber-800"
                    >
                      Use My Location
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Close
          </Button>
        ) : (
          <div />
        )}
        <Button
          type="button"
          isLoading={saving}
          loadingText="Saving Shipments..."
          disabled={!allBalanced || saving}
          onClick={() => void handleSaveShipments()}
          leftIcon={<Save className="h-4 w-4" />}
        >
          Save Shipments &amp; Proceed to Loading
        </Button>
      </div>
    </div>
  );
}
