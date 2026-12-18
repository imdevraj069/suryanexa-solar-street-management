"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  FolderKanban,
  RefreshCw,
  ShieldCheck,
  Smartphone,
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
  is_installer: boolean;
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
  organization: {
    id: string;
    name: string;
    org_role: "owner" | "manager" | "staff";
  };
  members: TeamMember[];
  supplyPackages: SupplyPackageProject[];
  projectAssignments: ProjectAssignment[];
}

export default function VendorTeamPage() {
  const [data, setData] = useState<TeamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [memberType, setMemberType] = useState<"manager" | "staff" | "installer">("installer");
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/team", { cache: "no-store" });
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

  const canManage =
    data?.organization.org_role === "owner" ||
    data?.organization.org_role === "manager";

  const uniqueProjects = React.useMemo(() => {
    const map = new Map<string, NonNullable<SupplyPackageProject["projects"]>>();
    for (const pkg of data?.supplyPackages ?? []) {
      if (pkg.projects && !map.has(pkg.projects.id)) {
        map.set(pkg.projects.id, pkg.projects);
      }
    }
    return Array.from(map.values());
  }, [data]);

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/vendor/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_member",
          full_name: fullName,
          email,
          phone: phone || undefined,
          password,
          member_type: memberType,
          project_ids: selectedProjects,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to onboard member");
      toast.success(
        memberType === "installer"
          ? "Field Installer onboarded — can now log into the Flutter App!"
          : "Vendor team member onboarded"
      );
      setFullName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setSelectedProjects([]);
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to onboard");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (member: TeamMember) => {
    if (!canManage) return;
    const nextStatus = member.status === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/vendor/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_status",
          user_id: member.user_id,
          status: nextStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Status update failed");
      toast.success(`Member marked ${nextStatus}`);
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleToggleProject = async (member: TeamMember, projectId: string) => {
    if (!canManage) return;
    const current = (data?.projectAssignments ?? [])
      .filter((a) => a.user_id === member.user_id && a.status === "active")
      .map((a) => a.project_id);
    const next = current.includes(projectId)
      ? current.filter((id) => id !== projectId)
      : [...current, projectId];

    try {
      const res = await fetch("/api/vendor/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_projects",
          user_id: member.user_id,
          assigned_role: member.org_role,
          project_ids: next,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Project update failed");
      toast.success("Project assignments updated");
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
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
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-sky-700">
              Organization Workforce &amp; Installers
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              {data?.organization.name || "Vendor Team"}
            </h1>
            <p className="mt-1 font-sans text-sm text-zinc-600">
              Onboard supervisors, warehouse staff, and Flutter field installers for your assigned projects.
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
      </section>

      {canManage && (
        <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-sky-600" />
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Onboard Team Member or Field Installer
            </h2>
          </div>

          <form onSubmit={handleCreateMember} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input
              required
              placeholder="Full Name *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email Address *"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Phone (+91...)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={6}
              placeholder="Temporary Password *"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <select
              value={memberType}
              onChange={(e) =>
                setMemberType(e.target.value as "manager" | "staff" | "installer")
              }
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium"
            >
              <option value="installer">Field Installer (Flutter App)</option>
              <option value="manager">Supervisor / Manager (Web Portal)</option>
              <option value="staff">Warehouse Staff (Web Portal)</option>
            </select>
            <Button
              type="submit"
              isLoading={submitting}
              loadingText="Onboarding..."
              className="bg-[#16232e] hover:bg-[#1e2f3d] text-white"
            >
              Onboard Member
            </Button>
          </form>

          {uniqueProjects.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-semibold text-zinc-600">
                Assign Projects (Optional)
              </p>
              <div className="flex flex-wrap gap-2">
                {uniqueProjects.map((proj) => {
                  const active = selectedProjects.includes(proj.id);
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() =>
                        setSelectedProjects((prev) =>
                          prev.includes(proj.id)
                            ? prev.filter((id) => id !== proj.id)
                            : [...prev, proj.id]
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? "border-sky-500 bg-sky-50 text-sky-800"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                      }`}
                    >
                      {proj.name} ({proj.code})
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Team Directory */}
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-sky-600" />
          <h2 className="font-display text-lg font-bold text-zinc-900">
            Team Members ({data?.members.length ?? 0})
          </h2>
        </div>

        {(data?.members ?? []).length === 0 ? (
          <p className="text-sm text-zinc-500 py-6 text-center">
            No team members onboarded yet.
          </p>
        ) : (
          <div className="divide-y divide-zinc-100">
            {(data?.members ?? []).map((m) => {
              const assignedProjectIds = (data?.projectAssignments ?? [])
                .filter((a) => a.user_id === m.user_id && a.status === "active")
                .map((a) => a.project_id);

              return (
                <div
                  key={m.user_id}
                  className="py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-zinc-950">
                        {m.profiles?.full_name || m.profiles?.email || m.user_id}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          m.is_installer
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-sky-50 text-sky-800 border border-sky-200"
                        }`}
                      >
                        {m.is_installer ? (
                          <>
                            <Smartphone className="h-2.5 w-2.5" /> Field Installer
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-2.5 w-2.5" /> {m.org_role}
                          </>
                        )}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          m.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-zinc-100 text-zinc-500"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">
                      {m.profiles?.email}
                      {m.profiles?.phone ? ` · ${m.profiles.phone}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {uniqueProjects.map((proj) => {
                      const assigned = assignedProjectIds.includes(proj.id);
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          disabled={!canManage}
                          onClick={() => void handleToggleProject(m, proj.id)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            assigned
                              ? "border-sky-300 bg-sky-50 text-sky-800"
                              : "border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50"
                          }`}
                        >
                          <FolderKanban className="h-3 w-3" />
                          {proj.code}
                        </button>
                      );
                    })}

                    {canManage && m.user_id !== data?.currentUserId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleStatus(m)}
                        leftIcon={
                          m.status === "active" ? (
                            <UserX className="h-3.5 w-3.5 text-rose-600" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          )
                        }
                      >
                        {m.status === "active" ? "Deactivate" : "Activate"}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
