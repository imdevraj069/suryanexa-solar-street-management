"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, MapPin, Package } from "lucide-react";
import type {
  Consignment,
  Discrepancy,
  Trip,
  WarrantyHandover,
} from "@/types";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { PortalBreadcrumbs } from "@/components/shell/PortalBreadcrumbs";
import { formatDateTime } from "@/lib/formatters";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

export default function VendorConsignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";

  const [loading, setLoading] = useState(true);
  const [consignment, setConsignment] = useState<Consignment | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [discrepancies, setDiscrepancies] = useState<Discrepancy[]>([]);
  const [warranties, setWarranties] = useState<WarrantyHandover[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await vendorPortalService.getConsignmentDetail(id);
      setConsignment(detail.consignment);
      setTrip(detail.trip);
      setDiscrepancies(detail.discrepancies);
      setWarranties(detail.warranties);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load consignment.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const tid = setTimeout(() => void load(), 0);
    return () => clearTimeout(tid);
  }, [load]);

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
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-zinc-700">
          Consignment not found.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <PortalBreadcrumbs
          rootLabel="Vendor"
          rootHref="/vendor/dashboard"
          items={[
            { label: "Consignments", href: "/vendor/consignments" },
            { label: consignment.id },
          ]}
        />
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-extrabold text-zinc-950">
            {consignment.id}
          </h1>
          <Badge variant="amber">{consignment.status.replaceAll("_", " ")}</Badge>
          {consignment.poId && (
            <Link
              href={`/vendor/purchase-orders/${consignment.poId}`}
              className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800 hover:bg-emerald-200"
            >
              PO: {consignment.poId}
            </Link>
          )}
        </div>
        <p className="text-sm text-zinc-600">
          Vehicle {consignment.vehicle?.registrationNumber || "—"} · Driver{" "}
          {consignment.driver?.name || "—"}
        </p>
      </div>

      {consignment.resubmissionReason && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Resubmission requested</p>
            <p className="mt-0.5">{consignment.resubmissionReason}</p>
          </div>
        </div>
      )}

      {trip && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold text-zinc-950">
            <MapPin className="h-4 w-4 text-emerald-600" />
            Transit Summary (Read-Only)
          </h2>
          <p className="text-sm text-zinc-700">
            Status: <strong>{trip.health}</strong> · Destination:{" "}
            {trip.destinationSiteName} · ETA:{" "}
            {formatDateTime(trip.etaIso)}
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-zinc-950">
          <Package className="h-4 w-4 text-emerald-600" />
          Dispatched Items
        </h2>
        <div className="space-y-2">
          {consignment.items.map((item) => (
            <div
              key={item.productId}
              className="flex items-center justify-between rounded-xl bg-zinc-50 px-3.5 py-2.5 text-xs"
            >
              <div>
                <p className="font-bold text-zinc-900">{item.productName}</p>
                <p className="text-zinc-500">
                  {item.brand} · {item.modelSpec}
                </p>
              </div>
              <span className="font-bold text-zinc-900">
                {item.loadedQuantity ?? item.plannedQuantity} {item.unit}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-zinc-950">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Status Timeline
        </h2>
        <div className="space-y-3">
          {consignment.timeline.map((ev, idx) => (
            <div
              key={idx}
              className="flex items-start justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50 px-3.5 py-2.5 text-xs"
            >
              <div>
                <p className="font-bold text-zinc-900">
                  {ev.status.replaceAll("_", " ")}
                </p>
                <p className="text-zinc-600">
                  {ev.note || `Updated by ${ev.actor}`}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-zinc-500">
                {formatDateTime(ev.timestamp)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {(discrepancies.length > 0 || warranties.length > 0) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {discrepancies.map((d) => (
            <Link
              key={d.id}
              href={`/vendor/discrepancies/${d.id}`}
              className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 text-xs hover:border-rose-300"
            >
              <p className="font-bold text-rose-900">Discrepancy · {d.id}</p>
              <p className="mt-1 text-rose-700">
                {d.type} ({d.severity}) — Tap to respond
              </p>
            </Link>
          ))}
          {warranties.map((w) => (
            <Link
              key={w.id}
              href="/vendor/documents"
              className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-xs hover:border-amber-300"
            >
              <p className="font-bold text-amber-900">
                Warranty Docs · {w.productName}
              </p>
              <p className="mt-1 text-amber-700">
                Status: {w.status} — Manage documents →
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
