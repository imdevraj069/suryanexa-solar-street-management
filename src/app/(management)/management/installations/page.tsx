"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { InstallationStageKey, Project, Site } from "@/types";
import { INSTALLATION_STAGES } from "@/lib/constants";
import { formatElapsedAge } from "@/lib/formatters";
import { useNow } from "@/hooks/useNow";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { installationService } from "@/services/management/installationService";
import { qcService } from "@/services/management/qcService";
import { DynamicFleetMap } from "@/features/management/components/DynamicFleetMap";
import { InstallationsQcNav } from "@/features/management/components/InstallationsQcNav";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";

function InstallationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStage = searchParams.get("stage") as InstallationStageKey | null;
  const nowMs = useNow(30000);

  const [projects, setProjects] = useState<Project[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [allSites, setAllSites] = useState<Site[]>([]);
  const [warrantyCount, setWarrantyCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState("ALL");
  const [stageFilter, setStageFilter] = useState<"ALL" | InstallationStageKey>(
    initialStage || "ALL"
  );
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);

  const loadData = useCallback(async () => {
    try {
      const [projList, siteList, unfilteredSites, warList] = await Promise.all([
        installationService.listProjects(),
        installationService.listSites({
          projectId: projectFilter,
          stage: stageFilter,
          district: districtFilter,
        }),
        installationService.listSites(),
        qcService.listWarrantyRegister(),
      ]);
      setProjects(projList);
      setSites(siteList);
      setAllSites(unfilteredSites);
      setWarrantyCount(warList.length);
    } catch {
      toast.error("Failed to load installations data");
    } finally {
      setLoading(false);
    }
  }, [projectFilter, stageFilter, districtFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const filteredSites = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        (s.installerName || "").toLowerCase().includes(q)
    );
  }, [sites, debouncedSearch]);

  const districts = useMemo(() => {
    const set = new Set(sites.map((s) => s.district));
    return [
      { value: "ALL", label: "All Districts" },
      ...Array.from(set).sort().map((d) => ({ value: d, label: d })),
    ];
  }, [sites]);

  const pipelineStats = useMemo(() => {
    const base = allSites.length > 0 ? allSites : sites;
    const total = base.length;
    const handedOver = base.filter((s) => s.handoverComplete).length;
    const readyForQc = base.filter(
      (s) => s.stage === "DUSK_DAWN_TESTING" && !s.handoverComplete
    ).length;
    const inProgress = Math.max(0, total - handedOver - readyForQc);
    return { total, inProgress, readyForQc, handedOver };
  }, [allSites, sites]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72 rounded-2xl" />
        <Skeleton className="h-[340px] w-full rounded-3xl" />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <ManagementBreadcrumbs items={[{ label: "Installations & QC" }]} />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Installations &amp; QC
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Track sites from stage approvals through QC handover and warranty registration.
          </p>
        </div>
      </div>

      {/* Unified 3-step workflow bar */}
      <InstallationsQcNav
        active="stages"
        inProgressCount={pipelineStats.inProgress}
        readyForQcCount={pipelineStats.readyForQc}
        warrantyCount={warrantyCount}
      />

      {/* Pipeline KPI strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="font-sans text-xs font-semibold">Total Sites</span>
            <Layers className="h-4 w-4 text-zinc-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-zinc-950 tabular-nums">
            {pipelineStats.total}
          </p>
          <p className="mt-0.5 font-sans text-[11px] text-zinc-500">
            Across active projects
          </p>
        </div>

        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="font-sans text-xs font-semibold">In Progress</span>
            <Wrench className="h-4 w-4 text-zinc-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-zinc-950 tabular-nums">
            {pipelineStats.inProgress}
          </p>
          <p className="mt-0.5 font-sans text-[11px] text-zinc-500">
            Awaiting stage approvals
          </p>
        </div>

        <Link
          href="/management/qc"
          className="group rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-2xs transition-colors hover:border-amber-300 hover:bg-amber-50/70"
        >
          <div className="flex items-center justify-between text-amber-800">
            <span className="font-sans text-xs font-semibold">Ready for QC</span>
            <BadgeCheck className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-amber-700 tabular-nums">
            {pipelineStats.readyForQc}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 font-sans text-[11px] font-medium text-amber-800/80 group-hover:text-amber-900">
            Open QC queue
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </p>
        </Link>

        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/35 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-800">
            <span className="font-sans text-xs font-semibold">Handed Over</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-emerald-700 tabular-nums">
            {pipelineStats.handedOver}
          </p>
          <p className="mt-0.5 font-sans text-[11px] text-emerald-800/75">
            QC passed &amp; pack issued
          </p>
        </div>
      </section>

      {/* Interactive District Map */}
      <section className="rounded-3xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 font-display text-sm sm:text-base font-bold text-zinc-950">
              <MapPin className="h-4 w-4 text-emerald-700" />
              Uttar Pradesh Sites Coverage Map
            </h2>
            <p className="font-sans text-xs text-zinc-500">
              Colored by progress stage · click any site marker to inspect its
              sequential pipeline
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <Badge variant="green">Complete (100%)</Badge>
            <Badge variant="emerald">Wiring/Testing</Badge>
            <Badge variant="amber">Mid Stage</Badge>
            <Badge variant="slate">Early</Badge>
          </div>
        </div>

        <DynamicFleetMap
          sites={filteredSites}
          heightClassName="h-[280px] sm:h-[320px]"
          onSelectSite={(siteId) =>
            router.push(`/management/installations/${siteId}`)
          }
        />
      </section>

      {/* Filter Bar (direct on canvas, matching Verification Queue) */}
      <SearchSortBar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search site code, cluster, district, or installer..."
      >
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <Select
            aria-label="Project"
            value={projectFilter}
            onChange={setProjectFilter}
            containerClassName="w-full sm:w-44"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[15rem]"
            options={[
              { value: "ALL", label: "All Projects" },
              ...projects.map((p) => ({
                value: p.id,
                label: `${p.code} · ${p.name}`,
              })),
            ]}
          />
          <Select
            aria-label="District"
            searchable
            value={districtFilter}
            onChange={setDistrictFilter}
            containerClassName="w-full sm:w-40"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[12rem]"
            options={districts}
          />
          <Select
            aria-label="Current Stage"
            value={stageFilter}
            onChange={(v) => setStageFilter(v as typeof stageFilter)}
            containerClassName="w-full sm:w-44"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[14rem]"
            options={[
              { value: "ALL", label: "All Stages" },
              ...INSTALLATION_STAGES.map((st) => ({
                value: st.key,
                label: `${st.order}. ${st.label}`,
              })),
            ]}
          />
        </div>
      </SearchSortBar>

      {/* Desktop Table / Mobile Cards */}
      {filteredSites.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
          <p className="font-display text-base font-bold text-zinc-950">
            No matching installation sites
          </p>
        </div>
      ) : (
        <>
          <div className="hidden lg:block overflow-hidden rounded-3xl border border-[#ece8dc] bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                <tr>
                  <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[11px]">
                    Site
                  </th>
                  <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">
                    District &amp; Installer
                  </th>
                  <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">
                    Current Stage
                  </th>
                  <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">
                    Progress
                  </th>
                  <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">
                    Updated
                  </th>
                  <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[11px] text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 stagger-rows">
                {filteredSites.map((site) => {
                  const stageMeta = INSTALLATION_STAGES.find(
                    (s) => s.key === site.stage
                  );
                  return (
                    <tr
                      key={site.id}
                      className="hover:bg-zinc-50/70 transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono font-extrabold text-zinc-950">
                          {site.code}
                        </p>
                        <p className="font-sans font-semibold text-zinc-800">
                          {site.name}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-zinc-900">
                          {site.district} · {site.block}
                        </p>
                        <p className="text-zinc-500">
                          {site.installerName || "Unassigned"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant={
                            site.handoverComplete
                              ? "green"
                              : site.progressPercent >= 70
                              ? "emerald"
                              : "amber"
                          }
                        >
                          {stageMeta?.label || site.stage}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${site.progressPercent}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-zinc-800">
                            {site.progressPercent}%
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[10px] text-zinc-500">
                          {site.installedPoles}/{site.plannedPoles} poles
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-zinc-500 whitespace-nowrap">
                        {nowMs ? formatElapsedAge(site.lastUpdatedAt, nowMs) : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {site.stage === "DUSK_DAWN_TESTING" &&
                            !site.handoverComplete && (
                              <Link href={`/management/qc?site=${site.id}`}>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  leftIcon={
                                    <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" />
                                  }
                                >
                                  Run QC
                                </Button>
                              </Link>
                            )}
                          <Link href={`/management/installations/${site.id}`}>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                            >
                              Pipeline
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:hidden stagger-rows">
            {filteredSites.map((site) => {
              const stageMeta = INSTALLATION_STAGES.find(
                (s) => s.key === site.stage
              );
              return (
                <article
                  key={site.id}
                  className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-extrabold text-emerald-700">
                        {site.code}
                      </span>
                      <h3 className="font-display text-sm font-bold text-zinc-950">
                        {site.name}
                      </h3>
                      <p className="font-sans text-xs text-zinc-500">
                        {site.district} · {site.installerName}
                      </p>
                    </div>
                    <Badge variant={site.handoverComplete ? "green" : "amber"}>
                      {stageMeta?.shortLabel || site.stage}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-xs">
                      <span>Progress ({site.installedPoles}/{site.plannedPoles} poles)</span>
                      <span className="font-bold">{site.progressPercent}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-200">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${site.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3" />
                      {nowMs ? formatElapsedAge(site.lastUpdatedAt, nowMs) : "—"}
                    </span>
                    <div className="flex items-center gap-2">
                      {site.stage === "DUSK_DAWN_TESTING" &&
                        !site.handoverComplete && (
                          <Link href={`/management/qc?site=${site.id}`}>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              leftIcon={
                                <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" />
                              }
                            >
                              Run QC
                            </Button>
                          </Link>
                        )}
                      <Link href={`/management/installations/${site.id}`}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                        >
                          Pipeline
                        </Button>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function InstallationsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-12 w-72 rounded-2xl" />
          <CardSkeleton />
        </div>
      }
    >
      <InstallationsContent />
    </Suspense>
  );
}
