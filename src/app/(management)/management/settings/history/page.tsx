"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, History, RotateCcw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import type { AuditLogEntry } from "@/types";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/formatters";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useStaff } from "@/features/management/context/StaffContext";
import { settingsService } from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";

const SECTION_OPTIONS = [
  { value: "ALL", label: "All Sections" },
  { value: "alerts-sla", label: "Alerts & SLA" },
  { value: "staff", label: "Staff & Roles" },
  { value: "projects", label: "Projects & Sites" },
  { value: "security", label: "Security" },
  { value: "data", label: "Data & Environment" },
];

export default function ChangeHistorySettingsPage() {
  const staff = useStaff();
  const canView = can(staff.role, "audit:view");
  const canRevert = can(staff.role, "settings.sla.edit");

  const [items, setItems] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [loading, setLoading] = useState(true);

  const [actorQuery, setActorQuery] = useState("");
  const debouncedActor = useDebouncedValue(actorQuery, 300);
  const [section, setSection] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [revertTarget, setRevertTarget] = useState<AuditLogEntry | null>(null);
  const [reverting, setReverting] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    try {
      const res = await settingsService.listSettingsHistory({
        section,
        actor: debouncedActor,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load change history."
      );
    } finally {
      setLoading(false);
    }
  }, [canView, section, debouncedActor, fromDate, toDate, page]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadHistory(), 0);
    return () => window.clearTimeout(t);
  }, [loadHistory]);

  const handleConfirmRevert = async () => {
    if (!revertTarget) return;
    setReverting(true);
    try {
      await settingsService.revertHistoryEntry(revertTarget.id);
      toast.success("Configuration reverted and logged in Change History");
      setRevertTarget(null);
      await loadHistory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revert.");
    } finally {
      setReverting(false);
    }
  };

  if (!canView) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
        <h2 className="mt-3 font-display text-lg font-bold text-zinc-950">
          Admin Access Required
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
          Only Admin accounts can view settings change history and revert rules.
        </p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
          Settings Change History
        </h2>
        <p className="font-sans text-xs text-zinc-500">
          Chronological audit trail of SLA, staff, project, security, and
          environment changes (Asia/Kolkata).
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-2.5">
        <SearchSortBar
          searchQuery={actorQuery}
          onSearchChange={(v) => {
            setPage(1);
            setActorQuery(v);
          }}
          searchPlaceholder="Filter by actor name, ID, or change summary..."
        >
          <Select
            aria-label="Filter by section"
            value={section}
            onChange={(v) => {
              setPage(1);
              setSection(v);
            }}
            options={SECTION_OPTIONS}
            containerClassName="w-full sm:w-44"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[12rem]"
          />
        </SearchSortBar>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex h-9 items-center gap-2 rounded-full border border-zinc-200/80 bg-white px-3.5 shadow-2xs font-sans text-xs text-zinc-600">
            <span className="font-semibold text-zinc-500">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value);
              }}
              className="bg-transparent text-xs text-zinc-900 focus:outline-none"
            />
          </label>
          <label className="inline-flex h-9 items-center gap-2 rounded-full border border-zinc-200/80 bg-white px-3.5 shadow-2xs font-sans text-xs text-zinc-600">
            <span className="font-semibold text-zinc-500">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
              className="bg-transparent text-xs text-zinc-900 focus:outline-none"
            />
          </label>
          <span className="ml-auto font-sans text-xs font-semibold text-zinc-500">
            {total} record(s)
          </span>
        </div>
      </div>

      {loading ? (
        <CardSkeleton />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-10 text-center">
          <History className="mx-auto h-9 w-9 text-zinc-400" />
          <p className="mt-2 font-display text-sm font-bold text-zinc-900">
            No settings changes recorded yet
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            Updates to SLAs, route overrides, staff, or security policies will
            appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((entry) => {
            const diffs = Array.isArray(entry.metadata?.diffs)
              ? (entry.metadata.diffs as Array<{
                  label?: string;
                  field?: string;
                  oldValue?: unknown;
                  newValue?: unknown;
                }>)
              : [];
            const isRevertible =
              canRevert &&
              (entry.entityType === "SLA_CONFIG" ||
                entry.entityType === "ROUTE_OVERRIDE") &&
              Boolean(entry.metadata?.before);

            return (
              <article
                key={entry.id}
                className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="slate" className="font-mono text-[10px]">
                        {entry.action}
                      </Badge>
                      {typeof entry.metadata?.section === "string" && (
                        <Badge variant="emerald" className="text-[10px]">
                          {entry.metadata.section}
                        </Badge>
                      )}
                      <span className="font-mono text-[11px] text-zinc-500">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </div>
                    <p className="font-sans text-xs sm:text-sm font-semibold text-zinc-950">
                      {entry.summary}
                    </p>
                    <p className="font-sans text-[11px] text-zinc-500">
                      By{" "}
                      <span className="font-semibold text-zinc-800">
                        {entry.actorName}
                      </span>{" "}
                      ({entry.actorRole})
                    </p>
                  </div>

                  {isRevertible && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRevertTarget(entry)}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    >
                      Revert this change
                    </Button>
                  )}
                </div>

                {diffs.length > 0 && (
                  <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-2.5 space-y-1">
                    {diffs.map((d, idx) => (
                      <div
                        key={`${entry.id}-d-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
                      >
                        <span className="font-sans font-medium text-zinc-700">
                          {d.label || d.field}
                        </span>
                        <span>
                          <span className="text-rose-600 line-through">
                            {String(d.oldValue ?? "—")}
                          </span>{" "}
                          →{" "}
                          <span className="font-bold text-emerald-700">
                            {String(d.newValue ?? "—")}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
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

      <ConfirmModal
        isOpen={Boolean(revertTarget)}
        onClose={() => setRevertTarget(null)}
        onConfirm={handleConfirmRevert}
        title="Revert Configuration Change?"
        description="This will restore the previous SLA or Route TAT Override values and record a new revert entry in Change History."
        confirmLabel="Revert Change"
        variant="primary"
        isLoading={reverting}
      />
    </div>
  );
}
