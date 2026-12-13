"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  MapPin,
  Package,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import type { Consignment, ConsignmentStatus, VendorPartner } from "@/types";
import { CONSIGNMENT_STATUS_META } from "@/lib/constants";
import {
  downloadCsvFile,
  formatDateTime,
  formatINR,
  getDateSectionLabel,
} from "@/lib/formatters";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useNow } from "@/hooks/useNow";
import { consignmentAdminService } from "@/services/management/consignmentAdminService";
import { partnerService } from "@/services/management/partnerService";
import { SearchSortBar, type SortOption } from "@/components/ui/SearchSortBar";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

const STATUS_OPTIONS: ConsignmentStatus[] = [
  "LOADED_PENDING_VERIFICATION",
  "RESUBMISSION_REQUESTED",
  "DISPATCH_APPROVED",
  "IN_TRANSIT",
  "ARRIVED",
  "UNLOADED",
  "DELIVERY_VERIFIED",
  "DISCREPANCY_RAISED",
  "DISCREPANCY_RESOLVED",
  "COMPLETED",
  "REJECTED",
];

const SORT_OPTIONS: SortOption[] = [
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "value_desc", label: "Value High" },
  { id: "value_asc", label: "Value Low" },
];

export default function ManagementConsignmentsPage() {
  const nowMs = useNow(60000);
  const [items, setItems] = useState<Consignment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [vendors, setVendors] = useState<VendorPartner[]>([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [selectedStatuses, setSelectedStatuses] = useState<ConsignmentStatus[]>([]);
  const [vendorFilter, setVendorFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<
    "newest" | "oldest" | "value_desc" | "value_asc"
  >("newest");

  const loadConsignments = useCallback(async () => {
    try {
      const [res, vendorList] = await Promise.all([
        consignmentAdminService.list({
          search: debouncedSearch,
          statuses: selectedStatuses,
          vendor: vendorFilter,
          fromDate,
          toDate,
          sortBy,
          page,
          pageSize,
        }),
        partnerService.listVendors(),
      ]);
      setItems(res.items);
      setTotal(res.total);
      setVendors(vendorList);
    } catch {
      toast.error("Failed to fetch consignments");
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    selectedStatuses,
    vendorFilter,
    fromDate,
    toDate,
    sortBy,
    page,
  ]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadConsignments();
    }, 0);
    const onSync = () => void loadConsignments();
    window.addEventListener("suryanexa:consignments-updated", onSync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("suryanexa:consignments-updated", onSync);
    };
  }, [loadConsignments]);

  const toggleStatusFilter = (st: ConsignmentStatus) => {
    setPage(1);
    setSelectedStatuses((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const allFiltered = await consignmentAdminService.listAllForExport({
        search: debouncedSearch,
        statuses: selectedStatuses,
        vendor: vendorFilter,
        fromDate,
        toDate,
        sortBy,
      });
      downloadCsvFile(
        `suryanexa-consignments-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          "Consignment ID",
          "PO Number",
          "Vendor",
          "Status",
          "Site",
          "Vehicle Plate",
          "Driver",
          "Units Loaded",
          "Invoice Value (INR)",
          "Updated At (ISO)",
        ],
        allFiltered.map((c) => [
          c.id,
          c.poNumber || "",
          c.traderBusinessName || c.traderId,
          c.status,
          c.siteName || c.district || "",
          c.vehicle?.registrationNumber || "",
          c.driver?.name || "",
          c.items.reduce(
            (s, i) => s + (i.loadedQuantity ?? i.plannedQuantity),
            0
          ),
          c.ewayBill?.invoiceValue || 0,
          c.updatedAt,
        ])
      );
      toast.success(`Exported ${allFiltered.length} consignments to CSV`);
    } catch {
      toast.error("CSV export failed");
    } finally {
      setExporting(false);
    }
  };

  const groupedByDate = useMemo(() => {
    const groups: Array<{ label: string; rows: Consignment[] }> = [];
    const map = new Map<string, number>();
    items.forEach((c) => {
      const label = getDateSectionLabel(c.updatedAt, nowMs || undefined);
      const idx = map.get(label);
      if (idx !== undefined) {
        groups[idx].rows.push(c);
      } else {
        map.set(label, groups.length);
        groups.push({ label, rows: [c] });
      }
    });
    return groups;
  }, [items, nowMs]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            <ClipboardList className="h-3.5 w-3.5" />
            Consignment Registry · {total} Records
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            All Consignments
          </h1>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          isLoading={exporting}
          onClick={handleExportCsv}
          leftIcon={<Download className="h-3.5 w-3.5" />}
        >
          Export CSV
        </Button>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-3xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-3.5">
        <SearchSortBar
          searchQuery={search}
          onSearchChange={(val) => {
            setPage(1);
            setSearch(val);
          }}
          searchPlaceholder="Search ID, PO, vehicle, vendor, or site..."
          sortOptions={SORT_OPTIONS}
          sortBy={sortBy}
          onSortChange={(id) => {
            setPage(1);
            setSortBy(id as typeof sortBy);
          }}
          sortLayoutId="mgmtConsSortPill"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Vendor / Trader"
            searchable
            value={vendorFilter}
            onChange={(v) => {
              setPage(1);
              setVendorFilter(v);
            }}
            options={[
              { value: "ALL", label: "All Vendors" },
              ...vendors.map((v) => ({
                value: v.businessName,
                label: v.businessName,
              })),
            ]}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="mgmt-from-date"
              className="block font-sans text-xs sm:text-[13px] font-semibold text-zinc-800"
            >
              From Date
            </label>
            <input
              id="mgmt-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value);
              }}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 font-sans text-xs sm:text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mgmt-to-date"
              className="block font-sans text-xs sm:text-[13px] font-semibold text-zinc-800"
            >
              To Date
            </label>
            <input
              id="mgmt-to-date"
              type="date"
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 font-sans text-xs sm:text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Multi-status filter chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs font-semibold text-zinc-700">
              Filter by Stage(s)
            </span>
            {selectedStatuses.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setSelectedStatuses([]);
                }}
                className="font-sans text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Clear ({selectedStatuses.length})
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_OPTIONS.map((st) => {
              const active = selectedStatuses.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => toggleStatusFilter(st)}
                  className={cn(
                    "rounded-full border px-3 py-1 font-sans text-xs font-semibold transition-colors cursor-pointer",
                    active
                      ? "border-[#16232e] bg-[#16232e] text-white"
                      : "border-zinc-200 bg-[#FAF8F3] text-zinc-700 hover:bg-zinc-100"
                  )}
                >
                  {CONSIGNMENT_STATUS_META[st].shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Grouped List */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-10 text-center">
          <p className="font-display text-base font-bold text-zinc-950">
            No consignments match your filters
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            Try clearing search text, dates, or status chips.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setSearch("");
              setSelectedStatuses([]);
              setVendorFilter("ALL");
              setFromDate("");
              setToDate("");
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map((group) => (
            <section key={group.label} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-zinc-800">
                  {group.label}
                </h2>
                <span className="rounded-full border border-[#e5e1d4] bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-zinc-600">
                  {group.rows.length}
                </span>
              </div>

              <div className="stagger-rows space-y-3">
                {group.rows.map((item) => {
                  const totalUnits = item.items.reduce(
                    (s, i) => s + (i.loadedQuantity ?? i.plannedQuantity),
                    0
                  );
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
                            {item.poNumber && (
                              <span className="rounded-full bg-[#FAF8F3] border border-[#e5e1d4] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                                {item.poNumber}
                              </span>
                            )}
                            <ConsignmentStatusBadge status={item.status} />
                          </div>

                          <p className="font-display text-sm font-bold text-zinc-900">
                            {item.traderBusinessName || item.traderId}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-xs text-zinc-600">
                            <span className="inline-flex items-center gap-1">
                              <Package className="h-3.5 w-3.5 text-emerald-700" />
                              {item.items.length} SKUs ·{" "}
                              <strong className="font-mono">{totalUnits}</strong>{" "}
                              units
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
                            <span>Updated {formatDateTime(item.updatedAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-3 lg:border-t-0 lg:pt-0 shrink-0">
                          <div className="lg:text-right">
                            <p className="font-mono text-base sm:text-lg font-black text-emerald-700">
                              {formatINR(item.ewayBill?.invoiceValue)}
                            </p>
                            <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-400">
                              Invoice Value
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {item.status === "LOADED_PENDING_VERIFICATION" && (
                              <Link href={`/management/verification/${item.id}`}>
                                <Button type="button" size="sm" variant="primary">
                                  Verify
                                </Button>
                              </Link>
                            )}
                            <Link href={`/management/consignments/${item.id}`}>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                              >
                                Inspect
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-2xl border border-[#ece8dc] bg-white px-4 py-3">
              <p className="font-sans text-xs text-zinc-500">
                Page <strong className="font-mono text-zinc-900">{page}</strong> of{" "}
                <strong className="font-mono text-zinc-900">{totalPages}</strong> ({total}{" "}
                total)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
