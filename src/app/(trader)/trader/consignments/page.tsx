"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ClipboardList,
  FileEdit,
  GitFork,
  PlusCircle,
  RefreshCw,
  Truck,
} from "lucide-react";
import type { Consignment, ConsignmentStatus } from "@/types";
import { CONSIGNMENT_STATUS_META } from "@/lib/constants";
import {
  formatDateTime,
  formatINR,
  getDateSectionLabel,
} from "@/lib/formatters";
import {
  getConsignmentTotalInvoiceValue,
  getShipmentProgress,
  isSplitConsignment,
  summarizeShipmentTransport,
} from "@/lib/shipments";
import { authService } from "@/services/trader/authService";
import { consignmentService } from "@/services/trader/traderConsignmentService";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

const FILTER_STATUSES: Array<"ALL" | ConsignmentStatus> = [
  "ALL",
  "DRAFT",
  "LOADED",
  "LOADED_PENDING_VERIFICATION",
  "RESUBMISSION_REQUESTED",
  "DISPATCH_APPROVED",
  "IN_TRANSIT",
  "DELIVERY_VERIFIED",
  "DISCREPANCY_RAISED",
  "COMPLETED",
  "REJECTED",
];

function ConsignmentsListContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") as ConsignmentStatus | null;

  const [consignments, setConsignments] = useState<Consignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ConsignmentStatus>(
    initialStatus && CONSIGNMENT_STATUS_META[initialStatus]
      ? initialStatus
      : "ALL"
  );

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const current = await authService.getCurrentUser();
      if (!current) return;
      const list = await consignmentService.list(current.id);
      setConsignments(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load consignments."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadList();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadList]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = consignments.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        (c.driver?.name || "").toLowerCase().includes(q) ||
        (c.vehicle?.registrationNumber || "").toLowerCase().includes(q) ||
        (c.ewayBill?.ewayBillNumber || "").toLowerCase().includes(q) ||
        (c.ewayBill?.fromState || "").toLowerCase().includes(q) ||
        (c.ewayBill?.toState || "").toLowerCase().includes(q) ||
        c.items.some((i) => i.productName.toLowerCase().includes(q)) ||
        (c.shipments || []).some(
          (s) =>
            (s.label || "").toLowerCase().includes(q) ||
            (s.driver?.name || "").toLowerCase().includes(q) ||
            (s.vehicle?.registrationNumber || "").toLowerCase().includes(q) ||
            (s.ewayBill?.ewayBillNumber || "").toLowerCase().includes(q)
        )
      );
    });

    return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [consignments, searchQuery, statusFilter]);

  // Date-grouped sections (Newest First)
  const groupedSections = useMemo(() => {
    const groups: Array<{ label: string; items: Consignment[] }> = [];
    const indexByLabel = new Map<string, number>();

    filtered.forEach((item) => {
      const label = getDateSectionLabel(item.updatedAt);
      const existingIdx = indexByLabel.get(label);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(item);
      } else {
        indexByLabel.set(label, groups.length);
        groups.push({ label, items: [item] });
      }
    });
    return groups;
  }, [filtered]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
          Consignments
        </h1>
        <Link href="/trader/consignments/new" className="shrink-0">
          <Button
            type="button"
            size="sm"
            leftIcon={<PlusCircle className="h-3.5 w-3.5" />}
          >
            New Consignment
          </Button>
        </Link>
      </div>

      {/* Search & Status Filter */}
      <div className="space-y-3">
        <SearchSortBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search ID, vehicle plate, driver, E-Way Bill..."
        />

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {FILTER_STATUSES.map((st) => {
            const active = statusFilter === st;
            const label =
              st === "ALL"
                ? `All (${consignments.length})`
                : CONSIGNMENT_STATUS_META[st].shortLabel;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full border px-3 py-1.5 font-sans text-xs font-semibold transition-colors",
                  active
                    ? "border-[#16232e] bg-[#16232e] text-white"
                    : "border-[#e5e1d4] bg-white text-zinc-700 hover:border-zinc-300 hover:text-zinc-950"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List Content */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-xs">
          <p className="font-display text-base font-bold text-rose-700">
            Could not load consignments
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-600">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadList}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="mt-4"
          >
            Retry
          </Button>
        </div>
      ) : consignments.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 sm:p-12 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/70">
            <ClipboardList className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-lg sm:text-xl font-bold text-zinc-950">
            No consignments yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md font-sans text-xs sm:text-sm text-zinc-600">
            Create your first consignment to verify products, E-Way Bill,
            driver, vehicle plate, and live loading video.
          </p>
          <div className="mt-6">
            <Link href="/trader/consignments/new">
              <Button type="button" leftIcon={<PlusCircle className="h-4 w-4" />}>
                Start New Consignment
              </Button>
            </Link>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center shadow-xs">
          <p className="font-display text-base font-bold text-zinc-950">
            No matching consignments
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            Adjust your search query or clear the selected status filter.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("ALL");
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((group) => (
            <section key={group.label} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-sm font-bold text-zinc-800">
                  {group.label}
                </h2>
                <span className="rounded-full bg-white border border-[#e5e1d4] px-2.5 py-0.5 font-mono text-[11px] font-bold text-zinc-600">
                  {group.items.length}
                </span>
              </div>

              <div className="stagger-rows space-y-3">
                {group.items.map((item) => {
                  const totalUnits = item.items.reduce(
                    (sum, line) =>
                      sum + (line.loadedQuantity ?? line.plannedQuantity),
                    0
                  );
                  const isDraft = item.status === "DRAFT";
                  const isResubmit = item.status === "RESUBMISSION_REQUESTED";
                  const isSplit = isSplitConsignment(item);
                  const splitProgress = getShipmentProgress(item);
                  const hasPendingShipments = isSplit && splitProgress.pending > 0;
                  const targetHref =
                    isDraft || isResubmit
                      ? `/trader/consignments/new?draftId=${item.id}`
                      : hasPendingShipments && splitProgress.nextPendingShipmentId
                      ? `/trader/consignments/new?draftId=${item.id}&shipmentId=${splitProgress.nextPendingShipmentId}`
                      : `/trader/consignments/${item.id}`;

                  const transport = summarizeShipmentTransport(item);
                  const displayInvoice = getConsignmentTotalInvoiceValue(item);

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs transition-all hover:border-zinc-300"
                    >
                      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm sm:text-base font-extrabold text-zinc-950">
                              {item.id}
                            </span>
                            <ConsignmentStatusBadge status={item.status} />
                            {isSplit && (
                              <Badge
                                variant={hasPendingShipments ? "amber" : "emerald"}
                                className="font-mono text-[11px]"
                              >
                                <GitFork className="h-3 w-3" />
                                {splitProgress.isPartiallySubmitted
                                  ? `${splitProgress.submitted}/${splitProgress.total} Sent`
                                  : `${transport.shipmentCount} Shipments`}
                              </Badge>
                            )}
                          </div>

                          <p className="font-sans text-xs sm:text-sm font-medium text-zinc-800">
                            {item.items.length}{" "}
                            {item.items.length === 1 ? "Product" : "Products"} ·{" "}
                            <span className="font-mono font-bold">
                              {totalUnits}
                            </span>{" "}
                            units
                            {item.ewayBill?.fromState && item.ewayBill?.toState
                              ? ` · ${item.ewayBill.fromState} → ${item.ewayBill.toState}`
                              : ""}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-xs text-zinc-500">
                            {isSplit ? (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                                <Truck className="h-3.5 w-3.5 text-emerald-700" />
                                {transport.summaryText}
                                {transport.uniqueVehicles.length > 0
                                  ? ` (${transport.uniqueVehicles.join(", ")})`
                                  : ""}
                              </span>
                            ) : (
                              <>
                                {item.vehicle?.registrationNumber && (
                                  <span className="inline-flex items-center gap-1 font-mono text-zinc-700">
                                    <Truck className="h-3.5 w-3.5 text-emerald-700" />
                                    {item.vehicle.registrationNumber}
                                  </span>
                                )}
                                {item.driver?.name && (
                                  <span>Driver: {item.driver.name}</span>
                                )}
                              </>
                            )}
                            {item.ewayBill?.ewayBillNumber && (
                              <span className="font-mono">
                                EWB: {item.ewayBill.ewayBillNumber}
                              </span>
                            )}
                            <span>Updated: {formatDateTime(item.updatedAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-3 lg:border-t-0 lg:pt-0 shrink-0">
                          <div className="lg:text-right">
                            <p className="font-mono font-black text-emerald-700 text-base sm:text-lg tracking-tight whitespace-nowrap">
                              {displayInvoice > 0
                                ? formatINR(displayInvoice)
                                : "—"}
                            </p>
                            <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-400">
                              Invoice Value
                            </p>
                          </div>

                          <Link href={targetHref}>
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                isDraft || isResubmit || hasPendingShipments
                                  ? "secondary"
                                  : "outline"
                              }
                              leftIcon={
                                isDraft || isResubmit || hasPendingShipments ? (
                                  <FileEdit className="h-3.5 w-3.5" />
                                ) : undefined
                              }
                              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                            >
                              {isResubmit
                                ? "Edit & Resubmit"
                                : splitProgress.isPartiallySubmitted
                                ? `Upload Next (${splitProgress.pending} left)`
                                : isDraft
                                ? "Resume"
                                : "Inspect"}
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ConsignmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      }
    >
      <ConsignmentsListContent />
    </Suspense>
  );
}
