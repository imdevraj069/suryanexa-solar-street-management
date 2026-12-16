"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  IndianRupee,
  Lock,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { useStaff } from "@/features/management/context/StaffContext";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  downloadCsvFile,
  formatDateTime,
  formatINR,
} from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { paymentService } from "@/services/management/paymentService";
import type { PaymentMilestone, PaymentMilestoneStatus } from "@/types";

const STATUS_BADGE: Record<
  PaymentMilestoneStatus,
  { label: string; variant: BadgeVariant }
> = {
  LOCKED: { label: "Locked", variant: "zinc" },
  ELIGIBLE: { label: "Eligible for Release", variant: "amber" },
  RELEASED: { label: "Released", variant: "green" },
};

export default function PaymentsPage() {
  const staff = useStaff();
  const canViewPayments = can(staff.role, "payments:view");
  const canRelease = can(staff.role, "payments:release");

  const [loading, setLoading] = useState(true);
  const [milestones, setMilestones] = useState<PaymentMilestone[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | PaymentMilestoneStatus
  >("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);

  const [releaseTarget, setReleaseTarget] = useState<PaymentMilestone | null>(
    null
  );
  const [utrReference, setUtrReference] = useState("");
  const [releasing, setReleasing] = useState(false);

  const loadPayments = useCallback(async () => {
    if (!canViewPayments) {
      setLoading(false);
      return;
    }
    try {
      const list = await paymentService.list();
      setMilestones(list);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load payment milestones."
      );
    } finally {
      setLoading(false);
    }
  }, [canViewPayments]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPayments(), 0);
    return () => window.clearTimeout(t);
  }, [loadPayments]);

  const totals = useMemo(() => {
    return milestones.reduce(
      (acc, m) => {
        if (m.status === "LOCKED") acc.locked += m.amountInr;
        else if (m.status === "ELIGIBLE") acc.eligible += m.amountInr;
        else acc.released += m.amountInr;
        return acc;
      },
      { locked: 0, eligible: 0, released: 0 }
    );
  }, [milestones]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return milestones.filter((m) => {
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.consignmentId.toLowerCase().includes(q) ||
        m.vendorName.toLowerCase().includes(q) ||
        (m.referenceNumber || "").toLowerCase().includes(q) ||
        m.eligibilityReason.toLowerCase().includes(q)
      );
    });
  }, [milestones, statusFilter, debouncedSearch]);

  const handleReleaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseTarget) return;
    if (!utrReference.trim()) {
      toast.error("Please enter a bank UTR / payment reference number.");
      return;
    }
    setReleasing(true);
    try {
      const updated = await paymentService.releaseMilestone(
        releaseTarget.id,
        utrReference.trim()
      );
      setMilestones((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );
      toast.success(
        `Milestone released for ${updated.consignmentId} (${updated.referenceNumber}).`
      );
      setReleaseTarget(null);
      setUtrReference("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to release milestone."
      );
    } finally {
      setReleasing(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Milestone ID",
      "Consignment ID",
      "Vendor",
      "Amount (INR)",
      "Status",
      "Reason",
      "UTR / Reference",
      "Released By",
      "Released At",
      "Updated At",
    ];
    const rows = filtered.map((m) => [
      m.id,
      m.consignmentId,
      m.vendorName,
      m.amountInr,
      m.status,
      m.eligibilityReason,
      m.referenceNumber || "",
      m.releasedBy || "",
      m.releasedAt ? formatDateTime(m.releasedAt) : "",
      formatDateTime(m.updatedAt),
    ]);
    downloadCsvFile("SuryaNEXA-Payment-Milestones.csv", headers, rows);
    toast.success(`Exported ${filtered.length} payment milestones to CSV.`);
  };

  if (!canViewPayments) {
    return (
      <div className="space-y-5">
        <ManagementBreadcrumbs
          items={[
            { label: "Dashboard", href: "/management/dashboard" },
            { label: "Payments" },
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
            Payment milestone tracking and UTR release sign-off are restricted
            to Admin accounts.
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
          { label: "Payment Milestones" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Vendor Payment Milestones
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Tracking-only escrow ledger. Milestones unlock automatically once
            delivery is verified with zero open discrepancies.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          leftIcon={<Download className="h-4 w-4" />}
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
        >
          Export CSV
        </Button>
      </div>

      {/* Totals Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs font-bold uppercase tracking-wider text-zinc-500">
              Locked / Escrow
            </span>
            <Lock className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-zinc-950">
            {formatINR(totals.locked)}
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            {milestones.filter((m) => m.status === "LOCKED").length} pending
            delivery/resolution
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs font-bold uppercase tracking-wider text-amber-800">
              Eligible for Release
            </span>
            <Unlock className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-amber-950">
            {formatINR(totals.eligible)}
          </p>
          <p className="mt-1 font-sans text-xs text-amber-800">
            {milestones.filter((m) => m.status === "ELIGIBLE").length} awaiting
            admin UTR approval
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs font-bold uppercase tracking-wider text-emerald-800">
              Released
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-emerald-950">
            {formatINR(totals.released)}
          </p>
          <p className="mt-1 font-sans text-xs text-emerald-800">
            {milestones.filter((m) => m.status === "RELEASED").length} settled
            with UTR
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "ELIGIBLE", "LOCKED", "RELEASED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3.5 py-1.5 font-sans text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-[#16232e] text-white"
                  : "bg-white text-zinc-600 border border-[#ece8dc] hover:text-zinc-950"
              }`}
            >
              {st === "ALL" ? "All Milestones" : STATUS_BADGE[st].label}
            </button>
          ))}
        </div>

        <SearchSortBar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search consignment ID, vendor or UTR..."
          className="w-full md:w-80"
        />
      </div>

      {/* Milestone List */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
          <p className="font-sans text-sm text-zinc-500">
            No payment milestones match your filters.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const meta = STATUS_BADGE[m.status];
            return (
              <div
                key={m.id}
                className="flex flex-col gap-4 rounded-2xl border border-[#ece8dc] bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/management/consignments/${m.consignmentId}`}
                      className="font-display text-base font-bold text-emerald-700 hover:underline"
                    >
                      {m.consignmentId}
                    </Link>
                    <Badge variant={meta.variant} dot>
                      {meta.label}
                    </Badge>
                    {m.referenceNumber && (
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                        UTR: {m.referenceNumber}
                      </span>
                    )}
                  </div>
                  <p className="font-sans text-sm font-semibold text-zinc-900">
                    {m.vendorName}
                  </p>
                  <p className="font-sans text-xs text-zinc-600">
                    {m.eligibilityReason}
                  </p>
                  <p className="font-sans text-[11px] text-zinc-500">
                    {m.releasedBy && m.releasedAt
                      ? `Released by ${m.releasedBy} on ${formatDateTime(
                          m.releasedAt
                        )} IST`
                      : `Last updated ${formatDateTime(m.updatedAt)} IST`}
                  </p>
                </div>

                <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end shrink-0">
                  <p className="font-display text-lg sm:text-xl font-extrabold text-zinc-950">
                    {formatINR(m.amountInr)}
                  </p>

                  {m.status === "ELIGIBLE" && canRelease && (
                    <Button
                      type="button"
                      size="sm"
                      leftIcon={<IndianRupee className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setReleaseTarget(m);
                        setUtrReference("");
                      }}
                    >
                      Release Payment
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Release Modal */}
      <Modal
        isOpen={Boolean(releaseTarget)}
        onClose={() => setReleaseTarget(null)}
        title="Confirm Payment Milestone Release"
        description="Records an internal UTR / payment reference for tracking purposes."
        size="sm"
      >
        {releaseTarget && (
          <form onSubmit={handleReleaseSubmit} className="space-y-4">
            <div className="rounded-2xl bg-[#FAF8F3] border border-[#ece8dc] p-4 space-y-1">
              <p className="font-sans text-xs text-zinc-500">
                Consignment {releaseTarget.consignmentId}
              </p>
              <p className="font-display text-base font-bold text-zinc-950">
                {releaseTarget.vendorName}
              </p>
              <p className="font-display text-xl font-extrabold text-emerald-700">
                {formatINR(releaseTarget.amountInr)}
              </p>
            </div>

            <Input
              label="Bank Reference / UTR Number"
              required
              placeholder="e.g. SBINR2202612120091"
              value={utrReference}
              onChange={(e) => setUtrReference(e.target.value.toUpperCase())}
              hint="No live bank transfer runs in demo mode; UTR is stored on the consignment audit trail."
            />

            <div className="flex justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReleaseTarget(null)}
                disabled={releasing}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                isLoading={releasing}
                loadingText="Releasing..."
              >
                Mark as Released
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
