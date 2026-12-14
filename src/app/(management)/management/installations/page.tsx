"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Clock,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import type { InstallationStageKey, Project, Site } from "@/types";
import { INSTALLATION_STAGES } from "@/lib/constants";
import { formatElapsedAge } from "@/lib/formatters";
import { useNow } from "@/hooks/useNow";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { installationService } from "@/services/management/installationService";
import { DynamicFleetMap } from "@/features/management/components/DynamicFleetMap";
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
      const [projList, siteList] = await Promise.all([
        installationService.listProjects(),
        installationService.listSites({
          projectId: projectFilter,
          stage: stageFilter,
          district: districtFilter,
        }),
      ]);
      setProjects(projList);
      setSites(siteList);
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
          <ManagementBreadcrumbs items={[{ label: "Installations" }]} />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Site Installations &amp; Stage Approvals
          </h1>
        </div>
      </div>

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
                      <td className="px-5 py-3.5 text-right">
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

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3" />
                      {nowMs ? formatElapsedAge(site.lastUpdatedAt, nowMs) : "—"}
                    </span>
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
