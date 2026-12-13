"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  FolderPlus,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { useStaff } from "@/features/management/context/StaffContext";
import { INDIAN_STATES } from "@/lib/constants";
import { can, STAFF_ROLE_META } from "@/lib/permissions";
import { installationService } from "@/services/management/installationService";
import { settingsService } from "@/services/management/settingsService";
import type { Project, SlaConfig, StaffRole, StaffUser } from "@/types";

const SAMPLE_SITE_CSV = `code,name,block,district,lat,lng,plannedPoles
PRY-NEW-101,Meja Road Market Junction,Meja,Prayagraj,25.1342,82.1219,28
PRY-NEW-102,Koraon CHC Feeder Corridor,Koraon,Prayagraj,24.9885,82.0541,35`;

const ROLE_OPTIONS: Array<{ value: StaffRole; label: string }> = [
  { value: "admin", label: "Admin" },
  { value: "poc", label: "POC Verifier" },
  { value: "viewer", label: "Viewer (Read-Only)" },
];

export default function ManagementSettingsPage() {
  const staff = useStaff();
  const isAdmin = can(staff.role, "settings:write");

  const [loading, setLoading] = useState(true);
  const [sla, setSla] = useState<SlaConfig | null>(null);
  const [savingSla, setSavingSla] = useState(false);

  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  // Staff modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [newStaff, setNewStaff] = useState({
    sangamId: "",
    name: "",
    email: "",
    phone: "",
    designation: "",
    role: "poc" as StaffRole,
    password: "",
  });

  // Project modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProject, setNewProject] = useState({
    code: "",
    name: "",
    clientName: "",
    state: "Uttar Pradesh",
    districts: "Prayagraj, Kaushambi",
    totalSitesTarget: "25",
    startDate: new Date().toISOString().slice(0, 10),
    targetDate: "2027-06-30",
  });

  // CSV Bulk Site Import
  const [importProjectId, setImportProjectId] = useState("");
  const [csvText, setCsvText] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);
  const [importResult, setImportResult] = useState<{
    insertedCount: number;
    errors: string[];
  } | null>(null);

  // Demo reset confirm modal
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      const [slaCfg, users, projList] = await Promise.all([
        settingsService.getSlaConfig(),
        settingsService.listStaffUsers(),
        installationService.listProjects(),
      ]);
      setSla(slaCfg);
      setStaffUsers(users);
      setProjects(projList);
      setImportProjectId((prev) => prev || projList[0]?.id || "");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load admin settings."
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const handleSaveSla = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sla) return;
    setSavingSla(true);
    try {
      const saved = await settingsService.updateSlaConfig(sla);
      setSla(saved);
      toast.success("Operational SLA thresholds saved.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update SLA thresholds."
      );
    } finally {
      setSavingSla(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaff.name.trim() || !newStaff.email.trim() || !newStaff.password) {
      toast.error("Name, email, and initial password are required.");
      return;
    }
    setCreatingStaff(true);
    try {
      const created = await settingsService.createStaffUser({
        ...newStaff,
        sangamId: newStaff.sangamId.trim() || undefined,
        name: newStaff.name.trim(),
        email: newStaff.email.trim(),
        phone: newStaff.phone.trim(),
        designation: newStaff.designation.trim() || "Operations Officer",
      });
      setStaffUsers((prev) => [...prev, created]);
      setStaffModalOpen(false);
      setNewStaff({
        sangamId: "",
        name: "",
        email: "",
        phone: "",
        designation: "",
        role: "poc",
        password: "",
      });
      toast.success(
        `Staff account created for ${created.name} (${created.sangamId}).`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create staff user."
      );
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleChangeRole = async (staffId: string, role: StaffRole) => {
    try {
      const updated = await settingsService.updateStaffRole(staffId, role);
      setStaffUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? updated : u))
      );
      toast.success(`${updated.name} role changed to ${role.toUpperCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Role change failed.");
    }
  };

  const handleToggleActive = async (staffId: string) => {
    try {
      const updated = await settingsService.toggleStaffActive(staffId);
      setStaffUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? updated : u))
      );
      toast.success(
        `${updated.name} ${updated.active ? "enabled" : "disabled"}.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update status."
      );
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.code.trim() || !newProject.name.trim()) {
      toast.error("Project code and name are required.");
      return;
    }
    setCreatingProject(true);
    try {
      const created = await settingsService.createProject({
        code: newProject.code.trim(),
        name: newProject.name.trim(),
        clientName: newProject.clientName.trim() || "UPNEDA",
        state: newProject.state,
        districts: newProject.districts
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean),
        totalSitesTarget: Math.max(1, Number(newProject.totalSitesTarget) || 10),
        startDate: newProject.startDate,
        targetDate: newProject.targetDate,
      });
      setProjects((prev) => [created, ...prev]);
      setImportProjectId(created.id);
      setProjectModalOpen(false);
      toast.success(`Created project ${created.code}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create project."
      );
    } finally {
      setCreatingProject(false);
    }
  };

  const handleBulkImportSites = async () => {
    if (!importProjectId) {
      toast.error("Please select a target project.");
      return;
    }
    if (!csvText.trim()) {
      toast.error("Paste site CSV rows before importing.");
      return;
    }
    setImportingCsv(true);
    try {
      const res = await settingsService.bulkImportSitesCsv(
        importProjectId,
        csvText
      );
      setImportResult({
        insertedCount: res.inserted.length,
        errors: res.errors,
      });
      if (res.inserted.length > 0) {
        toast.success(`Imported ${res.inserted.length} new installation sites.`);
      } else {
        toast.error("No rows imported; review line validation errors below.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV import failed.");
    } finally {
      setImportingCsv(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await settingsService.resetDemoData();
      toast.success("Management demo data restored to seed state.");
      setResetConfirmOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Demo reset failed.");
    } finally {
      setResetting(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="space-y-5">
        <ManagementBreadcrumbs
          items={[
            { label: "Dashboard", href: "/management/dashboard" },
            { label: "Settings" },
          ]}
        />
        <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-zinc-950">
            Admin Access Required
          </h1>
          <p className="mx-auto mt-2 max-w-md font-sans text-sm text-zinc-600">
            SLA configuration, staff role governance, project setup, and demo
            data resets are restricted to Admin accounts.
          </p>
          <div className="mt-5">
            <Link href="/management/dashboard">
              <Button type="button" variant="outline">
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Admin Settings" },
        ]}
      />

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
          Console Governance & SLA Settings
        </h1>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
          Configure monitoring thresholds, manage Surya Sangam staff roles,
          create EPC projects, and reset demo sandboxes safely.
        </p>
      </div>

      {loading || !sla ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <>
          {/* SECTION 1: SLA CONFIGURATION */}
          <form
            onSubmit={handleSaveSla}
            className="rounded-2xl border border-[#ece8dc] bg-white p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Sliders className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    SLA & Alert Engine Thresholds
                  </h2>
                  <p className="font-sans text-xs text-zinc-500">
                    Controls Verification Queue ageing badges and Live Tracking
                    telemetry alerts.
                  </p>
                </div>
              </div>
              <Button
                type="submit"
                size="sm"
                leftIcon={<Save className="h-3.5 w-3.5" />}
                isLoading={savingSla}
                loadingText="Saving..."
              >
                Save SLA Rules
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Verify Amber Age (hrs)"
                type="number"
                min={1}
                value={sla.verificationAmberHours}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    verificationAmberHours: Number(e.target.value) || 4,
                  })
                }
              />
              <Input
                label="Verify Rose Age (hrs)"
                type="number"
                min={2}
                value={sla.verificationRoseHours}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    verificationRoseHours: Number(e.target.value) || 8,
                  })
                }
              />
              <Input
                label="Default Route TAT (hrs)"
                type="number"
                min={4}
                value={sla.defaultRouteTatHours}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    defaultRouteTatHours: Number(e.target.value) || 24,
                  })
                }
              />
              <Input
                label="Long Halt Alert (mins)"
                type="number"
                min={10}
                value={sla.haltThresholdMinutes}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    haltThresholdMinutes: Number(e.target.value) || 45,
                  })
                }
              />
              <Input
                label="Route Deviation (km)"
                type="number"
                min={1}
                value={sla.routeDeviationKm}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    routeDeviationKm: Number(e.target.value) || 8,
                  })
                }
              />
              <Input
                label="GPS Lost Timeout (mins)"
                type="number"
                min={5}
                value={sla.gpsLostMinutes}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    gpsLostMinutes: Number(e.target.value) || 30,
                  })
                }
              />
              <Input
                label="Checkpoint Interval (km)"
                type="number"
                min={25}
                value={sla.checkpointIntervalKm}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    checkpointIntervalKm: Number(e.target.value) || 120,
                  })
                }
              />
              <Input
                label="Site Geofence (meters)"
                type="number"
                min={50}
                value={sla.defaultGeofenceMeters}
                onChange={(e) =>
                  setSla({
                    ...sla,
                    defaultGeofenceMeters: Number(e.target.value) || 200,
                  })
                }
              />
            </div>
          </form>

          {/* SECTION 2: STAFF USER MANAGEMENT */}
          <div className="rounded-2xl border border-[#ece8dc] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Staff Access & Role Governance
                </h2>
                <p className="font-sans text-xs text-zinc-500">
                  Manage Admin, POC Verifier, and read-only Viewer accounts.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                onClick={() => setStaffModalOpen(true)}
              >
                Add Staff User
              </Button>
            </div>

            <div className="space-y-2.5">
              {staffUsers.map((u) => {
                const isSelf = u.id === staff.id;
                const roleMeta = STAFF_ROLE_META[u.role];
                return (
                  <div
                    key={u.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-sm font-bold text-zinc-950">
                          {u.name}
                        </p>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-zinc-700 border border-[#e5e1d4]">
                          {u.sangamId}
                        </span>
                        <Badge variant={roleMeta.badgeVariant}>
                          {roleMeta.label}
                        </Badge>
                        {!u.active && <Badge variant="red">Disabled</Badge>}
                        {isSelf && <Badge variant="slate">You</Badge>}
                      </div>
                      <p className="mt-0.5 font-sans text-xs text-zinc-600">
                        {u.designation} · {u.email} · {u.phone}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="w-44">
                        <Select
                          value={u.role}
                          disabled={isSelf}
                          onChange={(val) =>
                            void handleChangeRole(u.id, val as StaffRole)
                          }
                          options={ROLE_OPTIONS}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={u.active ? "outline" : "primary"}
                        disabled={isSelf}
                        onClick={() => void handleToggleActive(u.id)}
                      >
                        {u.active ? "Disable" : "Enable"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 3: PROJECTS & BULK SITE CSV IMPORTER */}
          <div className="rounded-2xl border border-[#ece8dc] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Projects & Bulk Site CSV Importer
                </h2>
                <p className="font-sans text-xs text-zinc-500">
                  Add solar street-light EPC tenders or import field sites in
                  bulk.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                leftIcon={<FolderPlus className="h-3.5 w-3.5" />}
                onClick={() => setProjectModalOpen(true)}
              >
                New Project
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-700">
                      {p.code}
                    </span>
                    <Badge variant="emerald">{p.status}</Badge>
                  </div>
                  <p className="mt-1 font-display text-sm font-bold text-zinc-950">
                    {p.name}
                  </p>
                  <p className="mt-0.5 font-sans text-xs text-zinc-600">
                    {p.clientName} · {p.districts.join(", ")} ({p.state}) ·
                    Target {p.totalSitesTarget} sites
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  <h3 className="font-display text-sm font-bold text-zinc-950">
                    Bulk Add Sites via CSV
                  </h3>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setCsvText(SAMPLE_SITE_CSV)}
                >
                  Load Sample CSV
                </Button>
              </div>

              <div className="max-w-md">
                <Select
                  label="Target Project"
                  value={importProjectId}
                  onChange={setImportProjectId}
                  options={projects.map((p) => ({
                    value: p.id,
                    label: `${p.code} · ${p.name}`,
                  }))}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bulk-site-csv"
                  className="block font-sans text-xs font-semibold text-zinc-800"
                >
                  CSV Rows (code,name,block,district,lat,lng,plannedPoles)
                </label>
                <textarea
                  id="bulk-site-csv"
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={SAMPLE_SITE_CSV}
                  className="w-full rounded-xl border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-sans text-xs text-zinc-500">
                  Duplicate site codes or invalid GPS coordinates are rejected
                  per line.
                </span>
                <Button
                  type="button"
                  size="sm"
                  isLoading={importingCsv}
                  loadingText="Importing..."
                  onClick={handleBulkImportSites}
                >
                  Import CSV Sites
                </Button>
              </div>

              {importResult && (
                <div className="rounded-xl border border-zinc-200 bg-white p-3 font-sans text-xs space-y-1">
                  <p className="font-bold text-emerald-700">
                    Inserted {importResult.insertedCount} sites cleanly.
                  </p>
                  {importResult.errors.length > 0 && (
                    <ul className="list-disc pl-4 text-rose-600 space-y-0.5">
                      {importResult.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4: DEMO DATA RESET */}
          <div className="rounded-2xl border border-rose-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-zinc-950">
                Reset Management Demo Data
              </h2>
              <p className="mt-1 font-sans text-xs text-zinc-600">
                Restores seeded projects, sites, fleet telemetry, verification
                reviews, and alerts to their initial state. Trader accounts,
                products, and yard drafts remain untouched.
              </p>
            </div>
            <Button
              type="button"
              variant="danger"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setResetConfirmOpen(true)}
            >
              Reset Management Demo
            </Button>
          </div>
        </>
      )}

      {/* CREATE STAFF MODAL */}
      <Modal
        isOpen={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title="Add Surya Sangam Staff Member"
        size="sm"
      >
        <form onSubmit={handleCreateStaff} className="space-y-3.5">
          <Input
            label="Surya Sangam ID (Optional)"
            placeholder="Auto-assigned e.g. SS-POC-002"
            hint="Leave blank to auto-issue next role-prefixed ID."
            className="uppercase font-mono"
            value={newStaff.sangamId}
            onChange={(e) =>
              setNewStaff((p) => ({
                ...p,
                sangamId: e.target.value.toUpperCase(),
              }))
            }
          />
          <Input
            label="Full Name"
            required
            value={newStaff.name}
            onChange={(e) =>
              setNewStaff((p) => ({ ...p, name: e.target.value }))
            }
          />
          <Input
            label="Staff Email"
            type="email"
            required
            value={newStaff.email}
            onChange={(e) =>
              setNewStaff((p) => ({ ...p, email: e.target.value }))
            }
          />
          <Input
            label="Phone (+91)"
            required
            value={newStaff.phone}
            onChange={(e) =>
              setNewStaff((p) => ({ ...p, phone: e.target.value }))
            }
          />
          <Input
            label="Designation"
            placeholder="e.g. Regional Verification Lead"
            value={newStaff.designation}
            onChange={(e) =>
              setNewStaff((p) => ({ ...p, designation: e.target.value }))
            }
          />
          <Select
            label="Assigned Role"
            value={newStaff.role}
            onChange={(val) =>
              setNewStaff((p) => ({ ...p, role: val as StaffRole }))
            }
            options={ROLE_OPTIONS}
          />
          <Input
            label="Temporary Password"
            type="password"
            required
            value={newStaff.password}
            onChange={(e) =>
              setNewStaff((p) => ({ ...p, password: e.target.value }))
            }
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStaffModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={creatingStaff}
              loadingText="Creating..."
            >
              Create Account
            </Button>
          </div>
        </form>
      </Modal>

      {/* CREATE PROJECT MODAL */}
      <Modal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title="Create Solar Street-Light Project"
        size="md"
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Project Code"
              required
              placeholder="e.g. UPNEDA-VNS-2027"
              value={newProject.code}
              onChange={(e) =>
                setNewProject((p) => ({
                  ...p,
                  code: e.target.value.toUpperCase(),
                }))
              }
            />
            <Input
              label="Project Name"
              required
              value={newProject.name}
              onChange={(e) =>
                setNewProject((p) => ({ ...p, name: e.target.value }))
              }
            />
            <Input
              label="Client Authority"
              required
              value={newProject.clientName}
              onChange={(e) =>
                setNewProject((p) => ({ ...p, clientName: e.target.value }))
              }
            />
            <Select
              label="State"
              searchable
              value={newProject.state}
              onChange={(val) => setNewProject((p) => ({ ...p, state: val }))}
              options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
            />
            <Input
              label="Districts (comma-separated)"
              value={newProject.districts}
              onChange={(e) =>
                setNewProject((p) => ({ ...p, districts: e.target.value }))
              }
            />
            <Input
              label="Target Site Count"
              type="number"
              min={1}
              value={newProject.totalSitesTarget}
              onChange={(e) =>
                setNewProject((p) => ({
                  ...p,
                  totalSitesTarget: e.target.value,
                }))
              }
            />
            <Input
              label="Start Date"
              type="date"
              value={newProject.startDate}
              onChange={(e) =>
                setNewProject((p) => ({ ...p, startDate: e.target.value }))
              }
            />
            <Input
              label="Target Completion"
              type="date"
              value={newProject.targetDate}
              onChange={(e) =>
                setNewProject((p) => ({ ...p, targetDate: e.target.value }))
              }
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setProjectModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={creatingProject}
              loadingText="Creating..."
            >
              Create Project
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
        title="Reset Management Demo Data?"
        description="This clears all management console operational keys (suryanexa_mgmt_*_v1) and re-seeds the 2 UP projects, 12 sites, partners, and sample workflow records. Existing Trader portal data is preserved."
        confirmLabel="Reset Demo Data"
        variant="danger"
        isLoading={resetting}
      />
    </div>
  );
}
