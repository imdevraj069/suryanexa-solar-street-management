"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  RefreshCw,
  Truck,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface SummaryStats {
  orgName: string;
  projectCount: number;
  shipmentCount: number;
  pendingReceiptCount: number;
  discrepancyCount: number;
  installTaskCount: number;
  reviewTaskCount: number;
  teamCount: number;
}

export default function VendorDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<SummaryStats>({
    orgName: "Vendor Operations",
    projectCount: 0,
    shipmentCount: 0,
    pendingReceiptCount: 0,
    discrepancyCount: 0,
    installTaskCount: 0,
    reviewTaskCount: 0,
    teamCount: 0,
  });

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: member } = await supabase
        .from("organization_members")
        .select("organization_id, organizations!inner(name)")
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle();

      if (!member?.organization_id) return;
      const orgId = member.organization_id as string;
      const orgRaw = member.organizations;
      const orgName =
        (Array.isArray(orgRaw) ? orgRaw[0] : orgRaw)?.name ||
        "Vendor Operations";

      const [{ data: pkgs }, { data: memRows }] = await Promise.all([
        supabase
          .from("supply_packages")
          .select("id, project_id")
          .eq("vendor_org_id", orgId),
        supabase
          .from("organization_members")
          .select("user_id")
          .eq("organization_id", orgId)
          .eq("status", "active"),
      ]);

      const pkgIds = (pkgs ?? []).map((p) => p.id as string);
      const projIds = Array.from(
        new Set((pkgs ?? []).map((p) => p.project_id as string))
      );

      let shipmentCount = 0;
      let pendingReceiptCount = 0;
      let discrepancyCount = 0;
      let installTaskCount = 0;
      let reviewTaskCount = 0;

      if (pkgIds.length > 0) {
        const { data: consRows } = await supabase
          .from("consignments")
          .select("id, status, trips(id, status)")
          .in("supply_package_id", pkgIds);

        const cIds = (consRows ?? []).map((c) => c.id as string);
        for (const c of consRows ?? []) {
          const trips = (c.trips as Array<{ status: string }>) ?? [];
          shipmentCount += trips.length;
          if (
            ["cleared", "in_transit", "partially_received"].includes(
              c.status as string
            )
          ) {
            pendingReceiptCount += Math.max(
              0,
              trips.filter((t) =>
                ["assigned", "active"].includes(t.status)
              ).length
            );
          }
        }

        if (cIds.length > 0) {
          const { count } = await supabase
            .from("discrepancies")
            .select("id", { count: "exact", head: true })
            .in("consignment_id", cIds)
            .eq("status", "open");
          discrepancyCount = count ?? 0;
        }
      }

      if (projIds.length > 0) {
        const { data: survRows } = await supabase
          .from("surveys")
          .select("id")
          .in("project_id", projIds)
          .eq("review_status", "approved");
        const sIds = (survRows ?? []).map((s) => s.id as string);
        if (sIds.length > 0) {
          const { data: taskRows } = await supabase
            .from("installation_tasks")
            .select("id, status")
            .in("survey_id", sIds);
          installTaskCount = (taskRows ?? []).length;
          reviewTaskCount = (taskRows ?? []).filter(
            (t) => t.status === "submitted_for_review"
          ).length;
        }
      }

      setStats({
        orgName,
        projectCount: projIds.length,
        shipmentCount,
        pendingReceiptCount,
        discrepancyCount,
        installTaskCount,
        reviewTaskCount,
        teamCount: (memRows ?? []).length,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-sky-700">
              Vendor Operations Portal
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
              {stats.orgName}
            </h1>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              Track incoming shipments, record delivery receipts, manage central warehouse stock, and coordinate installers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadSummary()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            <Link href="/vendor/team">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<UserPlus className="h-3.5 w-3.5" />}
              >
                Onboard Installer
              </Button>
            </Link>
            <Link href="/vendor/receipts">
              <Button
                type="button"
                size="sm"
                className="bg-[#16232e] hover:bg-[#1e2f3d] text-white"
                leftIcon={<PackageCheck className="h-3.5 w-3.5 text-sky-400" />}
              >
                Incoming Receipts
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Link
          href="/vendor/warehouse"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs hover:border-sky-300 transition"
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase text-zinc-500">
            <ClipboardList className="h-4 w-4 text-sky-600" /> Projects
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-zinc-950">
            {stats.projectCount}
          </div>
        </Link>

        <Link
          href="/vendor/receipts"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs hover:border-sky-300 transition"
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase text-zinc-500">
            <Truck className="h-4 w-4 text-sky-600" /> Shipments
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-zinc-950">
            {stats.shipmentCount}
          </div>
        </Link>

        <Link
          href="/vendor/receipts"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs hover:border-amber-300 transition"
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase text-zinc-500">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> Discrepancies
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-zinc-950">
            {stats.discrepancyCount}
          </div>
        </Link>

        <Link
          href="/vendor/installations"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs hover:border-sky-300 transition"
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase text-zinc-500">
            <Wrench className="h-4 w-4 text-sky-600" /> Install Tasks
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-zinc-950">
            {stats.installTaskCount}
          </div>
        </Link>

        <Link
          href="/vendor/team"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs hover:border-sky-300 transition"
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase text-zinc-500">
            <Users className="h-4 w-4 text-sky-600" /> Team Size
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-zinc-950">
            {stats.teamCount}
          </div>
        </Link>
      </section>

      {/* Action Needed Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          href="/vendor/receipts"
          className="group rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-xs hover:border-sky-300 transition flex flex-col justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sky-700 font-semibold text-xs uppercase tracking-wide">
              <PackageCheck className="h-4 w-4" />
              Incoming Deliveries
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-950">
              {stats.pendingReceiptCount} Shipment(s) Awaiting Receipt
            </h2>
            <p className="text-xs text-zinc-500">
              Track live vehicles, verify unloaded quantities, and report shortages or damage per shipment.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 group-hover:underline">
            Open Receipts &amp; Tracking <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/vendor/warehouse"
          className="group rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-xs hover:border-sky-300 transition flex flex-col justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sky-700 font-semibold text-xs uppercase tracking-wide">
              <Boxes className="h-4 w-4" />
              Warehouse &amp; Clusters
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Stock Ledger &amp; E-Way Bills
            </h2>
            <p className="text-xs text-zinc-500">
              Manage central stock balances, plan cluster dispatch, and archive E-Way bill documents.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 group-hover:underline">
            Open Warehouse <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/vendor/installations"
          className="group rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-xs hover:border-sky-300 transition flex flex-col justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sky-700 font-semibold text-xs uppercase tracking-wide">
              <CheckCircle2 className="h-4 w-4" />
              Installations &amp; Evidence
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-950">
              {stats.reviewTaskCount} Task(s) Ready for Review
            </h2>
            <p className="text-xs text-zinc-500">
              Define dynamic installation stages, assign poles to Flutter installers, and inspect evidence.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 group-hover:underline">
            Open Installations <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </section>
    </div>
  );
}
