"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitFork,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import type { ConsignmentItem, ConsignmentShipment } from "@/types";
import {
  buildAutoSplitShipments,
  createShipmentId,
  getShipmentAllocationSummary,
  getShipmentTotalUnits,
  isShipmentSubmitted,
} from "@/lib/shipments";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";

interface ShipmentSplitterProps {
  items: ConsignmentItem[];
  isSplitShipment: boolean;
  shipments: ConsignmentShipment[];
  onToggleSplit: (split: boolean) => void;
  onChangeShipments: (next: ConsignmentShipment[]) => void;
}

export function ShipmentSplitter({
  items,
  isSplitShipment,
  shipments,
  onToggleSplit,
  onChangeShipments,
}: ShipmentSplitterProps) {
  if (items.length === 0) return null;

  const allocation = isSplitShipment
    ? getShipmentAllocationSummary(items, shipments)
    : null;
  const hasSubmittedShipment = shipments.some(isShipmentSubmitted);

  const handleEnableSplit = () => {
    onToggleSplit(true);
  };

  const handleDisableSplit = () => {
    onToggleSplit(false);
  };

  const handleAutoSplit = () => {
    const count = Math.max(2, shipments.length || 2);
    const next = buildAutoSplitShipments(items, count, shipments);
    onChangeShipments(next);
  };

  const handleAddShipment = () => {
    if (shipments.length >= 10) return;
    const now = new Date().toISOString();
    const newId = createShipmentId(shipments);
    const nextShipment: ConsignmentShipment = {
      id: newId,
      label: `Shipment ${shipments.length + 1}`,
      items: [],
      status: "DRAFT",
      createdAt: now,
      updatedAt: now,
    };
    onChangeShipments([...shipments, nextShipment]);
  };

  const handleRemoveShipment = (shipmentId: string) => {
    if (shipments.length <= 2) return;
    const remaining = shipments
      .filter((s) => s.id !== shipmentId)
      .map((s) => ({
        ...s,
        sameEwayBillAs:
          s.sameEwayBillAs === shipmentId ? undefined : s.sameEwayBillAs,
        sameDriverAs:
          s.sameDriverAs === shipmentId ? undefined : s.sameDriverAs,
        sameVehicleAs:
          s.sameVehicleAs === shipmentId ? undefined : s.sameVehicleAs,
      }));
    onChangeShipments(remaining);
  };

  const handleRenameShipment = (shipmentId: string, label: string) => {
    onChangeShipments(
      shipments.map((s) =>
        s.id === shipmentId
          ? { ...s, label, updatedAt: new Date().toISOString() }
          : s
      )
    );
  };

  const handleSetShipmentProductQty = (
    shipmentId: string,
    masterItem: ConsignmentItem,
    nextQtyRaw: number
  ) => {
    const nextQty = Math.max(0, Math.min(100000, Math.floor(nextQtyRaw || 0)));
    onChangeShipments(
      shipments.map((shp) => {
        if (shp.id !== shipmentId) return shp;
        const exists = shp.items.some(
          (i) => i.productId === masterItem.productId
        );
        let nextItems: ConsignmentItem[];
        if (nextQty <= 0) {
          nextItems = shp.items.filter(
            (i) => i.productId !== masterItem.productId
          );
        } else if (exists) {
          nextItems = shp.items.map((i) =>
            i.productId === masterItem.productId
              ? {
                  ...i,
                  plannedQuantity: nextQty,
                  loadedQuantity: undefined,
                }
              : i
          );
        } else {
          nextItems = [
            ...shp.items,
            {
              ...masterItem,
              plannedQuantity: nextQty,
              loadedQuantity: undefined,
              mismatchRemark: undefined,
              serialNumbers: [],
            },
          ];
        }
        return {
          ...shp,
          items: nextItems,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const handleFillRemaining = (shipmentId: string) => {
    const currentAllocation = getShipmentAllocationSummary(items, shipments);
    onChangeShipments(
      shipments.map((shp) => {
        if (shp.id !== shipmentId) return shp;
        const updatedMap = new Map(shp.items.map((i) => [i.productId, i]));

        for (const master of items) {
          const status = currentAllocation.byProduct.find(
            (p) => p.productId === master.productId
          );
          if (!status || status.remainingQuantity <= 0) continue;
          const existing = updatedMap.get(master.productId);
          const nextQty =
            (existing?.plannedQuantity || 0) + status.remainingQuantity;
          updatedMap.set(master.productId, {
            ...(existing || {
              ...master,
              serialNumbers: [],
              loadedQuantity: undefined,
              mismatchRemark: undefined,
            }),
            plannedQuantity: nextQty,
            loadedQuantity: undefined,
          });
        }

        return {
          ...shp,
          items: Array.from(updatedMap.values()).filter(
            (i) => i.plannedQuantity > 0
          ),
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const hasRemainingAnywhere = allocation?.byProduct.some(
    (p) => p.remainingQuantity > 0
  );

  return (
    <div className="space-y-4 border-t border-zinc-200/80 pt-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-zinc-950">
            <GitFork className="h-4 w-4 text-emerald-700" />
            <span>Shipment Dispatch Mode</span>
          </h3>
          <p className="mt-0.5 font-sans text-xs text-zinc-600">
            Send the whole consignment on one truck, or split it into multiple
            shipments using the same or different vehicles and drivers.
          </p>
        </div>

        {/* Toggle Pills */}
        <div className="inline-flex shrink-0 rounded-xl border border-zinc-200 bg-zinc-100/80 p-1">
          <button
            type="button"
            disabled={hasSubmittedShipment}
            onClick={handleDisableSplit}
            title={
              hasSubmittedShipment
                ? "Cannot switch back to single shipment after a shipment has been submitted"
                : undefined
            }
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-sans text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
              !isSplitShipment
                ? "bg-white text-zinc-950 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            )}
          >
            <Truck className="h-3.5 w-3.5" />
            Single Shipment
          </button>
          <button
            type="button"
            onClick={handleEnableSplit}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-sans text-xs font-semibold transition-all cursor-pointer",
              isSplitShipment
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            )}
          >
            <GitFork className="h-3.5 w-3.5" />
            Multiple Shipments
          </button>
        </div>
      </div>

      {isSplitShipment && allocation && (
        <div className="space-y-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="emerald" className="font-mono">
                {shipments.length} Shipments
              </Badge>
              {allocation.isValid ? (
                <Badge variant="green" dot>
                  All quantities allocated
                </Badge>
              ) : (
                <Badge variant="amber">
                  <AlertTriangle className="h-3 w-3" />
                  Finish allocating products
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={hasSubmittedShipment}
                onClick={handleAutoSplit}
                leftIcon={<Sparkles className="h-3.5 w-3.5 text-amber-600" />}
              >
                Auto-Split Evenly
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={shipments.length >= 10}
                onClick={handleAddShipment}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Add Shipment
              </Button>
            </div>
          </div>

          {/* Allocation Tracker Chips */}
          <div className="rounded-xl border border-[#e5e1d4] bg-white p-3 space-y-2">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Allocation Progress (Must match total consignment quantity)
            </p>
            <div className="flex flex-wrap gap-2">
              {allocation.byProduct.map((p) => (
                <div
                  key={p.productId}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-sans text-xs",
                    p.isExact
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : p.isOver
                      ? "border-rose-300 bg-rose-50 text-rose-900"
                      : "border-amber-300 bg-amber-50 text-amber-900"
                  )}
                >
                  {p.isExact ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="max-w-[140px] truncate font-medium">
                    {p.productName}
                  </span>
                  <span className="font-mono font-bold">
                    {p.allocatedQuantity}/{p.plannedQuantity} {p.unit}
                  </span>
                  {p.isOver && (
                    <span className="font-mono text-[10px] font-bold">
                      (+{Math.abs(p.remainingQuantity)} over)
                    </span>
                  )}
                  {!p.isExact && !p.isOver && (
                    <span className="font-mono text-[10px] font-bold">
                      ({p.remainingQuantity} left)
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Shipment Cards */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {shipments.map((shp, idx) => {
              const totalUnits = getShipmentTotalUnits(shp);
              const isEmpty = totalUnits <= 0;
              const isLocked = isShipmentSubmitted(shp);

              return (
                <div
                  key={shp.id}
                  className={cn(
                    "rounded-2xl border bg-white p-4 shadow-2xs space-y-3",
                    isLocked
                      ? "border-emerald-300 bg-emerald-50/30"
                      : isEmpty
                      ? "border-amber-300"
                      : "border-[#ece8dc]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-700 font-mono text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={shp.label}
                        onChange={(e) =>
                          handleRenameShipment(shp.id, e.target.value)
                        }
                        aria-label={`Shipment ${idx + 1} name`}
                        placeholder={`Shipment ${idx + 1}`}
                        className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-display text-sm font-bold text-zinc-950 hover:border-zinc-200 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:opacity-80"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isLocked && (
                        <Badge variant="green" className="text-[10px]">
                          Submitted
                        </Badge>
                      )}
                      <Badge
                        variant={isEmpty ? "amber" : "zinc"}
                        className="font-mono text-[11px]"
                      >
                        {totalUnits} units
                      </Badge>
                      {shipments.length > 2 && !isLocked && (
                        <button
                          type="button"
                          aria-label={`Remove ${shp.label}`}
                          onClick={() => handleRemoveShipment(shp.id)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-product qty inputs */}
                  <div className="space-y-2">
                    {items.map((master) => {
                      const existingLine = shp.items.find(
                        (si) => si.productId === master.productId
                      );
                      const qty = existingLine?.plannedQuantity || 0;
                      const pStatus = allocation.byProduct.find(
                        (p) => p.productId === master.productId
                      );
                      const maxAddable = Math.max(
                        0,
                        pStatus?.remainingQuantity || 0
                      );

                      return (
                        <div
                          key={master.productId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-[#FAF8F3] px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-sans text-xs font-semibold text-zinc-900">
                              {master.productName}
                            </p>
                            <p className="font-mono text-[10px] text-zinc-500">
                              Total: {master.plannedQuantity} {master.unit}
                              {maxAddable > 0
                                ? ` · ${maxAddable} unallocated`
                                : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5">
                              <button
                                type="button"
                                disabled={isLocked}
                                aria-label={`Decrease ${master.productName} in ${shp.label}`}
                                onClick={() =>
                                  handleSetShipmentProductQty(
                                    shp.id,
                                    master,
                                    qty - 1
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded text-zinc-600 hover:bg-zinc-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                disabled={isLocked}
                                max={master.plannedQuantity}
                                aria-label={`${master.productName} quantity in ${shp.label}`}
                                value={qty}
                                onChange={(e) =>
                                  handleSetShipmentProductQty(
                                    shp.id,
                                    master,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-12 bg-transparent text-center font-mono text-xs font-bold text-zinc-950 focus:outline-none disabled:opacity-60"
                              />
                              <button
                                type="button"
                                disabled={isLocked}
                                aria-label={`Increase ${master.productName} in ${shp.label}`}
                                onClick={() =>
                                  handleSetShipmentProductQty(
                                    shp.id,
                                    master,
                                    qty + 1
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded text-zinc-600 hover:bg-zinc-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <span className="font-mono text-[10px] font-semibold text-zinc-500 min-w-[2rem]">
                              {master.unit}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {hasRemainingAnywhere && !isLocked && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleFillRemaining(shp.id)}
                        className="font-sans text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                      >
                        + Fill remaining unallocated units
                      </button>
                    </div>
                  )}

                  {isEmpty && (
                    <p className="font-sans text-[11px] font-medium text-amber-800">
                      Assign at least 1 unit to {shp.label} or remove this
                      shipment.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <p className="font-sans text-[11px] text-zinc-600">
            In the next steps, you&apos;ll assign each shipment&apos;s E-Way
            Bill, Driver, Vehicle, and Loading Video — and you can choose to{" "}
            <strong className="text-zinc-900">reuse the same</strong> or assign
            a <strong className="text-zinc-900">different</strong> driver,
            vehicle, or E-Way Bill for each shipment.
          </p>
        </div>
      )}
    </div>
  );
}
