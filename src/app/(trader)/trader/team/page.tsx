"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  FolderKanban,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface TeamMember {
  user_id: string;
  org_role: "owner" | "manager" | "staff";
  status: "active" | "inactive";
  created_at: string;
  profiles: {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
}

interface SupplyPackageProject {
  id: string;
  project_id: string;
  projects: {
    id: string;
    name: string;
    code: string;
    state: string | null;
    district: string | null;
    status: string;
  } | null;
}

interface ProjectAssignment {
  id: string;
  project_id: string;
  user_id: string;
  assigned_role: "owner" | "manager" | "staff";
  status: "active" | "inactive";
}

interface TeamResponse {
  currentUserId: string;
  organization: { id: string; name: string; org_role: "owner" | "manager" | "staff" };
  members: TeamMember[];
  supplyPackages: SupplyPackageProject[];
  projectAssignments: ProjectAssignment[];
}

export default function TraderTeamPage() {
  const [data, setData] = useState<TeamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create member form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [orgRole, setOrgRole] = useState<"manager" | "staff">("staff");
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/trader/team", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load team");
      setData(json as TeamResponse);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load team");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const isOwner = data?.organization.org_role === "owner";

  const uniqueProjects = React.useMemo(() => {
    if (!data) return [];
    const seen = new Map<string, { id: string; name: string; code: string; district: string | null }>();
    for (const pkg of data.supplyPackages) {
      if (pkg.projects && !seen.has(pkg.projects.id)) {
        seen.set(pkg.projects.id, {
          id: pkg.projects.id,
          name: pkg.projects.name,
          code: pkg.projects.code,
          district: pkg.projects.district,
        });
      }
    }
    return Array.from(seen.values());
  }, [data]);

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/trader/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_member",
          full_name: fullName,
          email,
          phone: phone || undefined,
          password,
          org_role: orgRole,
          project_ids: selectedProjects,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create team member");
      toast.success("Team member created and provisioned");
      setFullName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setSelectedProjects([]);
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create member");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (userId: string, nextStatus: "active" | "inactive") => {
    if (!isOwner) return;
    try {
      const res = await fetch("/api/trader/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_status",
          user_id: userId,
          status: nextStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update status");
      toast.success(`Member marked ${nextStatus}`);
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleToggleProjectAssignment = async (
    userId: string,
    role: "owner" | "manager" | "staff",
    projectId: string
  ) => {
    if (!isOwner || !data) return;
    const currentIds = data.projectAssignments
      .filter((a) => a.user_id === userId && a.status === "active")
      .map((a) => a.project_id);
    const nextIds = currentIds.includes(projectId)
      ? currentIds.filter((id) => id !== projectId)
      : [...currentIds, projectId];

    try {
      const res = await fetch("/api/trader/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_projects",
          user_id: userId,
          assigned_role: role,
          project_ids: nextIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update project assignment");
      toast.success("Project assignments updated");
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update project assignment");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {data?.organization.name || "Trader Organization"}
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              Team &amp; Multi-Project Roster
            </h1>
            <p className="mt-1 font-sans text-sm text-zinc-600">
              Onboard Project Managers and warehouse loading staff, and scope access per active project.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadTeam}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
              <Users className="h-4 w-4 text-emerald-600" /> Active Members
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-zinc-900">
              {data?.members.filter((m) => m.status === "active").length ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
              <FolderKanban className="h-4 w-4 text-sky-600" /> Assigned Projects
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-zinc-900">
              {uniqueProjects.length}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
              <ShieldCheck className="h-4 w-4 text-amber-600" /> Your Role
            </div>
            <p className="mt-1 font-display text-2xl font-bold uppercase text-zinc-900">
              {data?.organization.org_role || "staff"}
            </p>
          </div>
        </div>
      </section>

      {isOwner && (
        <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-emerald-600" />
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Add Project Manager or Loading Staff
            </h2>
          </div>
          <form onSubmit={handleCreateMember} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block font-sans text-xs font-semibold text-zinc-700">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rajesh Verma"
                className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-sans text-xs font-semibold text-zinc-700">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pm@trader.com"
                className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-sans text-xs font-semibold text-zinc-700">Phone (Optional)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-sans text-xs font-semibold text-zinc-700">Temporary Password</label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-sans text-xs font-semibold text-zinc-700">Organization Role</label>
              <select
                value={orgRole}
                onChange={(e) => setOrgRole(e.target.value as "manager" | "staff")}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="manager">Project Manager (manager)</option>
                <option value="staff">Loading / Warehouse Staff (staff)</option>
              </select>
            </div>
            <div>
              <label className="block font-sans text-xs font-semibold text-zinc-700">Assign Projects</label>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {uniqueProjects.length === 0 ? (
                  <span className="text-xs text-zinc-500">No active projects assigned yet</span>
                ) : (
                  uniqueProjects.map((proj) => {
                    const checked = selectedProjects.includes(proj.id);
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() =>
                          setSelectedProjects((prev) =>
                            checked ? prev.filter((id) => id !== proj.id) : [...prev, proj.id]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          checked
                            ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                            : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50"
                        }`}
                      >
                        {proj.name}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <Button type="submit" disabled={submitting} leftIcon={<UserPlus className="h-4 w-4" />}>
                {submitting ? "Provisioning..." : "Create Team Member"}
              </Button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
        <h2 className="font-display text-lg font-bold text-zinc-900">Organization Roster</h2>
        <div className="mt-4 space-y-3">
          {(data?.members ?? []).map((member) => {
            const assignedIds = (data?.projectAssignments ?? [])
              .filter((a) => a.user_id === member.user_id && a.status === "active")
              .map((a) => a.project_id);
            return (
              <div
                key={member.user_id}
                className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-sm font-bold text-zinc-900">
                      {member.profiles?.full_name || "Unnamed User"}
                    </p>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-zinc-700">
                      {member.org_role}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                        member.status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {member.status}
                    </span>
                  </div>
                  <p className="mt-0.5 font-sans text-xs text-zinc-600">
                    {member.profiles?.email} {member.profiles?.phone ? `· ${member.profiles.phone}` : ""}
                  </p>
                  {uniqueProjects.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-zinc-500">Projects:</span>
                      {uniqueProjects.map((proj) => {
                        const assigned = assignedIds.includes(proj.id);
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            disabled={!isOwner}
                            onClick={() =>
                              handleToggleProjectAssignment(member.user_id, member.org_role, proj.id)
                            }
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                              assigned
                                ? "border-sky-500 bg-sky-50 text-sky-800"
                                : "border-zinc-200 bg-zinc-50 text-zinc-500"
                            } ${isOwner ? "cursor-pointer hover:opacity-80" : "cursor-default"}`}
                          >
                            {proj.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {isOwner && member.user_id !== data?.currentUserId && (
                  <div className="flex items-center gap-2">
                    {member.status === "active" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleStatus(member.user_id, "inactive")}
                        leftIcon={<UserX className="h-3.5 w-3.5 text-rose-600" />}
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleStatus(member.user_id, "active")}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                      >
                        Activate
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
