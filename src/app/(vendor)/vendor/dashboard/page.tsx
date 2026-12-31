"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Clock,
  Factory,
  FileCheck2,
  GitFork,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { EASE_OUT } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import {
  getShipmentProgress,
  isSplitConsignment,
} from "@/lib/shipments";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { useVendor } from "@/features/vendor/context/VendorContext";
import {
  vendorPortalService,
  type VendorDashboardSummary,
} from "@/services/vendor/vendorPortalService";

export default function VendorDashboardPage() {
  const { vendor } = useVendor();
  const [data, setData] = useState<VendorDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const summary = await vendorPortalService.getDashboard();
      setData(summary);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-72" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: "New POs Awaiting",
      value: data.newPosAwaitingResponse,
      icon: ClipboardList,
      tone: "text-amber-700 bg-amber-100",
      href: "/vendor/purchase-orders",
    },
    {
      label: "In Production",
      value: data.inProduction,
      icon: Factory,
      tone: "text-zinc-700 bg-zinc-100",
      href: "/vendor/purchase-orders",
    },
    {
      label: "At-Risk (TAT)",
      value: data.atRiskTat,
      icon: AlertTriangle,
      tone: "text-rose-700 bg-rose-100",
      href: "/vendor/purchase-orders",
    },
    {
      label: "Ready to Dispatch",
      value: data.readyForDispatch,
      icon: Truck,
      tone: "text-emerald-700 bg-emerald-100",
      href: "/vendor/dispatch/new",
    },
    {
      label: "Open Discrepancies",
      value: data.openDiscrepancies,
      icon: AlertTriangle,
      tone: "text-rose-700 bg-rose-100",
      href: "/vendor/discrepancies",
    },
    {
      label: "Warranty Docs Due",
      value: data.pendingWarrantyDocs,
      icon: FileCheck2,
      tone: "text-amber-700 bg-amber-100",
      href: "/vendor/documents",
    },
    {
      label: "Incomplete Ongoing",
      value: data.incompleteOngoingConsignments.length,
      icon: Clock,
      tone: "text-amber-700 bg-amber-100",
      href: "#vendor-incomplete-consignments",
    },
    {
      label: "Ongoing Consignments",
      value: data.ongoingConsignments.length,
      icon: Truck,
      tone: "text-emerald-700 bg-emerald-100",
      href: "#vendor-ongoing-consignments",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          {vendor?.company || "Vendor Dashboard"}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Overview of your Surya Sangam Purchase Orders, dispatches, and warranty submissions.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {kpis.map((k, idx) => {
          const Icon = k.icon;
          return (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.03, ease: EASE_OUT }}
            >
              <Link
                href={k.href}
                className="flex h-full flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm hover:border-emerald-300 hover:shadow-md transition-all"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${k.tone}`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                </div>
                <div className="mt-3">
                  <p className="font-display text-xl font-extrabold text-zinc-950 sm:text-2xl">
                    {k.value}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-zinc-500">
                    {k.label}
                  </p>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Incomplete Ongoing Consignments */}
        <section
          id="vendor-incomplete-consignments"
          className="rounded-2xl border border-amber-200/90 bg-white p-5 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-700" />
              <h2 className="font-display text-base font-bold text-zinc-950">
                Incomplete Ongoing Consignments
              </h2>
              <Badge variant="amber" className="font-mono">
                {data.incompleteOngoingConsignments.length}
              </Badge>
            </div>
            <Link
              href="/vendor/dispatch/new"
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              New dispatch
            </Link>
          </div>

          {data.incompleteOngoingConsignments.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No incomplete consignments — all active dispatches have been sent.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.incompleteOngoingConsignments.map((c) => {
                const isSplit = isSplitConsignment(c);
                const progress = getShipmentProgress(c);
                return (
                  <Link
                    key={c.id}
                    href={`/vendor/consignments/${c.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/70 bg-amber-50/40 px-3.5 py-3 hover:border-amber-300 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {c.id}
                        </span>
                        <Badge variant="amber">
                          {c.status.replaceAll("_", " ")}
                        </Badge>
                        {isSplit && (
                          <Badge variant="emerald" className="font-mono text-[10px]">
                            <GitFork className="h-2.5 w-2.5" />
                            {progress.submitted}/{progress.total} Sent
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-600">
                        {isSplit && progress.isPartiallySubmitted
                          ? `${progress.pending} shipment(s) awaiting loading video`
                          : c.resubmissionReason ||
                            `${c.items.length} products · Updated ${formatDateTime(
                              c.updatedAt
                            )}`}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-amber-800">
                      Continue →
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Ongoing Consignments */}
        <section
          id="vendor-ongoing-consignments"
          className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-700" />
              <h2 className="font-display text-base font-bold text-zinc-950">
                Ongoing Consignments
              </h2>
              <Badge variant="emerald" className="font-mono">
                {data.ongoingConsignments.length}
              </Badge>
            </div>
            <Link
              href="/vendor/consignments"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View all
            </Link>
          </div>

          {data.ongoingConsignments.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No ongoing consignments currently in verification or transit.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.ongoingConsignments.map((c) => {
                const isSplit = isSplitConsignment(c);
                const progress = getShipmentProgress(c);
                return (
                  <Link
                    key={c.id}
                    href={`/vendor/consignments/${c.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-3 hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {c.id}
                        </span>
                        <Badge variant="green">
                          {c.status.replaceAll("_", " ")}
                        </Badge>
                        {isSplit && (
                          <Badge variant="emerald" className="font-mono text-[10px]">
                            <GitFork className="h-2.5 w-2.5" />
                            {progress.submitted}/{progress.total} Shipments
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-600">
                        {c.poId ? `${c.poId} · ` : ""}
                        Vehicle {c.vehicle?.registrationNumber || "—"} ·{" "}
                        {formatDateTime(c.updatedAt)}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Needs Your Action ({data.needsAction.length})
          </h2>
          {data.needsAction.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">
              All POs, agreements, updates, and warranty docs are up to date.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.needsAction.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-3 hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-zinc-900">
                        {item.title}
                      </p>
                      <Badge
                        variant={
                          item.severity === "rose"
                            ? "red"
                            : item.severity === "amber"
                              ? "amber"
                              : "green"
                        }
                      >
                        {item.dueLabel}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-600">
                      {item.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-zinc-950">
              Recent Activity
            </h2>
            <Link
              href="/vendor/notifications"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View all
            </Link>
          </div>
          {data.recentActivity.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No recent activity.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.recentActivity.map((act) => (
                <Link
                  key={act.id}
                  href={act.href || "/vendor/notifications"}
                  className="block rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-2.5 hover:bg-zinc-100/70"
                >
                  <p className="text-xs font-bold text-zinc-900">{act.title}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {formatDateTime(act.timestamp)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
