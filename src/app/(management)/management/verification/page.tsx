"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { Consignment, Project, SlaConfig, VendorPartner } from "@/types";
import { EASE_OUT } from "@/lib/constants";
import {
  formatElapsedAge,
  formatINR,
  getElapsedHours,
} from "@/lib/formatters";
import { getEwayValidityStatus } from "@/lib/validators";
import { useNow } from "@/hooks/useNow";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DEFAULT_SLA_CONFIG } from "@/services/management/seedData";
import { verificationService } from "@/services/management/verificationService";
import { installationService } from "@/services/management/installationService";
import { partnerService } from "@/services/management/partnerService";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

type AgeFilter = "ALL" | "FRESH" | "AMBER" | "ROSE";
type QueueSort = "OLDEST" | "NEWEST" | "VALUE_DESC";

export default function VerificationQueuePage() {
  const nowMs = useNow(15000);
  const [queue, setQueue] = useState<Consignment[]>([]);
  const [sla, setSla] = useState<SlaConfig>(DEFAULT_SLA_CONFIG);
  const [projects, setProjects] = useState<Project[]>([]);
  const [vendors, setVendors] = useState<VendorPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [vendorFilter, setVendorFilter] = useState("ALL");
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [ageFilter, setAgeFilter] = useState<AgeFilter>("ALL");
  const [sortBy, setSortBy] = useState<QueueSort>("OLDEST");

  const loadQueue = useCallback(async () => {
    setError(null);
    try {
      const [queueRes, projList, vendorList] = await Promise.all([
        verificationService.getPendingQueue({
          vendor: vendorFilter,
          projectId: projectFilter,
          ageBucket: "ALL",
        }),
        installationService.listProjects(),
        partnerService.listVendors(),
      ]);
      setQueue(queueRes.items);
      setSla(queueRes.sla);
      setProjects(projList);
      setVendors(vendorList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load verification queue."
      );
    } finally {
      setLoading(false);
    }
  }, [vendorFilter, projectFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadQueue();
    }, 0);
    const onSync = () => void loadQueue();
    window.addEventListener("suryanexa:consignments-updated", onSync);
    window.addEventListener("suryanexa:sla-updated", onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("suryanexa:consignments-updated", onSync);
      window.removeEventListener("suryanexa:sla-updated", onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [loadQueue]);

  const ageCounts = useMemo(() => {
    const counts: Record<AgeFilter, number> = {
      ALL: queue.length,
      FRESH: 0,
      AMBER: 0,
      ROSE: 0,
    };
    const refNow = nowMs || 0;
    queue.forEach((c) => {
      if (!refNow) {
        counts.FRESH += 1;
        return;
      }
      const hrs = getElapsedHours(c.submittedAt || c.updatedAt, refNow);
      if (hrs >= sla.verificationRoseHours) counts.ROSE += 1;
      else if (hrs >= sla.verificationAmberHours) counts.AMBER += 1;
      else counts.FRESH += 1;
    });
    return counts;
  }, [queue, nowMs, sla]);

  const filteredQueue = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const refNow = nowMs || 0;

    const list = queue.filter((c) => {
      if (ageFilter !== "ALL" && refNow) {
        const hrs = getElapsedHours(c.submittedAt || c.updatedAt, refNow);
        if (ageFilter === "FRESH" && hrs >= sla.verificationAmberHours) return false;
        if (
          ageFilter === "AMBER" &&
          (hrs < sla.verificationAmberHours || hrs >= sla.verificationRoseHours)
        ) {
          return false;
        }
        if (ageFilter === "ROSE" && hrs < sla.verificationRoseHours) return false;
      }

      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        (c.poNumber || "").toLowerCase().includes(q) ||
        (c.traderBusinessName || "").toLowerCase().includes(q) ||
        (c.vehicle?.registrationNumber || "").toLowerCase().includes(q) ||
        (c.siteName || "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "VALUE_DESC") {
        return (b.ewayBill?.invoiceValue || 0) - (a.ewayBill?.invoiceValue || 0);
      }
      const timeA = new Date(a.submittedAt || a.updatedAt).getTime();
      const timeB = new Date(b.submittedAt || b.updatedAt).getTime();
      return sortBy === "NEWEST" ? timeB - timeA : timeA - timeB;
    });
  }, [queue, debouncedSearch, ageFilter, nowMs, sla, sortBy]);

  const vendorOptions = useMemo(() => {
    const unique = new Set<string>(vendors.map((v) => v.businessName));
    queue.forEach((c) => {
      if (c.traderBusinessName) unique.add(c.traderBusinessName);
    });
    return [
      { value: "ALL", label: "All Vendors" },
      ...Array.from(unique).map((name) => ({ value: name, label: name })),
    ];
  }, [vendors, queue]);

  const projectOptions = useMemo(
    () => [
      { value: "ALL", label: "All Projects" },
      ...projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })),
    ],
    [projects]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <ManagementBreadcrumbs items={[{ label: "Verification Queue" }]} />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Dispatch Verification Queue
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            Inspect loading videos, vehicle plate proof, and E-Way Bills before
            approving gate-out. SLA thresholds: Amber &ge;{sla.verificationAmberHours}h,
            Rose &ge;{sla.verificationRoseHours}h.
          </p>
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Approvals, resubmission requests, and rejections" />

      {/* Search, Dropdown Filters & Segmented Sort (direct on canvas, matching toolbar reference) */}
      <div className="space-y-3">
        <SearchSortBar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search ID, PO, vendor, plate, or site..."
          sortOptions={[
            { id: "OLDEST", label: "Oldest First" },
            { id: "NEWEST", label: "Newest First" },
            { id: "VALUE_DESC", label: "Value: High to Low" },
          ]}
          sortBy={sortBy}
          onSortChange={(id) => setSortBy(id as QueueSort)}
          sortLayoutId="verificationSortPill"
        >
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Select
              value={vendorFilter}
              onChange={setVendorFilter}
              searchable
              options={vendorOptions}
              containerClassName="w-full sm:w-44"
              triggerClassName="h-10 rounded-full bg-white shadow-2xs"
              menuClassName="min-w-[14rem]"
            />
            <Select
              value={projectFilter}
              onChange={setProjectFilter}
              options={projectOptions}
              containerClassName="w-full sm:w-44"
              triggerClassName="h-10 rounded-full bg-white shadow-2xs"
              menuClassName="min-w-[15rem]"
            />
          </div>
        </SearchSortBar>

        {/* Queue Age SLA Segmented Pill Strip */}
        <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-zinc-200/80 bg-white p-1 shadow-2xs sm:rounded-full">
          {(
            [
              { id: "ALL", label: "All", count: ageCounts.ALL },
              {
                id: "FRESH",
                label: `< ${sla.verificationAmberHours}h`,
                count: ageCounts.FRESH,
              },
              {
                id: "AMBER",
                label: `${sla.verificationAmberHours}–${sla.verificationRoseHours}h`,
                count: ageCounts.AMBER,
              },
              {
                id: "ROSE",
                label: `> ${sla.verificationRoseHours}h`,
                count: ageCounts.ROSE,
              },
            ] as const
          ).map((bucket) => {
            const isActive = ageFilter === bucket.id;
            return (
              <button
                key={bucket.id}
                type="button"
                onClick={() => setAgeFilter(bucket.id)}
                className={cn(
                  "relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-sans text-xs font-medium transition-colors cursor-pointer select-none",
                  isActive
                    ? "text-white font-semibold"
                    : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="verificationAgePill"
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="pointer-events-none absolute inset-0 z-0 rounded-full bg-[#16232e] shadow-xs"
                  />
                )}
                <span className="relative z-10">{bucket.label}</span>
                <span
                  className={cn(
                    "relative z-10 font-mono text-[11px]",
                    isActive ? "text-zinc-300" : "text-zinc-400"
                  )}
                >
                  {bucket.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Queue List */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center">
          <p className="font-display text-base font-bold text-zinc-950">
            Could not load verification queue
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-600">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => void loadQueue()}
          >
            Retry
          </Button>
        </div>
      ) : filteredQueue.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-10 text-center shadow-xs">
          <ShieldCheck className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 font-display text-lg font-bold text-zinc-950">
            Verification queue is clear
          </h2>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            No pending consignments match the current filters.
          </p>
        </div>
      ) : (
        <div className="stagger-rows space-y-3">
          {filteredQueue.map((item) => {
            const refIso = item.submittedAt || item.updatedAt;
            const ageHours = nowMs ? getElapsedHours(refIso, nowMs) : 0;
            const ageLabel = nowMs ? formatElapsedAge(refIso, nowMs) : "Calculating...";
            const ageVariant =
              ageHours >= sla.verificationRoseHours
                ? "red"
                : ageHours >= sla.verificationAmberHours
                ? "amber"
                : "emerald";

            const ewbStatus = item.ewayBill?.validityDate
              ? getEwayValidityStatus(item.ewayBill.validityDate)
              : null;
            const totalUnits = item.items.reduce(
              (sum, i) => sum + (i.loadedQuantity ?? i.plannedQuantity),
              0
            );
            const hasQtyMismatch = item.items.some(
              (i) =>
                i.loadedQuantity !== undefined &&
                i.loadedQuantity !== i.plannedQuantity
            );

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs transition-all hover:border-zinc-300"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm sm:text-base font-extrabold text-zinc-950">
                        {item.id}
                      </span>
                      {item.poNumber && (
                        <Badge variant="slate" className="font-mono text-[11px]">
                          {item.poNumber}
                        </Badge>
                      )}
                      <Badge variant={ageVariant} dot>
                        <Clock className="h-3 w-3" />
                        Queued {ageLabel}
                      </Badge>
                      {ewbStatus?.isExpired ? (
                        <Badge variant="red">EWB Expired</Badge>
                      ) : ewbStatus?.isExpiringSoon ? (
                        <Badge variant="amber">
                          EWB &lt;{Math.max(1, Math.round(ewbStatus.hoursRemaining || 1))}h left
                        </Badge>
                      ) : null}
                      {item.loadingProof?.locationMissing && (
                        <Badge variant="amber">
                          <AlertTriangle className="h-3 w-3" />
                          GPS Missing
                        </Badge>
                      )}
                      {hasQtyMismatch && (
                        <Badge variant="amber">Load Variance</Badge>
                      )}
                    </div>

                    <p className="font-display text-sm sm:text-base font-bold text-zinc-900">
                      {item.traderBusinessName || item.traderId}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-xs text-zinc-600">
                      <span className="inline-flex items-center gap-1">
                        <Package className="h-3.5 w-3.5 text-emerald-700" />
                        {item.items.length} SKUs ·{" "}
                        <strong className="font-mono">{totalUnits}</strong> units
                      </span>
                      {item.vehicle?.registrationNumber && (
                        <span className="inline-flex items-center gap-1 font-mono text-zinc-800">
                          <Truck className="h-3.5 w-3.5 text-emerald-700" />
                          {item.vehicle.registrationNumber}
                        </span>
                      )}
                      {(item.siteName || item.district) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                          {item.siteName || item.district}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-3 lg:border-t-0 lg:pt-0 shrink-0">
                    <div className="lg:text-right">
                      <p className="font-mono text-base sm:text-lg font-black text-emerald-700">
                        {formatINR(item.ewayBill?.invoiceValue)}
                      </p>
                      <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-400">
                        EWB Invoice
                      </p>
                    </div>

                    <Link href={`/management/verification/${item.id}`}>
                      <Button
                        type="button"
                        size="sm"
                        rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                      >
                        Review Proof
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
