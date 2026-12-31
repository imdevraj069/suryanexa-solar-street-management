"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ClipboardCheck,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { createPulsingAgentIcon } from "@/features/management/utils/mapMarkers";
import { EASE_OUT } from "@/lib/constants";
import { formatShortDate } from "@/lib/formatters";
import {
  agentDetailService,
  type AgentDetailPayload,
} from "@/services/management/agentDetailService";

export default function AgentDetailPage() {
  const params = useParams<{ id: string }>();
  const agentId = params?.id ?? "";
  const prefersReduced = useReducedMotion();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AgentDetailPayload | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [satellite, setSatellite] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileRef = useRef<import("leaflet").TileLayer | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const trailGroupRef = useRef<import("leaflet").LayerGroup | null>(null);

  const loadData = useCallback(
    async (date?: string) => {
      if (!agentId) return;
      setLoading(true);
      try {
        const res = await agentDetailService.load(agentId, date);
        setData(res);
        if (res && !date) setSelectedDate(res.selectedDate);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load agent details.");
      } finally {
        setLoading(false);
      }
    },
    [agentId]
  );

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  // Initialize vanilla Leaflet map once
  useEffect(() => {
    if (!data || !mapContainerRef.current || mapRef.current) return;
    let cancelled = false;

    async function init() {
      if (!mapContainerRef.current) return;
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapContainerRef.current || mapRef.current) return;

      leafletRef.current = L;
      const map = L.map(mapContainerRef.current).setView([25.4358, 81.8463], 12);
      mapRef.current = map;
      trailGroupRef.current = L.layerGroup().addTo(map);
      tileRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);

      window.setTimeout(() => mapRef.current?.invalidateSize(), 120);
    }

    void init();

    return () => {
      cancelled = true;
      trailGroupRef.current = null;
      tileRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [data]);

  // Swap Street vs Google Satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(
      satellite
        ? "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { maxZoom: 19, attribution: satellite ? "Google Satellite" : "&copy; OpenStreetMap" }
    ).addTo(map);
  }, [satellite]);

  // Draw GPS trail & live marker
  useEffect(() => {
    const map = mapRef.current;
    const group = trailGroupRef.current;
    const L = leafletRef.current;
    if (!map || !group || !L || !data) return;

    group.clearLayers();
    if (data.points.length === 0) return;

    const coords = data.points.map((p) => [p.lat, p.lng] as [number, number]);
    const poly = L.polyline(coords, { color: "#059669", weight: 4, opacity: 0.9 }).addTo(group);

    L.circleMarker(coords[0], {
      radius: 7,
      fillColor: "#10b981",
      color: "#ffffff",
      weight: 2,
      fillOpacity: 1,
    })
      .bindPopup("Shift Start")
      .addTo(group);

    const last = data.points[data.points.length - 1];
    L.marker(coords[coords.length - 1], {
      icon: createPulsingAgentIcon(L),
      zIndexOffset: 900,
    })
      .bindPopup(`Latest GPS · ${new Date(last.recordedAt).toLocaleTimeString("en-IN")}`)
      .addTo(group);

    map.fitBounds(poly.getBounds(), { padding: [36, 36], maxZoom: 15 });
  }, [data]);

  const recenterTrail = () => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !data || data.points.length === 0) return;
    const bounds = L.latLngBounds(data.points.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  };

  const filteredSurveys = useMemo(() => {
    if (!data) return [];
    if (projectFilter === "all") return data.surveys;
    return data.surveys.filter((s) => s.projectId === projectFilter);
  }, [data, projectFilter]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center space-y-3">
        <p className="font-display text-lg font-bold text-zinc-900">Agent not found</p>
        <Link href="/management/agents" className="text-sm font-semibold text-emerald-700 hover:underline">
          ← Back to Field Agents
        </Link>
      </div>
    );
  }

  const { agent, dayShifts, projectStats, availableDates } = data;
  const approvedTotal = data.surveys.filter((s) => s.reviewStatus === "approved").length;
  const approvalRate =
    data.surveys.length > 0 ? Math.round((approvedTotal / data.surveys.length) * 100) : 0;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="space-y-5"
    >
      <ManagementBreadcrumbs
        items={[
          { label: "Field Agents", href: "/management/agents" },
          { label: agent.fullName },
        ]}
      />

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
              {agent.fullName}
            </h1>
            <Badge variant={agent.status === "active" ? "green" : "red"} dot>
              {agent.status === "active" ? "Active" : "Inactive"}
            </Badge>
          </div>
          <p className="mt-1 font-sans text-xs text-zinc-600 sm:text-sm">
            {agent.email}
            {agent.phone ? ` · ${agent.phone}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/management/agents"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 font-sans text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Agents
          </Link>
          <Link
            href={`/management/surveys?agent=${encodeURIComponent(agent.id)}`}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 hover:bg-[#1f303e]"
          >
            <ClipboardCheck className="h-4 w-4 text-emerald-400" />
            View Surveys
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-zinc-500">Distance ({selectedDate})</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-zinc-950">
            {data.dayDistanceKm.toFixed(1)} km
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-zinc-500">GPS Breadcrumbs</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-emerald-700">
            {data.points.length}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-zinc-500">Total Surveys</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-zinc-950">
            {data.surveys.length}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-zinc-500">Approval Rate</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-emerald-700">
            {approvalRate}%
          </p>
        </div>
      </div>

      {/* Live Trail Map */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-5 py-3">
          <div className="flex items-center gap-2">
            <Navigation className="h-4 w-4 text-emerald-700" />
            <h2 className="font-display text-sm font-bold text-zinc-950">
              Shift GPS Trail (Mock Demo)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Select date"
              value={selectedDate}
              onChange={(d) => {
                setSelectedDate(d);
                void loadData(d);
              }}
              options={availableDates.map((d) => ({ value: d, label: d }))}
              triggerClassName="w-36"
            />
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadData(selectedDate)}
            >
              Refresh
            </Button>
          </div>
        </div>

        <div className="relative isolate z-0 overflow-hidden h-[320px] sm:h-[360px] w-full">
          <div ref={mapContainerRef} className="h-full w-full z-0" />
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-3 top-3 z-[20] flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={recenterTrail}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-3 py-1.5 font-sans text-xs font-semibold text-zinc-800 shadow-sm hover:bg-zinc-50 cursor-pointer"
            >
              <LocateFixed className="h-3.5 w-3.5 text-emerald-700" />
              Re-center
            </button>
            <button
              type="button"
              onClick={() => setSatellite((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-3 py-1.5 font-sans text-xs font-semibold text-zinc-800 shadow-sm hover:bg-zinc-50 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-emerald-700" />
              {satellite ? "Street" : "Satellite"}
            </button>
          </div>
        </div>
      </div>

      {/* Shifts + Project Stats */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-3">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Shifts ({dayShifts.length})
          </h2>
          {dayShifts.length === 0 ? (
            <p className="text-xs text-zinc-500">No shift recorded for this date.</p>
          ) : (
            dayShifts.map((sh) => (
              <div
                key={sh.id}
                className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/70 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-zinc-900">
                    Started {new Date(sh.startedAt).toLocaleTimeString("en-IN")}
                    {sh.endedAt ? ` · Ended ${new Date(sh.endedAt).toLocaleTimeString("en-IN")}` : ""}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                    Distance: {sh.totalDistanceKm.toFixed(1)} km
                  </p>
                </div>
                <Badge variant={sh.status === "active" ? "green" : "zinc"} dot>
                  {sh.status === "active" ? "Active" : "Completed"}
                </Badge>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-3">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Project Summary
          </h2>
          {projectStats.length === 0 ? (
            <p className="text-xs text-zinc-500">No project surveys yet.</p>
          ) : (
            <div className="space-y-2">
              {projectStats.map((ps) => (
                <div
                  key={ps.projectId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-xs"
                >
                  <span className="font-semibold text-zinc-900">{ps.name}</span>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-zinc-700">{ps.total} total</span>
                    <span className="text-emerald-700">{ps.approved} ok</span>
                    <span className="text-amber-700">{ps.pending} pend</span>
                    <span className="text-rose-600">{ps.rejected} rej</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Surveys */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-5 py-3">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Submitted Surveys ({filteredSurveys.length})
          </h2>
          <Select
            aria-label="Filter surveys by project"
            value={projectFilter}
            onChange={setProjectFilter}
            options={[
              { value: "all", label: "All Projects" },
              ...projectStats.map((p) => ({ value: p.projectId, label: p.name })),
            ]}
            triggerClassName="w-56"
          />
        </div>
        <div className="overflow-x-auto surya-scrollbar">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-zinc-100 bg-zinc-50/70 text-[10px] font-bold uppercase text-zinc-500">
              <tr>
                <th className="px-5 py-2.5">Pole ID</th>
                <th className="px-4 py-2.5">Village</th>
                <th className="px-4 py-2.5">Coordinates</th>
                <th className="px-4 py-2.5">Submitted</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredSurveys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-zinc-500">
                    No surveys submitted by this agent yet.
                  </td>
                </tr>
              ) : (
                filteredSurveys.map((s) => (
                  <tr key={s.id} className="hover:bg-zinc-50/60">
                    <td className="px-5 py-3 font-mono font-bold text-zinc-950">{s.poleId}</td>
                    <td className="px-4 py-3 text-zinc-700">{s.villageName}</td>
                    <td className="px-4 py-3 font-mono text-zinc-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-emerald-700" />
                        {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-500">{formatShortDate(s.submittedAt)}</td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          s.reviewStatus === "approved"
                            ? "green"
                            : s.reviewStatus === "rejected"
                            ? "red"
                            : "amber"
                        }
                        dot
                      >
                        {s.reviewStatus.replace("_", " ")}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
