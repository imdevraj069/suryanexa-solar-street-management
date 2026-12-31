"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ClipboardList, Search } from "lucide-react";
import type { PurchaseOrder, PurchaseOrderStatus } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";
import { formatDateTime } from "@/lib/formatters";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";
import { computePoTatHealth, PO_STATUS_META } from "@/services/shared/poCore";

function badgeTone(variant: string): "green" | "amber" | "red" | "zinc" {
  if (variant === "green" || variant === "emerald") return "green";
  if (variant === "amber") return "amber";
  if (variant === "red") return "red";
  return "zinc";
}

export default function VendorPurchaseOrdersPage() {
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PurchaseOrderStatus | "ALL">("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vendorPortalService.listPurchaseOrders({
        search,
        status: statusFilter,
      });
      setPos(res.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load POs.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const id = setTimeout(() => void load(), 200);
    return () => clearTimeout(id);
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          Purchase Orders
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Review issued orders, sign supply agreements, log production updates, and dispatch.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO number, project, or product..."
            className="h-10 w-full rounded-full border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter PO status"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as PurchaseOrderStatus | "ALL")}
            options={[
              { value: "ALL", label: "All Statuses" },
              ...Object.entries(PO_STATUS_META).map(([value, meta]) => ({
                value,
                label: meta.label,
              })),
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : pos.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            No purchase orders match your filter
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pos.map((po) => {
            const meta = PO_STATUS_META[po.status];
            const tat = computePoTatHealth(po, 1797772800000);
            return (
              <Link
                key={po.id}
                href={`/vendor/purchase-orders/${po.id}`}
                className="block rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm transition-all hover:border-emerald-300 hover:shadow-md active:scale-[0.995]"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-extrabold text-zinc-950">
                        {po.id}
                      </span>
                      <Badge variant={badgeTone(meta.variant)}>{meta.label}</Badge>
                      {tat.health === "DELAYED" && (
                        <Badge variant="red">Overdue</Badge>
                      )}
                      {tat.health === "AT_RISK" && (
                        <Badge variant="amber">Due Soon</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-800">
                      {po.projectName}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {po.lines.length} line item(s) · Due {formatDateTime(po.requiredByDate)}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="font-display text-lg font-extrabold text-zinc-950">
                      ₹{po.totalInr.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Open details →
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
