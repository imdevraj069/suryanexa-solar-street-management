"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PackageCheck, Plus, Search } from "lucide-react";
import type { Consignment } from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { formatDateTime } from "@/lib/formatters";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

function statusTone(status: string): "green" | "amber" | "red" | "zinc" {
  if (
    ["DISPATCH_APPROVED", "DELIVERY_VERIFIED", "COMPLETED", "DELIVERED"].includes(
      status
    )
  ) {
    return "green";
  }
  if (["REJECTED", "DISCREPANCY_RAISED"].includes(status)) return "red";
  if (
    ["LOADED_PENDING_VERIFICATION", "RESUBMISSION_REQUESTED", "IN_TRANSIT"].includes(
      status
    )
  ) {
    return "amber";
  }
  return "zinc";
}

export default function VendorConsignmentsPage() {
  const [items, setItems] = useState<Consignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vendorPortalService.listConsignments({ search });
      setItems(res.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load consignments.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const id = setTimeout(() => void load(), 200);
    return () => clearTimeout(id);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            My Consignments
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Track verification status, transit progress, and delivery outcomes for your dispatches.
          </p>
        </div>
        <Link href="/vendor/dispatch/new">
          <Button type="button" leftIcon={<Plus className="h-4 w-4" />}>
            New Dispatch
          </Button>
        </Link>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search consignment ID, PO, or vehicle..."
          className="h-10 w-full rounded-full border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
          <PackageCheck className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            No consignments dispatched yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Dispatch against an approved Purchase Order to submit your first shipment.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Link
              key={c.id}
              href={`/vendor/consignments/${c.id}`}
              className="block rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm hover:border-emerald-300 hover:shadow-md transition-all"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-extrabold text-zinc-950">
                      {c.id}
                    </span>
                    <Badge variant={statusTone(c.status)}>
                      {c.status.replaceAll("_", " ")}
                    </Badge>
                    {c.poId && (
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700">
                        {c.poId}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    {c.items.length} product(s) · Vehicle{" "}
                    {c.vehicle?.registrationNumber || "—"} · Updated{" "}
                    {formatDateTime(c.updatedAt)}
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-700">
                  View timeline →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
