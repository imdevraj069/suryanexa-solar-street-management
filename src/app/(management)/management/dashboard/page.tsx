"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ClipboardCheck,
  Clock,
  MapPinned,
  Maximize2,
  ScrollText,
  ShieldCheck,
  Truck,
  UserCheck,
  Wrench,
} from "lucide-react";
/* Commented out alongside Pipeline Funnel chart:
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
*/
import { toast } from "sonner";
import { can } from "@/lib/permissions";
import { EASE_OUT } from "@/lib/constants";
import { formatElapsedAge } from "@/lib/formatters";
import { useNow } from "@/hooks/useNow";
import { alertService } from "@/services/management/alertService";
import { agentService } from "@/services/management/agentService";
import { surveyService } from "@/services/management/surveyService";
import {
  reportService,
  type ManagementDashboardSnapshot,
} from "@/services/management/reportService";
import { useStaff } from "@/features/management/context/StaffContext";
import { DynamicFleetMap } from "@/features/management/components/DynamicFleetMap";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

export default function ManagementDashboardPage() {
  const staff = useStaff();
  const nowMs = useNow(15000);
  const [snapshot, setSnapshot] = useState<ManagementDashboardSnapshot | null>(
    null
  );
  const [opsCounts, setOpsCounts] = useState({
    pendingSurveys: 0,
    totalSurveys: 0,
    activeAgents: 0,
    totalAgents: 0,
  });
  const [loading, setLoading] = useState(true);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [mobileFeedTab, setMobileFeedTab] = useState<"ATTENTION" | "ALERTS">(
    "ATTENTION"
  );
  const prefersReducedMotion = useReducedMotion();

  const canAckAlerts = can(staff.role, "tracking:manage_alerts");

  const loadSnapshot = useCallback(async () => {
    try {
      const [data, surveys, agentsRes] = await Promise.all([
        reportService.getDashboardSnapshot(),
        surveyService.list().catch(() => []),
        agentService.list().catch(() => ({ agents: [], projects: [] })),
      ]);
      setSnapshot(data);
      const pendingSurveys = surveys.filter(
        (s) => s.reviewStatus === "submitted" || s.reviewStatus === "under_review"
      ).length;
      const activeAgents = agentsRes.agents.filter((a) => a.status === "active").length;
      setOpsCounts({
        pendingSurveys,
        totalSurveys: surveys.length,
        activeAgents,
        totalAgents: agentsRes.agents.length,
      });
    } catch {
      toast.error("Failed to load operations dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSnapshot();
    }, 0);
    const onSync = () => void loadSnapshot();
    window.addEventListener("suryanexa:consignments-updated", onSync);
    window.addEventListener("suryanexa:trips-updated", onSync);
    window.addEventListener("suryanexa:alerts-updated", onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("suryanexa:consignments-updated", onSync);
      window.removeEventListener("suryanexa:trips-updated", onSync);
      window.removeEventListener("suryanexa:alerts-updated", onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [loadSnapshot]);

  const handleAcknowledge = async (alertId: string) => {
    setAcknowledgingId(alertId);
    try {
      await alertService.acknowledge(alertId);
      toast.success("Alert acknowledged");
      await loadSnapshot();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to acknowledge");
    } finally {
      setAcknowledgingId(null);
    }
  };

  if (loading || !snapshot) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="hidden h-28 rounded-2xl sm:block" />
          <Skeleton className="hidden h-28 rounded-2xl sm:block" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <CardSkeleton />
          </div>
          <div className="hidden lg:block lg:col-span-7">
            <CardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  const kpiCards = [
    {
      label: "Awaiting Verification",
      value: snapshot.kpis.awaitingVerification,
      sub: "Oldest-first queue",
      href: "/management/verification",
      icon: ShieldCheck,
      mobileImportant: true,
      surface:
        snapshot.kpis.awaitingVerification > 0 ? "amberWash" : "whiteMint",
    },
    {
      label: "In Transit",
      value: snapshot.kpis.inTransit,
      sub: "Active corridor trips",
      href: "/management/tracking",
      icon: Truck,
      mobileImportant: true,
      surface: "whiteMint",
    },
    {
      label: "Pending Surveys",
      value: opsCounts.pendingSurveys,
      sub: `${opsCounts.totalSurveys} total field submissions`,
      href: "/management/surveys",
      icon: ClipboardCheck,
      mobileImportant: true,
      surface: opsCounts.pendingSurveys > 0 ? "amberWash" : "mintWash",
    },
    {
      label: "Active Agents",
      value: `${opsCounts.activeAgents}/${opsCounts.totalAgents}`,
      sub: "Live field survey team",
      href: "/management/agents",
      icon: UserCheck,
      mobileImportant: true,
      surface: "mintWash",
    },
    {
      label: "Delayed (Past TAT)",
      value: snapshot.kpis.delayedPastTat,
      sub: "Halted or ETA breached",
      href: "/management/tracking",
      icon: Clock,
      mobileImportant: true,
      surface: snapshot.kpis.delayedPastTat > 0 ? "roseWash" : "whiteMint",
    },
    {
      label: "Sites Handed Over",
      value: `${snapshot.kpis.handoverCompleteSites}/${snapshot.kpis.totalSites}`,
      sub: "Across UP districts",
      href: "/management/installations",
      icon: Wrench,
      mobileImportant: false,
      surface: "whiteNeutral",
    },
  ] as const;

  const needsAttentionCount =
    snapshot.overdueVerifications.length +
    snapshot.expiringEwayConsignments.length +
    snapshot.haltedTrips.length;

  const needsAttentionBody =
    needsAttentionCount === 0 ? (
      <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-6 text-center text-xs text-zinc-500">
        No overdue verifications, expiring E-Way bills, or halted trucks.
      </div>
    ) : (
      <div className="stagger-rows space-y-2.5">
        {snapshot.overdueVerifications.map((c) => (
          <Link
            key={`ov-${c.id}`}
            href={`/management/verification/${c.id}`}
            className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 hover:border-amber-400 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Badge variant="amber" className="px-2 py-0.5 text-[10px]">
                  Overdue Queue
                </Badge>
                <span className="font-mono text-xs font-extrabold text-zinc-950">
                  {c.id}
                </span>
              </div>
              <p className="mt-1 truncate font-sans text-xs text-zinc-700">
                {c.traderBusinessName} · Queued{" "}
                {nowMs
                  ? formatElapsedAge(c.submittedAt || c.updatedAt, nowMs)
                  : "—"}
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-amber-800" />
          </Link>
        ))}

        {snapshot.expiringEwayConsignments.map((c) => (
          <Link
            key={`ewb-${c.id}`}
            href={
              c.status === "LOADED_PENDING_VERIFICATION"
                ? `/management/verification/${c.id}`
                : `/management/consignments/${c.id}`
            }
            className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-[#FCE8E6]/60 p-3 hover:border-rose-400 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Badge variant="red" className="px-2 py-0.5 text-[10px]">
                  EWB &lt;24h
                </Badge>
                <span className="font-mono text-xs font-extrabold text-zinc-950">
                  {c.id}
                </span>
              </div>
              <p className="mt-1 truncate font-sans text-xs text-zinc-700">
                EWB #{c.ewayBill?.ewayBillNumber} expires soon
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#C5221F]" />
          </Link>
        ))}

        {snapshot.haltedTrips.map((t) => (
          <Link
            key={`halt-${t.id}`}
            href={`/management/tracking?tripId=${t.id}`}
            className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-3 hover:border-rose-400 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Badge variant="red" className="px-2 py-0.5 text-[10px]">
                  {t.status === "HALTED" ? "Halted Truck" : "Route Alert"}
                </Badge>
                <span className="font-mono text-xs font-extrabold text-zinc-950">
                  {t.consignmentId}
                </span>
              </div>
              <p className="mt-1 truncate font-sans text-xs text-zinc-700">
                → {t.destinationSiteName} ·{" "}
                {nowMs ? formatElapsedAge(t.lastPingAt, nowMs) : "—"}
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-rose-700" />
          </Link>
        ))}
      </div>
    );

  const alertsFeedBody =
    snapshot.recentAlerts.length === 0 ? (
      <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-6 text-center text-xs text-zinc-500">
        No active telemetry or verification SLA alerts.
      </div>
    ) : (
      <div className="stagger-rows space-y-2.5">
        {snapshot.recentAlerts.map((alrt) => {
          const targetHref =
            alrt.entityType === "DISCREPANCY"
              ? `/management/discrepancies/${alrt.entityId}`
              : alrt.entityType === "TRIP"
              ? `/management/tracking?tripId=${alrt.entityId}`
              : alrt.type === "OVERDUE_VERIFICATION"
              ? `/management/verification/${alrt.entityId}`
              : `/management/consignments/${alrt.entityId}`;

          return (
            <div
              key={alrt.id}
              className="flex flex-col gap-2.5 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl",
                    alrt.severity === "CRITICAL" || alrt.severity === "HIGH"
                      ? "bg-[#FCE8E6] text-[#C5221F]"
                      : "bg-amber-100 text-amber-800"
                  )}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={targetHref}
                      className="font-display text-xs sm:text-sm font-bold text-zinc-950 hover:text-emerald-700"
                    >
                      {alrt.title}
                    </Link>
                    <Badge
                      variant={
                        alrt.status === "RESOLVED"
                          ? "green"
                          : alrt.status === "ACKNOWLEDGED"
                          ? "slate"
                          : alrt.severity === "CRITICAL"
                          ? "red"
                          : "amber"
                      }
                      className="px-2 py-0 text-[10px]"
                    >
                      {alrt.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-sans text-xs text-zinc-600">
                    {alrt.message}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {alrt.status === "OPEN" && canAckAlerts && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    isLoading={acknowledgingId === alrt.id}
                    onClick={() => handleAcknowledge(alrt.id)}
                    leftIcon={<Check className="h-3 w-3" />}
                  >
                    Acknowledge
                  </Button>
                )}
                <Link href={targetHref}>
                  <Button type="button" size="sm" variant="ghost">
                    Open
                  </Button>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-2.5 px-0.5">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Surya Sangam Command Center · Uttar Pradesh
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Operations Dashboard
          </h1>
        </div>

        {can(staff.role, "audit:view") && (
          <Link
            href="/management/audit"
            className="btn-press inline-flex h-9 items-center gap-2 rounded-full border border-zinc-200/80 bg-white px-3.5 font-sans text-xs font-semibold text-zinc-800 shadow-2xs transition-colors hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
          >
            <ScrollText className="h-3.5 w-3.5 text-emerald-700" />
            <span>Audit Log</span>
            <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
          </Link>
        )}
      </div>

      {/* KPI Grid (4 key KPIs on mobile, all 6 on sm+) */}
      <section
        aria-label="Operational KPIs"
        className="stagger-rows grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const cardStyles = {
            amberWash: {
              box: "bg-[#FFF3CC]",
              circle: "bg-[#FBE294] text-[#92540A]",
              title: "text-zinc-800",
              sub: "text-[#8C530E]",
            },
            mintWash: {
              box: "bg-[#DCF6E8]",
              circle: "bg-[#BEEAD3] text-[#0E6A41]",
              title: "text-zinc-800",
              sub: "text-[#0E6A41]",
            },
            roseWash: {
              box: "bg-[#FFE4E5]",
              circle: "bg-[#F9C6C9] text-[#9F1D20]",
              title: "text-zinc-800",
              sub: "text-[#9F1D20]",
            },
            whiteMint: {
              box: "bg-white",
              circle: "bg-[#E5F7EE] text-[#0E7A4B]",
              title: "text-zinc-700",
              sub: "text-zinc-500",
            },
            whiteRose: {
              box: "bg-white",
              circle: "bg-[#FCE8E6] text-[#C5221F]",
              title: "text-zinc-700",
              sub: "text-zinc-500",
            },
            whiteNeutral: {
              box: "bg-white",
              circle: "bg-zinc-100 text-zinc-700",
              title: "text-zinc-700",
              sub: "text-zinc-500",
            },
          }[card.surface];

          return (
            <Link
              key={card.label}
              href={card.href}
              className={cn(
                "group flex-col justify-between rounded-[18px] p-3 sm:p-4 shadow-xs transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:shadow-md motion-safe:hover:scale-[1.001]",
                card.mobileImportant ? "flex" : "hidden sm:flex",
                cardStyles.box
              )}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                    cardStyles.circle
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span
                  className={cn(
                    "font-sans text-[12px] font-medium leading-tight",
                    cardStyles.title
                  )}
                >
                  {card.label}
                </span>
              </div>

              <p className="mt-3 font-display text-xl sm:text-[25px] font-extrabold tracking-tight text-zinc-950">
                {card.value}
              </p>

              <p
                className={cn(
                  "mt-1.5 font-sans text-[11px] font-medium leading-snug",
                  cardStyles.sub
                )}
              >
                {card.sub}
              </p>
            </Link>
          );
        })}
      </section>

      {/* Live Fleet Map (full width while Pipeline Funnel graph is commented out) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/*
        Consignment Pipeline Funnel (Recharts)
        <section className="lg:col-span-6 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
                Consignment Pipeline Funnel
              </h2>
              <p className="font-sans text-xs text-zinc-500">
                Live breakdown from verification queue through delivery completion
              </p>
            </div>
            <Link
              href="/management/consignments"
              className="font-sans text-xs font-semibold text-emerald-700 hover:underline"
            >
              View All
            </Link>
          </div>

          <div className="h-64 w-full min-h-[256px]">
            <ResponsiveContainer width="100%" height={256} minWidth={220}>
              <BarChart
                data={snapshot.pipelineFunnel}
                margin={{ top: 8, right: 12, left: -18, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D4" vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: "#52525B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FAF8F3",
                    borderColor: "#E5E1D4",
                    borderRadius: "14px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={42}>
                  {snapshot.pipelineFunnel.map((entry) => (
                    <Cell key={entry.stage} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="border-t border-zinc-100 pt-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="font-display text-xs font-bold text-zinc-800">
                Sites by Installation Stage ({snapshot.kpis.totalSites})
              </span>
              <Link
                href="/management/installations"
                className="font-sans text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Open Sites
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {snapshot.sitesByStage.map((b) => (
                <Link
                  key={b.stage}
                  href={`/management/installations?stage=${b.stage}`}
                  className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] px-2.5 py-2 text-center hover:border-emerald-400"
                >
                  <p className="font-mono text-sm font-extrabold text-zinc-950">
                    {b.count}
                  </p>
                  <p className="truncate font-sans text-[10px] font-semibold text-zinc-600">
                    {b.label}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
        */}

        {/* Full-Width Live Fleet Map */}
        <section className="lg:col-span-12 rounded-2xl sm:rounded-3xl bg-white px-2.5 py-3.5 sm:p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base sm:text-lg font-bold text-zinc-950">
                <MapPinned className="h-4 w-4 text-emerald-700" />
                Live Fleet Map (Uttar Pradesh)
              </h2>
              <p className="font-sans text-xs text-zinc-500">
                {snapshot.activeTrips.length} active or arrived trucks plotted ·
                click any pin or open full tracking
              </p>
            </div>
            <Link
              href="/management/tracking"
              aria-label="Open full live fleet map"
              title="Open Full Map"
              className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 shadow-xs transition-colors hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <Maximize2 className="h-4 w-4" />
            </Link>
          </div>

          <DynamicFleetMap
            trips={snapshot.activeTrips}
            heightClassName="h-[340px] sm:h-[400px]"
            onSelectTrip={() => {}}
          />
        </section>
      </div>

      {/* Mobile: Single unified switchable card under map */}
      <section className="lg:hidden rounded-2xl sm:rounded-3xl bg-white px-3 py-3.5 sm:p-4 shadow-xs space-y-3 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-display text-sm sm:text-base font-bold text-zinc-950">
            {mobileFeedTab === "ATTENTION"
              ? `Needs Attention (${needsAttentionCount})`
              : "Live Telemetry & SLA Alerts Feed"}
          </h2>
          <button
            type="button"
            onClick={() =>
              setMobileFeedTab((prev) =>
                prev === "ATTENTION" ? "ALERTS" : "ATTENTION"
              )
            }
            aria-label={
              mobileFeedTab === "ATTENTION"
                ? "Switch to Live Telemetry & SLA Alerts Feed"
                : "Switch to Needs Attention"
            }
            className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1.5 font-sans text-[11px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
          >
            <ArrowLeftRight className="h-3 w-3 text-emerald-700" />
            <span>
              {mobileFeedTab === "ATTENTION"
                ? `SLA Alerts (${snapshot.recentAlerts.length})`
                : `Attention (${needsAttentionCount})`}
            </span>
          </button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mobileFeedTab}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.2,
              ease: EASE_OUT,
            }}
          >
            {mobileFeedTab === "ATTENTION" ? needsAttentionBody : alertsFeedBody}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Desktop: Needs Attention + Latest Alerts Feed */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-5">
        {/* Needs Attention */}
        <section className="lg:col-span-5 rounded-3xl bg-white p-4 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
              Needs Attention ({needsAttentionCount})
            </h2>
          </div>

          {needsAttentionBody}
        </section>

        {/* Alerts Feed (Latest 10) */}
        <section className="lg:col-span-7 rounded-3xl bg-white p-4 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
              Live Telemetry &amp; SLA Alerts Feed
            </h2>
          </div>

          {alertsFeedBody}
        </section>
      </div>
    </div>
  );
}
