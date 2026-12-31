"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, RotateCcw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { useStaff } from "@/features/management/context/StaffContext";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { downloadCsvFile, formatDateTime } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { auditService } from "@/services/management/auditService";
import type { AuditLogEntry } from "@/types";

const PAGE_SIZE = 20;

const ENTITY_OPTIONS = [
  { value: "ALL", label: "All Entities" },
  { value: "CONSIGNMENT", label: "Consignments" },
  { value: "DISCREPANCY", label: "Discrepancies" },
  { value: "SITE", label: "Sites" },
  { value: "PAYMENT_MILESTONE", label: "Payments" },
  { value: "VENDOR", label: "Vendors" },
  { value: "INSTALLER", label: "Installers" },
  { value: "WAREHOUSE", label: "Warehouses" },
  { value: "RATE", label: "Rates" },
  { value: "STAFF_USER", label: "Staff Users" },
  { value: "PROJECT", label: "Projects" },
  { value: "SLA_CONFIG", label: "SLA Config" },
  { value: "ALERT", label: "Alerts" },
  { value: "SYSTEM", label: "System" },
];

const ACTION_OPTIONS = [
  { value: "ALL", label: "All Actions" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "RESUBMISSION", label: "Resubmission" },
  { value: "DISPATCH", label: "Dispatch / Transit" },
  { value: "RECEIPT", label: "Receipt" },
  { value: "DISCREPANCY", label: "Discrepancy" },
  { value: "STAGE", label: "Installation Stage" },
  { value: "QC", label: "QC & Handover" },
  { value: "RELEASED", label: "Payment Released" },
  { value: "CREATED", label: "Created" },
  { value: "UPDATED", label: "Updated" },
];

const ROLE_VARIANT: Record<string, BadgeVariant> = {
  admin: "emerald",
  poc: "amber",
  viewer: "slate",
  trader: "zinc",
  system: "zinc",
};

function getEntityHref(entry: AuditLogEntry): string | null {
  if (entry.entityType === "CONSIGNMENT") {
    return `/management/consignments/${entry.entityId}`;
  }
  if (entry.entityType === "DISCREPANCY") {
    return `/management/discrepancies/${entry.entityId}`;
  }
  if (entry.entityType === "SITE") {
    return `/management/installations/${entry.entityId}`;
  }
  return null;
}

export default function AuditLogPage() {
  const staff = useStaff();
  const canViewAudit = can(staff.role, "audit:view");

  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  const [actorQuery, setActorQuery] = useState("");
  const debouncedActor = useDebouncedValue(actorQuery, 300);
  const [entityType, setEntityType] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    if (!canViewAudit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const items = await auditService.list({
        actor: debouncedActor,
        entityType,
        action,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setLogs(items);
      setPage(1);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load audit trail."
      );
    } finally {
      setLoading(false);
    }
  }, [canViewAudit, debouncedActor, entityType, action, fromDate, toDate]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadLogs(), 0);
    return () => window.clearTimeout(t);
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const pagedLogs = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return logs.slice(start, start + PAGE_SIZE);
  }, [logs, page]);

  const handleExportCsv = () => {
    const headers = [
      "Timestamp (IST)",
      "Actor Name",
      "Role",
      "Action",
      "Entity Type",
      "Entity ID",
      "Summary",
    ];
    const rows = logs.map((l) => [
      formatDateTime(l.timestamp),
      l.actorName,
      l.actorRole,
      l.action,
      l.entityType,
      l.entityId,
      l.summary,
    ]);
    downloadCsvFile("SuryaNEXA-Audit-Log.csv", headers, rows);
    toast.success(`Exported ${logs.length} audit entries.`);
  };

  if (!canViewAudit) {
    return (
      <div className="space-y-5">
        <ManagementBreadcrumbs
          items={[
            { label: "Dashboard", href: "/management/dashboard" },
            { label: "Audit Log" },
          ]}
        />
        <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-zinc-950">
            Admin Access Required
          </h1>
          <p className="mx-auto mt-2 max-w-md font-sans text-sm text-zinc-600">
            The system-wide immutable audit log is restricted to Admin accounts.
          </p>
          <div className="mt-5">
            <Link href="/management/dashboard">
              <Button type="button" variant="outline">
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Audit Log" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Audit Log & Compliance Trail
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Every approval, rejection, alert acknowledgment, stage update, and
            operational action recorded chronologically.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          leftIcon={<Download className="h-4 w-4" />}
          onClick={handleExportCsv}
          disabled={logs.length === 0}
        >
          Export CSV
        </Button>
      </div>

      {/* Filters (direct on canvas, matching Verification Queue) */}
      <div className="space-y-3">
        <SearchSortBar
          searchQuery={actorQuery}
          onSearchChange={setActorQuery}
          searchPlaceholder="Filter by actor name or ID..."
        >
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Select
              aria-label="Entity Type"
              value={entityType}
              onChange={setEntityType}
              options={ENTITY_OPTIONS}
              containerClassName="w-full sm:w-44"
              triggerClassName="h-10 rounded-full bg-white shadow-2xs"
              menuClassName="min-w-[12rem]"
            />
            <Select
              aria-label="Action Filter"
              value={action}
              onChange={setAction}
              options={ACTION_OPTIONS}
              containerClassName="w-full sm:w-48"
              triggerClassName="h-10 rounded-full bg-white shadow-2xs"
              menuClassName="min-w-[15rem]"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-full bg-white shadow-2xs px-4"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => {
                setActorQuery("");
                setEntityType("ALL");
                setAction("ALL");
                setFromDate("");
                setToDate("");
              }}
            >
              Reset Filters
            </Button>
          </div>
        </SearchSortBar>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex h-9 items-center gap-2 rounded-full border border-zinc-200/80 bg-white px-3.5 shadow-2xs font-sans text-xs text-zinc-600">
            <span className="font-semibold text-zinc-500">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-xs text-zinc-800 focus:outline-none"
            />
          </label>
          <label className="inline-flex h-9 items-center gap-2 rounded-full border border-zinc-200/80 bg-white px-3.5 shadow-2xs font-sans text-xs text-zinc-600">
            <span className="font-semibold text-zinc-500">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-xs text-zinc-800 focus:outline-none"
            />
          </label>
          <span className="ml-auto font-sans text-xs font-semibold text-zinc-500">
            {logs.length} matching records
          </span>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : pagedLogs.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
          <p className="font-sans text-sm text-zinc-500">
            No audit log entries match the selected filters.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-4">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 font-sans text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  <th className="py-3 pr-4">Timestamp (IST)</th>
                  <th className="py-3 pr-4">Actor</th>
                  <th className="py-3 pr-4">Action</th>
                  <th className="py-3 pr-4">Entity</th>
                  <th className="py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 font-sans text-xs sm:text-[13px]">
                {pagedLogs.map((entry) => {
                  const href = getEntityHref(entry);
                  return (
                    <tr key={entry.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4 whitespace-nowrap text-zinc-600">
                        {formatDateTime(entry.timestamp)}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span className="font-semibold text-zinc-900">
                          {entry.actorName}
                        </span>{" "}
                        <Badge
                          variant={ROLE_VARIANT[entry.actorRole] || "zinc"}
                          className="ml-1 py-0.5 px-2 text-[10px]"
                        >
                          {entry.actorRole}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap font-mono text-xs font-semibold text-zinc-800">
                        {entry.action}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {href ? (
                          <Link
                            href={href}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            {entry.entityType} · {entry.entityId}
                          </Link>
                        ) : (
                          <span className="text-zinc-700">
                            {entry.entityType} · {entry.entityId}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-zinc-700">{entry.summary}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 lg:hidden">
            {pagedLogs.map((entry) => {
              const href = getEntityHref(entry);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-zinc-900">
                      {entry.action}
                    </span>
                    <Badge
                      variant={ROLE_VARIANT[entry.actorRole] || "zinc"}
                      className="text-[10px]"
                    >
                      {entry.actorName} ({entry.actorRole})
                    </Badge>
                  </div>
                  <p className="font-sans text-xs text-zinc-700">
                    {entry.summary}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>{formatDateTime(entry.timestamp)} IST</span>
                    {href ? (
                      <Link
                        href={href}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        {entry.entityType} · {entry.entityId} →
                      </Link>
                    ) : (
                      <span>
                        {entry.entityType} · {entry.entityId}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
              <span className="font-sans text-xs text-zinc-500">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
