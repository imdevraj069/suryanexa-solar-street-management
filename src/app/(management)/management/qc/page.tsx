"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BellRing,
  Check,
  Download,
  FileDown,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Project,
  QcChecklistResult,
  Site,
  WarrantyRecord,
} from "@/types";
import { EASE_OUT } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { downloadCsvFile } from "@/lib/formatters";
import { installationService } from "@/services/management/installationService";
import { qcService } from "@/services/management/qcService";
import {
  exportProjectSummaryPdf,
  exportSiteHandoverPdf,
} from "@/features/management/utils/pdfExport";
import { useStaff } from "@/features/management/context/StaffContext";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { InstallationsQcNav } from "@/features/management/components/InstallationsQcNav";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

export default function QcHandoverPage() {
  const staff = useStaff();
  const canQc = can(staff.role, "qc:approve");

  const [tab, setTab] = useState<"qc" | "warranty">("qc");
  const [projects, setProjects] = useState<Project[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [qcMap, setQcMap] = useState<Record<string, QcChecklistResult>>({});
  const [warranties, setWarranties] = useState<WarrantyRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSiteId, setSelectedSiteId] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("ALL");
  const [warrantySearch, setWarrantySearch] = useState("");
  const [docStatusFilter, setDocStatusFilter] = useState("ALL");

  const [draftQc, setDraftQc] = useState<
    Omit<QcChecklistResult, "verifiedBy" | "verifiedAt">
  >({
    siteId: "",
    foundationOk: false,
    poleAlignmentOk: false,
    luminaireWorkingOk: false,
    finalPhotosVerified: false,
    serialWarrantyComplete: false,
    remarks: "",
  });
  const [savingQc, setSavingQc] = useState(false);
  const [completingHandover, setCompletingHandover] = useState(false);

  const loadAll = useCallback(
    async (opts?: { preferredSiteId?: string | null; initialTab?: string | null }) => {
      try {
        const [projList, qcRes, warList] = await Promise.all([
          installationService.listProjects(),
          qcService.listQcSites(),
          qcService.listWarrantyRegister(),
        ]);
        setProjects(projList);
        setSites(qcRes.sites);
        setQcMap(qcRes.qcMap);
        setWarranties(warList);

        if (opts?.initialTab === "warranty") {
          setTab("warranty");
        }

        const matchedPreferred = opts?.preferredSiteId
          ? qcRes.sites.find((s) => s.id === opts.preferredSiteId)
          : undefined;
        const defaultSite =
          matchedPreferred ||
          qcRes.sites.find(
            (s) => s.stage === "DUSK_DAWN_TESTING" && !s.handoverComplete
          ) ||
          qcRes.sites.find((s) => s.stage === "DUSK_DAWN_TESTING") ||
          qcRes.sites[0];

        if (defaultSite) {
          setSelectedSiteId((prev) => {
            const targetId = matchedPreferred
              ? matchedPreferred.id
              : prev || defaultSite.id;
            const existing = qcRes.qcMap[targetId];
            setDraftQc({
              siteId: targetId,
              foundationOk: existing?.foundationOk ?? false,
              poleAlignmentOk: existing?.poleAlignmentOk ?? false,
              luminaireWorkingOk: existing?.luminaireWorkingOk ?? false,
              finalPhotosVerified: existing?.finalPhotosVerified ?? false,
              serialWarrantyComplete: existing?.serialWarrantyComplete ?? false,
              remarks: existing?.remarks || "",
            });
            return targetId;
          });
        }
      } catch {
        toast.error("Failed to load QC & warranty records");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      void loadAll({
        preferredSiteId: params.get("site"),
        initialTab: params.get("tab"),
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const handleSiteChange = (siteId: string) => {
    setSelectedSiteId(siteId);
    const existing = qcMap[siteId];
    setDraftQc({
      siteId,
      foundationOk: existing?.foundationOk ?? false,
      poleAlignmentOk: existing?.poleAlignmentOk ?? false,
      luminaireWorkingOk: existing?.luminaireWorkingOk ?? false,
      finalPhotosVerified: existing?.finalPhotosVerified ?? false,
      serialWarrantyComplete: existing?.serialWarrantyComplete ?? false,
      remarks: existing?.remarks || "",
    });
  };

  const handleSaveQc = async () => {
    setSavingQc(true);
    try {
      const saved = await qcService.saveQcChecklist(draftQc);
      setQcMap((prev) => ({ ...prev, [saved.siteId]: saved }));
      toast.success("QC checklist saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save QC");
    } finally {
      setSavingQc(false);
    }
  };

  const handleGenerateHandover = async () => {
    if (!selectedSiteId) return;
    setCompletingHandover(true);
    try {
      // Save latest QC state first cleanly
      const savedQc = await qcService.saveQcChecklist(draftQc);
      const updatedSite = await qcService.completeHandover(selectedSiteId);
      setQcMap((prev) => ({ ...prev, [savedQc.siteId]: savedQc }));
      setSites((prev) =>
        prev.map((s) => (s.id === updatedSite.id ? updatedSite : s))
      );

      const siteProj =
        projects.find((p) => p.id === updatedSite.projectId) || null;
      const siteWars = warranties.filter(
        (w) => w.siteId === updatedSite.id || w.projectId === updatedSite.projectId
      );

      exportSiteHandoverPdf({
        site: updatedSite,
        project: siteProj,
        qc: savedQc,
        warranties: siteWars.slice(0, 20),
      });

      toast.success(
        `Handover Pack PDF downloaded & ${updatedSite.code} marked HandoverComplete!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Handover completion failed"
      );
    } finally {
      setCompletingHandover(false);
    }
  };

  const handleProjectSummaryPdf = () => {
    const targetProj =
      projects.find((p) => p.id === selectedProjectId) || projects[0];
    if (!targetProj) return;
    const projSites = sites.filter((s) => s.projectId === targetProj.id);
    exportProjectSummaryPdf({ project: targetProj, sites: projSites });
    toast.success(`Downloaded Project Summary PDF (${targetProj.code})`);
  };

  const filteredWarranties = useMemo(() => {
    const q = warrantySearch.trim().toLowerCase();
    return warranties.filter((w) => {
      if (docStatusFilter !== "ALL" && w.documentStatus !== docStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        w.serialNumber.toLowerCase().includes(q) ||
        w.consignmentId.toLowerCase().includes(q) ||
        w.productName.toLowerCase().includes(q) ||
        (w.siteName || "").toLowerCase().includes(q)
      );
    });
  }, [warranties, warrantySearch, docStatusFilter]);

  const pipelineStats = useMemo(() => {
    const total = sites.length;
    const handedOver = sites.filter((s) => s.handoverComplete).length;
    const readyForQc = sites.filter(
      (s) => s.stage === "DUSK_DAWN_TESTING" && !s.handoverComplete
    ).length;
    const inProgress = Math.max(0, total - handedOver - readyForQc);
    return { inProgress, readyForQc };
  }, [sites]);

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const selectedSite = sites.find((s) => s.id === selectedSiteId) || null;
  const allFiveQcChecked =
    draftQc.foundationOk &&
    draftQc.poleAlignmentOk &&
    draftQc.luminaireWorkingOk &&
    draftQc.finalPhotosVerified &&
    draftQc.serialWarrantyComplete;

  const qcItems: Array<{
    key: keyof Omit<
      QcChecklistResult,
      "siteId" | "remarks" | "verifiedBy" | "verifiedAt"
    >;
    label: string;
  }> = [
    { key: "foundationOk", label: "Foundation concrete curing & anchor J-bolts verified" },
    { key: "poleAlignmentOk", label: "GI pole vertical alignment & earthing bonded" },
    { key: "luminaireWorkingOk", label: "Dusk-to-dawn luminaire auto switching & lux OK" },
    { key: "finalPhotosVerified", label: "Final geo-tagged installation photos reviewed" },
    { key: "serialWarrantyComplete", label: "PV/Battery/LED serials & warranty docs linked" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <ManagementBreadcrumbs
            items={[
              { label: "Installations & QC", href: "/management/installations" },
              { label: tab === "warranty" ? "Warranty Register" : "QC & Handover" },
            ]}
          />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Installations &amp; QC
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            {tab === "warranty"
              ? "Verify equipment serial numbers, warranty windows, and pending documents."
              : "Complete 5-point inspections, issue handover packs, and finalize sites."}
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleProjectSummaryPdf}
          leftIcon={<FileDown className="h-3.5 w-3.5" />}
        >
          Project Summary PDF
        </Button>
      </div>

      {/* Unified 3-step workflow bar */}
      <InstallationsQcNav
        active={tab === "warranty" ? "warranty" : "qc"}
        inProgressCount={pipelineStats.inProgress}
        readyForQcCount={pipelineStats.readyForQc}
        warrantyCount={warranties.length}
        onSelectQcTab={setTab}
      />

      <ViewerReadOnlyBanner contextLabel="QC sign-off and handover pack generation" />

      {tab === "qc" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          {/* Site Picker */}
          <section className="lg:col-span-5 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3.5">
            <Select
              label="Filter Project"
              value={selectedProjectId}
              onChange={setSelectedProjectId}
              options={[
                { value: "ALL", label: "All Projects" },
                ...projects.map((p) => ({
                  value: p.id,
                  label: `${p.code} · ${p.name}`,
                })),
              ]}
            />

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {sites
                .filter(
                  (s) =>
                    selectedProjectId === "ALL" ||
                    s.projectId === selectedProjectId
                )
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSiteChange(s.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition-colors cursor-pointer",
                      s.id === selectedSiteId
                        ? "border-[#16232e] bg-[#16232e] text-white"
                        : "border-[#ece8dc] bg-[#FAF8F3] hover:border-emerald-400"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-extrabold">
                        {s.code}
                      </p>
                      <p className="truncate font-display text-xs font-bold">
                        {s.name}
                      </p>
                      <p
                        className={cn(
                          "font-sans text-[11px]",
                          s.id === selectedSiteId
                            ? "text-zinc-300"
                            : "text-zinc-500"
                        )}
                      >
                        {s.district} · {s.progressPercent}%
                      </p>
                    </div>
                    <Badge variant={s.handoverComplete ? "green" : "amber"}>
                      {s.handoverComplete ? "Handed Over" : s.stage}
                    </Badge>
                  </button>
                ))}
            </div>
          </section>

          {/* QC Checklist & Handover Action */}
          <section className="lg:col-span-7 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
            {selectedSite ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-zinc-950">
                        QC Inspection · {selectedSite.code}
                      </h2>
                      <Link
                        href={`/management/installations/${selectedSite.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-sans text-[11px] font-semibold text-zinc-700 hover:border-emerald-300 hover:text-emerald-800 transition-colors"
                      >
                        View Stage Pipeline
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                    <p className="mt-0.5 font-sans text-xs text-zinc-500">
                      {selectedSite.name} ({selectedSite.district}) ·{" "}
                      {selectedSite.plannedPoles} planned poles
                    </p>
                  </div>
                  <Badge variant={selectedSite.handoverComplete ? "green" : "amber"}>
                    {selectedSite.handoverComplete
                      ? `Handover Complete (${selectedSite.handoverDate})`
                      : "Pending Final Handover"}
                  </Badge>
                </div>

                <div className="space-y-2.5">
                  {qcItems.map((item) => {
                    const checked = Boolean(draftQc[item.key]);
                    return (
                      <label
                        key={item.key}
                        className={cn(
                          "flex items-center gap-3 rounded-2xl border p-3.5 text-xs font-medium cursor-pointer transition-colors",
                          checked
                            ? "border-emerald-200 bg-emerald-50/50 text-zinc-950"
                            : "border-[#ece8dc] bg-[#FAF8F3] text-zinc-800"
                        )}
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          disabled={!canQc}
                          onClick={() =>
                            setDraftQc((prev) => ({
                              ...prev,
                              [item.key]: !prev[item.key],
                            }))
                          }
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                            checked
                              ? "border-emerald-700 bg-emerald-700 text-white"
                              : "border-zinc-300 bg-white text-transparent"
                          )}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="qc-remarks"
                    className="block font-sans text-xs font-semibold text-zinc-800"
                  >
                    QC Inspector Remarks
                  </label>
                  <textarea
                    id="qc-remarks"
                    rows={2}
                    disabled={!canQc}
                    value={draftQc.remarks || ""}
                    onChange={(e) =>
                      setDraftQc((prev) => ({ ...prev, remarks: e.target.value }))
                    }
                    placeholder="Record final lux readings or inspection notes..."
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 font-sans text-xs focus:border-emerald-600 focus:bg-white focus:outline-none disabled:bg-zinc-100"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 border-t border-zinc-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canQc}
                    isLoading={savingQc}
                    onClick={handleSaveQc}
                    leftIcon={<ShieldCheck className="h-4 w-4" />}
                  >
                    Save QC Draft
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!canQc || !allFiveQcChecked}
                    isLoading={completingHandover}
                    onClick={handleGenerateHandover}
                    leftIcon={<FileDown className="h-4 w-4" />}
                  >
                    Generate Handover Pack PDF &amp; Complete
                  </Button>
                </div>
              </>
            ) : null}
          </section>
        </div>
      ) : (
        /* Serial & Warranty Register */
        <section className="space-y-4">
          <div className="space-y-3">
            <SearchSortBar
              searchQuery={warrantySearch}
              onSearchChange={setWarrantySearch}
              searchPlaceholder="Search serial, consignment ID, equipment, or site..."
            >
              <div className="flex flex-wrap items-center gap-2">
                {canQc && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-10 rounded-full bg-white shadow-2xs px-4"
                    onClick={() => {
                      const pendingCount = warranties.filter(
                        (w) => w.documentStatus !== "VERIFIED"
                      ).length;
                      toast.success(
                        `Sent reminder for ${pendingCount} pending serial/document record(s)`
                      );
                    }}
                    leftIcon={<BellRing className="h-3.5 w-3.5 text-amber-600" />}
                  >
                    Send Pending Doc Reminders
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-10 rounded-full bg-white shadow-2xs px-4"
                  onClick={() => {
                    downloadCsvFile(
                      "suryanexa-warranty-register.csv",
                      [
                        "Serial Number",
                        "Equipment",
                        "Brand",
                        "Consignment",
                        "Site",
                        "Warranty (Months)",
                        "Dispatch Date",
                        "Expiry Date",
                        "Doc Status",
                      ],
                      filteredWarranties.map((w) => [
                        w.serialNumber,
                        w.productName,
                        w.brand,
                        w.consignmentId,
                        w.siteName || "—",
                        w.warrantyMonths,
                        w.dispatchDate,
                        w.expiryDate,
                        w.documentStatus,
                      ])
                    );
                    toast.success("Warranty register exported to CSV");
                  }}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  CSV
                </Button>
              </div>
            </SearchSortBar>

            <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-zinc-200/80 bg-white p-1 shadow-2xs sm:rounded-full">
              {(["ALL", "VERIFIED", "PENDING_SERIAL", "PENDING_DOC"] as const).map(
                (st) => {
                  const isActive = docStatusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setDocStatusFilter(st)}
                      className={cn(
                        "relative rounded-full px-3.5 py-1.5 font-sans text-xs font-medium transition-colors cursor-pointer select-none",
                        isActive
                          ? "text-white font-semibold"
                          : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
                      )}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="qcDocStatusPill"
                          transition={{ duration: 0.22, ease: EASE_OUT }}
                          className="pointer-events-none absolute inset-0 z-0 rounded-full bg-[#16232e] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">
                        {st.replace(/_/g, " ")}
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#ece8dc] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                  <tr>
                    <th className="px-4 py-3 font-bold uppercase text-[11px]">
                      Serial
                    </th>
                    <th className="px-4 py-3 font-bold uppercase text-[11px]">
                      Equipment &amp; Brand
                    </th>
                    <th className="px-4 py-3 font-bold uppercase text-[11px]">
                      Consignment / Site
                    </th>
                    <th className="px-4 py-3 font-bold uppercase text-[11px]">
                      Warranty Window
                    </th>
                    <th className="px-4 py-3 font-bold uppercase text-[11px]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredWarranties.map((w) => (
                    <tr key={w.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3 font-mono font-extrabold text-zinc-950">
                        {w.serialNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-zinc-900">
                          {w.productName}
                        </p>
                        <p className="text-zinc-500">{w.brand}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-emerald-700">
                          {w.consignmentId}
                        </p>
                        <p className="text-zinc-500">{w.siteName || "—"}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-700">
                        {w.warrantyMonths} mos ({w.dispatchDate} → {w.expiryDate})
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            w.documentStatus === "VERIFIED" ? "green" : "amber"
                          }
                        >
                          {w.documentStatus.replace(/_/g, " ")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
