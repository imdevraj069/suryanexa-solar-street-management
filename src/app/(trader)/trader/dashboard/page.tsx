"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import type { Consignment, DashboardSummary, User } from "@/types";
import { authService } from "@/services/trader/authService";
import { consignmentService } from "@/services/trader/traderConsignmentService";
import { formatINR } from "@/lib/formatters";
import { Button } from "@/components/ui/Button";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";

function summarizeProducts(item: Consignment): {
  headline: string;
  subline: string;
} {
  if (!item.items || item.items.length === 0) {
    return { headline: "No items added yet", subline: "0 line items" };
  }
  const totalUnits = item.items.reduce(
    (sum, line) => sum + (line.loadedQuantity ?? line.plannedQuantity),
    0
  );
  const parts = item.items.map(
    (line) =>
      `${line.productName} (x${line.loadedQuantity ?? line.plannedQuantity})`
  );
  return {
    headline: parts.join(", "),
    subline: `${item.items.length} ${
      item.items.length === 1 ? "line item" : "line items"
    } · ${totalUnits} units`,
  };
}

export default function TraderDashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [mySteps, setMySteps] = useState<
    Array<{
      id: string;
      step_key: string;
      step_label: string;
      consignments: { id: string; consignment_number: string } | null;
    }>
  >([]);
  const [myLoadingTasks, setMyLoadingTasks] = useState<
    Array<{
      id: string;
      consignment_id: string;
      title: string;
      vehicle_label: string | null;
      consignments: { id: string; consignment_number: string } | null;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const current = await authService.getCurrentUser();
      if (!current) return;
      setUser(current);
      const [data, stepsRes] = await Promise.all([
        consignmentService.getDashboardSummary(current.id),
        fetch("/api/trader/consignments", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setSummary(data);
      if (stepsRes?.mySteps) {
        setMySteps(stepsRes.mySteps);
      }
      if (stepsRes?.myLoadingTasks) {
        setMyLoadingTasks(stepsRes.myLoadingTasks);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard summary."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadDashboard]);

  const ongoingConsignments = useMemo(() => {
    if (!summary) return [];
    return summary.recentConsignments.filter(
      (c) => c.status !== "DELIVERED" && c.status !== "REJECTED"
    );
  }, [summary]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-9 w-60" />
          <Skeleton className="h-11 w-48 rounded-xl" />
        </div>
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-xs">
        <p className="font-display text-base font-bold text-rose-700">
          Unable to load dashboard
        </p>
        <p className="mt-1 font-sans text-xs text-zinc-600">
          {error || "Unexpected error"}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadDashboard}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          className="mt-4"
        >
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome & Primary CTA Banner */}
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-8 shadow-xl shadow-zinc-950/5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-700">
              {user?.yardCity || "Loading Yard Operations"}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
              Welcome, {user?.contactPerson || "Trader"}
            </h1>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              {user?.businessName} · Manage solar street-light stock, capture
              180s loading proof, and track Surya Sangam clearances.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link href="/trader/consignments/new">
              <Button
                type="button"
                variant="primary"
                size="lg"
                leftIcon={<PlusCircle className="h-4 w-4" />}
              >
                Start New Consignment
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* My Assigned Consignment Steps & Loading Tasks */}
      {(mySteps.length > 0 || myLoadingTasks.length > 0) && (
        <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-amber-950">
              My Assigned Tasks ({mySteps.length + myLoadingTasks.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {myLoadingTasks.map((lt) => {
              const cNum = lt.consignments?.consignment_number || "";
              return (
                <Link
                  key={lt.id}
                  href={`/trader/consignments/${cNum}?step=loading`}
                  className="flex items-center justify-between rounded-2xl border border-amber-200 bg-white px-4 py-3 text-xs hover:border-amber-400 transition"
                >
                  <div>
                    <p className="font-mono font-bold text-zinc-900">{cNum}</p>
                    <p className="text-zinc-700 font-semibold mt-0.5">{lt.title}</p>
                    {lt.vehicle_label && (
                      <p className="text-zinc-500 text-[11px]">{lt.vehicle_label}</p>
                    )}
                  </div>
                  <span className="rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white">
                    Load &amp; Record
                  </span>
                </Link>
              );
            })}
            {mySteps.map((st) => {
              const cNum = st.consignments?.consignment_number || "";
              return (
                <Link
                  key={st.id}
                  href={`/trader/consignments/${cNum}?step=${st.step_key}`}
                  className="flex items-center justify-between rounded-2xl border border-amber-200 bg-white px-4 py-3 text-xs hover:border-amber-400 transition"
                >
                  <div>
                    <p className="font-mono font-bold text-zinc-900">{cNum}</p>
                    <p className="text-zinc-600 mt-0.5">{st.step_label}</p>
                  </div>
                  <span className="rounded-full bg-amber-600 px-3 py-1 font-semibold text-white">
                    Complete Step
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Ongoing Consignments Section */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
            Ongoing Consignments
          </h2>

          <Link
            href="/trader/consignments"
            className="inline-flex items-center gap-1 font-sans text-xs sm:text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline underline-offset-4"
          >
            <span>View all</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {ongoingConsignments.length === 0 ? (
          <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 sm:p-10 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/70">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h3 className="mt-3 font-display text-base sm:text-lg font-bold text-zinc-950">
              No ongoing consignments
            </h3>
            <p className="mx-auto mt-1 max-w-md font-sans text-xs sm:text-sm text-zinc-600">
              Start a new consignment to attach E-Way Bill details, vehicle
              plate photo, and 60–180s yard loading proof.
            </p>
            <div className="mt-5">
              <Link href="/trader/consignments/new">
                <Button
                  type="button"
                  leftIcon={<PlusCircle className="h-4 w-4" />}
                >
                  Start New Consignment
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Unified Table View (lg+) */}
            <div className="hidden lg:block overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-xl shadow-zinc-950/5">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-200/80 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="py-3.5 pl-6 pr-3 whitespace-nowrap">
                        Consignment ID
                      </th>
                      <th className="px-3 py-3.5">Products &amp; Quantity</th>
                      <th className="px-3 py-3.5 whitespace-nowrap">
                        Delivery Location
                      </th>
                      <th className="px-3 py-3.5 whitespace-nowrap">
                        Partner &amp; Vehicle No.
                      </th>
                      <th className="px-3 py-3.5 whitespace-nowrap">Date</th>
                      <th className="px-3 py-3.5 whitespace-nowrap">Amount</th>
                      <th className="px-3 py-3.5 whitespace-nowrap">Status</th>
                      <th className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="stagger-rows divide-y divide-zinc-200/70">
                  {ongoingConsignments.map((item) => {
                    const { headline, subline } = summarizeProducts(item);
                    const isDraft = item.status === "DRAFT";
                    const href = isDraft
                      ? `/trader/consignments/new?draftId=${item.id}`
                      : `/trader/consignments/${item.id}`;

                    return (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-zinc-50/70"
                      >
                        <td className="py-4 pl-6 pr-3 align-middle whitespace-nowrap">
                          <Link
                            href={href}
                            className="font-mono text-xs sm:text-sm font-bold text-zinc-950 hover:text-emerald-700"
                          >
                            {item.id}
                          </Link>
                        </td>

                        <td className="max-w-[260px] px-3 py-4 align-middle">
                          <p
                            className="truncate font-sans text-xs sm:text-[13px] font-medium text-zinc-900"
                            title={headline}
                          >
                            {headline}
                          </p>
                          <p className="mt-0.5 font-sans text-[11px] text-zinc-400">
                            {subline}
                          </p>
                        </td>

                        <td className="px-3 py-4 align-middle whitespace-nowrap">
                          <span className="font-sans text-xs sm:text-[13px] font-medium text-zinc-800">
                            {item.ewayBill?.toState || "Not set"}
                          </span>
                        </td>

                        <td className="px-3 py-4 align-middle whitespace-nowrap">
                          <p className="font-sans text-xs sm:text-[13px] font-medium text-zinc-900">
                            {item.driver?.name || "Unassigned"}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                            {item.vehicle?.registrationNumber || "Vehicle pending"}
                          </p>
                        </td>

                        <td className="px-3 py-4 align-middle whitespace-nowrap font-mono text-xs text-zinc-600">
                          {item.updatedAt.slice(0, 10)}
                        </td>

                        <td className="px-3 py-4 align-middle whitespace-nowrap font-mono text-xs sm:text-sm font-extrabold text-zinc-950">
                          {item.ewayBill?.invoiceValue
                            ? formatINR(item.ewayBill.invoiceValue)
                            : "—"}
                        </td>

                        <td className="px-3 py-4 align-middle whitespace-nowrap">
                          <ConsignmentStatusBadge status={item.status} short />
                        </td>

                        <td className="py-4 pl-3 pr-6 align-middle text-right whitespace-nowrap">
                          <Link
                            href={href}
                            className={
                              isDraft
                                ? "btn-press inline-flex items-center justify-center rounded-full bg-emerald-700 px-4 py-1.5 font-sans text-xs font-semibold text-white hover:bg-emerald-800"
                                : "btn-press inline-flex items-center justify-center rounded-full bg-zinc-100 px-4 py-1.5 font-sans text-xs font-semibold text-zinc-800 hover:bg-zinc-200"
                            }
                          >
                            {isDraft ? "Resume" : "Track"}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile / Tablet Separated Order Cards (< lg) */}
            <div className="stagger-rows space-y-3 lg:hidden">
              {ongoingConsignments.map((item) => {
                const { headline, subline } = summarizeProducts(item);
                const isDraft = item.status === "DRAFT";
                const href = isDraft
                  ? `/trader/consignments/new?draftId=${item.id}`
                  : `/trader/consignments/${item.id}`;

                return (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Link
                          href={href}
                          className="font-mono text-sm font-bold text-zinc-950"
                        >
                          {item.id}
                        </Link>
                        <p className="font-mono text-[11px] text-zinc-400">
                          {item.updatedAt.slice(0, 10)}
                        </p>
                      </div>
                      <ConsignmentStatusBadge status={item.status} short />
                    </div>

                    <div>
                      <p className="font-sans text-xs font-medium text-zinc-900 line-clamp-2">
                        {headline}
                      </p>
                      <p className="mt-0.5 font-sans text-[11px] text-zinc-400">
                        {subline}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200/70 bg-zinc-50 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Delivery Location
                        </p>
                        <p className="mt-0.5 truncate font-medium text-zinc-900">
                          {item.ewayBill?.toState || "Not set"}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Partner &amp; Vehicle
                        </p>
                        <p className="mt-0.5 truncate font-medium text-zinc-900">
                          {item.driver?.name || "Unassigned"}
                        </p>
                        <p className="truncate font-mono text-[11px] text-zinc-500">
                          {item.vehicle?.registrationNumber || "Vehicle pending"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-zinc-100 pt-3">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Amount
                        </p>
                        <p className="font-mono text-sm font-extrabold text-zinc-950">
                          {item.ewayBill?.invoiceValue
                            ? formatINR(item.ewayBill.invoiceValue)
                            : "—"}
                        </p>
                      </div>

                      <Link
                        href={href}
                        className={
                          isDraft
                            ? "btn-press inline-flex items-center justify-center rounded-full bg-emerald-700 px-4 py-2 font-sans text-xs font-semibold text-white hover:bg-emerald-800"
                            : "btn-press inline-flex items-center justify-center rounded-full bg-zinc-100 px-4 py-2 font-sans text-xs font-semibold text-zinc-800 hover:bg-zinc-200"
                        }
                      >
                        {isDraft ? "Resume" : "Track"}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {summary.approvedOrTransitCount > 0 && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              <span className="font-bold">{summary.approvedOrTransitCount}</span>{" "}
              consignment(s) already approved or in transit under Surya NEXA
              monitoring.
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
