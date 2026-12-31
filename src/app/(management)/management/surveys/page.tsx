"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  FileSearch,
  LayoutGrid,
  List,
  Map as MapIcon,
  MapPin,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { useStaff } from "@/features/management/context/StaffContext";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { EASE_OUT } from "@/lib/constants";
import { formatShortDate } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { surveyService } from "@/services/management/surveyService";
import type { SiteSurvey, SurveyReviewStatus } from "@/types";

const SurveyPolesMap = dynamic(
  () =>
    import("@/features/management/components/SurveyPolesMap").then(
      (mod) => mod.SurveyPolesMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] sm:h-[360px] w-full items-center justify-center bg-zinc-100 text-xs font-medium text-zinc-500">
        Loading interactive pole map…
      </div>
    ),
  }
);

const STATUS_META: Record<
  SurveyReviewStatus,
  { label: string; variant: "zinc" | "amber" | "green" | "red" | "slate"; dotColor: string }
> = {
  submitted: { label: "Submitted", variant: "amber", dotColor: "bg-amber-600" },
  under_review: { label: "Under Review", variant: "slate", dotColor: "bg-slate-600" },
  approved: { label: "Approved", variant: "green", dotColor: "bg-emerald-600" },
  rejected: { label: "Rejected", variant: "red", dotColor: "bg-rose-600" },
  shifting_requested: {
    label: "Shifting Requested",
    variant: "amber",
    dotColor: "bg-orange-600",
  },
};

const MAX_NOTE_LENGTH = 500;

export default function SurveysPage() {
  const staff = useStaff();
  const prefersReduced = useReducedMotion();
  const canReview = can(staff.role, "verification:review");
  const isAdmin = can(staff.role, "settings.staff.manage");

  const mapSectionRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [surveys, setSurveys] = useState<SiteSurvey[]>([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [projectFilter, setProjectFilter] = useState("all");
  const [agentFilter, setAgentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  // Map focus state
  const [showMap, setShowMap] = useState(true);
  const [focusedSurvey, setFocusedSurvey] = useState<SiteSurvey | null>(null);
  const [focusSeq, setFocusSeq] = useState(0);
  const [fitTrigger, setFitTrigger] = useState(0);

  // Review modal state
  const [selected, setSelected] = useState<SiteSurvey | null>(null);
  const [reason, setReason] = useState("");
  const [showShiftInputs, setShowShiftInputs] = useState(false);
  const [suggestedLat, setSuggestedLat] = useState("");
  const [suggestedLng, setSuggestedLng] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<SiteSurvey | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await surveyService.list();
      setSurveys(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load surveys.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const agentParam = new URLSearchParams(window.location.search).get("agent");
      if (agentParam) {
        setAgentFilter(agentParam);
      }
      void loadData();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    surveys.forEach((s) => map.set(s.projectId, s.projectName));
    return [
      { value: "all", label: "All Projects" },
      ...Array.from(map.entries()).map(([value, label]) => ({
        value,
        label: label.length > 26 ? `${label.slice(0, 26)}…` : label,
      })),
    ];
  }, [surveys]);

  const agentOptions = useMemo(() => {
    const map = new Map<string, string>();
    surveys.forEach((s) => map.set(s.agentId, s.agentName));
    return [
      { value: "all", label: "All Agents" },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [surveys]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = surveys.filter((s) => {
      if (projectFilter !== "all" && s.projectId !== projectFilter) return false;
      if (agentFilter !== "all" && s.agentId !== agentFilter) return false;
      if (statusFilter !== "all" && s.reviewStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.poleId.toLowerCase().includes(q) ||
        (s.siteName ?? "").toLowerCase().includes(q) ||
        s.villageName.toLowerCase().includes(q) ||
        s.agentName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "pole") return a.poleId.localeCompare(b.poleId);
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });
  }, [surveys, debouncedSearch, projectFilter, agentFilter, statusFilter, sortBy]);

  const stats = useMemo(() => {
    const pending = surveys.filter(
      (s) => s.reviewStatus === "submitted" || s.reviewStatus === "under_review"
    ).length;
    const approved = surveys.filter((s) => s.reviewStatus === "approved").length;
    const shifting = surveys.filter((s) => s.reviewStatus === "shifting_requested").length;
    return { total: surveys.length, pending, approved, shifting };
  }, [surveys]);

  function focusPoleOnMap(s: SiteSurvey) {
    setShowMap(true);
    setFocusedSurvey(s);
    setFocusSeq((n) => n + 1);
    window.setTimeout(() => {
      mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  }

  function handleSelectFromMap(s: SiteSurvey) {
    setFocusedSurvey(s);
    setFocusSeq((n) => n + 1);
  }

  function openReview(s: SiteSurvey) {
    setSelected(s);
    setFocusedSurvey(s);
    setFocusSeq((n) => n + 1);
    setReason((s.reviewReason ?? "").slice(0, MAX_NOTE_LENGTH));
    const hasShift =
      s.reviewStatus === "shifting_requested" ||
      (s.suggestedLatitude != null && s.suggestedLongitude != null);
    setShowShiftInputs(hasShift);
    setSuggestedLat(s.suggestedLatitude != null ? String(s.suggestedLatitude) : "");
    setSuggestedLng(s.suggestedLongitude != null ? String(s.suggestedLongitude) : "");
  }

  function copyCoords(lat: number, lng: number) {
    navigator.clipboard.writeText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    toast.success("Coordinates copied to clipboard.");
  }

  async function handleDecision(
    decision: Extract<SurveyReviewStatus, "approved" | "rejected" | "shifting_requested">
  ) {
    if (!selected) return;

    if (decision === "shifting_requested" && !showShiftInputs) {
      setShowShiftInputs(true);
      toast.info("Enter suggested shift coordinates, then click Request Shifting again.");
      return;
    }

    const latNum = suggestedLat.trim() ? Number(suggestedLat.trim()) : null;
    const lngNum = suggestedLng.trim() ? Number(suggestedLng.trim()) : null;

    if (
      decision === "shifting_requested" &&
      (latNum == null || lngNum == null || Number.isNaN(latNum) || Number.isNaN(lngNum))
    ) {
      toast.error("Enter valid Suggested Latitude & Longitude for shifting.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await surveyService.review({
        surveyId: selected.id,
        decision,
        reason,
        suggestedLatitude: latNum,
        suggestedLongitude: lngNum,
      });
      setSurveys((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setFocusedSurvey((prev) => (prev?.id === updated.id ? updated : prev));
      toast.success(`Survey ${updated.poleId} marked as ${STATUS_META[decision].label}.`);
      setSelected(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await surveyService.remove(deleteTarget.id);
      setSurveys((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (focusedSurvey?.id === deleteTarget.id) setFocusedSurvey(null);
      toast.success(`Deleted survey ${deleteTarget.poleId} (demo).`);
      setDeleteTarget(null);
      setSelected(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete survey.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="space-y-5"
    >
      <ManagementBreadcrumbs items={[{ label: "Surveys & Review" }]} />

      {!canReview && <ViewerReadOnlyBanner />}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Surveys &amp; Review
          </h1>
          <p className="mt-1 font-sans text-xs text-zinc-600 sm:text-sm">
            Inspect geotagged field submissions on the map and approve, reject, or request shifting.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowMap((v) => !v)}
          className="inline-flex h-10 shrink-0 items-center gap-2.5 self-start rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:self-auto cursor-pointer"
        >
          <MapIcon className="h-4 w-4 text-emerald-400" />
          {showMap ? "Hide Map" : "Show Map"}
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger-rows">
        {[
          { label: "Total Surveys", value: stats.total, icon: ClipboardCheck, tone: "text-zinc-900" },
          { label: "Pending Review", value: stats.pending, icon: Clock, tone: "text-amber-700" },
          { label: "Approved", value: stats.approved, icon: CheckCircle2, tone: "text-emerald-700" },
          { label: "Shifting Req.", value: stats.shifting, icon: ArrowLeftRight, tone: "text-zinc-900" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="font-sans text-xs font-semibold text-zinc-500">{kpi.label}</p>
                <Icon className="h-4 w-4 text-zinc-400" />
              </div>
              <p className={`mt-2 font-display text-2xl font-extrabold tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Toolbar — Clean 2-Row Alignment */}
      <div className="space-y-3">
        <SearchSortBar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by Pole ID, site name, village, or agent..."
          sortOptions={[
            { id: "newest", label: "Newest" },
            { id: "pole", label: "Pole ID" },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          sortLayoutId="surveysSortPill"
          className="w-full justify-between"
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={setProjectFilter}
              options={projectOptions}
              triggerClassName="h-10 w-48"
            />
            <Select
              aria-label="Filter by agent"
              value={agentFilter}
              onChange={setAgentFilter}
              options={agentOptions}
              triggerClassName="h-10 w-44"
            />
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "All Statuses" },
                { value: "submitted", label: "Submitted" },
                { value: "under_review", label: "Under Review" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "shifting_requested", label: "Shifting Requested" },
              ]}
              triggerClassName="h-10 w-44"
            />
          </div>

          <div
            role="group"
            aria-label="Survey view mode"
            className="inline-flex h-10 shrink-0 items-center rounded-full border border-zinc-200/80 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "bg-[#16232e] text-white shadow-xs"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Box grid view"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-[#16232e] text-white shadow-xs"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Pole Locations Map */}
      <AnimatePresence initial={false}>
        {showMap && (
          <motion.section
            ref={mapSectionRef}
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-zinc-950">
                    Pole Locations Map
                  </h2>
                  <p className="font-sans text-[11px] text-zinc-500">
                    Click any table row below to zoom to its coordinates.
                  </p>
                </div>
                {focusedSurvey && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                    {focusedSurvey.poleId} · {focusedSurvey.latitude.toFixed(5)},{" "}
                    {focusedSurvey.longitude.toFixed(5)}
                    <button
                      type="button"
                      aria-label="Clear focused pole"
                      onClick={() => {
                        setFocusedSurvey(null);
                        setFitTrigger((n) => n + 1);
                      }}
                      className="rounded-full p-0.5 hover:bg-emerald-200/70"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
            </div>

            <div className="relative">
              <SurveyPolesMap
                surveys={filtered}
                selectedSurvey={focusedSurvey}
                focusSeq={focusSeq}
                fitTrigger={fitTrigger}
                onSelectSurvey={handleSelectFromMap}
                onReviewSurvey={openReview}
              />

              {/* Compact Map Legend */}
              <div className="pointer-events-none absolute bottom-3 left-3 z-[20] hidden flex-wrap items-center gap-2 rounded-full border border-zinc-200/90 bg-white/90 px-3 py-1.5 text-[10px] font-semibold text-zinc-700 shadow-sm backdrop-blur-sm sm:flex">
                {(
                  [
                    ["approved", "Approved"],
                    ["submitted", "Submitted"],
                    ["under_review", "In Review"],
                    ["shifting_requested", "Shift Req."],
                    ["rejected", "Rejected"],
                  ] as const
                ).map(([key, label]) => (
                  <span key={key} className="inline-flex items-center gap-1">
                    <span className={`h-2 w-2 rounded-full ${STATUS_META[key].dotColor}`} />
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Surveys List or Box Grid */}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : viewMode === "grid" ? (
        filtered.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200/80 bg-white px-5 py-12 text-center text-sm text-zinc-500 shadow-sm">
            No matching site surveys found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((s) => {
              const meta = STATUS_META[s.reviewStatus];
              const isFocused = focusedSurvey?.id === s.id;
              return (
                <article
                  key={s.id}
                  onClick={() => focusPoleOnMap(s)}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all cursor-pointer ${
                    isFocused
                      ? "border-emerald-500 ring-2 ring-emerald-500/25 shadow-md"
                      : "border-zinc-200/80 hover:border-zinc-300 hover:shadow-md"
                  }`}
                >
                  {/* Photo Banner Placeholder + Floating Status Badge */}
                  <div className="relative flex h-44 w-full flex-col items-center justify-center gap-1.5 border-b border-zinc-100 bg-gradient-to-br from-zinc-100 via-zinc-50 to-slate-100 text-zinc-400">
                    <Camera className="h-7 w-7 opacity-60" />
                    <span className="max-w-[80%] truncate font-sans text-[11px] font-medium text-zinc-500">
                      {s.hasPhoto
                        ? s.photoLabel ?? "Field photo preview"
                        : "No photo uploaded"}
                    </span>
                    <div className="absolute right-2.5 top-2.5">
                      <Badge variant={meta.variant} dot>
                        {meta.label}
                      </Badge>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-mono text-sm font-extrabold text-zinc-950">
                          {s.poleId}
                        </h3>
                        <p className="truncate font-sans text-xs text-zinc-500">
                          {s.siteName ?? "Unnamed site"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1 font-sans text-[11px] text-zinc-600">
                      <p className="truncate">
                        <span className="text-zinc-400">Project:</span>{" "}
                        <span className="font-semibold text-zinc-800">{s.projectName}</span>
                      </p>
                      <p className="truncate">
                        <span className="text-zinc-400">Village:</span>{" "}
                        <span className="font-semibold text-zinc-800">{s.villageName}</span>
                      </p>
                      <p className="truncate">
                        <span className="text-zinc-400">Agent:</span>{" "}
                        <span className="font-semibold text-zinc-800">{s.agentName}</span>
                      </p>
                      <p className="flex items-center gap-1 pt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                        <MapPin className="h-3 w-3 shrink-0 text-emerald-700" />
                        {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                      </p>
                    </div>

                    {/* Card Footer */}
                    <div
                      className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="font-sans text-[11px] text-zinc-400">
                        {formatShortDate(s.submittedAt)}
                      </span>
                      <div className="group relative inline-flex">
                        <button
                          type="button"
                          aria-label={`Review ${s.poleId}`}
                          onClick={() => openReview(s)}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-2xs transition-all hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 cursor-pointer"
                        >
                          <FileSearch className="h-4 w-4" />
                        </button>
                        <span
                          role="tooltip"
                          className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#16232e] px-2.5 py-1 font-sans text-[11px] font-semibold text-white opacity-0 shadow-lg transition-all duration-150 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-within:opacity-100"
                        >
                          Review
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto surya-scrollbar">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-zinc-100 bg-zinc-50/70 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3">Pole ID / Site</th>
                  <th className="px-4 py-3">Project / Village</th>
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-500">
                      No matching site surveys found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((s) => {
                    const meta = STATUS_META[s.reviewStatus];
                    const isFocused = focusedSurvey?.id === s.id;
                    return (
                      <tr
                        key={s.id}
                        onClick={() => focusPoleOnMap(s)}
                        className={`cursor-pointer transition-colors ${
                          isFocused
                            ? "bg-emerald-50/75 ring-1 ring-inset ring-emerald-200"
                            : "hover:bg-zinc-50/70"
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${meta.dotColor}`}
                            />
                            <div>
                              <p className="font-mono text-xs font-bold text-zinc-950">
                                {s.poleId}
                              </p>
                              {s.siteName && (
                                <p className="font-sans text-xs text-zinc-500">{s.siteName}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="max-w-[200px] truncate font-sans text-xs font-semibold text-zinc-800">
                            {s.projectName}
                          </p>
                          <p className="font-sans text-[11px] text-zinc-500">{s.villageName}</p>
                        </td>
                        <td className="px-4 py-3.5 font-sans text-xs text-zinc-700">
                          {s.agentName}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-2 py-1 font-mono text-[11px] font-medium text-zinc-700 tabular-nums">
                            <MapPin className="h-3 w-3 text-emerald-700" />
                            {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={meta.variant} dot>
                            {meta.label}
                          </Badge>
                        </td>
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex justify-end">
                            <div className="group relative inline-flex">
                              <button
                                type="button"
                                aria-label={`Review ${s.poleId}`}
                                onClick={() => openReview(s)}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-2xs transition-all hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 cursor-pointer"
                              >
                                <FileSearch className="h-4 w-4" />
                              </button>
                              <span
                                role="tooltip"
                                className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#16232e] px-2.5 py-1 font-sans text-[11px] font-semibold text-white opacity-0 shadow-lg transition-all duration-150 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-within:opacity-100"
                              >
                                Review
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Polished Review Survey Modal (pinned header & footer, custom inner scrollbar) */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        hideCloseButton
        size="lg"
        className="flex max-h-[88vh] flex-col overflow-hidden p-0 sm:p-0"
      >
        {selected && (
          <>
            {/* Pinned Card Header */}
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-100 bg-white px-5 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-zinc-950 sm:text-xl">
                    {selected.poleId}
                  </h2>
                  <Badge variant={STATUS_META[selected.reviewStatus].variant} dot>
                    {STATUS_META[selected.reviewStatus].label}
                  </Badge>
                </div>
                <p className="mt-1 truncate font-sans text-xs text-zinc-500">
                  {selected.siteName ?? selected.villageName} · Submitted{" "}
                  {formatShortDate(selected.submittedAt)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close review card"
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Inner Scrollable Body with Custom Scrollbar */}
            <div className="flex-1 space-y-4 overflow-y-auto surya-scrollbar px-5 py-4 sm:px-6 sm:py-5">
              {/* Mock Photo Preview Placeholder */}
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/80 px-4 py-6 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white shadow-sm">
                  <Camera className="h-5 w-5 text-zinc-500" />
                </div>
                <p className="font-sans text-xs font-semibold text-zinc-800">
                  {selected.hasPhoto
                    ? selected.photoLabel ?? "Geotagged field photo preview"
                    : "No photo attached yet"}
                </p>
                <p className="font-sans text-[11px] text-zinc-500">
                  Google Drive photo previews will load here once backend storage is connected.
                </p>
              </div>

              {/* Coordinates Strip with Copy + Locate + Google Maps */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-[#FAF8F3] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span className="font-mono text-xs font-bold text-zinc-900 tabular-nums">
                    {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyCoords(selected.latitude, selected.longitude)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = selected;
                      setSelected(null);
                      focusPoleOnMap(target);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Crosshair className="h-3 w-3" />
                    Locate
                  </button>
                  <a
                    href={`https://www.google.com/maps?q=${selected.latitude},${selected.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Maps
                  </a>
                </div>
              </div>

              {/* Survey Metadata Grid */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-zinc-500">Project</p>
                  <p className="font-semibold text-zinc-900">{selected.projectName}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Village</p>
                  <p className="font-semibold text-zinc-900">{selected.villageName}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Shading Status</p>
                  <p className="font-semibold text-zinc-900">{selected.shadingStatus ?? "—"}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Field Agent</p>
                  <p className="font-semibold text-zinc-900">{selected.agentName}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-zinc-500">Field Remarks</p>
                  <p className="font-medium text-zinc-800">{selected.remarks ?? "—"}</p>
                </div>
                {selected.reviewedBy && (
                  <div className="sm:col-span-2 border-t border-zinc-200/70 pt-2.5 text-[11px] text-zinc-500">
                    Last reviewed by{" "}
                    <span className="font-mono font-semibold text-zinc-700">
                      {selected.reviewedBy}
                    </span>
                    {selected.reviewedAt ? ` on ${formatShortDate(selected.reviewedAt)}` : ""}
                  </div>
                )}
              </div>

              {/* Conditional Shift Coordinates Section */}
              {canReview && (
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {showShiftInputs && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 sm:grid-cols-2">
                          <Input
                            label="Suggested Shift Latitude"
                            placeholder="25.36802"
                            value={suggestedLat}
                            onChange={(e) => setSuggestedLat(e.target.value)}
                          />
                          <Input
                            label="Suggested Shift Longitude"
                            placeholder="82.18946"
                            value={suggestedLng}
                            onChange={(e) => setSuggestedLng(e.target.value)}
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Fixed-Size Review Note (no resize handle) */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="survey-review-notes"
                        className="font-sans text-xs font-semibold text-zinc-800 sm:text-[13px]"
                      >
                        Review Notes / Reason
                      </label>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {reason.length}/{MAX_NOTE_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="survey-review-notes"
                      maxLength={MAX_NOTE_LENGTH}
                      placeholder="Optional for approval; recommended for rejection or shifting requests..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="h-24 w-full resize-none overflow-y-auto surya-scrollbar rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2.5 font-sans text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Card Footer with Polished Buttons */}
            {canReview && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3.5 sm:px-6">
                <div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selected)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 font-sans text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision("rejected")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 font-sans text-xs font-semibold text-rose-700 shadow-2xs transition-all hover:bg-rose-100 hover:border-rose-300 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision("shifting_requested")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 font-sans text-xs font-semibold text-amber-800 shadow-2xs transition-all hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    {showShiftInputs ? "Send Shift Request" : "Request Shifting"}
                  </button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={submitting}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    onClick={() => handleDecision("approved")}
                    className="h-9 rounded-xl px-4"
                  >
                    Approve Survey
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Modal>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Survey"
        description={
          deleteTarget
            ? `Remove survey ${deleteTarget.poleId} from the local demo dataset?`
            : ""
        }
        confirmLabel="Delete Survey"
        variant="danger"
        isLoading={submitting}
      />
    </motion.div>
  );
}
