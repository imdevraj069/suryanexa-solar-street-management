"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  ArrowRight,
  Clock,
  Lock,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import type { Discrepancy, DiscrepancyStatus, DiscrepancyType } from "@/types";
import { formatElapsedAge } from "@/lib/formatters";
import { useNow } from "@/hooks/useNow";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { discrepancyService } from "@/services/management/discrepancyService";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

export default function DiscrepanciesPage() {
  const nowMs = useNow(30000);
  const [list, setList] = useState<Discrepancy[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [typeFilter, setTypeFilter] = useState<"ALL" | DiscrepancyType>("ALL");
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | Discrepancy["severity"]
  >("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | DiscrepancyStatus>(
    "ALL"
  );

  const loadList = useCallback(async () => {
    try {
      const items = await discrepancyService.list({
        type: typeFilter,
        severity: severityFilter,
        status: statusFilter,
      });
      setList(items);
    } catch {
      toast.error("Failed to fetch discrepancies");
    } finally {
      setLoading(false);
    }
  }, [typeFilter, severityFilter, statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadList();
    }, 0);
    const onSync = () => void loadList();
    window.addEventListener("suryanexa:alerts-updated", onSync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("suryanexa:alerts-updated", onSync);
    };
  }, [loadList]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.id.toLowerCase().includes(q) ||
        d.consignmentId.toLowerCase().includes(q) ||
        d.vendorName.toLowerCase().includes(q) ||
        d.siteName.toLowerCase().includes(q)
    );
  }, [list, debouncedSearch]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <ManagementBreadcrumbs items={[{ label: "Discrepancies" }]} />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Discrepancies
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            Payment milestones remain locked until open shortage, damage, or
            wrong-item discrepancies are resolved.
          </p>
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Resolution thread actions and claims settlement" />

      {/* Search & Dropdown Filter Pills (direct on canvas) */}
      <SearchSortBar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search Discrepancy ID, Consignment, Vendor, or Site..."
      >
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <Select
            aria-label="Claim Type"
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as typeof typeFilter)}
            containerClassName="w-full sm:w-40"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[11rem]"
            options={[
              { value: "ALL", label: "All Types" },
              { value: "SHORTAGE", label: "Shortage" },
              { value: "DAMAGE", label: "Damage" },
              { value: "WRONG_ITEM", label: "Wrong Item" },
            ]}
          />
          <Select
            aria-label="Severity"
            value={severityFilter}
            onChange={(v) => setSeverityFilter(v as typeof severityFilter)}
            containerClassName="w-full sm:w-40"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[11rem]"
            options={[
              { value: "ALL", label: "All Severities" },
              { value: "CRITICAL", label: "Critical" },
              { value: "HIGH", label: "High" },
              { value: "MEDIUM", label: "Medium" },
            ]}
          />
          <Select
            aria-label="Status"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as typeof statusFilter)}
            containerClassName="w-full sm:w-52"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[15rem]"
            options={[
              { value: "ALL", label: "All Statuses" },
              { value: "OPEN", label: "Open" },
              {
                value: "VENDOR_EXPLANATION_REQUESTED",
                label: "Vendor Explanation Requested",
              },
              { value: "RESOLVED", label: "Resolved" },
            ]}
          />
        </div>
      </SearchSortBar>

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-10 text-center">
          <AlertOctagon className="mx-auto h-9 w-9 text-emerald-600" />
          <p className="mt-2 font-display text-base font-bold text-zinc-950">
            No discrepancies found
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            Adjust filters or wait for unloading reconciliation events.
          </p>
        </div>
      ) : (
        <div className="stagger-rows space-y-3">
          {filtered.map((d) => {
            const isResolved = d.status === "RESOLVED";
            return (
              <article
                key={d.id}
                className="rounded-2xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs transition-all hover:border-zinc-300"
              >
                <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm sm:text-base font-extrabold text-zinc-950">
                        {d.id}
                      </span>
                      <Badge variant={d.severity === "CRITICAL" ? "red" : "amber"}>
                        {d.type} · {d.severity}
                      </Badge>
                      <Badge variant={isResolved ? "green" : "red"} dot>
                        {d.status.replace(/_/g, " ")}
                      </Badge>
                      {!isResolved && (
                        <Badge variant="zinc" className="text-[11px]">
                          <Lock className="h-3 w-3" /> Payment Held
                        </Badge>
                      )}
                    </div>

                    <p className="font-display text-sm font-bold text-zinc-900">
                      {d.vendorName} · Consignment {d.consignmentId}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-xs text-zinc-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                        {d.siteName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="h-3.5 w-3.5 text-zinc-400" />
                        Opened {nowMs ? formatElapsedAge(d.createdAt, nowMs) : "—"}
                      </span>
                      <span>
                        {d.affectedItems.length} affected item(s) ·{" "}
                        {d.thread.length} thread note(s)
                      </span>
                    </div>
                  </div>

                  <Link href={`/management/discrepancies/${d.id}`}>
                    <Button
                      type="button"
                      size="sm"
                      variant={isResolved ? "outline" : "secondary"}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      {isResolved ? "View Case" : "Resolve Case"}
                    </Button>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
