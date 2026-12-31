"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Lock,
  MapPin,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, Site, StageReport } from "@/types";
import { INSTALLATION_STAGES, STAGE_INDEX_MAP } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { installationService } from "@/services/management/installationService";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

export default function SiteDetailPipelinePage() {
  const params = useParams<{ siteId: string }>();
  const staff = useStaff();
  const siteId = params?.siteId || "";

  const [site, setSite] = useState<Site | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [reports, setReports] = useState<StageReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [mediaUrlMap, setMediaUrlMap] = useState<
    Record<string, { url: string; mimeType: string; fileName: string }>
  >({});

  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const canApproveStage = can(staff.role, "installation:approve");

  const loadSite = useCallback(async () => {
    try {
      const res = await installationService.getSiteDetail(siteId);
      setSite(res.site);
      setProject(res.project);
      setReports(res.reports);
    } catch {
      toast.error("Failed to load site pipeline");
    } finally {
      setLoading(false);
    }
  }, [siteId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSite();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadSite]);

  // Hydrate stage geo-tagged photo/video URLs cleanly
  useEffect(() => {
    if (reports.length === 0) return;
    let active = true;
    const urlsToRevoke: string[] = [];

    async function hydrate() {
      const map: Record<
        string,
        { url: string; mimeType: string; fileName: string }
      > = {};
      for (const rep of reports) {
        for (const m of rep.mediaAssets) {
          const rec = await mediaService.getBlob(m.assetId);
          if (active && rec) {
            const url = URL.createObjectURL(rec.blob);
            urlsToRevoke.push(url);
            map[m.assetId] = {
              url,
              mimeType: rec.meta.mimeType,
              fileName: rec.meta.fileName,
            };
          }
        }
      }
      if (active) setMediaUrlMap(map);
    }

    void hydrate();
    return () => {
      active = false;
      urlsToRevoke.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [reports]);

  const handleDecision = async (
    reportId: string,
    decision: "APPROVED" | "REJECTED",
    reason?: string
  ) => {
    setBusyReportId(reportId);
    try {
      const res = await installationService.reviewStageReport(
        reportId,
        decision,
        reason
      );
      setSite(res.site);
      setReports((prev) =>
        prev.map((r) => (r.id === res.report.id ? res.report : r))
      );
      toast.success(
        decision === "APPROVED"
          ? `Stage approved · ${res.site.code} at ${res.site.progressPercent}%`
          : `Stage report rejected`
      );
      setRejectTargetId(null);
      setRejectReason("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Stage review failed");
    } finally {
      setBusyReportId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!site) {
    return (
      <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
        <h1 className="font-display text-xl font-bold text-zinc-950">
          Site Not Found
        </h1>
        <div className="mt-4">
          <Link href="/management/installations">
            <Button type="button" variant="outline">
              Back to Installations
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const currentStageIdx = STAGE_INDEX_MAP[site.stage];

  return (
    <div className="space-y-6">
      <div>
        <ManagementBreadcrumbs
          items={[
            { label: "Installations & QC", href: "/management/installations" },
            { label: site.code },
          ]}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/management/installations"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <h1 className="font-display text-2xl font-extrabold text-zinc-950">
                {site.code} · {site.name}
              </h1>
              <Badge variant={site.handoverComplete ? "green" : "emerald"}>
                {site.progressPercent}% Complete
              </Badge>
            </div>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              {project?.name} · {site.block}, {site.district} · Installer:{" "}
              <strong>{site.installerName || "Unassigned"}</strong>
            </p>
          </div>

          <Link href={`/management/qc?site=${site.id}`}>
            <Button
              type="button"
              size="sm"
              variant={
                site.stage === "DUSK_DAWN_TESTING" && !site.handoverComplete
                  ? "secondary"
                  : "outline"
              }
              leftIcon={
                <BadgeCheck
                  className={cn(
                    "h-3.5 w-3.5",
                    site.stage === "DUSK_DAWN_TESTING" && !site.handoverComplete
                      ? "text-emerald-400"
                      : "text-emerald-700"
                  )}
                />
              }
            >
              {site.handoverComplete
                ? "View QC & Handover"
                : site.stage === "DUSK_DAWN_TESTING"
                ? "Run QC & Handover"
                : "QC & Handover Console"}
            </Button>
          </Link>
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Approving or rejecting installation stage reports" />

      {/* Sequential 6-Stage Pipeline + Handover */}
      <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
            Sequential Commissioning Stages
          </h2>
          <span className="font-sans text-xs text-zinc-500">
            Next stage unlocks strictly after prior stage approval
          </span>
        </div>

        <div className="space-y-3">
          {INSTALLATION_STAGES.map((stage) => {
            const idx = STAGE_INDEX_MAP[stage.key];
            const isApprovedOrPassed = idx <= currentStageIdx;
            const isNextUnlockable = idx === currentStageIdx + 1;
            const isLocked = idx > currentStageIdx + 1;

            const stageReports = reports.filter((r) => r.stage === stage.key);

            return (
              <div
                key={stage.key}
                className={cn(
                  "rounded-2xl border p-4 space-y-3 transition-colors",
                  isLocked
                    ? "border-dashed border-zinc-200 bg-zinc-50/70 opacity-75"
                    : isApprovedOrPassed
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-amber-200 bg-[#FAF8F3]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-bold",
                        isApprovedOrPassed
                          ? "bg-emerald-700 text-white"
                          : isNextUnlockable
                          ? "bg-amber-500 text-white"
                          : "bg-zinc-200 text-zinc-500"
                      )}
                    >
                      {isLocked ? <Lock className="h-3.5 w-3.5" /> : stage.order}
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-zinc-950">
                        {stage.label}
                      </h3>
                      <p className="font-sans text-xs text-zinc-500">
                        {stage.description}
                      </p>
                    </div>
                  </div>

                  <Badge
                    variant={
                      isLocked
                        ? "zinc"
                        : isApprovedOrPassed
                        ? "green"
                        : "amber"
                    }
                  >
                    {isLocked
                      ? "Locked"
                      : isApprovedOrPassed
                      ? "Stage Reached / Approved"
                      : "Unlocked · Awaiting Approval"}
                  </Badge>
                </div>

                {/* Submitted Stage Reports */}
                {stageReports.length > 0 && (
                  <div className="space-y-3 pt-1">
                    {stageReports.map((rep) => (
                      <div
                        key={rep.id}
                        className="rounded-2xl border border-[#e5e1d4] bg-white p-3.5 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-zinc-950">
                              {rep.id}
                            </span>
                            <Badge
                              variant={
                                rep.status === "APPROVED"
                                  ? "green"
                                  : rep.status === "REJECTED"
                                  ? "red"
                                  : "amber"
                              }
                            >
                              {rep.status}
                            </Badge>
                            <span className="inline-flex items-center gap-1 text-zinc-500">
                              <Calendar className="h-3 w-3" /> {rep.reportDate}
                            </span>
                            <span className="inline-flex items-center gap-1 text-zinc-500">
                              <Users className="h-3 w-3" /> {rep.workersCount}{" "}
                              crew · {rep.polesCompletedToday} poles
                            </span>
                          </div>

                          {rep.status === "PENDING_REVIEW" && canApproveStage && (
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                disabled={busyReportId === rep.id}
                                onClick={() => setRejectTargetId(rep.id)}
                                leftIcon={<XCircle className="h-3.5 w-3.5" />}
                              >
                                Reject
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={isLocked}
                                isLoading={busyReportId === rep.id}
                                onClick={() => handleDecision(rep.id, "APPROVED")}
                                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                              >
                                Approve Stage
                              </Button>
                            </div>
                          )}
                        </div>

                        <p className="font-sans text-zinc-700">{rep.summary}</p>

                        {rep.rejectionReason && (
                          <p className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[#C5221F] font-medium">
                            Rejection reason: {rep.rejectionReason}
                          </p>
                        )}

                        {/* Geo-tagged Photo / Video Gallery */}
                        {rep.mediaAssets.length > 0 && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {rep.mediaAssets.map((m) => {
                              const media = mediaUrlMap[m.assetId];
                              const tooFar =
                                (m.distanceFromSiteMeters || 0) >
                                site.geofenceRadiusMeters;
                              return (
                                <div
                                  key={m.assetId}
                                  className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-2.5 space-y-2"
                                >
                                  {media && m.kind === "video" ? (
                                    <VideoPlayer
                                      src={media.url}
                                      fileName={media.fileName}
                                    />
                                  ) : media ? (
                                    <img
                                      src={media.url}
                                      alt={m.caption || "Stage capture"}
                                      className="h-36 w-full rounded-lg bg-white object-contain"
                                    />
                                  ) : null}

                                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                    <span className="font-mono text-zinc-500">
                                      {formatDateTime(m.capturedAt)}
                                    </span>
                                    {m.distanceFromSiteMeters !== undefined && (
                                      <Badge variant={tooFar ? "red" : "emerald"}>
                                        {tooFar && (
                                          <AlertTriangle className="h-3 w-3" />
                                        )}
                                        <MapPin className="h-3 w-3" />
                                        {m.distanceFromSiteMeters}m from site
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Work Reports Table */}
      <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3">
        <h2 className="font-display text-base font-bold text-zinc-950">
          Daily Installer Work Reports ({reports.length})
        </h2>
        {reports.length === 0 ? (
          <p className="font-sans text-xs text-zinc-500">
            No installer daily reports logged yet for this site.
          </p>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => (
              <div
                key={`dwr-${r.id}`}
                className="flex flex-col gap-2 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 sm:flex-row sm:items-center sm:justify-between text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-zinc-950">
                    {r.reportDate} · {r.stage}
                  </span>
                  <p className="mt-0.5 text-zinc-700">{r.summary}</p>
                  <p className="mt-0.5 text-zinc-500">
                    {r.installerName} · {r.workersCount} workers ·{" "}
                    {r.polesCompletedToday} poles completed
                  </p>
                </div>
                <Badge
                  variant={
                    r.status === "APPROVED"
                      ? "green"
                      : r.status === "REJECTED"
                      ? "red"
                      : "amber"
                  }
                >
                  {r.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={Boolean(rejectTargetId)}
        onClose={() => setRejectTargetId(null)}
        title="Reject Installation Stage Report"
        size="sm"
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Specify rework required (e.g. pit depth insufficient / blurred GPS evidence)..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 font-sans text-xs focus:border-rose-500 focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectTargetId(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={!rejectReason.trim() || !rejectTargetId}
              isLoading={busyReportId === rejectTargetId}
              onClick={() =>
                rejectTargetId &&
                handleDecision(rejectTargetId, "REJECTED", rejectReason)
              }
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
