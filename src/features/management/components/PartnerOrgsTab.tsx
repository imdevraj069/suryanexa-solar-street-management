"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  FolderKanban,
  Link2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { partnerOrgService } from "@/services/management/partnerOrgService";
import type {
  PartnerOrganization,
  PartnerOrgMember,
  PartnerOrgRole,
  PartnerOrgType,
  PartnerProjectLink,
  Project,
  SupplyPackageLink,
} from "@/types";

interface PartnerOrgsTabProps {
  canWrite: boolean;
  searchQuery: string;
}

export function PartnerOrgsTab({ canWrite, searchQuery }: PartnerOrgsTabProps) {
  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState<PartnerOrganization[]>([]);
  const [members, setMembers] = useState<PartnerOrgMember[]>([]);
  const [links, setLinks] = useState<PartnerProjectLink[]>([]);
  const [supplyPackages, setSupplyPackages] = useState<SupplyPackageLink[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  // Create org form
  const [orgName, setOrgName] = useState("");
  const [orgType, setOrgType] = useState<PartnerOrgType>("trader");
  const [gstNumber, setGstNumber] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);

  // Add member form
  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [mName, setMName] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mPhone, setMPhone] = useState("");
  const [mPassword, setMPassword] = useState("");
  const [mRole, setMRole] = useState<PartnerOrgRole>("owner");
  const [addingMember, setAddingMember] = useState(false);

  // Supply package linker
  const [spProjectId, setSpProjectId] = useState("");
  const [spTraderId, setSpTraderId] = useState("");
  const [spVendorId, setSpVendorId] = useState("");
  const [linkingSp, setLinkingSp] = useState(false);

  // Manage projects modal
  const [manageOrg, setManageOrg] = useState<PartnerOrganization | null>(null);
  const [manageProjectIds, setManageProjectIds] = useState<string[]>([]);
  const [savingProjects, setSavingProjects] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await partnerOrgService.loadAll();
      setOrganizations(res.organizations);
      setMembers(res.members);
      setLinks(res.links);
      setSupplyPackages(res.supplyPackages);
      setProjects(res.projects);

      setSelectedOrgId((prev) => prev || res.organizations[0]?.id || "");
      setSpProjectId((prev) => prev || res.projects[0]?.id || "");
      setSpTraderId(
        (prev) => prev || res.organizations.find((o) => o.type === "trader")?.id || ""
      );
      setSpVendorId(
        (prev) => prev || res.organizations.find((o) => o.type === "vendor")?.id || ""
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load organizations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const traders = useMemo(
    () => organizations.filter((o) => o.type === "trader"),
    [organizations]
  );
  const vendors = useMemo(
    () => organizations.filter((o) => o.type === "vendor"),
    [organizations]
  );

  const filteredOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.type.toLowerCase().includes(q) ||
        (o.gstNumber ?? "").toLowerCase().includes(q)
    );
  }, [organizations, searchQuery]);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!orgName.trim()) return;
    setCreatingOrg(true);
    try {
      const created = await partnerOrgService.createOrg({
        name: orgName,
        type: orgType,
        gstNumber,
      });
      setOrganizations((prev) => [created, ...prev]);
      toast.success(`Organization "${created.name}" created (demo).`);
      setOrgName("");
      setGstNumber("");
      if (!selectedOrgId) setSelectedOrgId(created.id);
      if (created.type === "trader" && !spTraderId) setSpTraderId(created.id);
      if (created.type === "vendor" && !spVendorId) setSpVendorId(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create organization.");
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) {
      toast.error("Select an organization first.");
      return;
    }
    setAddingMember(true);
    try {
      const created = await partnerOrgService.addMember({
        organizationId: selectedOrgId,
        fullName: mName,
        email: mEmail,
        phone: mPhone,
        password: mPassword,
        orgRole: mRole,
      });
      setMembers((prev) => [...prev, created]);
      toast.success(`Member ${created.fullName} onboarded (demo).`);
      setMName("");
      setMEmail("");
      setMPhone("");
      setMPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add member.");
    } finally {
      setAddingMember(false);
    }
  }

  async function handleLinkSupplyPackage(e: React.FormEvent) {
    e.preventDefault();
    if (!spProjectId || !spTraderId || !spVendorId) {
      toast.error("Select a project, trader, and vendor.");
      return;
    }
    setLinkingSp(true);
    try {
      const res = await partnerOrgService.linkSupplyPackage({
        projectId: spProjectId,
        traderOrgId: spTraderId,
        vendorOrgId: spVendorId,
      });
      setSupplyPackages(res.supplyPackages);
      setLinks(res.links);
      toast.success("Supply package linked & both partners assigned to project.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to link supply package.");
    } finally {
      setLinkingSp(false);
    }
  }

  async function handleRemoveProject(org: PartnerOrganization, projectId: string) {
    try {
      const next = await partnerOrgService.removeOrgFromProject(org.id, projectId);
      setLinks(next);
      toast.success(`Removed ${org.name} from project.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove project link.");
    }
  }

  async function handleSaveOrgProjects(e: React.FormEvent) {
    e.preventDefault();
    if (!manageOrg) return;
    setSavingProjects(true);
    try {
      const next = await partnerOrgService.syncOrgProjects(manageOrg, manageProjectIds);
      setLinks(next);
      toast.success(`Updated projects for ${manageOrg.name}.`);
      setManageOrg(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update projects.");
    } finally {
      setSavingProjects(false);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {canWrite && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Create Organization */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/60">
                <Building2 className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-bold text-zinc-950">
                Create Organization
              </h2>
            </div>
            <form onSubmit={handleCreateOrg} className="space-y-3">
              <Input
                label="Organization Name"
                required
                placeholder="e.g. Prayag Solar Components Pvt. Ltd."
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Partner Type"
                  value={orgType}
                  onChange={(v) => setOrgType(v as PartnerOrgType)}
                  options={[
                    { value: "trader", label: "Trader" },
                    { value: "vendor", label: "Vendor" },
                  ]}
                />
                <Input
                  label="GST Number (Optional)"
                  placeholder="09AAACP4821F1Z5"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                />
              </div>
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={creatingOrg}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] disabled:opacity-60 cursor-pointer"
                >
                  <Building2 className="h-4 w-4 text-emerald-400" />
                  {creatingOrg ? "Creating..." : "Create Organization"}
                </button>
              </div>
            </form>
          </div>

          {/* Onboard Org Member */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                <UserPlus className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-bold text-zinc-950">
                Add Organization Member
              </h2>
            </div>
            <form onSubmit={handleAddMember} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Organization"
                  value={selectedOrgId}
                  onChange={setSelectedOrgId}
                  options={organizations.map((o) => ({
                    value: o.id,
                    label: `${o.name} (${o.type})`,
                  }))}
                />
                <Select
                  label="Role"
                  value={mRole}
                  onChange={(v) => setMRole(v as PartnerOrgRole)}
                  options={[
                    { value: "owner", label: "Owner" },
                    { value: "manager", label: "Manager" },
                    { value: "staff", label: "Staff / Installer" },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  required
                  placeholder="Full Name"
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                />
                <Input
                  label="Email"
                  type="email"
                  required
                  placeholder="member@company.in"
                  value={mEmail}
                  onChange={(e) => setMEmail(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Phone (Optional)"
                  placeholder="9839001122"
                  value={mPhone}
                  onChange={(e) => setMPhone(e.target.value)}
                />
                <Input
                  label="Temp Password"
                  type="password"
                  required
                  minLength={6}
                  placeholder="Min 6 chars"
                  value={mPassword}
                  onChange={(e) => setMPassword(e.target.value)}
                />
              </div>
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={addingMember}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4 text-emerald-400" />
                  {addingMember ? "Onboarding..." : "Onboard Member"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supply Package Linker (Trader <-> Vendor per Project) */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700 border border-sky-200/60">
            <Link2 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-zinc-950">
              Project Supply Packages (Trader ↔ Vendor)
            </h2>
            <p className="font-sans text-xs text-zinc-500">
              Linking a pair automatically assigns both partners to the selected project.
            </p>
          </div>
        </div>

        {canWrite && (
          <form
            onSubmit={handleLinkSupplyPackage}
            className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Select
              label="Project"
              value={spProjectId}
              onChange={setSpProjectId}
              options={projects.map((p) => ({
                value: p.id,
                label: `${p.code} — ${p.name}`,
              }))}
            />
            <Select
              label="Trader"
              value={spTraderId}
              onChange={setSpTraderId}
              options={traders.map((t) => ({ value: t.id, label: t.name }))}
            />
            <Select
              label="Vendor"
              value={spVendorId}
              onChange={setSpVendorId}
              options={vendors.map((v) => ({ value: v.id, label: v.name }))}
            />
            <button
              type="submit"
              disabled={linkingSp}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] disabled:opacity-60 cursor-pointer"
            >
              <Link2 className="h-4 w-4 text-emerald-400" />
              {linkingSp ? "Linking..." : "Link Supply Package"}
            </button>
          </form>
        )}

        {supplyPackages.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {supplyPackages.map((sp) => {
              const proj = projects.find((p) => p.id === sp.projectId);
              const pLabel = proj ? `${proj.name} (${proj.code})` : "Project";
              const tName =
                organizations.find((o) => o.id === sp.traderOrgId)?.name ?? "Trader";
              const vName =
                organizations.find((o) => o.id === sp.vendorOrgId)?.name ?? "Vendor";
              return (
                <span
                  key={sp.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 font-sans text-xs font-medium text-sky-900"
                >
                  <strong>{pLabel}:</strong> {tName} → {vName}
                  {canWrite && (
                    <button
                      type="button"
                      aria-label={`Remove supply package ${pLabel}`}
                      onClick={async () => {
                        const next = await partnerOrgService.removeSupplyPackage(sp.id);
                        setSupplyPackages(next);
                        toast.success("Supply package link removed.");
                      }}
                      className="ml-0.5 rounded-full p-0.5 text-sky-700 hover:bg-sky-200/70 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Organizations List & Multi-Project Assignment */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Organizations ({filteredOrgs.length})
          </h2>
        </div>

        <div className="divide-y divide-zinc-100">
          {filteredOrgs.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">
              No organizations match your search.
            </p>
          ) : (
            filteredOrgs.map((org) => {
              const orgLinks = links.filter((l) => l.organizationId === org.id);
              const orgMembers = members.filter((m) => m.organizationId === org.id);

              return (
                <div key={org.id} className="space-y-2.5 py-4 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-sans text-sm font-bold text-zinc-950">
                        {org.name}
                      </p>
                      <Badge variant={org.type === "trader" ? "amber" : "slate"}>
                        {org.type.toUpperCase()}
                      </Badge>
                      {org.gstNumber && (
                        <span className="font-mono text-[11px] text-zinc-500">
                          GST: {org.gstNumber}
                        </span>
                      )}
                    </div>

                    {canWrite && (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<FolderKanban className="h-3.5 w-3.5 text-emerald-700" />}
                        onClick={() => {
                          setManageOrg(org);
                          setManageProjectIds(orgLinks.map((l) => l.projectId));
                        }}
                      >
                        Manage Projects ({orgLinks.length})
                      </Button>
                    )}
                  </div>

                  {/* Assigned Project Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {orgLinks.length === 0 ? (
                      <span className="text-xs text-zinc-400">No projects assigned</span>
                    ) : (
                      orgLinks.map((l) => {
                        const proj = projects.find((p) => p.id === l.projectId);
                        return (
                          <span
                            key={l.id}
                            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900"
                          >
                            {proj?.name ?? "Unknown Project"}
                            {canWrite && (
                              <button
                                type="button"
                                aria-label={`Remove ${org.name} from ${proj?.name ?? "project"}`}
                                onClick={() => void handleRemoveProject(org, l.projectId)}
                                className="ml-0.5 rounded-full p-0.5 text-amber-700 hover:bg-amber-200/70 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        );
                      })
                    )}
                  </div>

                  {/* Member Roster */}
                  {orgMembers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600">
                      <Users className="h-3.5 w-3.5 text-zinc-400" />
                      {orgMembers.map((m) => (
                        <span
                          key={m.id}
                          title={m.email}
                          className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700"
                        >
                          {m.fullName} · <span className="text-zinc-500">{m.email}</span> ({m.orgRole})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Multi-Project Checklist Modal */}
      <Modal
        isOpen={Boolean(manageOrg)}
        onClose={() => setManageOrg(null)}
        title={manageOrg ? `Manage Projects: ${manageOrg.name}` : "Manage Projects"}
        description="Traders and Vendors can be assigned to multiple projects simultaneously."
        size="sm"
      >
        <form onSubmit={handleSaveOrgProjects} className="space-y-4">
          <div className="max-h-64 space-y-2 overflow-y-auto surya-scrollbar pr-1">
            {projects.map((p) => {
              const checked = manageProjectIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                    checked
                      ? "border-emerald-500 bg-emerald-50/70 text-zinc-950"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-900">{p.name}</p>
                    <p className="font-mono text-[10px] text-zinc-500">{p.code}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setManageProjectIds((prev) =>
                        checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                      )
                    }
                    className="h-4 w-4 shrink-0 accent-emerald-700"
                  />
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setManageOrg(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={savingProjects}>
              Save Projects
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
