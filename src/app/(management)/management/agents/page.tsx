"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  KeyRound,
  MapPin,
  MoreVertical,
  Navigation,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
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
import { can } from "@/lib/permissions";
import { agentService } from "@/services/management/agentService";
import type { FieldAgent, Project } from "@/types";

export default function AgentsPage() {
  const router = useRouter();
  const staff = useStaff();
  const prefersReduced = useReducedMotion();
  const canWrite = can(staff.role, "partners:write");
  const isAdmin = can(staff.role, "settings.staff.manage");

  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<FieldAgent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("newest");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    projectId: "",
  });

  // Edit modal
  const [editingAgent, setEditingAgent] = useState<FieldAgent | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");

  // Password modal
  const [passwordAgent, setPasswordAgent] = useState<FieldAgent | null>(null);
  const [newPassword, setNewPassword] = useState("");

  // Assign project & geofence modal
  const [assignAgent, setAssignAgent] = useState<FieldAgent | null>(null);
  const [assignProjId, setAssignProjId] = useState("");
  const [assignLat, setAssignLat] = useState("");
  const [assignLng, setAssignLng] = useState("");
  const [assignRadius, setAssignRadius] = useState("");

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<FieldAgent | null>(null);

  // Row actions dropdown menu
  const [openMenu, setOpenMenu] = useState<{
    agent: FieldAgent;
    top: number;
    left?: number;
    right?: number;
    side: "left" | "right";
  } | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const loadData = useCallback(async () => {
    try {
      const res = await agentService.list();
      setAgents(res.agents);
      setProjects(res.projects);
      setCreateForm((prev) =>
        prev.projectId || !res.projects[0]
          ? prev
          : { ...prev, projectId: res.projects[0].id }
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load field agents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const filteredAgents = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = agents.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (projectFilter === "unassigned" && a.activeAssignment) return false;
      if (
        projectFilter !== "all" &&
        projectFilter !== "unassigned" &&
        a.activeAssignment?.projectId !== projectFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.phone ?? "").toLowerCase().includes(q) ||
        (a.activeAssignment?.projectName ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.fullName.localeCompare(b.fullName);
      if (sortBy === "surveys") return b.surveysSubmitted - a.surveysSubmitted;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [agents, debouncedSearch, statusFilter, projectFilter, sortBy]);

  const stats = useMemo(() => {
    const active = agents.filter((a) => a.status === "active").length;
    const assigned = agents.filter((a) => Boolean(a.activeAssignment)).length;
    return {
      total: agents.length,
      active,
      assigned,
      unassigned: agents.length - assigned,
    };
  }, [agents]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!createForm.fullName.trim() || !createForm.email.trim()) return;
    setSaving(true);
    try {
      const created = await agentService.create(createForm);
      setAgents((prev) => [created, ...prev]);
      toast.success(`Agent ${created.fullName} onboarded (demo).`);
      setCreateOpen(false);
      setCreateForm({
        fullName: "",
        email: "",
        phone: "",
        password: "",
        projectId: projects[0]?.id ?? "",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create agent.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAgent) return;
    setSaving(true);
    try {
      const updated = await agentService.update(editingAgent.id, {
        fullName: editName,
        phone: editPhone,
      });
      setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.success("Agent profile updated.");
      setEditingAgent(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update agent.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordAgent) return;
    setSaving(true);
    try {
      await agentService.resetPassword(passwordAgent.id, newPassword);
      toast.success(`Password updated for ${passwordAgent.fullName} (demo).`);
      setPasswordAgent(null);
      setNewPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(agent: FieldAgent) {
    try {
      const updated = await agentService.toggleStatus(agent.id);
      setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.success(`${updated.fullName} marked ${updated.status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    }
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assignAgent || !assignProjId) return;
    setSaving(true);
    try {
      const updated = await agentService.assignProject(assignAgent.id, assignProjId, {
        assignedLatitude: assignLat.trim() ? Number(assignLat) : null,
        assignedLongitude: assignLng.trim() ? Number(assignLng) : null,
        geofenceRadiusKm: assignRadius.trim() ? Number(assignRadius) : null,
      });
      setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.success(`Project assignment updated for ${updated.fullName}.`);
      setAssignAgent(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign project.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUnassign(agentId: string) {
    try {
      const updated = await agentService.unassignProject(agentId);
      setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.success("Agent unassigned from project.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unassign.");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await agentService.remove(deleteTarget.id);
      setAgents((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      toast.success(`Deleted ${deleteTarget.fullName} (demo).`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete agent.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="space-y-5"
    >
      <ManagementBreadcrumbs items={[{ label: "Field Agents" }]} />

      {!canWrite && <ViewerReadOnlyBanner />}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Field Agents
          </h1>
          <p className="mt-1 font-sans text-xs text-zinc-600 sm:text-sm">
            Onboard survey agents, manage active status, and configure project geofence assignments.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2.5 self-start rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:self-auto cursor-pointer"
          >
            <UserPlus className="h-4 w-4 text-emerald-400" />
            Onboard Agent
          </button>
        )}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger-rows">
        {[
          { label: "Total Agents", value: stats.total, icon: Users, tone: "text-zinc-900" },
          { label: "Active", value: stats.active, icon: UserCheck, tone: "text-emerald-700" },
          { label: "Assigned", value: stats.assigned, icon: MapPin, tone: "text-amber-700" },
          { label: "Unassigned", value: stats.unassigned, icon: ShieldOff, tone: "text-zinc-600" },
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

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1">
          <SearchSortBar
            searchQuery={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search agents by name, email, phone, or project..."
            sortOptions={[
              { id: "newest", label: "Newest" },
              { id: "name", label: "Name" },
              { id: "surveys", label: "Surveys" },
            ]}
            sortBy={sortBy}
            onSortChange={setSortBy}
            sortLayoutId="agentsSortPill"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            triggerClassName="w-36"
          />
          <Select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={setProjectFilter}
            options={[
              { value: "all", label: "All Projects" },
              { value: "unassigned", label: "Unassigned" },
              ...projects.map((p) => ({ value: p.id, label: p.code })),
            ]}
            triggerClassName="w-44"
          />
        </div>
      </div>

      {/* Agents Table Card */}
      {loading ? (
        <div className="grid gap-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto surya-scrollbar">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-zinc-100 bg-zinc-50/70 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3">Agent</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Assigned Project</th>
                  <th className="px-4 py-3 text-right">Surveys</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredAgents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-500">
                      No field agents match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredAgents.map((agent) => {
                    const activeAssign = agent.activeAssignment;
                    return (
                      <tr
                        key={agent.id}
                        onClick={() =>
                          router.push(`/management/surveys?agent=${encodeURIComponent(agent.id)}`)
                        }
                        className="cursor-pointer transition-colors hover:bg-emerald-50/40"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-sans text-sm font-semibold text-zinc-950 transition-colors hover:text-emerald-700">
                            {agent.fullName}
                          </p>
                          <p className="font-sans text-xs text-zinc-500">{agent.email}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-zinc-700 tabular-nums">
                          {agent.phone ?? "—"}
                        </td>
                        <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeAssign ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                <span className="max-w-[170px] truncate">
                                  {activeAssign.projectCode}
                                </span>
                                {activeAssign.geofenceRadiusKm != null && (
                                  <span className="font-mono text-[10px] text-amber-700">
                                    ({activeAssign.geofenceRadiusKm} km)
                                  </span>
                                )}
                                {canWrite && (
                                  <button
                                    type="button"
                                    aria-label={`Unassign ${agent.fullName}`}
                                    onClick={() => handleUnassign(agent.id)}
                                    className="rounded-full p-0.5 text-amber-700 hover:bg-amber-200/70"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                )}
                              </span>
                            ) : (
                              <span className="text-xs text-zinc-400">Unassigned</span>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignAgent(agent);
                                  setAssignProjId(
                                    activeAssign?.projectId ?? projects[0]?.id ?? ""
                                  );
                                  setAssignLat(
                                    activeAssign?.assignedLatitude != null
                                      ? String(activeAssign.assignedLatitude)
                                      : ""
                                  );
                                  setAssignLng(
                                    activeAssign?.assignedLongitude != null
                                      ? String(activeAssign.assignedLongitude)
                                      : ""
                                  );
                                  setAssignRadius(
                                    activeAssign?.geofenceRadiusKm != null
                                      ? String(activeAssign.geofenceRadiusKm)
                                      : ""
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                              >
                                <MapPin className="h-3 w-3 text-emerald-700" />
                                {activeAssign ? "Change" : "Assign"}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-zinc-800 tabular-nums">
                          {agent.surveysSubmitted}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge
                            variant={agent.status === "active" ? "green" : "red"}
                            dot
                          >
                            {agent.status === "active" ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          {(canWrite || isAdmin) && (
                            <button
                              type="button"
                              aria-label={`Actions for ${agent.fullName}`}
                              aria-haspopup="menu"
                              aria-expanded={openMenu?.agent.id === agent.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (openMenu?.agent.id === agent.id) {
                                  setOpenMenu(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuWidth = 192;
                                const canOpenRight = window.innerWidth - rect.right >= menuWidth + 16;
                                const clampedTop = Math.max(
                                  12,
                                  Math.min(window.innerHeight - 200, rect.top + rect.height / 2 - 24)
                                );
                                setOpenMenu({
                                  agent,
                                  top: clampedTop,
                                  left: canOpenRight ? rect.right + 10 : undefined,
                                  right: canOpenRight ? undefined : window.innerWidth - rect.left + 10,
                                  side: canOpenRight ? "right" : "left",
                                });
                              }}
                              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border bg-white text-zinc-600 shadow-2xs transition-colors hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer ${
                                openMenu?.agent.id === agent.id
                                  ? "border-emerald-500 text-zinc-950"
                                  : "border-zinc-200"
                              }`}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          )}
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

      {/* Onboard Agent Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Onboard New Field Agent"
        description="Creates a demo local agent record and assigns an active project. Backend provisioning connects later."
        size="md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Full Name"
            required
            value={createForm.fullName}
            onChange={(e) => setCreateForm((p) => ({ ...p, fullName: e.target.value }))}
            placeholder="e.g. Rajesh Kumar"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Email Address"
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="agent@suryanexa-field.in"
            />
            <Input
              label="Phone"
              value={createForm.phone}
              onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="9876543210"
            />
          </div>
          <Input
            label="Temporary Password"
            type="password"
            required
            minLength={6}
            value={createForm.password}
            onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
            placeholder="Minimum 6 characters"
          />
          <Select
            label="Initial Project Assignment"
            value={createForm.projectId}
            onChange={(v) => setCreateForm((p) => ({ ...p, projectId: v }))}
            options={projects.map((p) => ({ value: p.id, label: `${p.code} — ${p.name}` }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Create Agent
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Agent Modal */}
      <Modal
        isOpen={Boolean(editingAgent)}
        onClose={() => setEditingAgent(null)}
        title="Edit Field Agent"
        size="sm"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            label="Full Name"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <Input
            label="Phone Number"
            value={editPhone}
            onChange={(e) => setEditPhone(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setEditingAgent(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={Boolean(passwordAgent)}
        onClose={() => setPasswordAgent(null)}
        title="Reset Agent Password"
        description={passwordAgent ? `Set a temporary password for ${passwordAgent.fullName}.` : undefined}
        size="sm"
      >
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <Input
            label="New Password (min 6 chars)"
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setPasswordAgent(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Update Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Project & Geofence Modal */}
      <Modal
        isOpen={Boolean(assignAgent)}
        onClose={() => setAssignAgent(null)}
        title={assignAgent ? `Assign Project: ${assignAgent.fullName}` : "Assign Project"}
        description="Agents hold 1 active project at a time with optional geofence boundaries."
        size="md"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <Select
            label="Active Project"
            value={assignProjId}
            onChange={setAssignProjId}
            options={projects.map((p) => ({ value: p.id, label: `${p.code} — ${p.name}` }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Target Lat (opt)"
              type="number"
              step="any"
              placeholder="25.4358"
              value={assignLat}
              onChange={(e) => setAssignLat(e.target.value)}
            />
            <Input
              label="Target Lng (opt)"
              type="number"
              step="any"
              placeholder="81.8463"
              value={assignLng}
              onChange={(e) => setAssignLng(e.target.value)}
            />
            <Input
              label="Radius km (opt)"
              type="number"
              step="any"
              min="0"
              placeholder="5"
              value={assignRadius}
              onChange={(e) => setAssignRadius(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setAssignAgent(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Save Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Row Actions Popover Menu */}
      <AnimatePresence>
        {openMenu && (
          <motion.div
            key={openMenu.agent.id}
            role="menu"
            aria-label={`Actions for ${openMenu.agent.fullName}`}
            initial={{
              opacity: 0,
              scale: 0.9,
              x: openMenu.side === "right" ? -8 : 8,
            }}
            animate={{
              opacity: 1,
              scale: [0.995, 1.005, 1],
              x: 0,
              transition: {
                duration: 0.22,
                ease: EASE_OUT,
                scale: { duration: 0.26, times: [0, 0.55, 1], ease: EASE_OUT },
              },
            }}
            exit={{
              opacity: 0,
              scale: 0.9,
              x: openMenu.side === "right" ? -8 : 8,
              transition: { duration: 0.16, ease: EASE_OUT },
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: openMenu.top,
              ...(openMenu.side === "right"
                ? { left: openMenu.left }
                : { right: openMenu.right }),
              transformOrigin:
                openMenu.side === "right" ? "left center" : "right center",
            }}
            className="z-50 w-52 overflow-hidden rounded-2xl border border-[#e5e1d4] bg-[#FAF8F3] p-1.5 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const id = openMenu.agent.id;
                setOpenMenu(null);
                router.push(`/management/agents/${encodeURIComponent(id)}`);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-emerald-800 transition-colors hover:bg-white cursor-pointer"
            >
              <Navigation className="h-3.5 w-3.5 text-emerald-700" />
              Details &amp; Live Map
            </button>
            <div className="my-1 h-px bg-[#e5e1d4]" />
            {canWrite && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const a = openMenu.agent;
                    setOpenMenu(null);
                    setEditingAgent(a);
                    setEditName(a.fullName);
                    setEditPhone(a.phone ?? "");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                  Edit Agent
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const a = openMenu.agent;
                    setOpenMenu(null);
                    setPasswordAgent(a);
                    setNewPassword("");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
                  Reset Password
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const a = openMenu.agent;
                    setOpenMenu(null);
                    void handleToggleStatus(a);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
                >
                  {openMenu.agent.status === "active" ? (
                    <>
                      <ShieldOff className="h-3.5 w-3.5 text-rose-600" />
                      Deactivate
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      Activate
                    </>
                  )}
                </button>
              </>
            )}
            {isAdmin && (
              <>
                <div className="my-1 h-px bg-[#e5e1d4]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const a = openMenu.agent;
                    setOpenMenu(null);
                    setDeleteTarget(a);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Agent
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Field Agent"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.fullName} (${deleteTarget.email}) from the local demo list?`
            : ""
        }
        confirmLabel="Delete Agent"
        variant="danger"
        isLoading={saving}
      />
    </motion.div>
  );
}
