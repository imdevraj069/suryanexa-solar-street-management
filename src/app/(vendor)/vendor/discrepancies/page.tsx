"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import type { Discrepancy } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { formatDateTime } from "@/lib/formatters";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

export default function VendorDiscrepanciesPage() {
  const [items, setItems] = useState<Discrepancy[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await vendorPortalService.listDiscrepancies();
      setItems(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load discrepancies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          Discrepancies
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Review reported shortages or damages on your deliveries and submit explanations. Only Surya Sangam can mark discrepancies resolved.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-emerald-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            No open discrepancies
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            All of your verified deliveries matched dispatched quantities.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((d) => (
            <Link
              key={d.id}
              href={`/vendor/discrepancies/${d.id}`}
              className="block rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm hover:border-rose-300 hover:shadow-md transition-all"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-extrabold text-zinc-950">
                      {d.id}
                    </span>
                    <Badge variant={d.status === "RESOLVED" ? "green" : "red"}>
                      {d.status.replaceAll("_", " ")}
                    </Badge>
                    <Badge variant={d.severity === "HIGH" || d.severity === "CRITICAL" ? "red" : "amber"}>
                      {d.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    Consignment {d.consignmentId} · {d.type} · {d.siteName} ·{" "}
                    {formatDateTime(d.createdAt)}
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-700">
                  Respond →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
