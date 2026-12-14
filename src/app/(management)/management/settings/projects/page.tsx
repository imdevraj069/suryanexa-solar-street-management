"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderKanban,
  FolderPlus,
  Pencil,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CsvSiteValidationPreview,
  Project,
  Site,
} from "@/types";
import { INDIAN_STATES } from "@/lib/constants";
import { downloadCsvFile } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useStaff } from "@/features/management/context/StaffContext";
import { installationService } from "@/services/management/installationService";
import { settingsService } from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
  FileDropzone,
  type SelectedFilePreview,
} from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";

const SAMPLE_SITE_CSV = `code,name,block,district,lat,lng,plannedPoles
PRY-NEW-101,Meja Road Market Junction,Meja,Prayagraj,25.1342,82.1219,28
PRY-NEW-102,Koraon CHC Feeder Corridor,Koraon,Prayagraj,24.9885,82.0541,35
PRY-NEW-103,"Handia Bazaar, NH-19 Link",Handia,Prayagraj,25.3741,82.1823,24`;

const CSV_TEMPLATE = `code,name,block,district,lat,lng,plannedPoles
PRY-SITE-001,Example Village Square,Soraon,Prayagraj,25.5681,81.8492,30`;

const CSV_STEPS = [
  { step: 1, title: "Target Project", shortTitle: "Project" },
  { step: 2, title: "Upload or Paste CSV", shortTitle: "CSV Data" },
  { step: 3, title: "Validate & Import", shortTitle: "Preview" },
] as const;

const MAX_CSV_BYTES = 2 * 1024 * 1024;

export default function ProjectsSitesSettingsPage() {
  const staff = useStaff();
  const isAdmin = can(staff.role, "settings.projects.manage");

  const [projects, setProjects] = useState<Project[]>([]);
  const [allSites, setAllSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);

  // Project create/edit modal
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [editingProj, setEditingProj] = useState<Project | null>(null);
  const [savingProj, setSavingProj] = useState(false);
  const [projForm, setProjForm] = useState({
    code: "",
    name: "",
    clientName: "UPNEDA",
    state: "Uttar Pradesh",
    districts: "Prayagraj, Kaushambi",
    totalSitesTarget: "25",
    status: "ACTIVE" as Project["status"],
    startDate: new Date().toISOString().slice(0, 10),
    targetDate: "2027-06-30",
  });

  const [archiveTarget, setArchiveTarget] = useState<Project | null>(null);
  const [archiving, setArchiving] = useState(false);

  // Sites inspector drawer/modal
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [siteSearch, setSiteSearch] = useState("");
  const debouncedSiteSearch = useDebouncedValue(siteSearch, 300);
  const [siteDistrict, setSiteDistrict] = useState("ALL");
  const [sitePage, setSitePage] = useState(1);
  const [siteResult, setSiteResult] = useState<{
    items: Site[];
    total: number;
  }>({ items: [], total: 0 });
  const [loadingSites, setLoadingSites] = useState(false);

  // Edit / Delete site
  const [editingSite, setEditingSite] = useState<Site | null>(null);
  const [siteForm, setSiteForm] = useState({
    name: "",
    block: "",
    district: "",
    latitude: "",
    longitude: "",
    plannedPoles: "",
    geofenceRadiusMeters: "",
  });
  const [savingSite, setSavingSite] = useState(false);
  const [deleteSiteTarget, setDeleteSiteTarget] = useState<Site | null>(null);
  const [deletingSite, setDeletingSite] = useState(false);

  // 3-Step CSV Importer
  const [csvStep, setCsvStep] = useState(1);
  const [importProjectId, setImportProjectId] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvFilePreview, setCsvFilePreview] =
    useState<SelectedFilePreview | null>(null);
  const [validatingCsv, setValidatingCsv] = useState(false);
  const [previewData, setPreviewData] =
    useState<CsvSiteValidationPreview | null>(null);
  const [skipInvalidRows, setSkipInvalidRows] = useState(true);
  const [importingSites, setImportingSites] = useState(false);

  const loadBase = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      const [projList, siteList] = await Promise.all([
        installationService.listProjects(),
        installationService.listSites(),
      ]);
      setProjects(projList);
      setAllSites(siteList);
      setImportProjectId(
        (prev) =>
          prev ||
          projList.find((p) => p.status !== "ARCHIVED")?.id ||
          projList[0]?.id ||
          ""
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load projects."
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadBase(), 0);
    return () => window.clearTimeout(t);
  }, [loadBase]);

  const loadDrawerSites = useCallback(async () => {
    if (!activeProject) return;
    setLoadingSites(true);
    try {
      const res = await settingsService.listProjectSites(activeProject.id, {
        search: debouncedSiteSearch,
        district: siteDistrict,
        page: sitePage,
        pageSize: 25,
      });
      setSiteResult({ items: res.items, total: res.total });
    } catch {
      toast.error("Failed to load sites.");
    } finally {
      setLoadingSites(false);
    }
  }, [activeProject, debouncedSiteSearch, siteDistrict, sitePage]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadDrawerSites(), 0);
    return () => window.clearTimeout(t);
  }, [loadDrawerSites]);

  const siteCountsByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of allSites) {
      map.set(s.projectId, (map.get(s.projectId) ?? 0) + 1);
    }
    return map;
  }, [allSites]);

  const visibleProjects = useMemo(
    () =>
      projects.filter((p) => (showArchived ? true : p.status !== "ARCHIVED")),
    [projects, showArchived]
  );

  const activeProjectDistricts = useMemo(() => {
    if (!activeProject) return [{ value: "ALL", label: "All Districts" }];
    const ds = Array.from(
      new Set(
        allSites
          .filter((s) => s.projectId === activeProject.id)
          .map((s) => s.district)
      )
    );
    return [
      { value: "ALL", label: "All Districts" },
      ...ds.map((d) => ({ value: d, label: d })),
    ];
  }, [activeProject, allSites]);

  const openProjectModal = (proj?: Project) => {
    setEditingProj(proj ?? null);
    setProjForm({
      code: proj?.code ?? "",
      name: proj?.name ?? "",
      clientName: proj?.clientName ?? "UPNEDA",
      state: proj?.state ?? "Uttar Pradesh",
      districts: proj ? proj.districts.join(", ") : "Prayagraj, Kaushambi",
      totalSitesTarget: proj ? String(proj.totalSitesTarget) : "25",
      status: proj?.status ?? "ACTIVE",
      startDate: proj?.startDate ?? new Date().toISOString().slice(0, 10),
      targetDate: proj?.targetDate ?? "2027-06-30",
    });
    setProjModalOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projForm.code.trim() || !projForm.name.trim()) {
      toast.error("Project code and name are required.");
      return;
    }
    setSavingProj(true);
    try {
      const payload = {
        code: projForm.code.trim(),
        name: projForm.name.trim(),
        clientName: projForm.clientName.trim() || "UPNEDA",
        state: projForm.state,
        districts: projForm.districts
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean),
        totalSitesTarget: Math.max(1, Number(projForm.totalSitesTarget) || 10),
        startDate: projForm.startDate,
        targetDate: projForm.targetDate,
      };
      if (editingProj) {
        await settingsService.updateProject(editingProj.id, {
          ...payload,
          status: projForm.status,
        });
        toast.success(`Updated project ${payload.code}`);
      } else {
        await settingsService.createProject(payload);
        toast.success(`Created project ${payload.code}`);
      }
      setProjModalOpen(false);
      await loadBase();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save project."
      );
    } finally {
      setSavingProj(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const nextStatus: Project["status"] =
        archiveTarget.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED";
      await settingsService.updateProject(archiveTarget.id, {
        status: nextStatus,
      });
      toast.success(
        `${archiveTarget.code} ${
          nextStatus === "ARCHIVED" ? "archived" : "restored"
        }`
      );
      setArchiveTarget(null);
      await loadBase();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update.");
    } finally {
      setArchiving(false);
    }
  };

  const openEditSite = (site: Site) => {
    setEditingSite(site);
    setSiteForm({
      name: site.name,
      block: site.block,
      district: site.district,
      latitude: String(site.latitude),
      longitude: String(site.longitude),
      plannedPoles: String(site.plannedPoles),
      geofenceRadiusMeters: String(site.geofenceRadiusMeters),
    });
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite) return;
    setSavingSite(true);
    try {
      await settingsService.updateSite(editingSite.id, {
        name: siteForm.name,
        block: siteForm.block,
        district: siteForm.district,
        latitude: Number(siteForm.latitude),
        longitude: Number(siteForm.longitude),
        plannedPoles: Number(siteForm.plannedPoles),
        geofenceRadiusMeters: Number(siteForm.geofenceRadiusMeters),
      });
      toast.success(`Updated site ${editingSite.code}`);
      setEditingSite(null);
      await Promise.all([loadBase(), loadDrawerSites()]);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update site."
      );
    } finally {
      setSavingSite(false);
    }
  };

  const handleDeleteSite = async () => {
    if (!deleteSiteTarget) return;
    setDeletingSite(true);
    try {
      await settingsService.deleteSite(deleteSiteTarget.id);
      toast.success(`Deleted site ${deleteSiteTarget.code}`);
      setDeleteSiteTarget(null);
      await Promise.all([loadBase(), loadDrawerSites()]);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Cannot delete site."
      );
    } finally {
      setDeletingSite(false);
    }
  };

  const handleCsvFileSelect = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please select a .csv file.");
      return;
    }
    const text = await file.text();
    setCsvText(text);
    setCsvFilePreview({
      fileName: file.name,
      mimeType: file.type || "text/csv",
      sizeBytes: file.size,
    });
    setPreviewData(null);
  };

  const handleValidateCsv = async () => {
    if (!importProjectId) {
      toast.error("Select a target project first.");
      return;
    }
    if (!csvText.trim()) {
      toast.error("Upload a CSV file or paste rows first.");
      return;
    }
    setValidatingCsv(true);
    try {
      const preview = await settingsService.validateSiteCsv(
        importProjectId,
        csvText
      );
      setPreviewData(preview);
      setCsvStep(3);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV validation failed.");
    } finally {
      setValidatingCsv(false);
    }
  };

  const handleImportValid = async () => {
    if (!previewData || previewData.validCount === 0) return;
    setImportingSites(true);
    try {
      const { inserted } = await settingsService.importValidSites(
        previewData.projectId,
        previewData.rows
      );
      const insertedIds = inserted.map((s) => s.id);
      await Promise.all([loadBase(), loadDrawerSites()]);
      setCsvStep(1);
      setCsvText("");
      setCsvFilePreview(null);
      setPreviewData(null);

      toast.success(`Imported ${inserted.length} valid site(s)`, {
        action: {
          label: "Undo",
          onClick: () => {
            void (async () => {
              await settingsService.undoImportedSites(insertedIds);
              await Promise.all([loadBase(), loadDrawerSites()]);
              toast.success("Bulk site import undone");
            })();
          },
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImportingSites(false);
    }
  };

  const handleDownloadErrorReport = () => {
    if (!previewData) return;
    const bad = previewData.rows.filter((r) => r.status !== "VALID");
    downloadCsvFile(
      "suryanexa-csv-errors.csv",
      ["Row", "Status", "Code", "Name", "Errors"],
      bad.map((r) => [
        r.rowNumber,
        r.status,
        r.code,
        r.name,
        r.errors.join("; "),
      ])
    );
  };

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
        <h2 className="mt-3 font-display text-lg font-bold text-zinc-950">
          Admin Access Required
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
          Project creation, site edits, and CSV site imports are restricted to
          Admin accounts.
        </p>
      </div>
    );
  }

  const canImportFinal =
    Boolean(previewData) &&
    (previewData?.validCount ?? 0) > 0 &&
    (skipInvalidRows ||
      ((previewData?.invalidCount ?? 0) === 0 &&
        (previewData?.duplicateCount ?? 0) === 0));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
            Projects &amp; Site Registry
          </h2>
          <p className="font-sans text-xs text-zinc-500">
            Manage EPC contracts, inspect district sites, and bulk-import via
            validated CSV.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Toggle
            checked={showArchived}
            onChange={setShowArchived}
            label="Show archived"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => openProjectModal()}
            leftIcon={<FolderPlus className="h-3.5 w-3.5" />}
          >
            New Project
          </Button>
        </div>
      </div>

      {/* Projects List */}
      <SettingsSection
        id="projects-list"
        title={`EPC Projects (${visibleProjects.length})`}
        description="Click any project to inspect, edit, or delete its installation sites."
        icon={<FolderKanban className="h-4 w-4" />}
      >
        {loading ? (
          <CardSkeleton />
        ) : visibleProjects.length === 0 ? (
          <p className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-6 text-center text-xs text-zinc-500">
            No projects match the current filter.
          </p>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-[#ece8dc]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                  <tr>
                    <th className="px-4 py-2.5 font-bold uppercase text-[11px]">
                      Project
                    </th>
                    <th className="px-3 py-2.5 font-bold uppercase text-[11px]">
                      Agency &amp; Districts
                    </th>
                    <th className="px-3 py-2.5 font-bold uppercase text-[11px]">
                      Status
                    </th>
                    <th className="px-3 py-2.5 font-bold uppercase text-[11px]">
                      Sites Added
                    </th>
                    <th className="px-4 py-2.5 font-bold uppercase text-[11px] text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {visibleProjects.map((p) => {
                    const count = siteCountsByProject.get(p.id) ?? 0;
                    const pct = Math.min(
                      100,
                      Math.round((count / Math.max(1, p.totalSitesTarget)) * 100)
                    );
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-zinc-50/80 cursor-pointer"
                        onClick={() => {
                          setActiveProject(p);
                          setSitePage(1);
                          setSiteDistrict("ALL");
                          setSiteSearch("");
                        }}
                      >
                        <td className="px-4 py-3">
                          <p className="font-mono text-[11px] font-bold text-emerald-700">
                            {p.code}
                          </p>
                          <p className="font-display text-xs font-bold text-zinc-950">
                            {p.name}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-zinc-800">
                            {p.clientName}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {p.districts.join(", ")}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            variant={
                              p.status === "ACTIVE"
                                ? "green"
                                : p.status === "ON_HOLD"
                                ? "amber"
                                : "zinc"
                            }
                            dot
                          >
                            {p.status.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <div className="w-32 space-y-1">
                            <div className="flex justify-between font-mono text-[11px]">
                              <span className="font-bold text-zinc-900">
                                {count}/{p.totalSitesTarget}
                              </span>
                              <span className="text-zinc-500">{pct}%</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                              <div
                                className="h-full rounded-full bg-emerald-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openProjectModal(p)}
                              aria-label={`Edit ${p.code}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setArchiveTarget(p)}
                              aria-label={
                                p.status === "ARCHIVED"
                                  ? `Restore ${p.code}`
                                  : `Archive ${p.code}`
                              }
                            >
                              {p.status === "ARCHIVED" ? (
                                <ArchiveRestore className="h-3.5 w-3.5 text-emerald-700" />
                              ) : (
                                <Archive className="h-3.5 w-3.5 text-zinc-500" />
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {visibleProjects.map((p) => {
                const count = siteCountsByProject.get(p.id) ?? 0;
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] font-bold text-emerald-700">
                          {p.code}
                        </p>
                        <p className="font-display text-sm font-bold text-zinc-950">
                          {p.name}
                        </p>
                      </div>
                      <Badge
                        variant={p.status === "ACTIVE" ? "green" : "zinc"}
                        dot
                      >
                        {p.status}
                      </Badge>
                    </div>
                    <p className="font-sans text-xs text-zinc-600">
                      {p.clientName} · {count}/{p.totalSitesTarget} sites
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveProject(p)}
                      >
                        View Sites ({count})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => openProjectModal(p)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setArchiveTarget(p)}
                      >
                        {p.status === "ARCHIVED" ? "Restore" : "Archive"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </SettingsSection>

      {/* 3-Step Bulk CSV Importer */}
      <SettingsSection
        id="csv-importer"
        title="Bulk Site CSV Importer"
        description="3-step validated import with India bounds check, duplicate detection, and Undo."
        icon={<FileSpreadsheet className="h-4 w-4" />}
      >
        <Stepper
          steps={CSV_STEPS}
          currentStep={csvStep}
          maxCompletedStep={previewData ? 3 : csvText ? 2 : 1}
          onStepClick={(s) => {
            if (s === 1 || (s === 2 && importProjectId) || (s === 3 && previewData)) {
              setCsvStep(s);
            }
          }}
        />

        {csvStep === 1 && (
          <div className="space-y-4 pt-2">
            <Select
              label="Target Project"
              required
              value={importProjectId}
              onChange={(v) => {
                setImportProjectId(v);
                setPreviewData(null);
              }}
              options={projects
                .filter((p) => p.status !== "ARCHIVED")
                .map((p) => ({
                  value: p.id,
                  label: `${p.code} · ${p.name}`,
                }))}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                disabled={!importProjectId}
                onClick={() => setCsvStep(2)}
              >
                Continue to CSV Data
              </Button>
            </div>
          </div>
        )}

        {csvStep === 2 && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-sans text-xs font-semibold text-zinc-700">
                Expected columns:{" "}
                <code className="font-mono text-[11px] text-emerald-700">
                  code,name,block,district,lat,lng,plannedPoles
                </code>
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const blob = new Blob([CSV_TEMPLATE], {
                      type: "text/csv;charset=utf-8",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "suryanexa-sites-template.csv";
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download template
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setCsvText(SAMPLE_SITE_CSV);
                    setCsvFilePreview(null);
                    setPreviewData(null);
                  }}
                >
                  Load sample
                </Button>
              </div>
            </div>

            <FileDropzone
              label="Upload .csv file (max 2 MB)"
              accept=".csv,text/csv"
              allowedMimeTypes={[
                "text/csv",
                "application/vnd.ms-excel",
                "text/plain",
                "",
              ]}
              maxSizeBytes={MAX_CSV_BYTES}
              value={csvFilePreview}
              onFileSelect={handleCsvFileSelect}
              onRemove={() => {
                setCsvFilePreview(null);
                setCsvText("");
                setPreviewData(null);
              }}
              hint="Supports UTF-8 BOM, CRLF line endings, and quoted commas."
            />

            <div className="space-y-1.5">
              <label
                htmlFor="csv-paste-area"
                className="block font-sans text-xs font-semibold text-zinc-800"
              >
                Or paste CSV rows directly
              </label>
              <textarea
                id="csv-paste-area"
                rows={5}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setPreviewData(null);
                }}
                placeholder={CSV_TEMPLATE}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAF8F3] p-3 font-mono text-xs text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCsvStep(1)}
              >
                Back
              </Button>
              <Button
                type="button"
                isLoading={validatingCsv}
                disabled={!csvText.trim()}
                onClick={handleValidateCsv}
              >
                Validate &amp; Preview
              </Button>
            </div>
          </div>
        )}

        {csvStep === 3 && previewData && (
          <div className="space-y-4 pt-2">
            {/* Validation summary */}
            <div
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="slate">Total: {previewData.totalRows}</Badge>
                <Badge variant="green">Valid: {previewData.validCount}</Badge>
                <Badge variant="amber">
                  Duplicates: {previewData.duplicateCount}
                </Badge>
                <Badge variant="red">
                  Invalid: {previewData.invalidCount}
                </Badge>
                {previewData.warningCount > 0 && (
                  <Badge variant="amber">
                    Warnings: {previewData.warningCount}
                  </Badge>
                )}
              </div>

              {(previewData.invalidCount > 0 ||
                previewData.duplicateCount > 0) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadErrorReport}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download error report (CSV)
                </Button>
              )}
            </div>

            {/* Row-by-row preview */}
            <div className="max-h-72 overflow-auto rounded-2xl border border-[#ece8dc]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                  <tr>
                    <th className="px-3 py-2 font-bold">Row</th>
                    <th className="px-3 py-2 font-bold">Status</th>
                    <th className="px-3 py-2 font-bold">Code</th>
                    <th className="px-3 py-2 font-bold">Site &amp; District</th>
                    <th className="px-3 py-2 font-bold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {previewData.rows.map((r) => (
                    <tr key={`${r.rowNumber}-${r.code}`}>
                      <td className="px-3 py-2 font-mono text-zinc-500">
                        #{r.rowNumber}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            r.status === "VALID"
                              ? "green"
                              : r.status === "DUPLICATE"
                              ? "amber"
                              : "red"
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-zinc-900">
                        {r.code || "—"}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-zinc-900">
                          {r.name || "—"}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {r.district || "—"} · {r.plannedPoles ?? "—"} poles
                        </p>
                      </td>
                      <td className="px-3 py-2 text-[11px]">
                        {r.errors.length > 0 && (
                          <p className="text-rose-600 font-medium">
                            {r.errors.join(" ")}
                          </p>
                        )}
                        {r.warnings.length > 0 && (
                          <p className="text-amber-700">
                            {r.warnings.join(" ")}
                          </p>
                        )}
                        {r.errors.length === 0 && r.warnings.length === 0 && (
                          <span className="text-emerald-700">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Toggle
                checked={skipInvalidRows}
                onChange={setSkipInvalidRows}
                label="Skip invalid rows"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCsvStep(2)}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  isLoading={importingSites}
                  disabled={!canImportFinal}
                  onClick={handleImportValid}
                >
                  Import {previewData.validCount} valid{" "}
                  {previewData.validCount === 1 ? "site" : "sites"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </SettingsSection>

      {/* Project Sites Inspector Modal */}
      <Modal
        isOpen={Boolean(activeProject)}
        onClose={() => setActiveProject(null)}
        title={
          activeProject
            ? `${activeProject.code} · Installation Sites`
            : "Project Sites"
        }
        description={activeProject?.name}
        size="xl"
      >
        {activeProject && (
          <div className="space-y-4">
            <SearchSortBar
              searchQuery={siteSearch}
              onSearchChange={(v) => {
                setSitePage(1);
                setSiteSearch(v);
              }}
              searchPlaceholder="Search site code, name, or block..."
            >
              <Select
                aria-label="Filter sites by district"
                value={siteDistrict}
                onChange={(v) => {
                  setSitePage(1);
                  setSiteDistrict(v);
                }}
                options={activeProjectDistricts}
                containerClassName="w-full sm:w-44"
                triggerClassName="h-10 rounded-full bg-white shadow-2xs"
              />
            </SearchSortBar>

            {loadingSites ? (
              <CardSkeleton />
            ) : siteResult.items.length === 0 ? (
              <p className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-6 text-center text-xs text-zinc-500">
                No sites match your search in this project.
              </p>
            ) : (
              <div className="max-h-96 overflow-auto rounded-2xl border border-[#ece8dc]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Site</th>
                      <th className="px-3 py-2.5 font-bold">District / GPS</th>
                      <th className="px-3 py-2.5 font-bold">Poles</th>
                      <th className="px-3 py-2.5 font-bold">Stage</th>
                      <th className="px-3 py-2.5 font-bold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {siteResult.items.map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-mono font-bold text-emerald-700">
                            {s.code}
                          </p>
                          <p className="font-semibold text-zinc-950">
                            {s.name}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-zinc-800">{s.district}</p>
                          <p className="font-mono text-[10px] text-zinc-500">
                            {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          {s.installedPoles}/{s.plannedPoles}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant="slate" className="text-[10px]">
                            {s.stage.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditSite(s)}
                              aria-label={`Edit ${s.code}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteSiteTarget(s)}
                              className="text-rose-600"
                              aria-label={`Delete ${s.code}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {siteResult.total > 25 && (
              <div className="flex items-center justify-between pt-1">
                <span className="font-sans text-xs text-zinc-500">
                  Showing {siteResult.items.length} of {siteResult.total} sites
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sitePage <= 1}
                    onClick={() => setSitePage((p) => p - 1)}
                    leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sitePage * 25 >= siteResult.total}
                    onClick={() => setSitePage((p) => p + 1)}
                    rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* New / Edit Project Modal */}
      <Modal
        isOpen={projModalOpen}
        onClose={() => setProjModalOpen(false)}
        title={editingProj ? `Edit Project ${editingProj.code}` : "Create EPC Project"}
        size="md"
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Project Code"
              required
              disabled={Boolean(editingProj)}
              value={projForm.code}
              onChange={(e) =>
                setProjForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
              }
            />
            <Input
              label="Client / Agency"
              required
              value={projForm.clientName}
              onChange={(e) =>
                setProjForm((p) => ({ ...p, clientName: e.target.value }))
              }
            />
          </div>
          <Input
            label="Project Name"
            required
            value={projForm.name}
            onChange={(e) =>
              setProjForm((p) => ({ ...p, name: e.target.value }))
            }
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="State"
              searchable
              value={projForm.state}
              onChange={(v) => setProjForm((p) => ({ ...p, state: v }))}
              options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
            />
            <Input
              label="Target Sites"
              type="number"
              min={1}
              value={projForm.totalSitesTarget}
              onChange={(e) =>
                setProjForm((p) => ({ ...p, totalSitesTarget: e.target.value }))
              }
            />
          </div>
          <Input
            label="Districts (comma-separated)"
            value={projForm.districts}
            onChange={(e) =>
              setProjForm((p) => ({ ...p, districts: e.target.value }))
            }
          />
          {editingProj && (
            <Select
              label="Project Status"
              value={projForm.status}
              onChange={(v) =>
                setProjForm((p) => ({
                  ...p,
                  status: v as Project["status"],
                }))
              }
              options={[
                { value: "ACTIVE", label: "Active" },
                { value: "ON_HOLD", label: "On Hold" },
                { value: "ARCHIVED", label: "Archived" },
              ]}
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setProjModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={savingProj}>
              {editingProj ? "Save Project" : "Create Project"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Site Modal */}
      <Modal
        isOpen={Boolean(editingSite)}
        onClose={() => setEditingSite(null)}
        title={`Edit Site · ${editingSite?.code || ""}`}
        size="sm"
      >
        <form onSubmit={handleSaveSite} className="space-y-3.5">
          <Input
            label="Site Name"
            required
            value={siteForm.name}
            onChange={(e) =>
              setSiteForm((s) => ({ ...s, name: e.target.value }))
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Block"
              required
              value={siteForm.block}
              onChange={(e) =>
                setSiteForm((s) => ({ ...s, block: e.target.value }))
              }
            />
            <Input
              label="District"
              required
              value={siteForm.district}
              onChange={(e) =>
                setSiteForm((s) => ({ ...s, district: e.target.value }))
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude (°N)"
              type="number"
              step="0.0001"
              required
              value={siteForm.latitude}
              onChange={(e) =>
                setSiteForm((s) => ({ ...s, latitude: e.target.value }))
              }
            />
            <Input
              label="Longitude (°E)"
              type="number"
              step="0.0001"
              required
              value={siteForm.longitude}
              onChange={(e) =>
                setSiteForm((s) => ({ ...s, longitude: e.target.value }))
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Planned Poles"
              type="number"
              min={1}
              required
              value={siteForm.plannedPoles}
              onChange={(e) =>
                setSiteForm((s) => ({ ...s, plannedPoles: e.target.value }))
              }
            />
            <Input
              label="Geofence (m)"
              type="number"
              min={50}
              required
              value={siteForm.geofenceRadiusMeters}
              onChange={(e) =>
                setSiteForm((s) => ({
                  ...s,
                  geofenceRadiusMeters: e.target.value,
                }))
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingSite(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={savingSite}>
              Save Site
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
        title={
          archiveTarget?.status === "ARCHIVED"
            ? `Restore ${archiveTarget?.code}?`
            : `Archive ${archiveTarget?.code}?`
        }
        description={
          archiveTarget?.status === "ARCHIVED"
            ? "Restores this project to Active status."
            : "Archived projects are hidden from default lists and CSV import targets."
        }
        confirmLabel={
          archiveTarget?.status === "ARCHIVED" ? "Restore Project" : "Archive"
        }
        variant={archiveTarget?.status === "ARCHIVED" ? "primary" : "danger"}
        isLoading={archiving}
      />

      <ConfirmModal
        isOpen={Boolean(deleteSiteTarget)}
        onClose={() => setDeleteSiteTarget(null)}
        onConfirm={handleDeleteSite}
        title={`Delete Site ${deleteSiteTarget?.code}?`}
        description="Sites with assigned consignments or stage reports cannot be deleted."
        confirmLabel="Delete Site"
        isLoading={deletingSite}
      />
    </div>
  );
}
