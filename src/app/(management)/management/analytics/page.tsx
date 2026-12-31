"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FolderKanban,
  Layers,
  RefreshCw,
  Search,
  Table2,
  Truck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { EASE_OUT } from "@/lib/constants";
import { agentService } from "@/services/management/agentService";
import { clusterService } from "@/services/management/clusterService";
import { driverService } from "@/services/management/driverService";
import { surveyService } from "@/services/management/surveyService";
import type {
  FieldAgent,
  LocationCluster,
  Project,
  SiteSurvey,
  TruckDriver,
} from "@/types";

type RangeKey = "7d" | "30d" | "90d" | "all";
const PIE_COLORS = ["#059669", "#2563eb", "#d97706", "#16232e", "#e11d48"];

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#16232e] px-3 py-2 text-xs text-white shadow-xl">
      {label && <p className="mb-1 font-mono text-[10px] font-semibold text-zinc-300">{label}</p>}
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-300 capitalize">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || "#10b981" }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-bold tabular-nums">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const prefersReduced = useReducedMotion();
  const [range, setRange] = useState<RangeKey>("all");
  const [projectId, setProjectId] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [villageView, setVillageView] = useState<"chart" | "table">("chart");
  const [villageSearch, setVillageSearch] = useState("");
  const [series, setSeries] = useState({ approved: true, pending: true, rejected: true });

  const [surveys, setSurveys] = useState<SiteSurvey[]>([]);
  const [agents, setAgents] = useState<FieldAgent[]>([]);
  const [drivers, setDrivers] = useState<TruckDriver[]>([]);
  const [clusters, setClusters] = useState<LocationCluster[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadedAtMs, setLoadedAtMs] = useState(0);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [srv, agRes, drvRes, clRes] = await Promise.all([
        surveyService.list(),
        agentService.list(),
        driverService.list(),
        clusterService.loadAll(),
      ]);
      setSurveys(srv);
      setAgents(agRes.agents);
      setProjects(agRes.projects);
      setDrivers(drvRes.drivers);
      setClusters(clRes.clusters);
      setLoadedAtMs(Date.now());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const scopedSurveys = useMemo(() => {
    const cutoff =
      loadedAtMs === 0
        ? 0
        : range === "7d"
        ? loadedAtMs - 7 * 86400 * 1000
        : range === "30d"
        ? loadedAtMs - 30 * 86400 * 1000
        : range === "90d"
        ? loadedAtMs - 90 * 86400 * 1000
        : 0;

    return surveys.filter((s) => {
      if (projectId !== "all" && s.projectId !== projectId) return false;
      if (cutoff && new Date(s.submittedAt).getTime() < cutoff) return false;
      return true;
    });
  }, [surveys, range, projectId, loadedAtMs]);

  const kpis = useMemo(() => {
    const total = scopedSurveys.length;
    const approved = scopedSurveys.filter((s) => s.reviewStatus === "approved").length;
    const activeDrivers = drivers.filter((d) => d.isActive).length;
    return {
      totalSurveys: total,
      approvedSurveys: approved,
      approvalRate: total > 0 ? Math.round((approved / total) * 100) : 0,
      activeDrivers,
      totalDrivers: drivers.length,
      totalAgents: agents.length,
      totalClusters: clusters.length,
      totalProjects: projects.length,
    };
  }, [scopedSurveys, drivers, agents, clusters, projects]);

  const trendData = useMemo(() => {
    const map = new Map<string, { date: string; approved: number; pending: number; rejected: number }>();
    scopedSurveys.forEach((s) => {
      const date = s.submittedAt.slice(0, 10);
      const bucket = map.get(date) ?? { date, approved: 0, pending: 0, rejected: 0 };
      if (s.reviewStatus === "approved") bucket.approved += 1;
      else if (s.reviewStatus === "rejected") bucket.rejected += 1;
      else bucket.pending += 1;
      map.set(date, bucket);
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [scopedSurveys]);

  const byProjectData = useMemo(() => {
    const map = new Map<string, { name: string; total: number; approved: number }>();
    scopedSurveys.forEach((s) => {
      const row = map.get(s.projectId) ?? {
        name: s.projectName.length > 18 ? `${s.projectName.slice(0, 18)}…` : s.projectName,
        total: 0,
        approved: 0,
      };
      row.total += 1;
      if (s.reviewStatus === "approved") row.approved += 1;
      map.set(s.projectId, row);
    });
    return Array.from(map.values());
  }, [scopedSurveys]);

  const statusBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    scopedSurveys.forEach((s) => {
      const key = s.reviewStatus.replace("_", " ");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [scopedSurveys]);

  const villageStats = useMemo(() => {
    const map = new Map<string, { name: string; total: number; approved: number }>();
    scopedSurveys.forEach((s) => {
      const row = map.get(s.villageName) ?? { name: s.villageName, total: 0, approved: 0 };
      row.total += 1;
      if (s.reviewStatus === "approved") row.approved += 1;
      map.set(s.villageName, row);
    });
    const q = villageSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((v) => !q || v.name.toLowerCase().includes(q))
      .sort((a, b) => b.total - a.total);
  }, [scopedSurveys, villageSearch]);

  const handleExportCsv = () => {
    const rows = [
      ["Village", "Total Surveys", "Approved", "Approval Rate (%)"],
      ...villageStats.map((v) => [
        v.name,
        String(v.total),
        String(v.approved),
        String(v.total > 0 ? Math.round((v.approved / v.total) * 100) : 0),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `suryanexa-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Analytics CSV exported.");
  };

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="space-y-5"
    >
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Analytics" },
        ]}
      />

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Operations Analytics
          </h1>
          <p className="mt-1 font-sans text-xs text-zinc-600 sm:text-sm">
            Survey velocity, approval rates, village coverage, and fleet readiness across projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadAll()}
          >
            Refresh
          </Button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-400" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white p-1 shadow-2xs">
          {(["7d", "30d", "90d", "all"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`rounded-full px-3.5 py-1.5 font-sans text-xs font-bold uppercase transition-colors cursor-pointer ${
                range === key
                  ? "bg-[#16232e] text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              {key === "all" ? "All Time" : key}
            </button>
          ))}
        </div>
        <Select
          aria-label="Filter analytics by project"
          value={projectId}
          onChange={setProjectId}
          options={[
            { value: "all", label: "All Projects" },
            ...projects.map((p) => ({ value: p.id, label: `${p.code} — ${p.name}` })),
          ]}
          triggerClassName="w-64"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6 stagger-rows">
            {[
              { label: "Total Surveys", value: kpis.totalSurveys, icon: ClipboardCheck, tone: "text-zinc-950" },
              { label: "Approval Rate", value: `${kpis.approvalRate}%`, icon: CheckCircle2, tone: "text-emerald-700" },
              { label: "Active Drivers", value: `${kpis.activeDrivers}/${kpis.totalDrivers}`, icon: Truck, tone: "text-zinc-950" },
              { label: "Field Agents", value: kpis.totalAgents, icon: Users, tone: "text-zinc-950" },
              { label: "Clusters", value: kpis.totalClusters, icon: Layers, tone: "text-amber-700" },
              { label: "Projects", value: kpis.totalProjects, icon: FolderKanban, tone: "text-zinc-950" },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-sans text-[11px] font-semibold text-zinc-500">
                      {kpi.label}
                    </p>
                    <Icon className="h-3.5 w-3.5 text-zinc-400" />
                  </div>
                  <p className={`mt-2 font-display text-2xl font-extrabold tabular-nums ${kpi.tone}`}>
                    {kpi.value}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Survey Trend Area Chart */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-950">
                    Survey Review Trend
                  </h2>
                  <p className="font-sans text-xs text-zinc-500">
                    Daily submissions grouped by review decision.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ["approved", "Approved", "bg-emerald-600"],
                      ["pending", "Pending", "bg-amber-500"],
                      ["rejected", "Rejected", "bg-rose-600"],
                    ] as const
                  ).map(([key, label, dot]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSeries((p) => ({ ...p, [key]: !p[key] }))}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        series[key]
                          ? "border-zinc-300 bg-zinc-50 text-zinc-900"
                          : "border-zinc-200 bg-white text-zinc-400"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${dot}`} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#71717a" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
                    <Tooltip content={<ChartTooltip />} />
                    {series.approved && (
                      <Area
                        type="monotone"
                        dataKey="approved"
                        stroke="#059669"
                        fill="#059669"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                    )}
                    {series.pending && (
                      <Area
                        type="monotone"
                        dataKey="pending"
                        stroke="#d97706"
                        fill="#d97706"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    )}
                    {series.rejected && (
                      <Area
                        type="monotone"
                        dataKey="rejected"
                        stroke="#e11d48"
                        fill="#e11d48"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Review Status Pie */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-zinc-950">
                Status Breakdown
              </h2>
              <p className="font-sans text-xs text-zinc-500">
                Share of surveys by current review state.
              </p>
              <div className="mt-3 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {statusBreakdown.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {statusBreakdown.map((item, idx) => (
                  <Badge key={item.name} variant="zinc">
                    <span
                      className="mr-1.5 inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="capitalize">{item.name}</span>: {item.value}
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Row: By Project + Top Villages */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* By Project Bar Chart */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-950">
                    Surveys by Project
                  </h2>
                  <p className="font-sans text-xs text-zinc-500">
                    Total vs approved poles per project.
                  </p>
                </div>
                <Link
                  href="/management/surveys"
                  className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byProjectData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="total" fill="#16232e" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="approved" fill="#059669" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Villages (Chart / Table toggle) */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-zinc-950">
                  Village Coverage
                </h2>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 items-center rounded-full border border-zinc-200 bg-zinc-50 px-3">
                    <Search className="mr-1.5 h-3.5 w-3.5 text-zinc-400" />
                    <input
                      value={villageSearch}
                      onChange={(e) => setVillageSearch(e.target.value)}
                      placeholder="Filter village..."
                      className="w-28 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5">
                    <button
                      type="button"
                      aria-label="Chart view"
                      onClick={() => setVillageView("chart")}
                      className={`rounded-full p-1.5 cursor-pointer ${
                        villageView === "chart" ? "bg-[#16232e] text-white" : "text-zinc-500"
                      }`}
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Table view"
                      onClick={() => setVillageView("table")}
                      className={`rounded-full p-1.5 cursor-pointer ${
                        villageView === "table" ? "bg-[#16232e] text-white" : "text-zinc-500"
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {villageView === "chart" ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={villageStats} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={95}
                        tick={{ fontSize: 11, fill: "#52525b" }}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="total" fill="#16232e" radius={[0, 6, 6, 0]} />
                      <Bar dataKey="approved" fill="#059669" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto surya-scrollbar">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-100 text-[10px] font-bold uppercase text-zinc-500">
                      <tr>
                        <th className="py-2">Village</th>
                        <th className="py-2 text-right">Total</th>
                        <th className="py-2 text-right">Approved</th>
                        <th className="py-2 text-right">Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {villageStats.map((v) => (
                        <tr key={v.name}>
                          <td className="py-2 font-semibold text-zinc-900">{v.name}</td>
                          <td className="py-2 text-right font-mono tabular-nums">{v.total}</td>
                          <td className="py-2 text-right font-mono text-emerald-700 tabular-nums">
                            {v.approved}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {v.total > 0 ? Math.round((v.approved / v.total) * 100) : 0}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </motion.div>
  );
}
